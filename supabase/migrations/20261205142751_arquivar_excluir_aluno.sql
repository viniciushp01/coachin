-- =====================================================================
-- 0020 · Regra 189 (#179): o professor arquiva aluno ativo e exclui aluno
-- que não aceitou o convite.
--
-- 1. students.archive_reason ganha 'archived_by_teacher' (os motivos
--    'teacher_switch' e 'became_teacher' seguem iguais).
-- 2. RLS: o professor lê os vínculos que ELE arquivou (lista de
--    arquivados, contagem e tela do aluno arquivado), sem ler treino,
--    marcações nem perfil (essas políticas exigem vínculo ativo ou
--    convite). Arquivado por troca de professor ou por virar professor
--    segue invisível. O aluno arquivado pelo professor perde a leitura
--    do treino e das marcações desse vínculo ("sem acesso").
-- 3. archive_student, unarchive_student e delete_student.
-- 4. teacher_student_list: list_status 'arquivado' e a coluna
--    archived_at no fim (as outras colunas ficam iguais, na mesma ordem).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Motivo novo
-- ---------------------------------------------------------------------
alter table public.students drop constraint students_archive_reason_check;
alter table public.students add constraint students_archive_reason_check
  check (archive_reason in ('teacher_switch', 'became_teacher', 'archived_by_teacher'));

-- ---------------------------------------------------------------------
-- 2. RLS
-- ---------------------------------------------------------------------
alter policy students_select_teacher on public.students
  using (private.my_role() = 'professor' and teacher_id = (select auth.uid())
         and (status <> 'archived' or archive_reason = 'archived_by_teacher'));

alter policy workouts_select_student on public.workouts
  using (
    private.my_role() = 'aluno'
    and exists (select 1 from public.students s
                 where s.id = student_id and s.user_id = (select auth.uid())
                   and s.archive_reason is distinct from 'archived_by_teacher')
    and start_date <= private.user_today((select auth.uid()))
  );

alter policy completions_select_student on public.completions
  using (private.my_role() = 'aluno'
         and exists (select 1 from public.students s
                      where s.id = student_id and s.user_id = (select auth.uid())
                        and s.archive_reason is distinct from 'archived_by_teacher'));

-- ---------------------------------------------------------------------
-- 3. Funções
-- ---------------------------------------------------------------------
-- Arquivar: só o professor dono e só vínculo ativo. Nada é apagado; o
-- aluno fica sem vínculo ativo (tela "Você ainda não tem um professor").
-- Toque repetido (já arquivado por ele) não muda nada.
create or replace function public.archive_student(p_student_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_st public.students%rowtype;
begin
  if private.my_role() is distinct from 'professor' then raise exception 'forbidden'; end if;
  select * into v_st from public.students
   where id = p_student_id and teacher_id = auth.uid()
     and (status <> 'archived' or archive_reason = 'archived_by_teacher')
   for update;
  if not found then raise exception 'student_not_found'; end if;
  if v_st.status = 'archived' then return; end if;
  if v_st.status <> 'active' then raise exception 'student_not_active'; end if;
  update public.students
     set status = 'archived', archived_at = now(), archive_reason = 'archived_by_teacher'
   where id = v_st.id;
end $$;

-- Reativar: só o professor dono e só o que ele arquivou. Treino e
-- marcações voltam como estavam. Um vínculo ativo por conta (regra 98).
create or replace function public.unarchive_student(p_student_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_st public.students%rowtype;
begin
  if private.my_role() is distinct from 'professor' then raise exception 'forbidden'; end if;
  select * into v_st from public.students
   where id = p_student_id and teacher_id = auth.uid()
     and status = 'archived' and archive_reason = 'archived_by_teacher'
   for update;
  if not found then raise exception 'student_not_found'; end if;
  -- A conta deixou de ser de aluno (virou professor, regra 93) ou está bloqueada.
  if not exists (select 1 from public.profiles p
                  where p.id = v_st.user_id and p.role = 'aluno' and p.status = 'active') then
    raise exception 'student_unavailable';
  end if;
  -- Já ativo com este mesmo professor (recadastrado e aceitou outro convite).
  if exists (select 1 from public.students s where s.user_id = v_st.user_id and s.status = 'active'
                and s.teacher_id = auth.uid()) then
    raise exception 'student_already_listed';
  end if;
  if exists (select 1 from public.students s where s.user_id = v_st.user_id and s.status = 'active') then
    raise exception 'student_has_other_teacher';
  end if;
  begin
    update public.students
       set status = 'active', archived_at = null, archive_reason = null
     where id = v_st.id;
  exception when unique_violation then
    raise exception 'student_has_other_teacher';
  end;
end $$;

-- Excluir: só o professor dono e só vínculo 'invited' (sem convite,
-- pendente, expirado ou recusado). Apagar o vínculo leva junto, por
-- cascata, treinos (ativo e agendado), fichas, exercícios, convites e
-- avisos de treino novo. Não há conta vinculada nesse estado.
create or replace function public.delete_student(p_student_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_st public.students%rowtype;
begin
  if private.my_role() is distinct from 'professor' then raise exception 'forbidden'; end if;
  -- Trava os convites antes do aluno, na mesma ordem do aceite (convite e depois
  -- aluno), para excluir e aceitar ao mesmo tempo não travarem um ao outro.
  perform 1 from public.invites i
   where i.student_id = p_student_id and i.inviter_id = auth.uid() for update;
  select * into v_st from public.students
   where id = p_student_id and teacher_id = auth.uid()
     and (status <> 'archived' or archive_reason = 'archived_by_teacher')
   for update;
  if not found then raise exception 'student_not_found'; end if;
  -- Aceitou o convite enquanto o professor confirmava: o app sugere arquivar.
  if v_st.status <> 'invited' then raise exception 'student_already_active'; end if;
  delete from public.students where id = v_st.id;
end $$;

revoke all on function public.archive_student(uuid) from public, anon;
revoke all on function public.unarchive_student(uuid) from public, anon;
revoke all on function public.delete_student(uuid) from public, anon;
grant execute on function public.archive_student(uuid) to authenticated;
grant execute on function public.unarchive_student(uuid) to authenticated;
grant execute on function public.delete_student(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 4. teacher_student_list (de 20261111175653): 'arquivado' e archived_at
-- ---------------------------------------------------------------------
create or replace view public.teacher_student_list
with (security_invoker = true) as
select
  s.id                  as student_id,
  s.teacher_id,
  s.user_id,
  s.name,
  s.email,
  s.phone,
  s.status              as link_status,
  case
    when s.status = 'archived' then 'arquivado'                       -- regra 189
    when s.status = 'invited' then
      case when inv.id is null then 'sem_convite'                    -- regra 164
           when inv.state = 'expired'  then 'convite_expirado'
           when inv.state = 'declined' then 'convite_recusado'
           else 'convite_pendente' end
    when cw.id is null then 'sem_treino'
    when cw.end_date >= t.today and cw.end_date - t.today <= 7 then 'quase_no_fim'
    else 'ativo'
  end                   as list_status,
  inv.id                as invite_id,
  inv.state             as invite_state,
  inv.expires_at        as invite_expires_at,
  inv.declined_at       as invite_declined_at,
  cw.id                 as current_workout_id,
  cw.name               as current_workout_name,
  cw.start_date         as current_start_date,
  cw.end_date           as current_end_date,
  coalesce(cw.end_date < t.today, false) as current_concluded,
  sw.id                 as scheduled_workout_id,
  sw.start_date         as scheduled_start_date,
  coalesce(req.state in ('open', 'acted'), false) as has_open_request,
  coalesce(req.state = 'open', false)             as request_cancelable,
  req.created_at        as request_created_at,
  lastc.last_done_on,
  lastc.last_done_letter,
  s.archived_at
from public.students s
cross join lateral (select private.student_today(s.id) as today) t
left join lateral (
  select i.id, private.invite_state(i.status, i.expires_at) as state, i.expires_at, i.declined_at
    from public.invites i where i.student_id = s.id
   order by i.created_at desc limit 1
) inv on true
left join lateral (
  select w.* from public.workouts w
   where w.student_id = s.id and w.start_date <= t.today
   order by w.start_date desc limit 1
) cw on true
left join lateral (
  select w.* from public.workouts w
   where w.student_id = s.id and w.start_date > t.today
   order by w.start_date limit 1
) sw on true
left join lateral (
  select r.created_at, private.request_state(r.student_id, r.created_at, r.status) as state
    from public.training_requests r
   where r.student_id = s.id and r.status = 'open'
) req on true
left join lateral (
  select c.done_on as last_done_on, d.letter as last_done_letter
    from public.completions c
    join public.workout_days d on d.id = c.day_id
   where c.student_id = s.id
   order by c.done_on desc, c.marked_at desc limit 1
) lastc on true;

revoke all on public.teacher_student_list from anon, authenticated;
grant select on public.teacher_student_list to authenticated;

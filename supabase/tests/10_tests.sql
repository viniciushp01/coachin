-- =====================================================================
-- Testes de ponta a ponta das migrations (rodam com supabase/tests/run.sh)
-- Cada bloco DO é uma transação própria; "set local role" simula o
-- usuário logado (a RLS só vale para quem NÃO é dono da tabela).
-- Qualquer falha aborta o script com "FAIL: ...".
-- =====================================================================
create schema t;
grant usage on schema t to anon, authenticated;
create table t.kv (k text primary key, v text);
grant all on t.kv to anon, authenticated;

create function t.uid(p text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000000' ||
    case p when 'admin' then 'a1' when 't1' then 'b1' when 't2' then 'b2'
           when 's1' then 'c1' when 's2' then 'c2' when 's3' then 'c3' when 's4' then 'c4'
           when 's5' then 'c5' when 's6' then 'c6' end)::uuid
$$;
create function t.su() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end $$;
create function t.login(p text) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims',
    json_build_object('sub', t.uid(p), 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create function t.anon() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  execute 'set local role anon';
end $$;
create function t.put(k text, v text) returns void language sql as $$
  insert into t.kv values (k, v) on conflict (k) do update set v = excluded.v
$$;
create function t.get(p text) returns text language sql stable as $$
  select v from t.kv where k = p
$$;
create function t.ok(p boolean, p_msg text) returns void language plpgsql as $$
begin
  if p is not true then raise exception 'FAIL: %', p_msg; end if;
  raise notice 'ok  - %', p_msg;
end $$;
create function t.err(p_sql text, p_expected text) returns void language plpgsql as $$
declare v text;
begin
  begin
    execute p_sql;
  exception when others then
    get stacked diagnostics v = message_text;
    if position(p_expected in v) > 0 then
      raise notice 'ok  - erro esperado [%]', p_expected;
      return;
    end if;
    raise exception 'FAIL: esperava erro [%] mas veio [%] em: %', p_expected, v, p_sql;
  end;
  raise exception 'FAIL: esperava erro [%] e nada aconteceu em: %', p_expected, p_sql;
end $$;
create function t.today(p_tz text default 'America/Sao_Paulo') returns date language sql stable as $$
  select (now() at time zone p_tz)::date
$$;
create function t.exid(p text) returns uuid language sql stable as $$
  select id from public.exercises where name = p
$$;
create function t.item(p_name text, p_sets int, p_reps text, p_rest int default 60) returns jsonb
language sql stable as $$
  select jsonb_build_object('exercise_id', t.exid(p_name), 'sets', p_sets, 'reps', p_reps, 'rest_seconds', p_rest)
$$;
create function t.day(p_id uuid, p_name text, p_items jsonb[]) returns jsonb language sql stable as $$
  select jsonb_build_object('id', p_id, 'name', p_name, 'exercises', to_jsonb(p_items))
$$;
create function t.dayid(p_workout uuid, p_letter text) returns uuid language sql stable as $$
  select id from public.workout_days where workout_id = p_workout and letter = p_letter
$$;

-- ---------------------------------------------------------------------
-- 1. Contas e papéis
-- ---------------------------------------------------------------------
do $$ begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
    (t.uid('admin'), 'Admin@X.com', now(), '{}'),
    (t.uid('t1'), 't1@x.com', now(), '{}'),
    (t.uid('t2'), 't2@x.com', now(), '{}'),
    (t.uid('s1'), 's1@x.com', now(), '{"full_name":"Ana"}'),
    (t.uid('s2'), 's2@x.com', now(), '{}'),
    (t.uid('s3'), 's3@x.com', now(), '{}'),
    (t.uid('s4'), 's4@x.com', now(), '{}');
  perform t.ok((select count(*) from public.profiles) = 7, 'gatilho cria um perfil por conta');
  perform t.ok((select count(*) from public.profiles where role = 'aluno') = 7, 'toda conta nasce como aluno');
  perform t.ok((select email from public.profiles where id = t.uid('admin')) = 'admin@x.com', 'e-mail do perfil normalizado em minúsculas');
  perform t.ok((select full_name from public.profiles where id = t.uid('s1')) = 'Ana', 'nome vem do cadastro da conta');
  update public.profiles set role = 'admin', full_name = 'Dono' where id = t.uid('admin');
  perform t.ok((select count(*) from public.exercises where owner_id is null) = 249, 'biblioteca pré-definida carregada (' || (select count(*) from public.exercises where owner_id is null) || ' exercícios)');
end $$;

-- ---------------------------------------------------------------------
-- 2. Escrita direta bloqueada; papel não se promove sozinho
-- ---------------------------------------------------------------------
do $$ begin
  perform t.login('s1');
  perform t.err($q$ update public.profiles set role = 'admin' where id = auth.uid() $q$, 'permission denied');
  perform t.err($q$ update public.profiles set status = 'active' where id = auth.uid() $q$, 'permission denied');
  perform t.err($q$ insert into public.students (teacher_id, name) values (auth.uid(), 'x') $q$, 'permission denied');
  perform t.err($q$ insert into public.completions (student_id, workout_id, day_id, done_on, marked_at, client_action_id) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), current_date, now(), gen_random_uuid()) $q$, 'permission denied');
  perform t.err($q$ select public.handle_new_user() $q$, 'permission denied');
  perform t.err($q$ select public.create_teacher_invite('x', 'x@x.com') $q$, 'forbidden');
  perform t.err($q$ select public.set_teacher_status(auth.uid(), 'blocked') $q$, 'forbidden');
  perform t.anon();
  perform t.err($q$ select * from public.profiles $q$, 'permission denied');
  perform t.err($q$ select public.create_student_with_invite('x') $q$, 'permission denied');
end $$;

-- ---------------------------------------------------------------------
-- 3. Convite de professor (administrador)
-- ---------------------------------------------------------------------
do $$
declare r jsonb;
begin
  perform t.login('admin');
  r := public.create_teacher_invite('Prof Um', 'T1@x.com');
  perform t.put('inv_t1_old', r ->> 'token');
  r := public.create_teacher_invite('Prof Um', 't1@x.com');            -- novo convite invalida o anterior
  perform t.put('inv_t1', r ->> 'token');
  perform t.ok(t.get('inv_t1') ~ '^[23456789abcdefghjkmnpqrstuvwxyz]{16}$',
    'token de convite: 16 caracteres do alfabeto sem ambiguos');
  perform t.ok((select count(*) from generate_series(1, 500) g
    where private.new_token() !~ '^[23456789abcdefghjkmnpqrstuvwxyz]{16}$') = 0,
    'token de convite: 500 tokens, todos com 16 caracteres validos');
  perform t.put('inv_t2_id', (public.create_teacher_invite('Prof Dois', 't2@x.com')) ->> 'invite_id');
  r := public.reissue_invite((t.get('inv_t2_id'))::uuid);
  perform t.put('inv_t2', r ->> 'token'); perform t.put('inv_t2_id', r ->> 'invite_id');
  perform t.err($q$ select public.create_teacher_invite('x', 'admin@x.com') $q$, 'email_is_admin');
  perform t.err($q$ select public.create_teacher_invite('', 'a@b.com') $q$, 'name_required');
  perform t.err($q$ select public.create_teacher_invite('x', 'sem-arroba') $q$, 'email_invalid');

  perform t.anon();
  r := public.get_invite_preview(t.get('inv_t1'));
  perform t.ok(r ->> 'state' = 'valid' and r ->> 'kind' = 'teacher' and (r ->> 'account_exists')::boolean, 'preview anônimo: convite de professor válido e conta existe');
  perform t.ok(public.get_invite_preview(t.get('inv_t1_old')) ->> 'state' = 'replaced', 'preview: link antigo = replaced');
  perform t.ok(public.get_invite_preview('lixo') ->> 'state' = 'invalid', 'preview: token inexistente = invalid');
  perform t.ok(public.get_invite_preview(t.get('inv_t2')) ->> 'inviter_name' = 'Dono', 'preview mostra quem convidou');

  perform t.login('t1');
  perform t.err(format($q$ select public.accept_teacher_invite(%L) $q$, t.get('inv_t1_old')), 'invite_replaced');
  perform t.login('s1');
  perform t.err(format($q$ select public.accept_teacher_invite(%L) $q$, t.get('inv_t1')), 'email_mismatch');
  perform t.login('t1');
  perform public.accept_teacher_invite(t.get('inv_t1'));
  perform t.ok((select role from public.profiles where id = auth.uid()) = 'professor', 'conta vira professor');
  perform t.ok((select full_name from public.profiles where id = auth.uid()) = 'Prof Um', 'nome do convite preenche o perfil vazio');
  perform t.err(format($q$ select public.accept_teacher_invite(%L) $q$, t.get('inv_t1')), 'already_teacher');

  -- convite vencido
  perform t.su();
  update public.invites set expires_at = now() - interval '1 minute' where token_hash = private.hash_token(t.get('inv_t2'));
  perform t.login('t2');
  perform t.err(format($q$ select public.accept_teacher_invite(%L) $q$, t.get('inv_t2')), 'invite_expired');
  perform t.login('admin');
  perform t.ok((select count(*) from public.invites where kind = 'teacher' and status = 'pending') = 1, 'só um convite de professor pendente (vencido)');
  r := public.reissue_invite((t.get('inv_t2_id'))::uuid);
  perform t.put('inv_t2', r ->> 'token');
  perform t.login('t2');
  perform public.accept_teacher_invite(t.get('inv_t2'));
  perform t.ok((select role from public.profiles where id = auth.uid()) = 'professor', 'convite reemitido funciona');

  perform t.login('admin');
  perform t.err($q$ select public.create_teacher_invite('x', 't1@x.com') $q$, 'already_teacher');
  perform t.ok((select count(*) from public.profiles) = 3, 'admin enxerga só a si e os 2 professores (não vê alunos)');
end $$;

-- ---------------------------------------------------------------------
-- 4. Cadastro de aluno, convite e vínculo
-- ---------------------------------------------------------------------
do $$
declare r jsonb;
begin
  perform t.login('t1');
  r := public.create_student_with_invite('Ana', 'S1@x.com', '+5531999990001');
  perform t.put('st_s1', r ->> 'student_id');
  perform t.put('inv_s1', r ->> 'token'); perform t.put('inv_s1_id', r ->> 'invite_id');
  perform t.err($q$ select public.create_student_with_invite('Ana 2', 's1@x.com') $q$, 'student_email_taken');
  perform t.err($q$ select public.create_student_with_invite('X', null, '31999') $q$, 'phone_invalid');
  perform t.err($q$ select public.create_student_with_invite('  ') $q$, 'name_required');
  perform t.err($q$ select public.create_student_with_invite('X', 'inválido') $q$, 'email_invalid');
  perform t.ok((select list_status from public.teacher_student_list where student_id = (t.get('st_s1'))::uuid) = 'convite_pendente', 'lista: convite pendente');

  perform t.login('t2');
  r := public.create_student_with_invite('Bia', 's2@x.com');
  perform t.put('st_s2', r ->> 'student_id'); perform t.put('inv_s2_t2', r ->> 'token');
  perform t.ok((select count(*) from public.teacher_student_list) = 1, 'professor 2 só vê o aluno dele na lista');
  perform t.ok((select count(*) from public.students where id = (t.get('st_s1'))::uuid) = 0, 'professor 2 não enxerga aluno do professor 1');
  perform t.err(format($q$ select public.reissue_invite(%L) $q$, t.get('inv_s1_id')), 'forbidden');   -- convite de outro professor
  perform t.err($q$ select public.reissue_invite(gen_random_uuid()) $q$, 'invite_not_found');
  perform t.login('s2');
  perform t.err($q$ select public.create_student_with_invite('x') $q$, 'forbidden');

  perform t.anon();
  r := public.get_invite_preview(t.get('inv_s1'));
  perform t.ok(r ->> 'state' = 'valid' and r ->> 'inviter_name' = 'Prof Um' and r ->> 'invitee_name' = 'Ana', 'preview do convite de aluno');

  -- aceitar
  perform t.login('s1');
  perform t.err(format($q$ select public.accept_student_invite(%L) $q$, 'lixo'), 'invite_invalid');
  r := public.accept_student_invite(t.get('inv_s1'));
  perform t.ok((r ->> 'needs_first_access')::boolean and not (r ->> 'switched')::boolean, 'aluno vinculado; primeiro acesso pendente');
  perform t.err(format($q$ select public.accept_student_invite(%L) $q$, t.get('inv_s1')), 'invite_used');
  perform t.ok((select status from public.students where id = (t.get('st_s1'))::uuid) = 'active', 'vínculo ativo');

  -- professor logado não aceita convite de aluno
  perform t.login('t2');
  perform t.err(format($q$ select public.accept_student_invite(%L) $q$, t.get('inv_s1')), 'role_not_allowed');
end $$;

-- ---------------------------------------------------------------------
-- 5. Primeiro acesso e perfil do aluno
-- ---------------------------------------------------------------------
do $$ begin
  perform t.login('s1');
  perform t.err($q$ select public.save_student_profile('Ana', date '2000-01-01', '+5531999990001', 1.65, 60) $q$, 'notice_not_accepted');
  perform public.accept_data_notice();
  perform t.err($q$ select public.save_student_profile('', date '2000-01-01', '+5531999990001', 1.65, 60) $q$, 'name_required');
  perform t.err($q$ select public.save_student_profile('Ana', current_date + 1, '+5531999990001', 1.65, 60) $q$, 'birth_date_invalid');
  perform t.err($q$ select public.save_student_profile('Ana', date '2000-01-01', 'abc', 1.65, 60) $q$, 'phone_invalid');
  perform t.err($q$ select public.save_student_profile('Ana', date '2000-01-01', '+5531999990001', 3.00, 60) $q$, 'height_invalid');
  perform t.err($q$ select public.save_student_profile('Ana', date '2000-01-01', '+5531999990001', 1.65, 10) $q$, 'weight_invalid');
  perform t.ok((select completed_at is null from public.student_profiles where user_id = auth.uid()), 'perfil incompleto enquanto não concluir (retomar passo 2)');
  perform public.save_student_profile('Ana Souza', date '2000-01-01', '+5531999990001', 1.65, 60, 'Joelho direito');
  perform t.ok((select completed_at is not null from public.student_profiles where user_id = auth.uid()), 'perfil concluído');
  perform t.ok((select count(*) from public.student_profile_changes where user_id = auth.uid()) = 5, 'cada campo gravado no histórico de edições');
  perform public.save_student_profile('Ana Souza', date '2000-01-01', '+5531999990001', 1.65, 58.5, 'Joelho direito');
  perform t.ok((select old_value || '>' || new_value from public.student_profile_changes where user_id = auth.uid() and field = 'weight_kg' order by id desc limit 1) = '60.00>58.50', 'edição de peso guarda valor antigo e novo');
  perform t.ok((select name from public.students where id = (t.get('st_s1'))::uuid) = 'Ana Souza', 'nome do perfil sincroniza com o vínculo');

  perform t.login('t1');
  perform t.ok((select weight_kg from public.student_profiles where user_id = t.uid('s1')) = 58.5, 'professor lê o perfil do aluno vinculado');
  perform t.ok((select count(*) from public.student_profile_changes) = 0, 'professor não lê o histórico de edições');
  perform t.err($q$ update public.student_profiles set weight_kg = 1 $q$, 'permission denied');
  perform t.login('t2');
  perform t.ok((select count(*) from public.student_profiles) = 0, 'outro professor não lê o perfil');
  perform t.login('admin');
  perform t.ok((select count(*) from public.student_profiles) = 0 and (select count(*) from public.students) = 0, 'administrador não enxerga dados de alunos');
  perform t.ok((select active_students from public.admin_teacher_student_counts() where teacher_id = t.uid('t1')) = 1, 'administrador vê só a contagem de alunos');
  perform t.login('s1');
  perform t.ok((select count(*) from public.admin_teacher_student_counts()) = 0, 'aluno não vê contagens');
end $$;

-- ---------------------------------------------------------------------
-- 6. Biblioteca de exercícios
-- ---------------------------------------------------------------------
do $$
declare v_ex public.exercises;
begin
  perform t.login('t1');
  perform t.ok((select count(*) from public.search_exercises('supino')) >= 8, 'busca "supino" encontra vários');
  perform t.ok(exists (select 1 from public.search_exercises('SUPÍNO reto barra') where name = 'Supino reto com barra'), 'busca ignora acento, caixa e ordem aproximada');
  perform t.ok(exists (select 1 from public.similar_exercises('Supino reto barra') where name = 'Supino reto com barra'), 'aviso de exercício parecido');
  perform t.err($q$ select public.create_exercise('supino RETO com barra') $q$, 'exercise_exists');
  v_ex := public.create_exercise('Rosca do Vini', 'Bíceps');
  perform t.err($q$ select public.create_exercise('rosca do vini') $q$, 'exercise_exists');
  perform t.ok((select count(*) from public.search_exercises('vini')) = 1, 'professor vê o exercício que criou');
  perform t.login('t2');
  perform t.ok((select count(*) from public.search_exercises('vini')) = 0, 'outro professor não vê exercício privado');
  perform t.ok((select count(*) from public.exercises where owner_id is not null) = 0, 'RLS: exercícios privados invisíveis');
  perform public.create_exercise('Rosca do Vini');                       -- mesmo nome, outro professor, permitido
  perform t.login('t1');
  perform public.set_exercise_hidden(t.exid('Rosca 21'), true);
  perform t.ok(not exists (select 1 from public.search_exercises('rosca 21') where name = 'Rosca 21'), 'ocultar tira da busca');
  perform t.ok((select count(*) from public.search_exercises('', true)) = 1 and exists (select 1 from public.search_exercises('', true) where name = 'Rosca 21'), 'lista de ocultos');
  perform t.login('t2');
  perform t.ok(exists (select 1 from public.search_exercises('rosca 21') where name = 'Rosca 21'), 'ocultar vale só para quem ocultou');
  perform t.login('t1');
  perform public.set_exercise_hidden(t.exid('Rosca 21'), false);
  perform t.ok(exists (select 1 from public.search_exercises('rosca 21') where name = 'Rosca 21'), 'desfazer ocultar');
  perform t.su();
  perform t.err($q$ delete from public.exercises where owner_id is null $q$, 'exercises_are_permanent');
end $$;

-- ---------------------------------------------------------------------
-- 6b. Catálogo de exercícios (migration 0007)
-- ---------------------------------------------------------------------
do $$
declare v_ex public.exercises;
begin
  perform t.su();
  perform t.ok((select count(*) from public.exercises where owner_id is null) = 249, '249 exercícios pré-definidos');
  perform t.ok((select count(*) from public.muscle_groups) = 15 and (select count(*) from public.equipment) = 55, '15 grupos musculares e 55 equipamentos');
  perform t.ok((select count(distinct muscle_group) from public.exercises where owner_id is null) = 15, 'os 15 grupos têm exercício');
  perform t.ok((select count(*) from public.exercises where owner_id is null and (slug is null or catalog_version is null)) = 0, 'todo pré-definido tem slug e versão do catálogo');
  perform t.ok((select count(*) from public.exercises where owner_id is not null and (slug is not null or catalog_version is not null)) = 0, 'exercício de professor não tem slug nem versão');
  perform t.ok((select count(*) from public.exercise_equipment where position = 1) = 249, 'cada exercício tem um equipamento principal');
  perform t.err($q$ update public.exercises set slug = 'x' where owner_id is not null $q$, 'exercises_catalog_fields_check');
  perform t.err($q$ update public.exercises set slug = 'supino-reto-com-barra' where slug = 'crucifixo-na-maquina' $q$, 'exercises_slug_key');
  perform t.err($q$ update public.exercises set muscle_group = 'Inventado' where slug = 'prancha-frontal' $q$, 'exercises_muscle_group_fkey');

  -- Escolha A: os 149 da 0004 foram renomeados no lugar (mesmo id). Eles nasceram no
  -- mesmo INSERT, então todos têm o created_at do Supino reto com barra.
  perform t.ok((select count(*) from public.exercises where owner_id is null
                 and created_at = (select created_at from public.exercises where slug = 'supino-reto-com-barra')) = 149,
               'os 149 exercícios da 0004 seguem com o mesmo id');
  perform t.ok(not exists (select 1 from public.exercises where name = 'Voador (peck deck)'), 'nome antigo deixa de existir');
  perform t.ok(exists (select 1 from public.exercises
                        where name = 'Crucifixo na máquina' and slug = 'crucifixo-na-maquina'
                          and created_at = (select created_at from public.exercises where slug = 'supino-reto-com-barra')),
               'Voador (peck deck) virou Crucifixo na máquina com o mesmo id');
  perform t.ok((select muscle_group from public.exercises where slug = 'levantamento-terra-convencional') = 'Posterior de coxa', 'levantamento terra mudou de grupo');

  -- Carga e medida
  perform t.ok((select count(*) from public.exercises where owner_id is null and load_mode = 'none') = 38, '38 exercícios sem carga');
  perform t.ok((select count(*) from public.exercises where owner_id is null and measure = 'time') = 5, '5 exercícios medidos em tempo');
  perform t.ok(exists (select 1 from public.exercises where slug = 'prancha-frontal' and load_mode = 'none' and measure = 'time'), 'prancha frontal: sem carga, em tempo');

  -- Leitura: pré-definidos são de todos (como em exercises); a escrita é só por migration
  perform t.login('s1');
  perform t.ok((select count(*) from public.equipment) = 55 and (select count(*) from public.muscle_groups) = 15, 'aluno lê grupos e equipamentos');
  perform t.ok((select count(*) from public.exercise_equipment) > 249, 'aluno lê os equipamentos dos pré-definidos');
  perform t.anon();
  perform t.err($q$ select * from public.equipment $q$, 'permission denied');

  -- Professor: lê tudo, não escreve
  perform t.login('t1');
  perform t.ok((select count(*) from public.exercise_equipment) > 249, 'professor lê os equipamentos do catálogo');
  perform t.err($q$ insert into public.muscle_groups (name, sort_order) values ('Novo', 99) $q$, 'permission denied');
  perform t.err($q$ update public.equipment set name = 'x' $q$, 'permission denied');
  perform t.err($q$ insert into public.exercise_equipment (exercise_id, equipment_slug, position) select id, 'halteres', 9 from public.exercises limit 1 $q$, 'permission denied');
  perform t.err($q$ update public.exercises set name = 'x' where owner_id is null $q$, 'permission denied');

  -- Busca e aviso de parecido olham os apelidos
  perform t.ok(exists (select 1 from public.search_exercises('PULLEY') where name = 'Puxada alta aberta'), 'busca "PULLEY" encontra Puxada alta aberta pelo apelido');
  perform t.ok(exists (select 1 from public.search_exercises('voador') where name = 'Crucifixo na máquina'), 'busca "voador" encontra Crucifixo na máquina');
  perform t.ok(exists (select 1 from public.search_exercises('bench press') where name = 'Supino reto com barra'), 'busca por apelido em inglês');
  perform t.ok(exists (select 1 from public.similar_exercises('Pulley') where name = 'Puxada alta aberta'), 'aviso de parecido por apelido igual');
  perform t.ok(exists (select 1 from public.similar_exercises('Supino reto barra') where name = 'Supino reto com barra'), 'aviso de parecido por nome');

  -- create_exercise: carga, medida e grupo
  v_ex := public.create_exercise('Prancha do Coach', 'Abdômen', 'none', 'time');
  perform t.ok(v_ex.load_mode = 'none' and v_ex.measure = 'time' and v_ex.slug is null and v_ex.owner_id = t.uid('t1'), 'exercício criado com carga "não" e medida em tempo');
  v_ex := public.create_exercise('Rosca Coach', 'Bíceps');
  perform t.ok(v_ex.load_mode = 'required' and v_ex.measure = 'reps', 'padrão: pede carga, em repetições');
  perform t.err($q$ select public.create_exercise('Teste A', 'Inventado') $q$, 'muscle_group_invalid');
  perform t.err($q$ select public.create_exercise('Teste B', null, 'talvez') $q$, 'load_mode_invalid');
  perform t.err($q$ select public.create_exercise('Teste C', null, 'none', 'minutos') $q$, 'measure_invalid');
  perform t.err($q$ select public.create_exercise('Pulldown com braços estendidos') $q$, 'exercise_exists');
  perform t.su();
end $$;

-- ---------------------------------------------------------------------
-- 7. Montagem do treino
-- ---------------------------------------------------------------------
do $$
declare
  v_s uuid := (t.get('st_s1'))::uuid;
  v_w uuid; v_w2 uuid; v_dayA uuid; v_dayB uuid; v_end date;
  v_base jsonb;
begin
  perform t.login('t1');
  v_base := jsonb_build_object('name', 'Hipertrofia', 'start_date', t.today(), 'weeks', 8,
    'suggested_frequency', '5x por semana',
    'days', jsonb_build_array(
      t.day(null, 'Peito e tríceps', array[t.item('Supino reto com barra', 4, '10', 90), t.item('Tríceps na polia com corda', 3, '12')]),
      t.day(null, 'Costas e bíceps',  array[t.item('Puxada alta aberta', 4, '10'), t.item('Rosca direta com barra reta', 3, '12')])));

  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, v_s, (v_base || '{"name":""}')::text), 'workout_name_required');
  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, v_s, (v_base || '{"weeks":0}')::text), 'weeks_invalid');
  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, v_s, (v_base || '{"days":[]}')::text), 'workout_needs_day');
  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, v_s, (v_base || jsonb_build_object('days', jsonb_build_array(jsonb_build_object('name','Vazia','exercises','[]'::jsonb))))::text), 'day_needs_exercise');
  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, v_s, (v_base || jsonb_build_object('start_date', t.today() - 1))::text), 'start_in_past');
  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, v_s, (v_base || jsonb_build_object('days', jsonb_build_array(t.day(null,'X',array[jsonb_build_object('exercise_id', gen_random_uuid(),'sets',3,'reps','10')]))))::text), 'exercise_not_found');
  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, v_s, (v_base || jsonb_build_object('days', jsonb_build_array(t.day(null,'X',array[t.item('Supino reto com barra', 0, '10')]))))::text), 'sets_invalid');

  v_w := public.save_workout(v_s, null, v_base);
  perform t.put('w1', v_w::text);
  select end_date into v_end from public.workouts where id = v_w;
  perform t.ok(v_end = t.today() + 55, 'fim = início + 7 x semanas - 1');
  perform t.ok((select string_agg(letter, '' order by position) from public.workout_days where workout_id = v_w) = 'AB', 'fichas A e B');
  perform t.ok((select list_status from public.teacher_student_list where student_id = v_s) = 'ativo', 'lista: aluno ativo');

  -- agendado: no máximo um por aluno
  v_w2 := public.save_workout(v_s, null, v_base || jsonb_build_object('name','Próximo','start_date', t.today() + 14, 'weeks', 4));
  perform t.ok((select list_status from public.teacher_student_list where student_id = v_s) = 'ativo' and (select scheduled_workout_id from public.teacher_student_list where student_id = v_s) = v_w2, 'lista mostra o agendado');
  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, v_s, (v_base || jsonb_build_object('start_date', t.today() + 30))::text), 'scheduled_exists');
  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, v_s, v_base::text), 'start_date_taken');
  perform public.save_workout(v_s, v_w2, v_base || jsonb_build_object('name','Próximo (alterado)','start_date', t.today() + 10, 'weeks', 4));
  perform t.ok((select start_date from public.workouts where id = v_w2) = t.today() + 10, 'alterar treino agendado');

  -- o aluno não vê o agendado; o professor vê os dois
  perform t.login('s1');
  perform t.ok((select count(*) from public.workouts) = 1, 'aluno não enxerga treino agendado');
  perform t.ok((select count(*) from public.workout_days) = 2 and (select count(*) from public.workout_exercises) = 4, 'aluno enxerga fichas e exercícios do ativo');
  perform t.login('t1');
  perform t.ok((select count(*) from public.workouts) = 2, 'professor enxerga ativo e agendado');
  perform t.login('t2');
  perform t.ok((select count(*) from public.workouts) = 0, 'outro professor não enxerga treinos');
  perform t.err(format($q$ select public.cancel_scheduled_workout(%L) $q$, v_w2), 'workout_not_found');
  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, v_s, v_base::text), 'student_not_found');

  -- cancelar agendamento
  perform t.login('t1');
  perform t.err(format($q$ select public.cancel_scheduled_workout(%L) $q$, v_w), 'workout_not_scheduled');
  perform public.cancel_scheduled_workout(v_w2);
  perform t.ok((select count(*) from public.workouts) = 1, 'agendamento cancelado; o atual segue ativo');

  -- editar o ativo: remove B, ganha Pernas (letra C, nunca a B de novo)
  v_dayA := t.dayid(v_w, 'A'); v_dayB := t.dayid(v_w, 'B');
  perform t.err(format($q$ select public.save_workout(%L, %L, %L::jsonb) $q$, v_s, v_w, (v_base || '{"weeks":9}')::text), 'active_workout_dates_locked');
  perform t.err(format($q$ select public.save_workout(%L, %L, %L::jsonb) $q$, v_s, v_w, (v_base || jsonb_build_object('days', jsonb_build_array(t.day(gen_random_uuid(),'X',array[t.item('Supino reto com barra',3,'10')]))))::text), 'day_not_found');
  perform public.save_workout(v_s, v_w, jsonb_build_object('name','Hipertrofia','start_date', t.today(), 'weeks', 8,
    'days', jsonb_build_array(
      t.day(v_dayA, 'Peito e tríceps (v2)', array[t.item('Supino reto com barra', 5, '8', 120)]),
      t.day(null, 'Pernas', array[t.item('Agachamento livre com barra', 4, '8'), t.item('Rosca do Vini', 3, '12')]))));
  perform t.ok((select string_agg(letter || case when removed_at is null then '' else '(removida)' end, ',' order by letter) from public.workout_days where workout_id = v_w) = 'A,B(removida),C', 'letras fixas: B removida, nova ficha vira C');
  perform t.ok((select name from public.workout_days where id = v_dayA) = 'Peito e tríceps (v2)', 'ficha A renomeada');
  perform t.ok((select count(*) from public.workout_exercises where day_id = v_dayA) = 1, 'exercícios da ficha A substituídos');
  perform t.ok((select letters_used from public.workouts where id = v_w) = 3, 'contador de letras só avança');
  perform t.put('dayA', v_dayA::text); perform t.put('dayB', v_dayB::text); perform t.put('dayC', t.dayid(v_w, 'C')::text);
end $$;

-- ---------------------------------------------------------------------
-- 8. Marcações, treino concluído, treino encerrado e cargas
-- ---------------------------------------------------------------------
do $$
declare
  v_w uuid := (t.get('w1'))::uuid; v_s uuid := (t.get('st_s1'))::uuid;
  dA uuid := (t.get('dayA'))::uuid; dB uuid := (t.get('dayB'))::uuid;
  a1 uuid := gen_random_uuid(); a2 uuid := gen_random_uuid(); a3 uuid := gen_random_uuid();
  v_removed timestamptz;
begin
  -- emula 10 dias passados desde o início
  perform t.su();
  update public.workouts set start_date = start_date - 10 where id = v_w;
  select removed_at into v_removed from public.workout_days where id = dB;
  perform t.ok((select last_done_on is null and last_done_letter is null from public.teacher_student_list where student_id = v_s), 'lista: sem marcação, sem data nem ficha do último treino');

  perform t.login('s1');
  perform public.mark_done(dA, t.today() - 5, a1);
  perform public.mark_done(dA, t.today() - 5, a1);                       -- reenvio da fila: não duplica
  perform public.mark_done(dA, t.today() - 5, a2);                       -- mesma ficha no mesmo dia: não duplica
  perform t.ok((select count(*) from public.completions) = 1, 'marcar é idempotente');
  perform public.mark_done(dA, t.today(), a3);
  perform t.ok((select count(*) from public.completions) = 2, 'marcar em outro dia cria nova marcação');
  perform t.err(format($q$ select public.mark_done(%L, current_date + 3, gen_random_uuid()) $q$, dA), 'date_out_of_range');
  perform t.err(format($q$ select public.mark_done(%L, %L, gen_random_uuid()) $q$, dA, t.today() - 11), 'date_out_of_range');
  perform t.err(format($q$ select public.mark_done(%L, %L, gen_random_uuid()) $q$, dB, t.today()), 'day_removed');
  perform public.mark_done(dB, t.today() - 2, gen_random_uuid(), v_removed - interval '1 hour');   -- ação feita offline ANTES da remoção
  perform t.ok((select count(*) from public.completions) = 3, 'marcação offline de ficha removida depois vale (regra 116)');
  perform t.err(format($q$ select public.mark_done(%L, %L, gen_random_uuid()) $q$, gen_random_uuid(), t.today()), 'day_not_found');
  perform public.undo_done(dA, t.today());
  perform public.undo_done(dA, t.today());                                 -- idempotente
  perform t.ok((select count(*) from public.completions) = 2, 'desfazer marcação (e repetir não dá erro)');

  perform t.login('s2');
  perform t.err(format($q$ select public.mark_done(%L, current_date, gen_random_uuid()) $q$, dA), 'no_teacher_link');
  perform t.ok(public.my_request_status() = 'none', 'estado do pedido (aluno): sem vínculo não é erro');
  perform t.login('t1');
  perform t.ok((select count(*) from public.completions) = 2, 'professor lê as marcações do aluno');
  perform t.err($q$ delete from public.completions $q$, 'permission denied');
  perform t.login('t2');
  perform t.ok((select count(*) from public.completions) = 0, 'outro professor não lê marcações');

  -- regra 147 (1): ficha do último treino na lista (migration 0010)
  perform t.login('t1');
  perform t.ok((select last_done_on = t.today() - 2 and last_done_letter = 'B' from public.teacher_student_list where student_id = v_s), 'lista: ficha do último treino');
  perform t.login('s1');
  perform public.mark_done((t.get('dayC'))::uuid, t.today() - 2, gen_random_uuid(), v_removed - interval '2 hours');
  perform t.login('t1');
  perform t.ok((select last_done_letter from public.teacher_student_list where student_id = v_s) = 'B', 'lista: duas fichas no mesmo dia, vale a marcada por último (B)');
  perform t.login('s1');
  perform public.undo_done((t.get('dayC'))::uuid, t.today() - 2);
  perform public.mark_done((t.get('dayC'))::uuid, t.today() - 2, gen_random_uuid(), v_removed - interval '30 minutes');
  perform t.login('t1');
  perform t.ok((select last_done_letter from public.teacher_student_list where student_id = v_s) = 'C', 'lista: duas fichas no mesmo dia, vale a marcada por último (C)');
  perform t.login('s1');
  perform public.undo_done((t.get('dayC'))::uuid, t.today() - 2);
  perform t.login('t1');

  -- Cargas (última edição por HORA DA AÇÃO, não do envio)
  perform t.login('s1');
  perform public.set_load(t.exid('Supino reto com barra'), 50, gen_random_uuid(), now() - interval '2 hours');
  perform public.set_load(t.exid('Supino reto com barra'), 60, gen_random_uuid(), now() - interval '1 hour');
  a1 := gen_random_uuid();
  perform public.set_load(t.exid('Supino reto com barra'), 40, a1, now() - interval '3 hours');  -- chegou atrasada
  perform public.set_load(t.exid('Supino reto com barra'), 40, a1, now() - interval '3 hours');  -- reenvio
  perform t.ok((select kg from public.student_exercise_loads where exercise_id = t.exid('Supino reto com barra')) = 60, 'carga atual = edição mais recente pela hora da ação');
  perform t.ok((select count(*) from public.load_history where exercise_id = t.exid('Supino reto com barra')) = 3, 'histórico guarda as 3 edições, sem duplicar o reenvio');
  perform t.ok((select exercise_name from public.load_history limit 1) = 'Supino reto com barra', 'histórico guarda o nome do exercício');
  perform t.err(format($q$ select public.set_load(%L, 10, gen_random_uuid()) $q$, t.exid('Agachamento hack')), 'exercise_not_in_workout');
  perform t.err(format($q$ select public.set_load(%L, 0, gen_random_uuid()) $q$, t.exid('Supino reto com barra')), 'load_invalid');
  perform public.set_load(t.exid('Rosca do Vini'), 12, gen_random_uuid());
  perform t.ok((select count(*) from public.student_exercise_loads) = 2, 'cargas de 2 exercícios');
  perform t.login('t1');
  perform t.ok((select count(*) from public.student_exercise_loads) = 2, 'professor lê as cargas do aluno');
  perform t.login('t2');
  perform t.ok((select count(*) from public.student_exercise_loads) = 0, 'outro professor não lê cargas');

  -- Treino concluído segue ativo e aceita marcação (regra 43)
  perform t.su();
  update public.workouts set start_date = t.today() - 70 where id = v_w;       -- fim há 15 dias
  perform t.login('s1');
  perform public.mark_done(dA, t.today(), gen_random_uuid());
  perform t.ok((select count(*) from public.completions where done_on = t.today()) = 1, 'aluno marca treino depois da data de fim (concluído segue ativo)');
  perform t.login('t1');
  perform t.ok((select list_status from public.teacher_student_list where student_id = v_s) = 'ativo' and (select current_concluded from public.teacher_student_list where student_id = v_s), 'lista: concluído continua "ativo" (regra 56)');
  perform t.su();
  update public.workouts set start_date = t.today() - 52 where id = v_w;       -- fim em 3 dias
  perform t.login('t1');
  perform t.ok((select list_status from public.teacher_student_list where student_id = v_s) = 'quase_no_fim', 'lista: quase no fim');
  perform t.su();
  update public.workouts set start_date = t.today() - 10 where id = v_w;
end $$;

-- ---------------------------------------------------------------------
-- 9. Solicitação de novo treino, treino encerrado e aviso de treino novo
-- (cada etapa é uma transação própria: pedido e treino têm horários distintos)
-- ---------------------------------------------------------------------
do $$
declare v_s uuid := (t.get('st_s1'))::uuid;
begin
  perform t.login('s1');
  perform t.ok(public.my_request_status() = 'none', 'estado do pedido (aluno): sem pedido');
  perform public.request_new_workout();
  perform t.ok(public.my_request_status() = 'open', 'estado do pedido (aluno): aberto');
  perform t.err($q$ select public.request_new_workout() $q$, 'request_already_open');
  perform t.login('t1');
  perform t.ok((select has_open_request and request_cancelable from public.teacher_student_list where student_id = v_s), 'lista: pediu treino');
  perform t.err($q$ select public.my_request_status() $q$, 'forbidden');
  perform t.login('s1');
  perform public.cancel_training_request();
  perform t.ok(public.my_request_status() = 'none', 'estado do pedido (aluno): cancelado volta a sem pedido');
  perform t.err($q$ select public.cancel_training_request() $q$, 'no_open_request');
  perform t.login('t1');
  perform t.ok(not (select has_open_request from public.teacher_student_list where student_id = v_s), 'pedido cancelado some da lista do professor');
  perform t.ok((select count(*) from public.training_requests where student_id = v_s and status = 'canceled' and canceled_at is not null) = 1, 'professor lê o pedido cancelado e quando foi cancelado (regra 103)');
  perform t.login('t2');
  perform t.ok((select count(*) from public.training_requests) = 0, 'outro professor não lê pedidos');
  perform t.anon();
  perform t.err($q$ select public.my_request_status() $q$, 'permission denied');
  perform t.login('s1');
  perform public.request_new_workout();
end $$;

do $$
declare v_s uuid := (t.get('st_s1'))::uuid; v_w3 uuid;
begin
  perform t.login('t1');                                                   -- professor agenda (depois do pedido)
  v_w3 := public.save_workout(v_s, null, jsonb_build_object('name','Treino novo','start_date', t.today() + 20, 'weeks', 6,
    'days', jsonb_build_array(t.day(null,'Pernas', array[t.item('Agachamento hack', 4, '10')]))));
  perform t.put('w3', v_w3::text);
  perform t.ok((select has_open_request and not request_cancelable from public.teacher_student_list where student_id = v_s), 'lista: pedido segue aberto, mas não cancelável (professor já agiu)');
  perform t.login('s1');
  perform t.ok(public.my_request_status() = 'acted', 'estado do pedido (aluno): professor já agiu');
  perform t.ok((select count(*) from public.workouts where id = v_w3) = 0, 'estado do pedido não expõe o treino agendado ao aluno');
  perform t.err($q$ select public.cancel_training_request() $q$, 'professor_already_acted');
  perform t.login('t1');
  perform public.cancel_scheduled_workout(v_w3);                          -- cancelou o agendamento: volta a "aberto"
  perform t.login('s1');
  perform t.ok(public.my_request_status() = 'open', 'estado do pedido (aluno): volta a aberto');
  perform public.cancel_training_request();
  perform t.ok(true, 'pedido volta a ser cancelável se o professor cancela o agendamento');
  perform public.request_new_workout();
end $$;

do $$
declare v_s uuid := (t.get('st_s1'))::uuid; v_w4 uuid;
begin
  perform t.login('t1');
  v_w4 := public.save_workout(v_s, null, jsonb_build_object('name','Treino novo','start_date', t.today() + 20, 'weeks', 6,
    'days', jsonb_build_array(t.day(null,'Pernas', array[t.item('Agachamento hack', 4, '10')]))));
  perform t.put('w4', v_w4::text);
  perform t.su();
  update public.workouts set start_date = t.today() - 1 where id = v_w4;   -- "chegou o dia de início"
end $$;

do $$
declare
  v_w uuid := (t.get('w1'))::uuid; v_s uuid := (t.get('st_s1'))::uuid; v_w4 uuid := (t.get('w4'))::uuid;
  dA uuid := (t.get('dayA'))::uuid;
begin
  perform t.login('t1');
  perform t.ok(not (select has_open_request from public.teacher_student_list where student_id = v_s), 'pedido atendido quando o treino novo entra em vigor');
  perform t.ok((select current_workout_id from public.teacher_student_list where student_id = v_s) = v_w4, 'treino novo virou o ativo');
  perform t.err(format($q$ select public.save_workout(%L, %L, %L::jsonb) $q$, v_s, v_w, jsonb_build_object('name','x','start_date', t.today()-10, 'weeks', 8, 'days', jsonb_build_array(t.day(dA,'x',array[t.item('Supino reto com barra',3,'10')])))::text), 'workout_not_editable');

  perform t.login('s1');
  perform t.err(format($q$ select public.mark_done(%L, %L, gen_random_uuid()) $q$, dA, t.today() - 4), 'workout_not_current');
  perform t.err(format($q$ select public.undo_done(%L, %L) $q$, dA, t.today() - 5), 'workout_not_current');
  perform t.ok((select count(*) from public.completions) = 3, 'treino encerrado: marcações antigas só consulta');
  perform t.ok(public.my_request_status() = 'none', 'estado do pedido (aluno): atendido quando o treino novo entra em vigor');
  perform public.request_new_workout();                                    -- fecha o antigo e abre outro
  perform t.ok((select count(*) from public.training_requests where status = 'open') = 1, 'só um pedido aberto por vez');

  -- aviso "Seu treino novo chegou"
  perform t.ok(public.pending_new_workout_notice() ->> 'workout_name' = 'Treino novo', 'aviso de treino novo aparece');
  perform public.acknowledge_new_workout(v_w4);
  perform t.ok(public.pending_new_workout_notice() is null, 'aviso aparece uma vez por treino');
end $$;

-- ---------------------------------------------------------------------
-- 10. Trocar de professor (arquivar) e bloqueio de professor
-- ---------------------------------------------------------------------
do $$
declare
  r jsonb; v_s uuid := (t.get('st_s1'))::uuid; v_w5 uuid;
begin
  perform t.login('t2');
  r := public.create_student_with_invite('Ana (prof 2)', 's1@x.com');
  perform t.put('st_s1_t2', r ->> 'student_id'); perform t.put('inv_s1_t2', r ->> 'token');
  r := public.create_student_with_invite('Caio', 's3@x.com');
  perform t.put('st_s3', r ->> 'student_id'); perform t.put('inv_s3', r ->> 'token');

  perform t.login('s1');
  perform t.err(format($q$ select public.accept_student_invite(%L) $q$, t.get('inv_s1_t2')), 'switch_requires_confirmation');
  r := public.accept_student_invite(t.get('inv_s1_t2'), true);
  perform t.ok((r ->> 'switched')::boolean and not (r ->> 'needs_first_access')::boolean, 'troca de professor; perfil não é refeito');
  perform t.ok((select status from public.students where id = v_s) = 'archived' and (select archive_reason from public.students where id = v_s) = 'teacher_switch', 'vínculo antigo ARQUIVADO (não apagado)');
  perform t.ok((select count(*) from public.students) = 2, 'aluno enxerga o vínculo atual e o arquivado');

  -- professor antigo perde o acesso
  perform t.login('t1');
  perform t.ok((select count(*) from public.students) = 0, 'professor antigo não vê mais o aluno');
  perform t.ok((select count(*) from public.teacher_student_list) = 0, 'nem na lista');
  perform t.ok((select count(*) from public.profiles where id = t.uid('s1')) = 0, 'nem o perfil');
  perform t.ok((select count(*) from public.student_profiles) = 0, 'nem os dados de saúde');
  perform t.ok((select count(*) from public.workouts) = 0 and (select count(*) from public.completions) = 0 and (select count(*) from public.student_exercise_loads) = 0, 'nem treinos, marcações ou cargas');
  perform t.err(format($q$ select public.save_workout(%L, null, '{}'::jsonb) $q$, v_s), 'student_not_found');

  -- aluno mantém o histórico, inclusive exercício criado pelo professor antigo
  perform t.login('s1');
  perform t.ok((select count(*) from public.workouts) = 2, 'aluno continua vendo os treinos do professor antigo');
  perform t.ok((select count(*) from public.completions) = 3, 'aluno continua vendo as próprias marcações');
  perform t.ok((select count(*) from public.exercises where name = 'Rosca do Vini') = 1, 'aluno lê o exercício privado do professor antigo');
  perform t.ok((select count(*) from public.student_exercise_loads) = 2 and (select count(*) from public.load_history) = 4, 'aluno mantém cargas e histórico');
  perform t.ok((select count(*) from public.profiles where role = 'professor') = 2, 'aluno enxerga o nome dos dois professores');
  perform t.err(format($q$ select public.mark_done(%L, current_date, gen_random_uuid()) $q$, (t.get('dayA'))::uuid), 'day_not_found');

  -- professor novo: não vê o exercício privado do antigo e nem a carga dele
  perform t.login('t2');
  perform t.ok((select count(*) from public.search_exercises('vini') where owner_id = t.uid('t1')) = 0, 'professor novo não vê exercício privado do antigo');
  perform t.ok((select count(*) from public.student_exercise_loads where user_id = t.uid('s1')) = 1, 'professor novo vê só cargas de exercícios que ele enxerga');
  perform t.ok((select count(*) from public.workouts) = 0, 'professor novo não vê treinos do antigo');
  v_w5 := public.save_workout((t.get('st_s1_t2'))::uuid, null, jsonb_build_object('name','Novo prof','start_date', t.today(), 'weeks', 4,
      'days', jsonb_build_array(t.day(null,'Única', array[t.item('Supino reto com barra', 3, '10'), t.item('Leg press 45°', 3, '12')]))));
  perform t.put('w5', v_w5::text);
  perform t.login('s1');
  perform t.ok(public.pending_new_workout_notice() ->> 'workout_name' = 'Novo prof', 'aluno recebe aviso do treino do novo professor');

  -- Bloqueio de professor
  perform t.su();
  insert into auth.sessions (user_id) values (t.uid('t2')), (t.uid('t2'));
  perform t.login('admin');
  perform public.set_teacher_status(t.uid('t2'), 'blocked');
  perform t.su();
  perform t.ok((select count(*) from auth.sessions where user_id = t.uid('t2')) = 0, 'bloquear encerra todas as sessões');
  perform t.login('t2');
  perform t.err($q$ select public.create_student_with_invite('x') $q$, 'forbidden');
  perform t.err(format($q$ select public.save_workout(%L, null, '{}'::jsonb) $q$, (t.get('st_s1_t2'))::uuid), 'forbidden');
  perform t.ok((select count(*) from public.students) = 0, 'professor bloqueado não lê alunos');
  perform t.ok((select status from public.profiles where id = auth.uid()) = 'blocked', 'professor bloqueado ainda lê o próprio perfil (tela de bloqueio)');
  perform t.login('s1');                                                   -- regra 96: aluno segue vendo o treino ativo
  perform t.ok((select count(*) from public.workouts where id = (t.get('w5'))::uuid) = 1, 'aluno de professor bloqueado segue vendo o treino');
  perform public.mark_done(t.dayid((t.get('w5'))::uuid, 'A'), t.today(), gen_random_uuid());
  perform t.ok(true, 'e segue marcando treino');
  perform t.login('s3');
  perform t.err(format($q$ select public.accept_student_invite(%L) $q$, t.get('inv_s3')), 'teacher_unavailable');
  r := public.get_invite_preview(t.get('inv_s3'));                         -- regra 133: tela própria já ao abrir
  perform t.ok(r ->> 'state' = 'teacher_unavailable', 'preview: convite de professor bloqueado = teacher_unavailable');
  perform t.ok(r ->> 'inviter_name' is not null, 'preview de professor bloqueado traz o nome do professor');
  perform t.login('admin');
  perform t.err(format($q$ select public.set_teacher_status(%L, 'blocked') $q$, t.uid('s1')), 'teacher_not_found');
  perform public.set_teacher_status(t.uid('t2'), 'active');
  perform t.ok(public.get_invite_preview(t.get('inv_s3')) ->> 'state' = 'valid', 'desbloqueado no prazo, o convite volta a valer');
  perform t.login('t2');
  perform t.ok((select count(*) from public.students) >= 2, 'desbloquear devolve o acesso como estava');
  -- Regra 134: segundo convite do professor atual. Desfeito no fim (bloco com exceção) para não
  -- mudar as contagens dos testes seguintes.
  begin
    r := public.create_student_with_invite('Segundo convite');
    perform t.login('s1');
    perform t.ok((public.get_invite_preview(r ->> 'token') ->> 'already_linked')::boolean, 'preview: aluno já vinculado ao mesmo professor = already_linked');
    perform t.err(format($q$ select public.accept_student_invite(%L) $q$, r ->> 'token'), 'already_linked');
    perform t.login('s3');
    perform t.ok(not (public.get_invite_preview(r ->> 'token') ->> 'already_linked')::boolean, 'preview: aluno sem vínculo com o professor = not already_linked');
    perform t.anon();
    perform t.ok(not (public.get_invite_preview(r ->> 'token') ->> 'already_linked')::boolean, 'preview sem login = not already_linked');
    raise exception 'desfaz_segundo_convite';
  exception when others then
    if sqlerrm <> 'desfaz_segundo_convite' then raise; end if;
  end;
end $$;

-- ---------------------------------------------------------------------
-- 11. Convite recusado, reenvio e exclusão da própria conta
-- ---------------------------------------------------------------------
do $$
declare r jsonb; v_s3 uuid := (t.get('st_s3'))::uuid; v_w uuid;
begin
  perform t.login('s3');
  perform public.decline_invite(t.get('inv_s3'));
  perform t.err(format($q$ select public.accept_student_invite(%L) $q$, t.get('inv_s3')), 'invite_declined');
  perform t.ok(public.get_invite_preview(t.get('inv_s3')) ->> 'state' = 'declined', 'preview: convite recusado');
  perform t.login('admin');                                                -- regra 137: recusado vem antes do bloqueio
  perform public.set_teacher_status(t.uid('t2'), 'blocked');
  perform t.ok(public.get_invite_preview(t.get('inv_s3')) ->> 'state' = 'declined', 'preview: recusado de professor bloqueado = declined');
  perform public.set_teacher_status(t.uid('t2'), 'active');
  perform t.login('t2');
  perform t.ok((select list_status from public.teacher_student_list where student_id = v_s3) = 'convite_recusado', 'lista: convite recusado');
  r := public.reissue_invite((select id from public.invites where student_id = v_s3 order by created_at desc limit 1));
  perform t.ok((select list_status from public.teacher_student_list where student_id = v_s3) = 'convite_pendente', 'enviar novo convite volta a pendente');
  perform t.su();
  update public.invites set expires_at = now() - interval '1 second' where student_id = v_s3 and status = 'pending';
  perform t.login('t2');
  perform t.ok((select list_status from public.teacher_student_list where student_id = v_s3) = 'convite_expirado', 'lista: convite expirado');
  r := public.reissue_invite((select id from public.invites where student_id = v_s3 order by created_at desc limit 1), 'caio.novo@x.com');
  perform t.ok((select email from public.students where id = v_s3) = 'caio.novo@x.com', 'corrigir e-mail atualiza o cadastro');

  perform t.login('s3');
  perform public.accept_student_invite(r ->> 'token');
  perform public.accept_data_notice();
  perform public.save_student_profile('Caio', date '1999-05-05', '+5511988887777', 1.80, 80);
  perform t.login('t2');
  v_w := public.save_workout(v_s3, null, jsonb_build_object('name','Caio A','start_date', t.today(), 'weeks', 4,
      'days', jsonb_build_array(t.day(null,'A', array[t.item('Supino reto com barra', 3, '10')]))));
  perform t.login('s3');
  perform public.mark_done(t.dayid(v_w, 'A'), t.today(), gen_random_uuid());
  perform public.set_load(t.exid('Supino reto com barra'), 30, gen_random_uuid());
  perform public.request_new_workout();
  perform t.login('t1');
  perform t.err($q$ select public.delete_my_account() $q$, 'forbidden');

  perform t.su();
  perform t.put('exercises_before', (select count(*) from public.exercises)::text);
  perform t.login('s3');
  perform public.delete_my_account();
  perform t.su();
  perform t.ok(not exists (select 1 from auth.users where id = t.uid('s3')), 'conta apagada');
  perform t.ok(not exists (select 1 from public.profiles where id = t.uid('s3')) and not exists (select 1 from public.students where user_id = t.uid('s3') or id = v_s3), 'perfil e vínculo apagados');
  perform t.ok(not exists (select 1 from public.workouts where id = v_w) and not exists (select 1 from public.completions where student_id = v_s3)
               and not exists (select 1 from public.student_exercise_loads where user_id = t.uid('s3')) and not exists (select 1 from public.load_history where user_id = t.uid('s3'))
               and not exists (select 1 from public.training_requests where student_id = v_s3) and not exists (select 1 from public.student_profiles where user_id = t.uid('s3')), 'treinos, marcações, cargas, pedidos e perfil apagados em cascata');
  perform t.ok((select count(*) from public.exercises)::text = t.get('exercises_before'), 'exercícios do professor permanecem');
  perform t.login('t2');
  perform t.ok((select count(*) from public.teacher_student_list where student_id = v_s3) = 0, 'aluno some da lista do professor');
end $$;

-- ---------------------------------------------------------------------
-- 12. Aluno vira professor (regra 93) e aluno bloqueado (regra 119)
-- ---------------------------------------------------------------------
do $$
declare r jsonb; v_st uuid;
begin
  perform t.login('t1');
  r := public.create_student_with_invite('Bia', 's2@x.com');
  v_st := (r ->> 'student_id')::uuid;
  perform t.login('s2');
  perform public.accept_student_invite(r ->> 'token');
  perform t.ok((select count(*) from public.students where status = 'active') = 1, 'Bia vinculada ao professor 1');
  perform t.login('admin');
  r := public.create_teacher_invite('Bia Prof', 's2@x.com');
  perform t.login('s2');
  perform public.accept_teacher_invite(r ->> 'token');
  perform t.ok((select role from public.profiles where id = auth.uid()) = 'professor', 'conta de aluno virou professor');
  perform t.su();
  perform t.ok((select status || '/' || archive_reason from public.students where id = v_st) = 'archived/became_teacher', 'vínculo de aluno arquivado ao virar professor (dados guardados, sem acesso)');
  perform t.login('t1');
  perform t.ok((select count(*) from public.teacher_student_list where student_id = v_st) = 0, 'sai da lista do professor atual');
  perform t.login('s2');
  perform public.create_student_with_invite('Aluno da Bia');
  perform t.err(format($q$ select public.accept_student_invite('x') $q$), 'role_not_allowed');

  -- aluno bloqueado (a ação de bloquear aluno é do futuro; a barreira já existe)
  perform t.su();
  update public.profiles set status = 'blocked' where id = t.uid('s4');
  perform t.login('s4');
  perform t.ok((select status from public.profiles where id = auth.uid()) = 'blocked', 'aluno bloqueado lê o próprio perfil');
  perform t.err($q$ select public.accept_data_notice() $q$, 'forbidden');
  perform t.err($q$ select public.delete_my_account() $q$, 'forbidden');
end $$;

-- ---------------------------------------------------------------------
-- 13. Fuso horário e nome
-- ---------------------------------------------------------------------
do $$ begin
  perform t.login('s1');
  perform t.err($q$ update public.profiles set timezone = 'Marte/Olimpo' where id = auth.uid() $q$, 'timezone_invalid');
  update public.profiles set timezone = 'Pacific/Kiritimati' where id = auth.uid();
  perform t.ok(private.user_today(auth.uid()) = t.today('Pacific/Kiritimati'), '"hoje" segue o fuso do aluno');
  perform t.ok(private.student_today((t.get('st_s1_t2'))::uuid) = t.today('Pacific/Kiritimati'), '"hoje" do vínculo usa o fuso do aluno');
  update public.profiles set timezone = 'America/Sao_Paulo' where id = auth.uid();
  perform t.err($q$ update public.profiles set full_name = ' ' where id = auth.uid() $q$, 'name_required');
  update public.profiles set full_name = 'Ana S.' where id = auth.uid();
  perform t.login('t2');
  perform t.ok((select name from public.students where id = (t.get('st_s1_t2'))::uuid) = 'Ana S.', 'professor vê o nome atualizado');
end $$;

-- ---------------------------------------------------------------------
-- 14. Sem sessão
-- ---------------------------------------------------------------------
do $$ begin
  perform t.su();
  execute 'set local role authenticated';                                  -- logado sem "sub"
  perform t.err($q$ select public.request_new_workout() $q$, 'forbidden');
  perform t.err($q$ select public.accept_student_invite('x') $q$, 'not_authenticated');
  perform t.ok((select count(*) from public.profiles) = 0, 'sem sessão não lê nada');
end $$;

-- ---------------------------------------------------------------------
-- 15. Treino antes do aceite do convite (regra 122)
-- ---------------------------------------------------------------------
do $$
declare
  r jsonb; v_d uuid; v_e uuid; v_f uuid; v_wa uuid; v_ws uuid; v_we uuid; v_wf uuid; v_base jsonb;
begin
  perform t.su();
  perform t.ok(not exists (select 1 from auth.users where lower(email) = 's5@x.com'), 'aluno do convite ainda não tem conta');
  perform t.login('t1');
  r := public.create_student_with_invite('Duda', 's5@x.com');
  v_d := (r ->> 'student_id')::uuid;
  perform t.put('st_s5', v_d::text); perform t.put('inv_s5_id', r ->> 'invite_id');
  perform t.ok((select user_id is null and status = 'invited' from public.students where id = v_d), 'vínculo sem conta, com convite pendente');
  v_base := jsonb_build_object('name', 'Base', 'start_date', t.today(), 'weeks', 8,
    'days', jsonb_build_array(
      t.day(null, 'Peito', array[t.item('Supino reto com barra', 4, '10')]),
      t.day(null, 'Costas', array[t.item('Puxada alta aberta', 4, '10')])));

  -- criar (início hoje) e agendar para convite pendente; regras de data valem
  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, v_d, (v_base || jsonb_build_object('start_date', t.today() - 1))::text), 'start_in_past');
  v_wa := public.save_workout(v_d, null, v_base);
  perform t.put('w_s5_a', v_wa::text);
  perform t.ok((select list_status = 'convite_pendente' and current_workout_id = v_wa from public.teacher_student_list where student_id = v_d), 'regra 122: treino para convite pendente; lista segue "convite pendente"');
  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, v_d, v_base::text), 'start_date_taken');
  v_ws := public.save_workout(v_d, null, v_base || jsonb_build_object('name', 'Agendado', 'start_date', t.today() + 14, 'weeks', 4));
  perform t.put('w_s5_s', v_ws::text);
  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, v_d, (v_base || jsonb_build_object('start_date', t.today() + 30))::text), 'scheduled_exists');
  perform t.ok((select list_status = 'convite_pendente' and scheduled_workout_id = v_ws from public.teacher_student_list where student_id = v_d), 'convite pendente com treino agendado: lista segue "convite pendente"');

  -- editar o ativo e o agendado
  perform t.err(format($q$ select public.save_workout(%L, %L, %L::jsonb) $q$, v_d, v_wa, (v_base || '{"weeks":9}')::text), 'active_workout_dates_locked');
  perform public.save_workout(v_d, v_wa, jsonb_build_object('name', 'Base (v2)', 'start_date', t.today(), 'weeks', 8,
    'days', jsonb_build_array(
      t.day(t.dayid(v_wa, 'A'), 'Peito (v2)', array[t.item('Supino reto com barra', 5, '8')]),
      t.day(null, 'Pernas', array[t.item('Agachamento livre com barra', 4, '8')]))));
  perform t.ok((select string_agg(letter || case when removed_at is null then '' else '(removida)' end, ',' order by letter) from public.workout_days where workout_id = v_wa) = 'A,B(removida),C'
               and (select name from public.workouts where id = v_wa) = 'Base (v2)', 'editar treino ativo de convite pendente');
  perform public.save_workout(v_d, v_ws, v_base || jsonb_build_object('name', 'Agendado (alterado)', 'start_date', t.today() + 10, 'weeks', 4));
  perform t.ok((select start_date = t.today() + 10 and name = 'Agendado (alterado)' from public.workouts where id = v_ws), 'editar treino agendado de convite pendente');

  -- leitura: o professor lê treino, fichas e exercícios; outro professor, não
  perform t.su();
  perform t.put('n_w', (select count(*) from public.workouts where student_id = v_d)::text);
  perform t.put('n_d', (select count(*) from public.workout_days d join public.workouts w on w.id = d.workout_id where w.student_id = v_d)::text);
  perform t.put('n_e', (select count(*) from public.workout_exercises e join public.workout_days d on d.id = e.day_id join public.workouts w on w.id = d.workout_id where w.student_id = v_d)::text);
  perform t.login('t1');
  perform t.ok((select count(*) from public.workouts where student_id = v_d)::text = t.get('n_w') and t.get('n_w') = '2', 'professor lê os treinos do convite pendente');
  perform t.ok((select count(*) from public.workout_days d join public.workouts w on w.id = d.workout_id where w.student_id = v_d)::text = t.get('n_d')
               and (select count(*) from public.workout_exercises e join public.workout_days d on d.id = e.day_id join public.workouts w on w.id = d.workout_id where w.student_id = v_d)::text = t.get('n_e'), 'professor lê fichas e exercícios do convite pendente');
  perform t.login('t2');
  perform t.ok((select count(*) from public.workouts where id in (v_wa, v_ws)) = 0
               and (select count(*) from public.workout_days where workout_id in (v_wa, v_ws)) = 0
               and (select count(*) from public.workout_exercises e where e.day_id in (select id from public.workout_days where workout_id in (v_wa, v_ws))) = 0, 'outro professor não lê treino de convite pendente');
  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, v_d, (v_base || jsonb_build_object('start_date', t.today() + 3))::text), 'student_not_found');
  perform t.err(format($q$ select public.save_workout(%L, %L, %L::jsonb) $q$, v_d, v_ws, v_base::text), 'student_not_found');

  -- convite expirado e convite recusado
  perform t.login('t1');
  r := public.create_student_with_invite('Eva');
  v_e := (r ->> 'student_id')::uuid; perform t.put('inv_e_id', r ->> 'invite_id');
  r := public.create_student_with_invite('Fábio', 's6@x.com');
  v_f := (r ->> 'student_id')::uuid; perform t.put('inv_f', r ->> 'token'); perform t.put('inv_f_id', r ->> 'invite_id');
  perform t.su();
  update public.invites set expires_at = now() - interval '1 second' where student_id = v_e and status = 'pending';
  insert into auth.users (id, email, email_confirmed_at) values (t.uid('s6'), 's6@x.com', now());
  perform t.login('s6');
  perform public.decline_invite(t.get('inv_f'));
  perform t.login('t1');
  v_we := public.save_workout(v_e, null, v_base || '{"name":"Eva A"}');
  perform t.ok((select list_status = 'convite_expirado' and current_workout_id = v_we from public.teacher_student_list where student_id = v_e), 'treino para convite expirado; lista segue "convite expirado"');
  v_wf := public.save_workout(v_f, null, v_base || jsonb_build_object('name', 'Fábio agendado', 'start_date', t.today() + 7));
  perform t.ok((select list_status = 'convite_recusado' and scheduled_workout_id = v_wf from public.teacher_student_list where student_id = v_f), 'treino agendado para convite recusado; lista segue "convite recusado"');
  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, v_f, (v_base || jsonb_build_object('start_date', t.today() + 8))::text), 'scheduled_exists');
  perform t.ok((select count(*) from public.workouts where id in (v_we, v_wf)) = 2, 'professor lê treinos de convite expirado e recusado');
  perform t.put('st_e', v_e::text); perform t.put('st_f', v_f::text);
  perform t.put('w_e', v_we::text); perform t.put('w_f', v_wf::text);
end $$;

-- reenviar / gerar novo convite mantém o treino (regra 58). Transação
-- própria: o convite novo precisa de created_at posterior ao anterior.
do $$
declare
  r jsonb; v_d uuid := (t.get('st_s5'))::uuid; v_e uuid := (t.get('st_e'))::uuid; v_f uuid := (t.get('st_f'))::uuid;
  v_wa uuid := (t.get('w_s5_a'))::uuid; v_ws uuid := (t.get('w_s5_s'))::uuid;
  v_we uuid := (t.get('w_e'))::uuid; v_wf uuid := (t.get('w_f'))::uuid;
begin
  perform t.login('t1');
  r := public.reissue_invite((t.get('inv_e_id'))::uuid);
  perform t.ok((select list_status = 'convite_pendente' and current_workout_id = v_we from public.teacher_student_list where student_id = v_e), 'gerar novo convite (expirado) mantém o treino');
  r := public.reissue_invite((t.get('inv_f_id'))::uuid);
  perform t.ok((select list_status = 'convite_pendente' and scheduled_workout_id = v_wf from public.teacher_student_list where student_id = v_f), 'gerar novo convite (recusado) mantém o treino agendado');
  r := public.reissue_invite((t.get('inv_s5_id'))::uuid);
  perform t.put('inv_s5', r ->> 'token');
  perform t.ok((select count(*) from public.workouts where student_id = v_d) = 2
               and (select current_workout_id = v_wa and scheduled_workout_id = v_ws from public.teacher_student_list where student_id = v_d), 'reenviar convite pendente mantém ativo e agendado');
end $$;

do $$
declare
  r jsonb; v_d uuid := (t.get('st_s5'))::uuid; v_wa uuid := (t.get('w_s5_a'))::uuid; v_ws uuid := (t.get('w_s5_s'))::uuid;
begin
  -- o aluno cria a conta e aceita: o treino ativo já está lá
  perform t.su();
  insert into auth.users (id, email, email_confirmed_at) values (t.uid('s5'), 's5@x.com', now());
  perform t.login('s5');
  perform t.ok((select count(*) from public.workouts) = 0, 'antes do aceite a conta nova não vê o treino');
  r := public.accept_student_invite(t.get('inv_s5'));
  perform t.ok((r ->> 'needs_first_access')::boolean and (r ->> 'student_id')::uuid = v_d, 'aceite vincula o mesmo cadastro (o treino continua nele)');
  perform t.ok(private.current_workout_id(v_d) = v_wa, 'treino feito antes do aceite é o atual');
  perform t.ok((select count(*) from public.workouts) = 1 and (select id from public.workouts) = v_wa, 'aluno vê o treino ativo; o agendado fica oculto');
  perform t.ok(not exists (select 1 from public.workout_days where workout_id = v_ws)
               and (select count(*) from public.workout_days where workout_id = v_wa) = 3, 'fichas do agendado ocultas; as do ativo visíveis');
  perform t.ok(public.pending_new_workout_notice() ->> 'workout_id' = v_wa::text, 'pop-up "Seu treino novo chegou" no primeiro acesso');
  perform public.acknowledge_new_workout(v_wa);
  perform t.login('t1');
  perform t.ok((select list_status = 'ativo' and current_workout_id = v_wa and scheduled_workout_id = v_ws from public.teacher_student_list where student_id = v_d), 'lista: depois do aceite, aluno ativo com treino e agendado');
end $$;

do $$
declare
  v_d uuid := (t.get('st_s5'))::uuid; v_wa uuid := (t.get('w_s5_a'))::uuid; v_ws uuid := (t.get('w_s5_s'))::uuid;
  r jsonb; v_bt uuid; v_ok jsonb;
begin
  -- chega a data do agendado: o aluno passa a vê-lo, com o pop-up
  perform t.su();
  update public.workouts set start_date = t.today() - 5 where id = v_wa;
  update public.workouts set start_date = t.today() where id = v_ws;
  perform t.login('s5');
  perform t.ok((select count(*) from public.workouts) = 2 and private.current_workout_id(v_d) = v_ws, 'agendado aparece ao aluno na data de início');
  perform t.ok(public.pending_new_workout_notice() ->> 'workout_id' = v_ws::text, 'pop-up do agendado que entrou em vigor');

  -- vínculo arquivado (troca de professor) segue bloqueado
  perform t.login('t2');
  r := public.create_student_with_invite('Duda (prof 2)', 's5@x.com');
  perform t.login('s5');
  perform public.accept_student_invite(r ->> 'token', true);
  v_ok := jsonb_build_object('name', 'X', 'start_date', t.today() + 3, 'weeks', 4,
    'days', jsonb_build_array(t.day(null, 'A', array[t.item('Supino reto com barra', 3, '10')])));
  perform t.login('t1');
  perform t.ok((select count(*) from public.workouts where student_id = v_d) = 0 and (select count(*) from public.teacher_student_list where student_id = v_d) = 0, 'arquivado (troca): professor antigo não lê treinos nem lista');
  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, v_d, v_ok::text), 'student_not_found');
  perform t.err(format($q$ select public.save_workout(%L, %L, %L::jsonb) $q$, v_d, v_ws, v_ok::text), 'student_not_found');

  -- vínculo arquivado (virou professor) segue bloqueado
  perform t.su();
  select id into v_bt from public.students where teacher_id = t.uid('t1') and archive_reason = 'became_teacher';
  perform t.login('t1');
  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, v_bt, v_ok::text), 'student_not_found');
  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, (t.get('st_s1'))::uuid, v_ok::text), 'student_not_found');
end $$;

-- e-mail do convite (regras 139 e 140): claim_invite_email confere quem chama, o estado e o
-- intervalo de 60 s antes da Edge Function enviar
do $$
declare
  r jsonb; v_st uuid; v_tok text; v_tok2 text; v_prof text;
begin
  perform t.login('t1');
  r := public.create_student_with_invite('Eva Email', 'eva@x.com');
  v_st := (r ->> 'student_id')::uuid; v_tok := r ->> 'token';
  r := public.claim_invite_email(v_tok);
  perform t.ok(r ->> 'kind' = 'student' and r ->> 'email' = 'eva@x.com' and r ->> 'inviter_name' = 'Prof Um', 'e-mail: quem convidou recebe o destinatário do convite');
  perform t.ok((select email_sent_at from public.invites where student_id = v_st and status = 'pending') is not null, 'e-mail: professor lê quando o convite foi enviado');
  perform t.err(format($q$ select public.claim_invite_email(%L) $q$, v_tok), 'too_many_emails');

  -- reenviar dentro dos 60 s é recusado antes de trocar o link (o enviado segue valendo)
  perform t.err(format($q$ select public.reissue_invite(%L) $q$, (select id from public.invites where student_id = v_st and status = 'pending')), 'too_many_emails');
  perform t.ok((select count(*) from public.invites where student_id = v_st and status = 'pending') = 1, 'e-mail: reenvio recusado não troca o link');
  perform t.su();
  update public.invites set email_sent_at = now() - interval '61 seconds' where student_id = v_st and email_sent_at is not null;
  perform t.login('t1');
  r := public.reissue_invite((select id from public.invites where student_id = v_st and status = 'pending'));
  v_tok2 := r ->> 'token';
  perform t.ok(public.claim_invite_email(v_tok2) ->> 'email' = 'eva@x.com', 'e-mail: passados 60 s, reenvia com o link novo');
  perform t.err(format($q$ select public.claim_invite_email(%L) $q$, v_tok2), 'too_many_emails');
  perform t.err(format($q$ select public.claim_invite_email(%L) $q$, v_tok), 'invite_replaced');
  -- corrigir o e-mail não espera o intervalo do endereço anterior
  r := public.reissue_invite((select id from public.invites where student_id = v_st and status = 'pending'), 'eva2@x.com');
  perform t.ok(public.claim_invite_email(r ->> 'token') ->> 'email' = 'eva2@x.com', 'e-mail: corrigido, envia ao novo endereço sem esperar');

  perform t.login('t2');
  perform t.err(format($q$ select public.claim_invite_email(%L) $q$, v_tok2), 'forbidden');

  perform t.login('t1');
  perform t.err($q$ select public.claim_invite_email('nao-existe') $q$, 'invite_not_found');
  perform t.err($q$ select public.claim_invite_email(null) $q$, 'invalid_arguments');
  r := public.create_student_with_invite('Sem Email');
  perform t.err(format($q$ select public.claim_invite_email(%L) $q$, r ->> 'token'), 'invite_no_email');
  r := public.create_student_with_invite('Vencida', 'vencida@x.com');
  perform t.su();
  update public.invites set expires_at = now() - interval '1 second' where student_id = (r ->> 'student_id')::uuid;
  perform t.login('t1');
  perform t.err(format($q$ select public.claim_invite_email(%L) $q$, r ->> 'token'), 'invite_expired');
  -- aluno que já não está como convidado não recebe
  r := public.create_student_with_invite('Já Ativa', 'jaativa@x.com');
  perform t.su();
  update public.students set status = 'active', user_id = t.uid('s6'), linked_at = now() where id = (r ->> 'student_id')::uuid;
  perform t.login('t1');
  perform t.err(format($q$ select public.claim_invite_email(%L) $q$, r ->> 'token'), 'student_already_linked');

  -- convite de professor: o administrador envia; professor não
  perform t.login('admin');
  r := public.create_teacher_invite('Nova Pessoa', 'novaprof@x.com');
  v_prof := r ->> 'token';
  r := public.claim_invite_email(v_prof);
  perform t.ok(r ->> 'kind' = 'teacher' and r ->> 'email' = 'novaprof@x.com', 'e-mail: administrador envia o convite de professor');
  perform t.err(format($q$ select public.claim_invite_email(%L) $q$, v_prof), 'too_many_emails');
  perform t.login('t1');
  perform t.err(format($q$ select public.claim_invite_email(%L) $q$, v_prof), 'forbidden');
  perform t.anon();
  perform t.err(format($q$ select public.claim_invite_email(%L) $q$, v_prof), 'permission denied');
end $$;

-- ---------------------------------------------------------------------
-- 12. Limites de save_workout (regras 149 (4) e 154 (2), migration 0012)
-- ---------------------------------------------------------------------
-- Treino de uma ficha e um exercício, com os campos de p_ex por cima do padrão.
create function t.um_exercicio(p_base jsonb, p_ex jsonb) returns jsonb language sql stable as $$
  select p_base || jsonb_build_object('days', jsonb_build_array(
    t.day(null, 'Ficha', array[t.item('Supino reto com barra', 3, '10') || p_ex])))
$$;
create function t.salvar_recusa(p_student uuid, p_workout uuid, p_data jsonb, p_code text) returns void
language sql as $$
  select t.err(format($q$ select public.save_workout(%L, %L, %L::jsonb) $q$, p_student, p_workout, p_data::text), p_code)
$$;
create function t.exercicio_salvo(p_workout uuid) returns public.workout_exercises language sql stable as $$
  select e.* from public.workout_exercises e
    join public.workout_days d on d.id = e.day_id
   where d.workout_id = p_workout and d.removed_at is null
   order by d.position, e.position limit 1
$$;

do $$
declare
  v_s uuid;
  v_w uuid; v_w2 uuid;
  v_base jsonb;
  v_ok jsonb;
  v_vinte text := repeat('x', 20);
  v_ex public.workout_exercises;
begin
  perform t.login('t1');
  v_s := (public.create_student_with_invite('Lia Limites', 'lia.limites@x.com') ->> 'student_id')::uuid;
  v_base := jsonb_build_object('name', 'Limites', 'start_date', t.today(), 'weeks', 8);
  v_ok := t.um_exercicio(v_base, '{}');

  -- semanas: de 1 a 104; número gigante não pode virar erro cru de inteiro
  perform t.salvar_recusa(v_s, null, v_ok || '{"weeks":12345678901234567890}', 'weeks_invalid');
  perform t.salvar_recusa(v_s, null, v_ok || '{"weeks":"12345678901234567890"}', 'weeks_invalid');
  perform t.salvar_recusa(v_s, null, v_ok || '{"weeks":0}', 'weeks_invalid');
  perform t.salvar_recusa(v_s, null, v_ok || '{"weeks":105}', 'weeks_invalid');
  perform t.salvar_recusa(v_s, null, v_ok || '{"weeks":-1}', 'weeks_invalid');
  perform t.salvar_recusa(v_s, null, v_ok || '{"weeks":8.5}', 'weeks_invalid');
  perform t.salvar_recusa(v_s, null, v_ok - 'weeks', 'weeks_invalid');

  -- séries: de 1 a 20
  perform t.salvar_recusa(v_s, null, t.um_exercicio(v_base, '{"sets":0}'), 'sets_invalid');
  perform t.salvar_recusa(v_s, null, t.um_exercicio(v_base, '{"sets":21}'), 'sets_invalid');
  perform t.salvar_recusa(v_s, null, t.um_exercicio(v_base, '{"sets":12345678901234567890}'), 'sets_invalid');
  perform t.salvar_recusa(v_s, null, t.um_exercicio(v_base, '{"sets":""}'), 'sets_invalid');

  -- repetições ou tempo: não vazio, até 20 caracteres depois do btrim
  perform t.salvar_recusa(v_s, null, t.um_exercicio(v_base, '{"reps":"   "}'), 'reps_invalid');
  perform t.salvar_recusa(v_s, null, t.um_exercicio(v_base, jsonb_build_object('reps', repeat('x', 21))), 'reps_invalid');

  -- descanso: de 0 a 600
  perform t.salvar_recusa(v_s, null, t.um_exercicio(v_base, '{"rest_seconds":601}'), 'rest_invalid');
  perform t.salvar_recusa(v_s, null, t.um_exercicio(v_base, '{"rest_seconds":12345678901234567890}'), 'rest_invalid');
  perform t.salvar_recusa(v_s, null, t.um_exercicio(v_base, '{"rest_seconds":-1}'), 'rest_invalid');
  perform t.salvar_recusa(v_s, null, t.um_exercicio(v_base, '{"rest_seconds":"abc"}'), 'rest_invalid');

  -- no limite passa (20 séries, 20 caracteres com espaços em volta, 600 s, 104 semanas)
  v_w := public.save_workout(v_s, null, t.um_exercicio(v_base || '{"weeks":104}',
    jsonb_build_object('sets', 20, 'reps', '  ' || v_vinte || '  ', 'rest_seconds', 600)));
  v_ex := t.exercicio_salvo(v_w);
  perform t.ok((select weeks from public.workouts where id = v_w) = 104, 'limites: 104 semanas passa');
  perform t.ok(v_ex.sets = 20, 'limites: 20 séries passa');
  perform t.ok(v_ex.reps = v_vinte, 'limites: 20 caracteres passa, sem os espaços em volta');
  perform t.ok(v_ex.rest_seconds = 600, 'limites: descanso 600 passa');

  -- no mínimo passa, e descanso vazio grava 0 (em branco, nulo, ausente ou só espaços)
  v_w2 := public.save_workout(v_s, null, t.um_exercicio(v_base || jsonb_build_object('weeks', 1, 'start_date', t.today() + 30),
    '{"sets":1,"reps":"1","rest_seconds":""}'));
  v_ex := t.exercicio_salvo(v_w2);
  perform t.ok((select weeks from public.workouts where id = v_w2) = 1 and v_ex.sets = 1, 'limites: 1 semana e 1 série passam');
  perform t.ok(v_ex.rest_seconds = 0, 'limites: descanso em branco grava 0');

  v_ok := t.um_exercicio(v_base || jsonb_build_object('start_date', t.today() + 30), '{"rest_seconds":null}');
  perform public.save_workout(v_s, v_w2, v_ok);
  perform t.ok((t.exercicio_salvo(v_w2)).rest_seconds = 0, 'limites: descanso nulo grava 0');

  v_ok := t.um_exercicio(v_base || jsonb_build_object('start_date', t.today() + 30), '{}');
  v_ok := jsonb_set(v_ok, '{days,0,exercises,0}', (v_ok #> '{days,0,exercises,0}') - 'rest_seconds');
  perform public.save_workout(v_s, v_w2, v_ok);
  perform t.ok((t.exercicio_salvo(v_w2)).rest_seconds = 0, 'limites: descanso ausente grava 0');

  perform public.save_workout(v_s, v_w2, t.um_exercicio(v_base || jsonb_build_object('start_date', t.today() + 30), '{"rest_seconds":"   "}'));
  perform t.ok((t.exercicio_salvo(v_w2)).rest_seconds = 0, 'limites: descanso só com espaços grava 0');

  -- o limite também vale ao editar (treino agendado e treino ativo)
  v_ok := t.um_exercicio(v_base || jsonb_build_object('start_date', t.today() + 30), '{}');
  perform t.salvar_recusa(v_s, v_w2, v_ok || '{"weeks":105}', 'weeks_invalid');
  perform t.salvar_recusa(v_s, v_w2, t.um_exercicio(v_base || jsonb_build_object('start_date', t.today() + 30), '{"sets":21}'), 'sets_invalid');
  perform t.salvar_recusa(v_s, v_w2, t.um_exercicio(v_base || jsonb_build_object('start_date', t.today() + 30), jsonb_build_object('reps', repeat('x', 21))), 'reps_invalid');
  perform t.salvar_recusa(v_s, v_w2, t.um_exercicio(v_base || jsonb_build_object('start_date', t.today() + 30), '{"rest_seconds":601}'), 'rest_invalid');
  perform t.salvar_recusa(v_s, v_w, t.um_exercicio(v_base || '{"weeks":104}', '{"sets":21}'), 'sets_invalid');
  perform t.su();
end $$;

-- ---------------------------------------------------------------------
-- Aviso de parecido: ordem e ocultos (regra 157 (6) e (7), migration 0013)
-- ---------------------------------------------------------------------
do $$
begin
  perform t.login('t1');
  -- "Pulleys" é muito mais parecido com o texto do que "Puxada alta aberta", que só tem o apelido.
  perform public.create_exercise('Pulleys');
  perform t.ok(
    (select 'pulley' = any (string_to_array(aliases_normalized, ' | '))
       from public.similar_exercises('Pulley') limit 1),
    'aviso: apelido igual vem antes de outro resultado mais parecido'
  );
  perform public.create_exercise('Pulley');
  perform t.ok(
    (select name from public.similar_exercises('  PÚLLEY ') limit 1) = 'Pulley',
    'aviso: nome igual (normalizado) vem antes do apelido igual'
  );

  perform public.set_exercise_hidden(t.exid('Rosca 21'), true);
  perform t.ok(
    not exists (select 1 from public.similar_exercises('Rosca 21') where name = 'Rosca 21'),
    'aviso: exercício oculto não aparece para quem ocultou'
  );
  perform t.err($q$ select public.create_exercise('rosca 21') $q$, 'exercise_exists');
  perform t.login('t2');
  perform t.ok(
    exists (select 1 from public.similar_exercises('Rosca 21') where name = 'Rosca 21'),
    'aviso: oculto continua aparecendo para outro professor'
  );
  perform t.login('t1');
  perform public.set_exercise_hidden(t.exid('Rosca 21'), false);
  perform t.ok(
    exists (select 1 from public.similar_exercises('Rosca 21') where name = 'Rosca 21'),
    'aviso: desfazer ocultar devolve o exercício'
  );
  perform t.su();
end $$;

-- ---------------------------------------------------------------------
-- Ajustar medida e modo de carga do exercício do professor (regras 123 e 148)
-- ---------------------------------------------------------------------
do $$
declare
  v_id uuid;
  v_do_t2 uuid;
  v_ex public.exercises;
begin
  perform t.login('t1');
  v_id := (public.create_exercise('Elevação do Ajuste')).id;

  -- Carga e histórico de um aluno, para conferir que o ajuste não encosta neles.
  perform t.su();
  insert into public.student_exercise_loads (user_id, exercise_id, kg, edited_at)
  values (t.uid('s1'), v_id, 42, now());
  insert into public.load_history (user_id, exercise_id, exercise_name, kg, edited_at, client_action_id)
  values (t.uid('s1'), v_id, 'Elevação do Ajuste', 42, now(), gen_random_uuid());

  perform t.login('t1');
  v_ex := public.set_exercise_settings(v_id, 'none', 'time');
  perform t.ok(v_ex.id = v_id and v_ex.load_mode = 'none' and v_ex.measure = 'time',
               'ajuste: dono muda modo de carga e medida, e recebe o exercício de volta');
  perform t.ok(v_ex.name = 'Elevação do Ajuste' and v_ex.owner_id = t.uid('t1'),
               'ajuste: nome e dono não mudam');
  perform t.ok((select load_mode = 'none' and measure = 'time' from public.exercises where id = v_id),
               'ajuste: a mudança fica gravada');

  perform t.su();
  perform t.ok((select kg from public.student_exercise_loads where exercise_id = v_id) = 42
               and (select count(*) from public.load_history where exercise_id = v_id) = 1,
               'ajuste: de "sim" para "não", carga e histórico ficam (regra 123)');

  perform t.login('t1');
  v_ex := public.set_exercise_settings(v_id, 'required', 'reps');
  perform t.ok(v_ex.load_mode = 'required' and v_ex.measure = 'reps', 'ajuste: volta para "sim" e repetições');
  v_ex := public.set_exercise_settings(v_id, 'optional', 'reps');
  perform t.ok(v_ex.load_mode = 'optional', 'ajuste: aceita "opcional"');
  perform t.su();
  perform t.ok((select kg from public.student_exercise_loads where exercise_id = v_id) = 42
               and (select count(*) from public.load_history where exercise_id = v_id) = 1,
               'ajuste: de volta para "sim", carga e histórico continuam iguais');

  -- Predefinido: fixo, e a recusa não muda nada (regra 148).
  perform t.login('t1');
  perform t.err(format($q$ select public.set_exercise_settings(%L, 'none', 'time') $q$, t.exid('Supino reto com barra')), 'exercise_predefined');
  perform t.su();
  perform t.ok((select load_mode = 'required' and measure = 'reps' from public.exercises where id = t.exid('Supino reto com barra')),
               'ajuste: predefinido segue como estava');

  -- Valores inválidos, inclusive nulos: não há padrão como em create_exercise.
  perform t.login('t1');
  perform t.err(format($q$ select public.set_exercise_settings(%L, 'talvez', 'reps') $q$, v_id), 'load_mode_invalid');
  perform t.err(format($q$ select public.set_exercise_settings(%L, null, 'reps') $q$, v_id), 'load_mode_invalid');
  perform t.err(format($q$ select public.set_exercise_settings(%L, 'none', 'minutos') $q$, v_id), 'measure_invalid');
  perform t.err(format($q$ select public.set_exercise_settings(%L, 'none', null) $q$, v_id), 'measure_invalid');
  perform t.err(format($q$ select public.set_exercise_settings(%L, 'none', 'time') $q$, gen_random_uuid()), 'exercise_not_found');
  perform t.err($q$ select public.set_exercise_settings(null, 'none', 'time') $q$, 'exercise_not_found');

  -- Outro professor não enxerga o exercício; aluno não pode; visitante nem executa.
  perform t.login('t2');
  perform t.err(format($q$ select public.set_exercise_settings(%L, 'none', 'time') $q$, v_id), 'exercise_not_found');
  perform t.login('s1');
  perform t.err(format($q$ select public.set_exercise_settings(%L, 'none', 'time') $q$, v_id), 'forbidden');
  perform t.login('admin');
  perform t.err(format($q$ select public.set_exercise_settings(%L, 'none', 'time') $q$, v_id), 'forbidden');

  -- A ordem: dono e predefinido vêm antes dos valores, para a resposta não depender deles.
  perform t.login('t2');
  perform t.err(format($q$ select public.set_exercise_settings(%L, 'talvez', 'reps') $q$, v_id), 'exercise_not_found');
  perform t.login('t1');
  perform t.err(format($q$ select public.set_exercise_settings(%L, 'talvez', 'reps') $q$, t.exid('Supino reto com barra')), 'exercise_predefined');

  -- Professor bloqueado não ajusta nem o próprio exercício.
  perform t.login('t2');
  v_do_t2 := (public.create_exercise('Elevação do Bloqueado')).id;
  perform t.login('admin');
  perform public.set_teacher_status(t.uid('t2'), 'blocked');
  perform t.login('t2');
  perform t.err(format($q$ select public.set_exercise_settings(%L, 'none', 'time') $q$, v_do_t2), 'forbidden');
  perform t.login('admin');
  perform public.set_teacher_status(t.uid('t2'), 'active');

  perform t.su();
  perform t.ok((select load_mode = 'optional' and measure = 'reps' from public.exercises where id = v_id),
               'ajuste: nenhuma recusa mudou o exercício');
  perform t.ok(not has_function_privilege('anon', 'public.set_exercise_settings(uuid, text, text)', 'execute')
               and has_function_privilege('authenticated', 'public.set_exercise_settings(uuid, text, text)', 'execute'),
               'ajuste: sem execução para anon; com execução para authenticated');
end $$;

-- O "N" do aviso: a mesma leitura do app, sob a RLS (regra 151 (4)): só treino ativo e agendado.
create function t.fichas_do_aviso(p_exercise uuid) returns integer language sql stable as $$
  select count(distinct e.day_id)::integer
    from public.workout_exercises e
    join public.workout_days d on d.id = e.day_id
   where e.exercise_id = p_exercise and d.removed_at is null
     and d.workout_id in (select current_workout_id from public.teacher_student_list
                          union select scheduled_workout_id from public.teacher_student_list)
$$;

do $$
declare
  v_id uuid;
  v_s  uuid;
  v_w  uuid;
  v_item jsonb;
  v_dia_a uuid;
begin
  perform t.login('t1');
  v_id := (public.create_exercise('Remada do Aviso')).id;
  v_item := jsonb_build_object('exercise_id', v_id, 'sets', 3, 'reps', '10');
  v_s := (public.create_student_with_invite('Bia Aviso', 'bia.aviso@x.com') ->> 'student_id')::uuid;
  v_w := public.save_workout(v_s, null, jsonb_build_object(
    'name', 'Aviso', 'start_date', t.today(), 'weeks', 8,
    'days', jsonb_build_array(
      t.day(null, 'Com o exercício duas vezes', array[v_item, v_item]),
      t.day(null, 'Com o exercício', array[v_item]),
      t.day(null, 'Sem o exercício', array[t.item('Supino reto com barra', 3, '10')])
    )));
  v_dia_a := t.dayid(v_w, 'A');

  perform t.ok(t.fichas_do_aviso(v_id) = 2, 'aviso: conta fichas, não linhas, e só as que têm o exercício');

  -- Ficha removida sai da conta.
  perform public.save_workout(v_s, v_w, jsonb_build_object(
    'name', 'Aviso', 'start_date', t.today(), 'weeks', 8,
    'days', jsonb_build_array(t.day(v_dia_a, 'Com o exercício duas vezes', array[v_item, v_item]))));
  perform t.ok(t.fichas_do_aviso(v_id) = 1, 'aviso: ficha removida não conta');

  -- Um treino novo encerra o anterior: a ficha continua lá, mas sai da conta.
  perform t.su();
  update public.workouts set start_date = t.today() - 30 where id = v_w;
  perform t.login('t1');
  perform public.save_workout(v_s, null, jsonb_build_object(
    'name', 'Novo', 'start_date', t.today(), 'weeks', 8,
    'days', jsonb_build_array(t.day(null, 'Sem o exercício', array[t.item('Supino reto com barra', 3, '10')]))));
  perform t.ok(exists (select 1 from public.workout_exercises e where e.exercise_id = v_id),
               'aviso: a ficha do treino encerrado continua existindo');
  perform t.ok(t.fichas_do_aviso(v_id) = 0, 'aviso: treino encerrado não conta');

  -- Treino agendado conta.
  perform public.save_workout(v_s, null, jsonb_build_object(
    'name', 'Agendado', 'start_date', t.today() + 7, 'weeks', 8,
    'days', jsonb_build_array(t.day(null, 'Com o exercício', array[v_item]))));
  perform t.ok(t.fichas_do_aviso(v_id) = 1, 'aviso: treino agendado conta');

  -- Outro professor não enxerga as fichas deste.
  perform t.login('t2');
  perform t.ok(not exists (select 1 from public.workout_exercises e where e.exercise_id = v_id),
               'aviso: fichas de outro professor não entram na conta');
  perform t.su();
end $$;

-- ---------------------------------------------------------------------
-- 16. Cadastrar o aluno sem convite e enviar o convite depois (regra 164)
-- ---------------------------------------------------------------------
do $$
declare
  r jsonb; v_g uuid; v_h uuid; v_w uuid; v_tok text; v_exp timestamptz;
begin
  perform t.login('t1');
  -- validações do cadastro, como em create_student_with_invite
  perform t.err($q$ select public.create_student('  ') $q$, 'name_required');
  perform t.err($q$ select public.create_student('Gil', 'nao-e-email') $q$, 'email_invalid');
  perform t.err($q$ select public.create_student('Gil', null, '123') $q$, 'phone_invalid');

  -- (1) cadastrar cria só o aluno: sem convite
  r := public.create_student('Gil', ' S7@X.com ', '+5511999990007');
  v_g := (r ->> 'student_id')::uuid;
  perform t.err($q$ select public.create_student('Outro', 's7@x.com') $q$, 'student_email_taken');
  perform t.ok(v_g is not null and r ? 'token' is false, 'regra 164: cadastrar devolve o aluno e nenhum token');
  perform t.ok((select status = 'invited' and user_id is null and email = 's7@x.com' from public.students where id = v_g), 'aluno sem convite: vínculo invited, e-mail normalizado');
  perform t.su();
  perform t.ok(not exists (select 1 from public.invites where student_id = v_g), 'regra 164: nenhum convite no cadastro');
  perform t.login('t1');

  -- (2) lista: "sem convite"
  perform t.ok((select list_status = 'sem_convite' and invite_id is null and invite_state is null
                  from public.teacher_student_list where student_id = v_g), 'regra 164: lista devolve sem_convite');

  -- regra 122: treino antes do convite
  v_w := public.save_workout(v_g, null, jsonb_build_object('name', 'Antes do convite', 'start_date', t.today(), 'weeks', 8,
    'days', jsonb_build_array(t.day(null, 'Peito', array[t.item('Supino reto com barra', 4, '10')]))));
  perform t.ok((select list_status = 'sem_convite' and current_workout_id = v_w from public.teacher_student_list where student_id = v_g),
               'regra 164: treino para aluno sem convite; lista segue "sem convite"');
  perform t.ok((select count(*) from public.workout_days d where d.workout_id = v_w) = 1, 'professor lê o treino do aluno sem convite');

  -- só o professor dono envia; aluno e outro professor, não
  perform t.login('t2');
  perform t.err(format($q$ select public.send_student_invite(%L) $q$, v_g), 'student_not_found');
  perform t.ok(not exists (select 1 from public.teacher_student_list where student_id = v_g), 'outro professor não vê o aluno sem convite');
  perform t.login('s1');
  perform t.err(format($q$ select public.send_student_invite(%L) $q$, v_g), 'forbidden');
  perform t.err($q$ select public.create_student('Intruso') $q$, 'forbidden');

  -- (3) enviar gera o primeiro convite: 7 dias a partir do envio
  perform t.login('t1');
  r := public.send_student_invite(v_g);
  v_tok := r ->> 'token'; v_exp := (r ->> 'expires_at')::timestamptz;
  perform t.ok(v_tok is not null and v_exp between now() + interval '7 days' - interval '1 minute' and now() + interval '7 days',
               'regra 164: convite vale 7 dias a partir do envio');
  perform t.ok((select list_status = 'convite_pendente' and invite_id = (r ->> 'invite_id')::uuid
                  from public.teacher_student_list where student_id = v_g), 'depois do envio: convite pendente');
  perform t.ok((select current_workout_id = v_w from public.teacher_student_list where student_id = v_g), 'o treino continua depois do envio');
  perform t.err(format($q$ select public.send_student_invite(%L) $q$, v_g), 'invite_already_sent');

  -- regra 139: o intervalo de 60 s conta do envio por e-mail do convite novo
  perform public.claim_invite_email(v_tok);
  perform t.err(format($q$ select public.reissue_invite(%L) $q$, r ->> 'invite_id'), 'too_many_emails');

  -- sem e-mail: o convite nasce sem e-mail (só "Copiar link")
  v_h := (public.create_student('Hana') ->> 'student_id')::uuid;
  r := public.send_student_invite(v_h);
  perform t.su();
  perform t.ok((select email is null and status = 'pending' from public.invites where id = (r ->> 'invite_id')::uuid), 'convite de aluno sem e-mail');

  -- aluno que já ativou o acesso não recebe "primeiro convite"
  perform t.login('t1');
  perform t.err(format($q$ select public.send_student_invite(%L) $q$,
    (select student_id from public.teacher_student_list where link_status = 'active' limit 1)), 'student_already_linked');
  -- aluno cadastrado antes da regra 164 (já com convite): reenviar é reissue_invite
  perform t.err(format($q$ select public.send_student_invite(%L) $q$,
    (public.create_student_with_invite('Ivo') ->> 'student_id')), 'invite_already_sent');
  perform t.err($q$ select public.send_student_invite('00000000-0000-0000-0000-000000000000') $q$, 'student_not_found');
  perform t.su();
end $$;

-- ---------------------------------------------------------------------
-- Backfill do workout_seen (regra 117, #151): quem já usa o app não vê o
-- pop-up do treino que já usa; treino novo e aluno sem marcação veem.
-- ---------------------------------------------------------------------
create function t.login_uid(p uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create function t.bf_aluno(p_uid uuid, p_nome text) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into auth.users (id, email, email_confirmed_at) values (p_uid, lower(p_nome) || '@bf.com', now());
  insert into public.students (teacher_id, user_id, name, status, linked_at)
  values (t.uid('t1'), p_uid, p_nome, 'active', now()) returning id into v;
  return v;
end $$;
create function t.bf_treino(p_student uuid, p_nome text, p_inicio date, p_marcado boolean) returns uuid
language plpgsql as $$
declare v_w uuid; v_d uuid;
begin
  insert into public.workouts (student_id, teacher_id, name, start_date, weeks)
  values (p_student, t.uid('t1'), p_nome, p_inicio, 8) returning id into v_w;
  insert into public.workout_days (workout_id, letter, name, position) values (v_w, 'A', 'A', 1) returning id into v_d;
  if p_marcado then
    insert into public.completions (student_id, workout_id, day_id, done_on, marked_at, client_action_id)
    values (p_student, v_w, v_d, least(p_inicio, t.today()), now(), gen_random_uuid());
  end if;
  return v_w;
end $$;

do $$
declare
  u_a uuid := '00000000-0000-0000-0000-0000000000d1'; u_b uuid := '00000000-0000-0000-0000-0000000000d2';
  u_c uuid := '00000000-0000-0000-0000-0000000000d3'; u_d uuid := '00000000-0000-0000-0000-0000000000d4';
  s_a uuid; s_b uuid; s_c uuid; s_d uuid; s_e uuid;
  w_a1 uuid; w_a2 uuid; w_b1 uuid; w_b2 uuid; w_c uuid; w_d1 uuid; w_d2 uuid; w_e uuid;
  v_n integer;
begin
  perform t.su();
  s_a := t.bf_aluno(u_a, 'Bfa'); s_b := t.bf_aluno(u_b, 'Bfb');
  s_c := t.bf_aluno(u_c, 'Bfc'); s_d := t.bf_aluno(u_d, 'Bfd');
  insert into public.students (teacher_id, name) values (t.uid('t1'), 'Bfe') returning id into s_e;

  w_a1 := t.bf_treino(s_a, 'A antigo', t.today() - 40, true);
  w_a2 := t.bf_treino(s_a, 'A ativo',  t.today() - 10, true);    -- marcou no ativo
  w_b1 := t.bf_treino(s_b, 'B usado',  t.today() - 30, true);
  w_b2 := t.bf_treino(s_b, 'B novo',   t.today() - 2,  false);   -- começou depois da última marcação
  w_c  := t.bf_treino(s_c, 'C ativo',  t.today() - 5,  false);   -- nunca marcou
  w_d1 := t.bf_treino(s_d, 'D ativo',  t.today() - 10, true);
  w_d2 := t.bf_treino(s_d, 'D agendado', t.today() + 5, false);  -- agendado
  w_e  := t.bf_treino(s_e, 'E convite', t.today() - 1, false);   -- convite pendente

  perform t.ok(private.backfill_workout_seen() > 0, 'backfill marca os treinos já usados');
  v_n := (select count(*) from public.workout_seen);
  perform t.ok(private.backfill_workout_seen() = 0 and (select count(*) from public.workout_seen) = v_n,
               'backfill é idempotente (rodar duas vezes não muda nada)');

  perform t.ok(exists (select 1 from public.workout_seen where user_id = u_a and workout_id = w_a1)
               and exists (select 1 from public.workout_seen where user_id = u_a and workout_id = w_a2),
               'backfill: treino usado e os anteriores ficam vistos');
  perform t.ok(not exists (select 1 from public.workout_seen where workout_id in (w_b2, w_c, w_d2, w_e)),
               'backfill: treino novo, sem marcação, agendado ou de convite pendente não é marcado');
  perform t.ok(has_function_privilege('authenticated', 'private.backfill_workout_seen()', 'execute') is false,
               'backfill fora do alcance do app');

  perform t.login_uid(u_a);
  perform t.ok(public.pending_new_workout_notice() is null, 'backfill: quem já marcou no treino ativo não vê o pop-up');
  perform t.login_uid(u_b);
  perform t.ok(public.pending_new_workout_notice() ->> 'workout_id' = w_b2::text, 'backfill: treino novo depois da última marcação mostra o pop-up');
  perform public.acknowledge_new_workout(w_b2);
  perform t.ok(public.pending_new_workout_notice() is null, 'backfill: depois de reconhecido, o pop-up não volta');
  perform t.login_uid(u_c);
  perform t.ok(public.pending_new_workout_notice() ->> 'workout_id' = w_c::text, 'backfill: aluno sem marcação vê o pop-up');
  perform t.login_uid(u_d);
  perform t.ok(public.pending_new_workout_notice() is null, 'backfill: agendado não mostra o pop-up antes de começar');

  perform t.su();
  update public.workouts set start_date = t.today() where id = w_d2;    -- chegou o dia do agendado
  perform t.login_uid(u_d);
  perform t.ok(public.pending_new_workout_notice() ->> 'workout_id' = w_d2::text, 'backfill: agendado mostra o pop-up quando começa');
  perform t.su();
end $$;


-- ---------------------------------------------------------------------
-- Convite pendente do e-mail da conta, sem o link (regra 173)
-- ---------------------------------------------------------------------
create function t.cp_conta(p_uid uuid, p_email text, p_confirmado boolean default true) returns uuid
language plpgsql as $$
begin
  insert into auth.users (id, email, email_confirmed_at)
  values (p_uid, p_email, case when p_confirmado then now() end);
  return p_uid;
end $$;
create function t.cp_convite(p_teacher uuid, p_email text, p_token text, p_criado timestamptz default now()) returns uuid
language plpgsql as $$
declare v_s uuid; v_i uuid;
begin
  insert into public.students (teacher_id, name, email) values (p_teacher, 'Cp ' || p_token, p_email) returning id into v_s;
  insert into public.invites (kind, token_hash, inviter_id, student_id, email, expires_at, created_at)
  values ('student', private.hash_token(p_token), p_teacher, v_s, p_email, p_criado + interval '7 days', p_criado)
  returning id into v_i;
  return v_i;
end $$;

do $$
declare
  u_tb uuid := '00000000-0000-0000-0000-0000000000e0'; u_tc uuid := '00000000-0000-0000-0000-0000000000e9';
  u_a uuid := '00000000-0000-0000-0000-0000000000e1'; u_b uuid := '00000000-0000-0000-0000-0000000000e2';
  u_c uuid := '00000000-0000-0000-0000-0000000000e3'; u_d uuid := '00000000-0000-0000-0000-0000000000e4';
  u_e uuid := '00000000-0000-0000-0000-0000000000e5'; u_f uuid := '00000000-0000-0000-0000-0000000000e6';
  i_old uuid; i_new uuid; i_exp uuid; i_nc uuid; i_f uuid; i_tk uuid; i_null uuid; i_prof uuid;
  r jsonb; r2 jsonb;
begin
  perform t.su();
  perform t.cp_conta(u_tb, 'cp-tb@x.com'); perform t.cp_conta(u_tc, 'cp-tc@x.com');
  update public.profiles set role = 'professor', full_name = 'Prof Cp' where id in (u_tb, u_tc);
  perform t.cp_conta(u_a, 'Cp-A@X.com');            -- maiúsculas: casa normalizado
  perform t.cp_conta(u_b, 'cp-b@x.com');
  perform t.cp_conta(u_c, 'cp-c@x.com', false);     -- e-mail não confirmado
  perform t.cp_conta(u_d, 'cp-d@x.com');
  perform t.cp_conta(u_e, 'cp-e@x.com');
  perform t.cp_conta(u_f, 'cp-f@x.com');

  -- Acesso às funções
  perform t.ok(not has_function_privilege('anon', 'public.my_pending_student_invite()', 'execute')
               and not has_function_privilege('anon', 'public.accept_my_student_invite(uuid)', 'execute')
               and not has_function_privilege('anon', 'public.decline_my_student_invite(uuid)', 'execute'),
               'convite da conta: anon não executa nenhuma das três');
  perform t.ok(has_function_privilege('authenticated', 'public.my_pending_student_invite()', 'execute')
               and has_function_privilege('authenticated', 'public.accept_my_student_invite(uuid)', 'execute')
               and has_function_privilege('authenticated', 'public.decline_my_student_invite(uuid)', 'execute'),
               'convite da conta: authenticated executa');
  perform t.ok((select count(*) = 4 and bool_and(not has_function_privilege('authenticated', p.oid, 'execute')
                                              and not has_function_privilege('anon', p.oid, 'execute'))
                  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'private'
                   and p.proname in ('require_confirmed_student', 'link_student_by_invite',
                                     'my_confirmed_email', 'lock_my_student_invite')),
               'convite da conta: partes comuns fora do alcance do app');

  -- Sem convite, sem e-mail no convite
  i_null := t.cp_convite(u_tb, null, 'cp-null');
  perform t.login_uid(u_a);
  perform t.ok(public.my_pending_student_invite() is null, 'convite da conta: sem convite para o e-mail, nulo (convite sem e-mail não casa)');
  perform t.err(format($q$ select public.accept_my_student_invite(%L) $q$, i_null), 'invite_invalid');
  perform t.err(format($q$ select public.decline_my_student_invite(%L) $q$, i_null), 'invite_invalid');
  perform t.err(format($q$ select public.accept_my_student_invite(%L) $q$, gen_random_uuid()), 'invite_invalid');

  -- Dois pendentes: o mais recente; o outro segue valendo pelo link
  perform t.su();
  i_old := t.cp_convite(u_tb, 'cp-a@x.com', 'cp-old', now() - interval '2 days');
  i_new := t.cp_convite(u_tc, 'cp-a@x.com', 'cp-new', now() - interval '1 day');
  i_exp := t.cp_convite(u_tb, 'cp-e@x.com', 'cp-exp', now() - interval '8 days');
  i_nc  := t.cp_convite(u_tb, 'cp-c@x.com', 'cp-nc');
  i_f   := t.cp_convite(u_tb, 'cp-f@x.com', 'cp-f');
  i_prof := t.cp_convite(u_tb, 'cp-tc@x.com', 'cp-prof');
  perform t.login_uid(u_a);
  r := public.my_pending_student_invite();
  perform t.ok(r ->> 'invite_id' = i_new::text and r ->> 'inviter_name' = 'Prof Cp' and r ->> 'state' = 'valid',
               'convite da conta: dois pendentes devolve o mais recente, com o nome de quem convidou');
  perform t.ok((select count(*) from jsonb_object_keys(r)) = 3, 'convite da conta: devolve só id, nome e estado');

  -- Outro e-mail não enxerga, não aceita, não recusa
  perform t.login_uid(u_b);
  perform t.ok(public.my_pending_student_invite() is null, 'convite da conta: outro e-mail não enxerga');
  perform t.err(format($q$ select public.accept_my_student_invite(%L) $q$, i_new), 'invite_invalid');
  perform t.err(format($q$ select public.decline_my_student_invite(%L) $q$, i_new), 'invite_invalid');

  -- E-mail não confirmado
  perform t.login_uid(u_c);
  perform t.err($q$ select public.my_pending_student_invite() $q$, 'email_not_confirmed');
  perform t.err(format($q$ select public.accept_my_student_invite(%L) $q$, i_nc), 'email_not_confirmed');
  perform t.err(format($q$ select public.decline_my_student_invite(%L) $q$, i_nc), 'email_not_confirmed');

  -- Vale o e-mail de auth.users (o confirmado), não o do perfil
  perform t.su();
  update auth.users set email = 'cp-trocado@x.com' where id = u_f;
  perform t.login_uid(u_f);
  perform t.ok(public.my_pending_student_invite() is null, 'convite da conta: vale o e-mail confirmado da conta, não o do perfil');
  perform t.err(format($q$ select public.accept_my_student_invite(%L) $q$, i_f), 'invite_invalid');
  perform t.su();
  update auth.users set email = null where id = u_f;
  perform t.login_uid(u_f);
  perform t.ok(public.my_pending_student_invite() is null, 'convite da conta: conta sem e-mail não casa com nada');
  perform t.err(format($q$ select public.accept_my_student_invite(%L) $q$, i_null), 'invite_invalid');
  perform t.su();
  update auth.users set email = 'cp-f@x.com' where id = u_f;

  -- Professor, administrador, bloqueado e sem login
  perform t.login_uid(u_tc);
  perform t.err($q$ select public.my_pending_student_invite() $q$, 'role_not_allowed');
  perform t.err(format($q$ select public.accept_my_student_invite(%L) $q$, i_prof), 'role_not_allowed');
  perform t.err(format($q$ select public.decline_my_student_invite(%L) $q$, i_prof), 'role_not_allowed');
  perform t.login('admin');
  perform t.err($q$ select public.my_pending_student_invite() $q$, 'role_not_allowed');
  perform t.err(format($q$ select public.accept_my_student_invite(%L) $q$, i_new), 'role_not_allowed');
  perform t.err(format($q$ select public.decline_my_student_invite(%L) $q$, i_new), 'role_not_allowed');
  perform t.su();
  update public.profiles set status = 'blocked' where id = u_f;
  perform t.login_uid(u_f);
  perform t.err($q$ select public.my_pending_student_invite() $q$, 'account_blocked');
  perform t.err(format($q$ select public.accept_my_student_invite(%L) $q$, i_f), 'account_blocked');
  perform t.err(format($q$ select public.decline_my_student_invite(%L) $q$, i_f), 'account_blocked');
  perform t.su();
  update public.profiles set status = 'active' where id = u_f;
  perform t.anon();
  perform t.err($q$ select public.my_pending_student_invite() $q$, 'permission denied');
  perform t.err(format($q$ select public.accept_my_student_invite(%L) $q$, i_f), 'permission denied');
  perform t.err(format($q$ select public.decline_my_student_invite(%L) $q$, i_f), 'permission denied');

  -- Vencido e substituído não aparecem nem são aceitos
  perform t.login_uid(u_e);
  perform t.ok(public.my_pending_student_invite() is null, 'convite da conta: vencido não aparece');
  perform t.err(format($q$ select public.accept_my_student_invite(%L) $q$, i_exp), 'invite_expired');
  perform t.err(format($q$ select public.decline_my_student_invite(%L) $q$, i_exp), 'invite_not_pending');
  perform t.su();
  update public.invites set status = 'replaced', replaced_at = now(), expires_at = now() + interval '1 day' where id = i_exp;
  perform t.login_uid(u_e);
  perform t.ok(public.my_pending_student_invite() is null, 'convite da conta: substituído não aparece');
  perform t.err(format($q$ select public.accept_my_student_invite(%L) $q$, i_exp), 'invite_replaced');

  -- Cadastro já vinculado a outra conta
  perform t.su();
  update public.students set status = 'active', user_id = u_b, linked_at = now()
   where id = (select student_id from public.invites where id = i_f);
  perform t.login_uid(u_f);
  perform t.ok(public.my_pending_student_invite() is null, 'convite da conta: cadastro já vinculado não aparece');
  perform t.err(format($q$ select public.accept_my_student_invite(%L) $q$, i_f), 'invite_used');
  perform t.su();
  update public.students set status = 'invited', user_id = null, linked_at = null
   where id = (select student_id from public.invites where id = i_f);

  -- Professor bloqueado (regra 133)
  perform t.su();
  update public.profiles set status = 'blocked' where id = u_tb;
  perform t.login_uid(u_f);
  perform t.ok(public.my_pending_student_invite() ->> 'state' = 'teacher_unavailable', 'convite da conta: professor bloqueado vem como teacher_unavailable');
  perform t.err(format($q$ select public.accept_my_student_invite(%L) $q$, i_f), 'teacher_unavailable');
  perform t.su();
  update public.profiles set status = 'active' where id = u_tb;

  -- "Agora não" (regra 102)
  perform t.login_uid(u_a);
  perform public.decline_my_student_invite(i_new);
  perform t.ok(public.my_pending_student_invite() ->> 'invite_id' = i_old::text, 'convite da conta: recusado não aparece mais');
  perform t.err(format($q$ select public.accept_my_student_invite(%L) $q$, i_new), 'invite_declined');
  perform t.err(format($q$ select public.decline_my_student_invite(%L) $q$, i_new), 'invite_not_pending');
  perform t.su();
  perform t.ok((select status = 'declined' and declined_at is not null from public.invites where id = i_new), 'convite da conta: "Agora não" registra o convite como recusado');

  -- Aceitar por id = aceitar pelo link
  i_tk := t.cp_convite(u_tb, 'cp-d@x.com', 'cp-tk');
  perform t.login_uid(u_d);
  r2 := public.accept_student_invite('cp-tk');
  perform t.login_uid(u_a);
  r := public.accept_my_student_invite(i_old);
  perform t.ok((r - 'student_id') = (r2 - 'student_id') and (r ->> 'needs_first_access')::boolean and not (r ->> 'switched')::boolean,
               'convite da conta: aceitar por id devolve o mesmo que accept_student_invite');
  perform t.ok(public.my_pending_student_invite() is null, 'convite da conta: com professor, nulo');
  perform t.err(format($q$ select public.accept_my_student_invite(%L) $q$, i_old), 'invite_used');
  perform t.su();
  perform t.ok((select s.status = 'active' and s.user_id = u_a and s.linked_at is not null
                  and i.status = 'accepted' and i.accepted_by = u_a and i.accepted_at is not null
                  from public.invites i join public.students s on s.id = i.student_id where i.id = i_old),
               'convite da conta: vínculo ativo e convite aceito');

  -- Quem já tem professor segue só pelo link (regra 98)
  i_new := t.cp_convite(u_tc, 'cp-a@x.com', 'cp-troca');
  i_old := t.cp_convite(u_tb, 'cp-a@x.com', 'cp-mesmo', now() - interval '1 hour');
  perform t.login_uid(u_a);
  perform t.ok(public.my_pending_student_invite() is null, 'convite da conta: quem tem professor não vê outro convite aqui');
  perform t.err(format($q$ select public.accept_my_student_invite(%L) $q$, i_new), 'switch_requires_confirmation');
  perform t.err(format($q$ select public.accept_my_student_invite(%L) $q$, i_old), 'already_linked');
  perform t.err(format($q$ select public.decline_my_student_invite(%L) $q$, i_new), 'forbidden');
  r := public.accept_student_invite('cp-troca', true);
  perform t.ok((r ->> 'switched')::boolean, 'convite da conta: a troca pelo link segue igual');
  perform t.su();
end $$;


-- ---------------------------------------------------------------------
-- Avaliações físicas (bioimpedância), regras 178 a 186 (#170)
-- ---------------------------------------------------------------------
create function t.av_conta(p_uid uuid, p_email text, p_papel text default 'aluno') returns void
language plpgsql as $$
begin
  insert into auth.users (id, email, email_confirmed_at) values (p_uid, p_email, now());
  if p_papel = 'professor' then update public.profiles set role = 'professor' where id = p_uid; end if;
end $$;
-- Exame InBody de referência (14/09/2026), como a IA o devolveria.
create function t.av_inbody() returns jsonb language sql immutable as $$
  select '[
    {"metrica":"peso_kg","valor":65.1,"unidade":"kg","faixa_min":44.6,"faixa_max":60.3},
    {"metrica":"imc","valor":26.1},
    {"metrica":"gordura_pct","valor":35.2,"unidade":"%"},
    {"metrica":"musculo_esqueletico_kg","valor":23,"unidade":"kg"},
    {"metrica":"massa_gordura_kg","valor":22.9,"unidade":"kg","faixa_min":10.5,"faixa_max":16.8},
    {"metrica":"agua_total_l","valor":30.8,"unidade":"L","faixa_min":26.7,"faixa_max":32.6},
    {"metrica":"proteina_kg","valor":8.3,"faixa_min":7.2,"faixa_max":8.7},
    {"metrica":"minerais_kg","valor":3.0,"faixa_min":2.4,"faixa_max":3.0},
    {"metrica":"tmb_kcal","valor":1281,"unidade":"kcal"},
    {"metrica":"gordura_visceral","valor":10,"faixa_min":1,"faixa_max":9,"escala":"nivel_1_20"},
    {"metrica":"rcq","valor":0.90,"faixa_min":0.75,"faixa_max":0.85},
    {"metrica":"grau_obesidade_pct","valor":124,"unidade":"%","faixa_min":90,"faixa_max":110},
    {"metrica":"pontuacao","valor":71},
    {"metrica":"peso_ideal_kg","valor":54.8},
    {"metrica":"controle_peso_kg","valor":-10.3},
    {"metrica":"controle_gordura_kg","valor":-10.3},
    {"metrica":"controle_muscular_kg","valor":0},
    {"metrica":"massa_magra_braco_dir_kg","valor":2.13},
    {"metrica":"massa_magra_braco_esq_kg","valor":2.05},
    {"metrica":"massa_magra_tronco_kg","valor":18.76},
    {"metrica":"massa_magra_perna_dir_kg","valor":6.11},
    {"metrica":"massa_magra_perna_esq_kg","valor":5.99},
    {"metrica":"gordura_braco_dir_kg","valor":1.60},
    {"metrica":"gordura_braco_esq_kg","valor":1.60},
    {"metrica":"gordura_tronco_kg","valor":11.70},
    {"metrica":"gordura_perna_dir_kg","valor":3.40},
    {"metrica":"gordura_perna_esq_kg","valor":3.40}
  ]'::jsonb
$$;
create function t.av_valor(p_av uuid, p_m text) returns numeric language sql stable as $$
  select valor from public.avaliacao_medidas where avaliacao_id = p_av and metrica = p_m
$$;
create function t.av_origem(p_av uuid, p_m text) returns text language sql stable as $$
  select origem_valor from public.avaliacao_medidas where avaliacao_id = p_av and metrica = p_m
$$;

do $$
declare
  u_pa uuid := '00000000-0000-0000-0000-00000000a7e1'; u_pb uuid := '00000000-0000-0000-0000-00000000a7e2';
  u_a  uuid := '00000000-0000-0000-0000-00000000a7f1'; u_b  uuid := '00000000-0000-0000-0000-00000000a7f2';
  u_c  uuid := '00000000-0000-0000-0000-00000000a7f3'; u_d  uuid := '00000000-0000-0000-0000-00000000a7f4';
  v_ok jsonb := '[{"metrica":"peso_kg","valor":70},{"metrica":"massa_gordura_kg","valor":20},{"metrica":"agua_total_l","valor":35}]';
  v_rasc uuid; v_ruim uuid; v_man1 uuid; v_man2 uuid; v_c uuid; v_lb uuid; v_b uuid; v_bm uuid; v_conf jsonb; v_n int; r record;
begin
  perform t.su();
  perform t.av_conta(u_pa, 'av-pa@x.com', 'professor'); perform t.av_conta(u_pb, 'av-pb@x.com', 'professor');
  perform t.av_conta(u_a, 'av-a@x.com'); perform t.av_conta(u_b, 'av-b@x.com');
  perform t.av_conta(u_c, 'av-c@x.com'); perform t.av_conta(u_d, 'av-d@x.com');
  insert into public.students (teacher_id, user_id, name, status, linked_at) values
    (u_pa, u_a, 'Av A', 'active', now()), (u_pa, u_b, 'Av B', 'active', now()), (u_pb, u_c, 'Av C', 'active', now());

  -- Catálogo de medidas (regra 182)
  perform t.ok((select count(*) from public.avaliacao_metricas) = 30, 'avaliações: catálogo com as 30 medidas da regra 182');

  -- Sem sessão, nada
  perform t.ok(not has_table_privilege('anon', 'public.avaliacoes', 'select')
               and not has_table_privilege('anon', 'public.avaliacao_medidas', 'select')
               and not has_table_privilege('anon', 'public.avaliacoes_uso', 'select'), 'avaliações: anon não lê');
  perform t.ok(not has_function_privilege('anon', 'public.criar_avaliacao_manual(date, text, jsonb)', 'execute')
               and not has_function_privilege('anon', 'public.comparar_avaliacoes(uuid, uuid)', 'execute'), 'avaliações: anon não executa');

  -- Sem professor, nada de dado de saúde (regra 91)
  perform t.login_uid(u_d);
  perform t.err(format($q$ select public.criar_avaliacao_manual(%L, null, %L) $q$, t.today(), v_ok), 'no_teacher_link');
  perform t.err($q$ select public.reservar_leitura_avaliacao() $q$, 'no_teacher_link');

  -- Digitar os valores (regras 180 e 182)
  perform t.login_uid(u_a);
  perform t.err(format($q$ select public.criar_avaliacao_manual(null, null, %L) $q$, v_ok), 'data_exame_obrigatoria');
  perform t.err(format($q$ select public.criar_avaliacao_manual(%L, null, %L) $q$, t.today() + 2, v_ok), 'data_exame_invalida');
  perform t.err(format($q$ select public.criar_avaliacao_manual(%L, null, '[{"metrica":"massa_gordura_kg","valor":20}]') $q$, t.today()), 'peso_obrigatorio');
  perform t.err(format($q$ select public.criar_avaliacao_manual(%L, null, '[]') $q$, t.today()), 'medidas_vazias');
  perform t.err(format($q$ select public.criar_avaliacao_manual(%L, null, '[{"metrica":"altura_cm","valor":170}]') $q$, t.today()), 'metrica_invalida');
  perform t.err(format($q$ select public.criar_avaliacao_manual(%L, null, '[{"metrica":"peso_kg","valor":651}]') $q$, t.today()), 'medida_invalida');
  perform t.err(format($q$ select public.criar_avaliacao_manual(%L, null, '[{"metrica":"peso_kg","valor":70},{"metrica":"gordura_pct","valor":80}]') $q$, t.today()), 'medida_invalida');
  perform t.err(format($q$ select public.criar_avaliacao_manual(%L, null, '[{"metrica":"peso_kg","valor":70},{"metrica":"gordura_pct","valor":2}]') $q$, t.today()), 'medida_invalida');
  perform t.err(format($q$ select public.criar_avaliacao_manual(%L, null, '[{"metrica":"peso_kg","valor":"70"}]') $q$, t.today()), 'medida_invalida');
  perform t.err(format($q$ select public.criar_avaliacao_manual(%L, null, '[{"metrica":"peso_kg","valor":70},{"metrica":"peso_kg","valor":71}]') $q$, t.today()), 'medida_invalida');
  perform t.err(format($q$ select public.criar_avaliacao_manual(%L, null, '[{"metrica":"peso_kg","valor":70,"faixa_min":60,"faixa_max":50}]') $q$, t.today()), 'medida_invalida');
  perform t.err(format($q$ select public.criar_avaliacao_manual(%L, null, '[{"metrica":"peso_kg","valor":65.1},{"metrica":"massa_gordura_kg","valor":22.9},{"metrica":"massa_magra_kg","valor":50}]') $q$, t.today()), 'medidas_inconsistentes');
  perform t.err(format($q$ select public.criar_avaliacao_manual(%L, %L, %L) $q$, t.today(), repeat('x', 81), v_ok), 'aparelho_invalido');

  v_man1 := public.criar_avaliacao_manual(t.today() - 30, '  ', v_ok);
  perform t.ok((select status = 'confirmada' and origem = 'manual' and confirmado_em is not null and aparelho is null
                  from public.avaliacoes where id = v_man1), 'avaliações: valor digitado entra já confirmado (regra 180)');
  perform t.ok(t.av_origem(v_man1, 'peso_kg') = 'digitado', 'avaliações: medida digitada marcada como "digitado"');
  perform t.ok(t.av_valor(v_man1, 'massa_magra_kg') = 50 and t.av_origem(v_man1, 'massa_magra_kg') = 'calculado',
               'avaliações: massa magra = peso − massa de gordura, "calculado"');
  perform t.ok(t.av_valor(v_man1, 'agua_pct') = 50.0 and t.av_origem(v_man1, 'agua_pct') = 'calculado',
               'avaliações: % de água = água ÷ peso × 100, "calculado"');
  perform t.ok(t.av_valor(v_man1, 'gordura_pct') is null, 'avaliações: medida ausente fica vazia');

  -- Limite mensal de leituras (regra 184)
  perform t.ok(public.cota_leitura_avaliacoes() = '{"limite":5,"usados":0,"restantes":5}'::jsonb,
               'avaliações: cota começa em 5 e digitar não conta');
  for v_n in 1..5 loop
    perform t.ok(public.reservar_leitura_avaliacao() = 5 - v_n, format('avaliações: leitura %s reservada', v_n));
  end loop;
  perform t.err($q$ select public.reservar_leitura_avaliacao() $q$, 'limite_mensal');
  perform t.ok(public.cota_leitura_avaliacoes() ->> 'restantes' = '0', 'avaliações: cota esgotada');
  v_man2 := public.criar_avaliacao_manual(t.today() - 1, 'Tanita', '[{"metrica":"peso_kg","valor":68},{"metrica":"massa_gordura_kg","valor":17},{"metrica":"gordura_pct","valor":25}]');
  perform t.ok(v_man2 is not null, 'avaliações: com a cota esgotada, digitar segue liberado');
  perform t.login_uid(u_b);
  perform t.ok(public.cota_leitura_avaliacoes() ->> 'usados' = '0', 'avaliações: a cota é por aluno');

  -- Rascunho lido pela IA (regras 179, 180 e 182)
  perform t.login_uid(u_a);
  perform t.err($q$ select public.criar_rascunho_avaliacao('2026-09-14', 'InBody', 158, '[]') $q$, 'medidas_vazias');
  v_rasc := public.criar_rascunho_avaliacao('2026-09-14', 'InBody', 158, t.av_inbody());
  perform t.ok((select status = 'rascunho' and origem = 'ia' and data_exame = '2026-09-14' and altura_exame_cm = 158
                  from public.avaliacoes where id = v_rasc), 'avaliações: leitura da IA nasce rascunho');
  perform t.ok((select count(*) from public.avaliacao_medidas where avaliacao_id = v_rasc) = 29,
               'avaliações: rascunho guarda as 27 medidas lidas e as 2 calculadas');
  perform t.ok(t.av_valor(v_rasc, 'massa_magra_kg') = 42.2 and t.av_valor(v_rasc, 'agua_pct') = 47.3,
               'avaliações: exame de referência calcula massa magra 42,2 e água 47,3%');
  perform t.ok(t.av_origem(v_rasc, 'peso_kg') = 'lido' and t.av_origem(v_rasc, 'massa_magra_kg') = 'calculado',
               'avaliações: lido e calculado marcados');
  perform t.ok((select faixa_min = 44.6 and faixa_max = 60.3 from public.avaliacao_medidas where avaliacao_id = v_rasc and metrica = 'peso_kg')
               and (select escala = 'nivel_1_20' from public.avaliacao_medidas where avaliacao_id = v_rasc and metrica = 'gordura_visceral'),
               'avaliações: faixa do aparelho e escala guardadas');
  perform t.ok(not exists (select 1 from public.avaliacao_medidas where avaliacao_id = v_rasc and alerta is not null),
               'avaliações: exame de referência sem alerta');

  -- Rascunho suspeito: alerta, não erro silencioso
  v_ruim := public.criar_rascunho_avaliacao('2099-01-01', 'InBody', 30,
    '[{"metrica":"peso_kg","valor":651},{"metrica":"massa_gordura_kg","valor":22.9,"unidade":"lb"},{"metrica":"massa_magra_kg","valor":10}]');
  perform t.ok((select data_exame is null and altura_exame_cm is null from public.avaliacoes where id = v_ruim),
               'avaliações: data ou altura impossível no rascunho fica vazia para o aluno preencher');
  perform t.ok((select alerta from public.avaliacao_medidas where avaliacao_id = v_ruim and metrica = 'peso_kg') = 'fora_do_plausivel',
               'avaliações: peso 651 vira alerta no rascunho');
  perform t.ok((select alerta from public.avaliacao_medidas where avaliacao_id = v_ruim and metrica = 'massa_gordura_kg') = 'unidade_estranha',
               'avaliações: unidade estranha vira alerta');
  perform t.ok((select alerta from public.avaliacao_medidas where avaliacao_id = v_ruim and metrica = 'massa_magra_kg') = 'soma_nao_confere',
               'avaliações: peso diferente de gordura + massa magra vira alerta');

  -- Quem vê o quê (regra 181)
  perform t.login_uid(u_pa);
  perform t.ok(not exists (select 1 from public.avaliacoes where id in (v_rasc, v_ruim))
               and not exists (select 1 from public.avaliacao_medidas where avaliacao_id = v_rasc),
               'avaliações: professor não vê rascunho');
  perform t.ok((select count(*) from public.avaliacoes where aluno_id = u_a) = 2
               and (select count(*) from public.avaliacao_medidas where avaliacao_id = v_man1) = 5,
               'avaliações: professor vê as confirmadas do aluno vinculado');
  perform t.err(format($q$ insert into public.avaliacoes (aluno_id, data_exame, origem, status, confirmado_em) values (%L, current_date, 'manual', 'confirmada', now()) $q$, u_a), 'permission denied');
  perform t.err(format($q$ update public.avaliacao_medidas set valor = 1 where avaliacao_id = %L $q$, v_man1), 'permission denied');
  perform t.err(format($q$ delete from public.avaliacoes where id = %L $q$, v_man1), 'permission denied');
  perform t.err(format($q$ select public.criar_avaliacao_manual(%L, null, %L) $q$, t.today(), v_ok), 'forbidden');
  perform t.err(format($q$ select public.confirmar_avaliacao(%L, '2026-09-14', null, %L) $q$, v_rasc, t.av_inbody()), 'forbidden');
  perform t.err(format($q$ select public.descartar_avaliacao(%L) $q$, v_rasc), 'forbidden');
  perform t.err($q$ select public.reservar_leitura_avaliacao() $q$, 'forbidden');
  perform t.login_uid(u_pb);
  perform t.ok(not exists (select 1 from public.avaliacoes where aluno_id = u_a)
               and not exists (select 1 from public.avaliacao_medidas where avaliacao_id = v_man1),
               'avaliações: professor de outro aluno não vê');
  perform t.login_uid(u_b);
  perform t.ok(not exists (select 1 from public.avaliacoes where aluno_id = u_a)
               and not exists (select 1 from public.avaliacao_medidas where avaliacao_id in (v_man1, v_rasc))
               and not exists (select 1 from public.avaliacoes_uso where aluno_id = u_a),
               'avaliações: outro aluno não vê');
  perform t.err(format($q$ select public.confirmar_avaliacao(%L, '2026-09-14', null, %L) $q$, v_rasc, t.av_inbody()), 'avaliacao_nao_encontrada');
  perform t.err(format($q$ select public.descartar_avaliacao(%L) $q$, v_rasc), 'avaliacao_nao_encontrada');
  perform t.err(format($q$ insert into public.avaliacoes (aluno_id, data_exame, origem, status, confirmado_em) values (%L, current_date, 'manual', 'confirmada', now()) $q$, u_b), 'permission denied');

  -- Rascunho só com leitura reservada; unidade estranha precisa ser corrigida
  perform t.login_uid(u_b);
  perform t.err(format($q$ select public.criar_rascunho_avaliacao(%L, null, null, %L) $q$, t.today(), v_ok), 'leitura_nao_reservada');
  perform t.ok(not has_table_privilege('authenticated', 'private.configuracoes', 'select'), 'avaliações: configuração fora do alcance do app');
  perform t.login_uid(u_a);
  v_lb := public.criar_rascunho_avaliacao('2026-10-01', 'X', null,
    '[{"metrica":"peso_kg","valor":150,"unidade":"lb"},{"metrica":"gordura_visceral","valor":95,"unidade":"cm²","escala":"area_cm2"}]');
  perform t.err(format($q$ select public.confirmar_avaliacao(%L, '2026-10-01', 'X', '[{"metrica":"peso_kg","valor":150},{"metrica":"gordura_visceral","valor":95}]') $q$, v_lb),
                'unidade_nao_conferida');
  perform public.confirmar_avaliacao(v_lb, '2026-10-01', 'X', '[{"metrica":"peso_kg","valor":68.0400000001},{"metrica":"gordura_visceral","valor":95}]');
  perform t.ok(t.av_valor(v_lb, 'peso_kg') = 68.04 and (select unidade = 'kg' from public.avaliacao_medidas where avaliacao_id = v_lb and metrica = 'peso_kg'),
               'avaliações: peso corrigido fica em kg, com até 3 casas');
  perform t.ok((select unidade = 'cm²' and origem_valor = 'lido' from public.avaliacao_medidas where avaliacao_id = v_lb and metrica = 'gordura_visceral'),
               'avaliações: unidade lida e aceita (gordura visceral em cm²) é mantida');
  perform t.su();
  delete from public.avaliacoes where id = v_lb;   -- fora do comparativo abaixo

  -- Vínculo arquivado: o professor deixa de ver; o aluno sem professor não confirma
  perform t.login_uid(u_b);
  perform t.ok(public.reservar_leitura_avaliacao() = 4, 'avaliações: aluno B reserva uma leitura');
  v_b := public.criar_rascunho_avaliacao(t.today(), null, null, v_ok);
  v_bm := public.criar_avaliacao_manual(t.today(), null, v_ok);
  perform t.login_uid(u_pa);
  perform t.ok(exists (select 1 from public.avaliacoes where id = v_bm), 'avaliações: professor vê o exame do aluno B');
  perform t.su();
  update public.students set status = 'archived', archived_at = now(), archive_reason = 'teacher_switch' where user_id = u_b;
  perform t.login_uid(u_pa);
  perform t.ok(not exists (select 1 from public.avaliacoes where aluno_id = u_b)
               and not exists (select 1 from public.avaliacao_medidas where avaliacao_id = v_bm)
               and (select count(*) from public.serie_avaliacoes(v_bm, v_bm)) = 0,
               'avaliações: com o vínculo arquivado, o professor não vê mais');
  perform t.err(format($q$ select * from public.comparar_avaliacoes(%L, %L) $q$, v_bm, v_bm), 'avaliacao_nao_encontrada');
  perform t.login_uid(u_b);
  perform t.ok(exists (select 1 from public.avaliacoes where id = v_bm), 'avaliações: o aluno sem professor segue vendo os próprios');
  perform t.err(format($q$ select public.confirmar_avaliacao(%L, %L, null, %L) $q$, v_b, t.today(), v_ok), 'no_teacher_link');
  perform public.descartar_avaliacao(v_b);
  perform t.ok(not exists (select 1 from public.avaliacoes where id = v_b), 'avaliações: sem professor, descartar o rascunho segue liberado');

  -- Confirmar (regra 180)
  perform t.login_uid(u_a);
  perform t.err(format($q$ select public.confirmar_avaliacao(%L, '2026-09-14', 'InBody', %L) $q$,
                v_ruim, '[{"metrica":"peso_kg","valor":651},{"metrica":"massa_gordura_kg","valor":23}]'), 'medida_invalida');
  perform t.err(format($q$ select public.confirmar_avaliacao(%L, null, 'InBody', %L) $q$, v_ruim, v_ok), 'data_exame_obrigatoria');
  perform public.descartar_avaliacao(v_ruim);
  perform t.ok(not exists (select 1 from public.avaliacoes where id = v_ruim), 'avaliações: descartar apaga o rascunho');
  perform t.ok(public.cota_leitura_avaliacoes() ->> 'usados' = '5', 'avaliações: descartar não devolve a cota');

  -- o app devolve o que mostrou, sem as faixas; troca só o IMC e o peso
  select jsonb_agg(jsonb_build_object('metrica', metrica, 'valor',
           case metrica when 'imc' then 26.0 when 'peso_kg' then 66.1 when 'massa_magra_kg' then 99 else valor end))
    into v_conf from public.avaliacao_medidas where avaliacao_id = v_rasc;
  perform public.confirmar_avaliacao(v_rasc, '2026-09-14', 'InBody 270', v_conf);
  perform t.ok((select status = 'confirmada' and confirmado_em is not null and altura_exame_cm is null and aparelho = 'InBody 270'
                  from public.avaliacoes where id = v_rasc), 'avaliações: confirmar vale o exame e descarta a altura de conferência');
  perform t.ok(t.av_origem(v_rasc, 'imc') = 'digitado' and t.av_origem(v_rasc, 'peso_kg') = 'digitado'
               and t.av_origem(v_rasc, 'gordura_pct') = 'lido', 'avaliações: valor corrigido vira "digitado", o resto segue "lido"');
  perform t.ok(t.av_valor(v_rasc, 'massa_magra_kg') = 43.2 and t.av_origem(v_rasc, 'massa_magra_kg') = 'calculado'
               and t.av_valor(v_rasc, 'agua_pct') = 46.6, 'avaliações: confirmar recalcula os derivados');
  perform t.ok((select faixa_min = 44.6 from public.avaliacao_medidas where avaliacao_id = v_rasc and metrica = 'peso_kg')
               and (select escala = 'nivel_1_20' from public.avaliacao_medidas where avaliacao_id = v_rasc and metrica = 'gordura_visceral'),
               'avaliações: confirmar sem mandar a faixa mantém a do aparelho');
  perform t.err(format($q$ select public.confirmar_avaliacao(%L, '2026-09-14', null, %L) $q$, v_rasc, v_conf), 'avaliacao_ja_confirmada');
  perform t.err(format($q$ select public.descartar_avaliacao(%L) $q$, v_rasc), 'avaliacao_ja_confirmada');
  perform t.login_uid(u_pa);
  perform t.ok(exists (select 1 from public.avaliacoes where id = v_rasc), 'avaliações: depois de confirmado, o professor vê');

  -- Comparativo (regras 183 e 186): base = InBody de 14/09, atual = Tanita de ontem
  perform t.login_uid(u_a);
  perform t.ok((select count(*) from public.comparar_avaliacoes(v_rasc, v_man2)) = 8, 'comparativo: 8 medidas');
  perform t.ok((select string_agg(metrica, ',' order by ordem) from public.comparar_avaliacoes(v_rasc, v_man2))
               = 'gordura_pct,musculo_esqueletico_kg,massa_gordura_kg,massa_magra_kg,peso_kg,agua_pct,tmb_kcal,gordura_visceral',
               'comparativo: as 8 medidas na ordem da regra 186');
  select * into r from public.comparar_avaliacoes(v_rasc, v_man2) where metrica = 'massa_gordura_kg';
  perform t.ok(r.valor_base = 22.9 and r.valor_atual = 17 and r.variacao = -5.9 and r.aparelhos_diferentes,
               'comparativo: base, atual e variação; InBody 270 x Tanita são aparelhos diferentes');
  select * into r from public.comparar_avaliacoes(v_rasc, v_man2) where metrica = 'tmb_kcal';
  perform t.ok(r.valor_base = 1281 and r.valor_atual is null and r.variacao is null, 'comparativo: medida ausente fica vazia');
  perform t.ok((select bool_and(aparelhos_diferentes) from public.comparar_avaliacoes(v_man1, v_man2)),
               'comparativo: exame sem aparelho conta como aparelho diferente');
  perform t.ok((select not bool_or(aparelhos_diferentes) from public.comparar_avaliacoes(v_man2, v_man2)),
               'comparativo: mesmo aparelho, sem aviso');
  v_c := public.criar_rascunho_avaliacao(t.today(), 'X', null, v_ok);
  perform t.err(format($q$ select * from public.comparar_avaliacoes(%L, %L) $q$, v_rasc, v_c), 'avaliacao_nao_encontrada');

  perform t.ok((select string_agg(avaliacao_id::text, ',' order by data_exame) from public.serie_avaliacoes(v_rasc, v_man2))
               = concat_ws(',', v_rasc, v_man1, v_man2), 'série: exames confirmados entre o base e o atual, em ordem');
  select * into r from public.serie_avaliacoes(v_rasc, v_man2) where avaliacao_id = v_rasc;
  perform t.ok(r.variacao_gordura_kg = 0 and r.variacao_magra_kg = 0, 'série: o base tem variação zero');
  select * into r from public.serie_avaliacoes(v_rasc, v_man2) where avaliacao_id = v_man1;
  perform t.ok(r.massa_gordura_kg = 20 and r.massa_magra_kg = 50 and r.variacao_gordura_kg = -2.9 and r.variacao_magra_kg = 6.8,
               'série: valores e variação em kg desde o base');
  perform t.ok((select count(*) from public.serie_avaliacoes(v_man1, v_man2)) = 2, 'série: começa no base escolhido');

  perform t.login_uid(u_pa);
  perform t.ok((select count(*) from public.comparar_avaliacoes(v_rasc, v_man2)) = 8
               and (select count(*) from public.serie_avaliacoes(v_rasc, v_man2)) = 3, 'comparativo: o professor do aluno também compara');
  perform t.login_uid(u_pb);
  perform t.err(format($q$ select * from public.comparar_avaliacoes(%L, %L) $q$, v_rasc, v_man2), 'avaliacao_nao_encontrada');
  perform t.ok((select count(*) from public.serie_avaliacoes(v_rasc, v_man2)) = 0, 'série: outro professor não vê nada');

  -- Funções internas fora do alcance do app
  perform t.su();
  perform t.ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                            where n.nspname = 'private' and p.proname like 'avaliacao%'
                              and has_function_privilege('authenticated', p.oid, 'execute')),
               'avaliações: funções internas sem EXECUTE para o app');

  -- Excluir a conta apaga avaliações, medidas e uso (regras 53 e 120)
  perform t.login_uid(u_a);
  perform public.delete_my_account();
  perform t.su();
  perform t.ok(not exists (select 1 from public.avaliacoes where aluno_id = u_a)
               and not exists (select 1 from public.avaliacao_medidas where avaliacao_id in (v_rasc, v_man1, v_man2, v_c))
               and not exists (select 1 from public.avaliacoes_uso where aluno_id = u_a),
               'avaliações: excluir a conta apaga exames, medidas e cota');
end $$;

-- ---------------------------------------------------------------------
-- 17. Arquivar aluno ativo e excluir aluno que não aceitou o convite (regra 189)
-- ---------------------------------------------------------------------
create function t.ar_conta(p_uid uuid, p_email text, p_papel text default 'aluno') returns uuid
language plpgsql as $$
begin
  insert into auth.users (id, email, email_confirmed_at) values (p_uid, p_email, now());
  if p_papel = 'professor' then update public.profiles set role = 'professor' where id = p_uid; end if;
  return p_uid;
end $$;
create function t.ar_vinculo(p_teacher uuid, p_user uuid, p_nome text) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into public.students (teacher_id, user_id, name, status, linked_at)
  values (p_teacher, p_user, p_nome, 'active', now()) returning id into v;
  return v;
end $$;

do $$
declare
  u_pa uuid := '00000000-0000-0000-0000-0000000189a1'; u_pb uuid := '00000000-0000-0000-0000-0000000189a2';
  u_a  uuid := '00000000-0000-0000-0000-0000000189b1'; u_b  uuid := '00000000-0000-0000-0000-0000000189b2';
  u_c  uuid := '00000000-0000-0000-0000-0000000189b3';
  s_a uuid; s_b uuid; s_c uuid; s_c2 uuid; s_sw uuid;
  s_sem uuid; s_pend uuid; s_trein uuid; s_corrida uuid;
  w_a uuid; w_ag uuid; w_t uuid; w_t2 uuid; d_a uuid; r jsonb; v_tok text;
begin
  perform t.su();
  perform t.ar_conta(u_pa, 'pa@ar.com', 'professor');
  perform t.ar_conta(u_pb, 'pb@ar.com', 'professor');
  perform t.ar_conta(u_a, 'a@ar.com');
  perform t.ar_conta(u_b, 'b@ar.com');
  perform t.ar_conta(u_c, 'c@ar.com');
  s_a := t.ar_vinculo(u_pa, u_a, 'Ana Ar');
  s_b := t.ar_vinculo(u_pa, u_b, 'Bia Ar');

  -- treino ativo, agendado e uma marcação da Ana
  perform t.login_uid(u_pa);
  w_a := public.save_workout(s_a, null, jsonb_build_object('name', 'Atual', 'start_date', t.today(), 'weeks', 8,
    'days', jsonb_build_array(t.day(null, 'Peito', array[t.item('Supino reto com barra', 4, '10')]))));
  w_ag := public.save_workout(s_a, null, jsonb_build_object('name', 'Agendado', 'start_date', t.today() + 70, 'weeks', 4,
    'days', jsonb_build_array(t.day(null, 'Costas', array[t.item('Supino reto com barra', 3, '12')]))));
  d_a := t.dayid(w_a, 'A');
  perform t.login_uid(u_a);
  perform public.mark_done(d_a, t.today(), gen_random_uuid());

  -- ===== Arquivar =====
  -- papel errado e professor de outro aluno
  perform t.login_uid(u_a);
  perform t.err(format($q$ select public.archive_student(%L) $q$, s_a), 'forbidden');
  perform t.login('admin');
  perform t.err(format($q$ select public.archive_student(%L) $q$, s_a), 'forbidden');
  perform t.login_uid(u_pb);
  perform t.err(format($q$ select public.archive_student(%L) $q$, s_a), 'student_not_found');
  perform t.anon();
  perform t.err(format($q$ select public.archive_student(%L) $q$, s_a), 'permission denied');

  perform t.login_uid(u_pa);
  perform public.archive_student(s_a);
  perform t.su();
  perform t.ok((select status = 'archived' and archive_reason = 'archived_by_teacher' and archived_at is not null
                       and user_id = u_a from public.students where id = s_a), 'regra 189: arquivar vira archived/archived_by_teacher');
  perform t.ok((select count(*) from public.workouts where student_id = s_a) = 2
               and (select count(*) from public.completions where student_id = s_a) = 1,
               'regra 189: arquivar não apaga treino nem marcações');

  -- professor: vê na lista como arquivado, sem ler o treino
  perform t.login_uid(u_pa);
  perform public.archive_student(s_a);  -- toque duplo: nada muda
  perform t.ok((select list_status = 'arquivado' and link_status = 'archived' and archived_at is not null
                       and current_workout_id is null and scheduled_workout_id is null and last_done_on is null
                  from public.teacher_student_list where student_id = s_a),
               'regra 189: lista devolve arquivado, com a data e sem o treino');
  perform t.ok((select count(*) from public.teacher_student_list where link_status = 'archived') = 1,
               'regra 189: contagem de arquivados do professor');
  perform t.ok(not exists (select 1 from public.workouts where student_id = s_a)
               and not exists (select 1 from public.completions where student_id = s_a)
               and not exists (select 1 from public.profiles where id = u_a),
               'regra 189: professor não lê treino, marcações nem perfil do arquivado');
  perform t.ok(not exists (select 1 from public.student_exercise_loads where user_id = u_a)
               and not exists (select 1 from public.load_history where user_id = u_a)
               and not exists (select 1 from public.avaliacoes where aluno_id = u_a),
               'regra 189: professor não lê cargas nem avaliações do arquivado');
  perform t.err(format($q$ select public.save_workout(%L, null, %L::jsonb) $q$, s_a,
    jsonb_build_object('name', 'X', 'start_date', t.today() + 1, 'weeks', 4,
      'days', jsonb_build_array(t.day(null, 'A', array[t.item('Supino reto com barra', 3, '10')])))), 'student_not_found');
  perform t.login_uid(u_pb);
  perform t.ok(not exists (select 1 from public.teacher_student_list where student_id = s_a)
               and not exists (select 1 from public.students where id = s_a), 'outro professor não vê o arquivado');

  -- aluno: sem acesso ao treino e sem vínculo ativo ("Você ainda não tem um professor")
  perform t.login_uid(u_a);
  perform t.ok(not exists (select 1 from public.students where user_id = u_a and status = 'active'),
               'regra 189: aluno arquivado fica sem vínculo ativo');
  perform t.ok(not exists (select 1 from public.workouts where student_id = s_a)
               and not exists (select 1 from public.completions where student_id = s_a),
               'regra 189: aluno arquivado não lê o treino nem as marcações');
  perform t.ok(not exists (select 1 from public.workout_days where workout_id = w_a)
               and not exists (select 1 from public.workout_exercises where day_id = d_a),
               'regra 189: aluno arquivado não lê fichas nem exercícios');
  perform t.err(format($q$ select public.mark_done(%L, %L, gen_random_uuid()) $q$, d_a, t.today()), 'no_teacher_link');

  -- só vínculo ativo se arquiva
  perform t.login_uid(u_pa);
  s_sem := (public.create_student('Sem Convite Ar') ->> 'student_id')::uuid;
  perform t.err(format($q$ select public.archive_student(%L) $q$, s_sem), 'student_not_active');

  -- ===== Reativar =====
  perform t.login_uid(u_pb);
  perform t.err(format($q$ select public.unarchive_student(%L) $q$, s_a), 'student_not_found');
  perform t.login_uid(u_a);
  perform t.err(format($q$ select public.unarchive_student(%L) $q$, s_a), 'forbidden');
  perform t.login_uid(u_pa);
  perform t.err(format($q$ select public.unarchive_student(%L) $q$, s_b), 'student_not_found');
  perform public.unarchive_student(s_a);
  perform t.ok((select list_status = 'ativo' and link_status = 'active' and archived_at is null
                       and current_workout_id = w_a and scheduled_workout_id = w_ag and last_done_on = t.today()
                  from public.teacher_student_list where student_id = s_a),
               'regra 189: reativar volta a ativo com treino, agendado e marcações');
  perform t.su();
  perform t.ok((select archive_reason is null from public.students where id = s_a), 'reativar limpa o motivo');
  perform t.login_uid(u_a);
  perform t.ok((select count(*) from public.workouts where student_id = s_a) = 1, 'aluno reativado volta a ver o treino ativo');
  perform t.login_uid(u_pa);
  perform t.err(format($q$ select public.unarchive_student(%L) $q$, s_a), 'student_not_found');

  -- reativar com outro professor ativo: erro, nada muda
  perform public.archive_student(s_a);
  perform t.su();
  -- conta bloqueada não volta
  update public.profiles set status = 'blocked' where id = u_a;
  perform t.login_uid(u_pa);
  perform t.err(format($q$ select public.unarchive_student(%L) $q$, s_a), 'student_unavailable');
  perform t.su();
  update public.profiles set status = 'active' where id = u_a;
  -- recadastrada pelo mesmo professor e já ativa de novo
  s_c := t.ar_vinculo(u_pa, u_a, 'Ana de novo');
  perform t.login_uid(u_pa);
  perform t.err(format($q$ select public.unarchive_student(%L) $q$, s_a), 'student_already_listed');
  perform t.su();
  delete from public.students where id = s_c;
  s_c := t.ar_vinculo(u_pb, u_a, 'Ana com PB');
  perform t.login_uid(u_pa);
  perform t.err(format($q$ select public.unarchive_student(%L) $q$, s_a), 'student_has_other_teacher');
  perform t.ok((select list_status = 'arquivado' from public.teacher_student_list where student_id = s_a),
               'reativar recusado: segue arquivado');

  -- arquivado por troca de professor segue invisível ao professor anterior
  perform t.su();
  s_sw := t.ar_vinculo(u_pa, u_c, 'Caio Ar');
  update public.students set status = 'archived', archived_at = now(), archive_reason = 'teacher_switch' where id = s_sw;
  s_c2 := t.ar_vinculo(u_pb, u_c, 'Caio com PB');
  perform t.login_uid(u_pa);
  perform t.ok(not exists (select 1 from public.students where id = s_sw)
               and not exists (select 1 from public.teacher_student_list where student_id = s_sw),
               'regra 189: arquivado por troca de professor segue invisível');
  perform t.err(format($q$ select public.unarchive_student(%L) $q$, s_sw), 'student_not_found');
  perform t.err(format($q$ select public.archive_student(%L) $q$, s_sw), 'student_not_found');
  perform t.err(format($q$ select public.delete_student(%L) $q$, s_sw), 'student_not_found');

  -- conta que virou professor: não volta como aluno
  perform t.su();
  delete from public.students where id = s_c;
  update public.students set status = 'archived', archived_at = now(), archive_reason = 'became_teacher'
   where user_id = u_a and status = 'active';
  update public.profiles set role = 'professor' where id = u_a;
  perform t.login_uid(u_pa);
  perform t.err(format($q$ select public.unarchive_student(%L) $q$, s_a), 'student_unavailable');

  -- ===== Excluir =====
  perform t.login_uid(u_pa);
  -- sem convite
  perform t.err(format($q$ select public.delete_student(%L) $q$, s_b), 'student_already_active');
  perform t.err(format($q$ select public.delete_student(%L) $q$, s_a), 'student_already_active');
  perform t.login_uid(u_pb);
  perform t.err(format($q$ select public.delete_student(%L) $q$, s_sem), 'student_not_found');
  perform t.login_uid(u_b);
  perform t.err(format($q$ select public.delete_student(%L) $q$, s_sem), 'forbidden');
  perform t.login_uid(u_pa);
  perform public.delete_student(s_sem);
  perform t.su();
  perform t.ok(not exists (select 1 from public.students where id = s_sem), 'regra 189: excluir aluno sem convite');

  -- convite pendente, com treino ativo e agendado e aviso já visto
  perform t.login_uid(u_pa);
  s_trein := (public.create_student('Com Treino Ar', 'trein@ar.com') ->> 'student_id')::uuid;
  r := public.send_student_invite(s_trein);
  w_t := public.save_workout(s_trein, null, jsonb_build_object('name', 'Antes', 'start_date', t.today(), 'weeks', 8,
    'days', jsonb_build_array(t.day(null, 'A', array[t.item('Supino reto com barra', 4, '10')]))));
  w_t2 := public.save_workout(s_trein, null, jsonb_build_object('name', 'Depois', 'start_date', t.today() + 70, 'weeks', 4,
    'days', jsonb_build_array(t.day(null, 'A', array[t.item('Supino reto com barra', 3, '10')]))));
  perform t.su();
  insert into public.workout_seen (user_id, workout_id) values (u_b, w_t);
  perform t.login_uid(u_pa);
  perform public.delete_student(s_trein);
  perform t.su();
  perform t.ok(not exists (select 1 from public.students where id = s_trein)
               and not exists (select 1 from public.workouts where id in (w_t, w_t2))
               and not exists (select 1 from public.workout_days where workout_id in (w_t, w_t2))
               and not exists (select 1 from public.invites where student_id = s_trein)
               and not exists (select 1 from public.workout_seen where workout_id in (w_t, w_t2)),
               'regra 189: excluir apaga vínculo, treinos, fichas, convites e avisos');
  perform t.ok((select count(*) from public.profiles where id = u_b) = 1, 'excluir não apaga conta nenhuma');
  perform t.anon();
  perform t.ok((public.get_invite_preview(r ->> 'token') ->> 'state') = 'invalid', 'regra 189: o link do excluído deixa de valer');

  -- convite pendente sem treino, expirado e recusado também se excluem
  perform t.login_uid(u_pa);
  s_pend := (public.create_student('Pendente Ar') ->> 'student_id')::uuid;
  perform public.send_student_invite(s_pend);
  perform public.delete_student(s_pend);
  perform t.ok(not exists (select 1 from public.teacher_student_list where student_id = s_pend), 'regra 189: excluir com convite pendente, sem treino');
  s_pend := (public.create_student('Expirado Ar') ->> 'student_id')::uuid;
  r := public.send_student_invite(s_pend);
  perform t.su();
  update public.invites set expires_at = now() - interval '1 day' where id = (r ->> 'invite_id')::uuid;
  perform t.login_uid(u_pa);
  perform t.ok((select list_status = 'convite_expirado' from public.teacher_student_list where student_id = s_pend), 'expirado antes de excluir');
  perform public.delete_student(s_pend);
  perform t.ok(not exists (select 1 from public.teacher_student_list where student_id = s_pend), 'regra 189: excluir com convite expirado');
  s_pend := (public.create_student('Pend Ar') ->> 'student_id')::uuid;
  r := public.send_student_invite(s_pend);
  perform t.su();
  update public.invites set status = 'declined', declined_at = now() where id = (r ->> 'invite_id')::uuid;
  perform t.login_uid(u_pa);
  perform t.ok((select list_status = 'convite_recusado' from public.teacher_student_list where student_id = s_pend), 'recusado antes de excluir');
  perform public.delete_student(s_pend);
  perform t.ok(not exists (select 1 from public.teacher_student_list where student_id = s_pend), 'regra 189: excluir aluno com convite recusado');

  -- aluno que aceitou durante a confirmação: student_already_active, nada apagado
  s_corrida := (public.create_student('Corrida Ar', 'corrida@ar.com') ->> 'student_id')::uuid;
  v_tok := public.send_student_invite(s_corrida) ->> 'token';
  perform t.su();
  perform t.ar_conta('00000000-0000-0000-0000-0000000189b4', 'corrida@ar.com');
  perform t.login_uid('00000000-0000-0000-0000-0000000189b4');
  perform public.accept_student_invite(v_tok);
  perform t.login_uid(u_pa);
  perform t.err(format($q$ select public.delete_student(%L) $q$, s_corrida), 'student_already_active');
  perform t.ok((select link_status = 'active' from public.teacher_student_list where student_id = s_corrida),
               'regra 189: quem acabou de aceitar não é excluído');
  perform t.err($q$ select public.delete_student('00000000-0000-0000-0000-000000000000') $q$, 'student_not_found');

  -- funções fora do alcance de anon
  perform t.su();
  perform t.ok(not has_function_privilege('anon', 'public.archive_student(uuid)', 'execute')
               and not has_function_privilege('anon', 'public.unarchive_student(uuid)', 'execute')
               and not has_function_privilege('anon', 'public.delete_student(uuid)', 'execute')
               and has_function_privilege('authenticated', 'public.delete_student(uuid)', 'execute'),
               'regra 189: EXECUTE só para authenticated');
end $$;

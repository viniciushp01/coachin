-- =====================================================================
-- 0019 · Avaliações físicas (bioimpedância), regras 178 a 186 (#170)
-- =====================================================================
-- Só o aluno envia ou digita; o professor só lê os exames CONFIRMADOS de
-- alunos vinculados (regras 178, 180 e 181). O arquivo nunca chega ao banco
-- (regra 179): a Edge Function da fatia 2 lê o exame e grava só os números,
-- como rascunho, por criar_rascunho_avaliacao.
--
-- Desenho:
--  * avaliacao_metricas: catálogo fechado das medidas da regra 182, com a
--    unidade padrão, as unidades aceitas e a faixa plausível (validação).
--  * avaliacoes: um exame por linha, por CONTA do aluno (segue o aluno entre
--    professores, como o perfil e as cargas).
--  * avaliacao_medidas: uma linha por medida presente (aparelhos trazem
--    medidas diferentes; medida ausente = sem linha, nada inventado).
--  * avaliacoes_uso: leituras por IA no mês (regra 184; não diminui).
--  * Derivados (massa magra e % de água) calculados aqui, nunca pela IA,
--    quando o exame não traz; ficam com origem_valor = 'calculado'.
--  * Rascunho: valor suspeito vira ALERTA na linha (o aluno corrige na
--    revisão). Confirmar e digitar: valor fora do plausível é RECUSADO.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Configuração ajustável sem mudar código (regra 184: limite de 5)
-- Ajuste: update private.configuracoes set valor = N where chave = '...';
-- ---------------------------------------------------------------------
create table private.configuracoes (
  chave text primary key,
  valor integer not null
);
insert into private.configuracoes values ('avaliacoes_limite_mensal', 5);
revoke all on private.configuracoes from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Catálogo de medidas (regra 182)
-- ---------------------------------------------------------------------
create table public.avaliacao_metricas (
  metrica          text primary key,
  unidade          text not null,               -- unidade padrão gravada ao confirmar
  unidades_aceitas text[] not null,             -- minúsculas; outra unidade lida vira alerta
  min_plausivel    numeric not null,
  max_plausivel    numeric not null,
  ordem            integer not null unique,
  check (min_plausivel < max_plausivel)
);

insert into public.avaliacao_metricas values
  ('peso_kg',                  'kg',   '{kg}',               20,   300,  1),
  ('imc',                      '',     '{"",kg/m2,kg/m²}',    8,    80,  2),
  ('gordura_pct',              '%',    '{%}',                 3,    70,  3),
  ('musculo_esqueletico_kg',   'kg',   '{kg}',                5,    80,  4),
  ('musculo_total_kg',         'kg',   '{kg}',               10,   150,  5),
  ('massa_gordura_kg',         'kg',   '{kg}',                1,   200,  6),
  ('massa_magra_kg',           'kg',   '{kg}',               10,   150,  7),
  ('agua_total_l',             'L',    '{l,litros}',          5,   100,  8),
  ('agua_pct',                 '%',    '{%}',                 3,    70,  9),
  ('proteina_kg',              'kg',   '{kg}',                1,    30, 10),
  ('minerais_kg',              'kg',   '{kg}',              0.5,    10, 11),
  ('tmb_kcal',                 'kcal', '{kcal}',            500,  4000, 12),
  ('gordura_visceral',         '',     '{"",nível,nivel,cm2,cm²}', 0, 300, 13),
  ('rcq',                      '',     '{""}',              0.4,     2, 14),
  ('grau_obesidade_pct',       '%',    '{%}',                30,   300, 15),
  ('pontuacao',                '',     '{"",pontos}',         0,   150, 16),
  ('peso_ideal_kg',            'kg',   '{kg}',               20,   300, 17),
  ('controle_peso_kg',         'kg',   '{kg}',             -150,   150, 18),
  ('controle_gordura_kg',      'kg',   '{kg}',             -150,   150, 19),
  ('controle_muscular_kg',     'kg',   '{kg}',              -50,    50, 20),
  ('massa_magra_braco_dir_kg', 'kg',   '{kg}',              0.1,    60, 21),
  ('massa_magra_braco_esq_kg', 'kg',   '{kg}',              0.1,    60, 22),
  ('massa_magra_tronco_kg',    'kg',   '{kg}',              0.1,    60, 23),
  ('massa_magra_perna_dir_kg', 'kg',   '{kg}',              0.1,    60, 24),
  ('massa_magra_perna_esq_kg', 'kg',   '{kg}',              0.1,    60, 25),
  ('gordura_braco_dir_kg',     'kg',   '{kg}',                0,    60, 26),
  ('gordura_braco_esq_kg',     'kg',   '{kg}',                0,    60, 27),
  ('gordura_tronco_kg',        'kg',   '{kg}',                0,    60, 28),
  ('gordura_perna_dir_kg',     'kg',   '{kg}',                0,    60, 29),
  ('gordura_perna_esq_kg',     'kg',   '{kg}',                0,    60, 30);

-- ---------------------------------------------------------------------
-- Exames
-- ---------------------------------------------------------------------
create table public.avaliacoes (
  id              uuid primary key default gen_random_uuid(),
  aluno_id        uuid not null references public.profiles (id) on delete cascade,
  data_exame      date,                         -- pode faltar só no rascunho
  aparelho        text check (aparelho is null or length(aparelho) between 1 and 80),
  -- Altura lida do exame, só para conferir com o perfil na revisão; apagada
  -- ao confirmar (não é medida guardada, regra 182).
  altura_exame_cm numeric(5, 1) check (altura_exame_cm is null or altura_exame_cm between 50 and 250),
  origem          text not null check (origem in ('ia', 'manual')),
  status          text not null default 'rascunho' check (status in ('rascunho', 'confirmada')),
  criado_em       timestamptz not null default now(),
  confirmado_em   timestamptz,
  check ((status = 'confirmada') = (confirmado_em is not null)),
  check (status = 'rascunho' or data_exame is not null),
  check (status = 'rascunho' or altura_exame_cm is null),
  check (origem = 'ia' or status = 'confirmada')   -- digitado nasce confirmado (regra 180)
);
create index avaliacoes_aluno_idx on public.avaliacoes (aluno_id, data_exame);

create table public.avaliacao_medidas (
  avaliacao_id uuid not null references public.avaliacoes (id) on delete cascade,
  metrica      text not null references public.avaliacao_metricas (metrica),
  valor        numeric not null check (abs(valor) < 100000),
  unidade      text not null check (length(unidade) <= 20),
  origem_valor text not null check (origem_valor in ('lido', 'calculado', 'digitado')),
  faixa_min    numeric,                         -- faixa de referência do próprio aparelho
  faixa_max    numeric,
  escala       text check (escala is null or length(escala) between 1 and 40),
  alerta       text check (alerta in ('fora_do_plausivel', 'unidade_estranha', 'soma_nao_confere')),
  primary key (avaliacao_id, metrica),
  check (faixa_min is null or faixa_max is null or faixa_min <= faixa_max)
);
create index avaliacao_medidas_metrica_idx on public.avaliacao_medidas (metrica);

create table public.avaliacoes_uso (
  aluno_id uuid not null references public.profiles (id) on delete cascade,
  mes      date not null check (extract(day from mes) = 1),
  qtd       integer not null default 0 check (qtd >= 0),        -- leituras reservadas
  rascunhos integer not null default 0 check (rascunhos between 0 and qtd), -- rascunhos criados com elas
  primary key (aluno_id, mes)
);

-- ---------------------------------------------------------------------
-- RLS: aluno lê o que é dele; professor lê só confirmados de alunos
-- vinculados (mesma função do perfil de saúde, regra 91). Ninguém escreve
-- direto: só pelas funções abaixo.
-- ---------------------------------------------------------------------
alter table public.avaliacao_metricas enable row level security;
alter table public.avaliacoes         enable row level security;
alter table public.avaliacao_medidas  enable row level security;
alter table public.avaliacoes_uso     enable row level security;

create policy avaliacao_metricas_select on public.avaliacao_metricas
  for select to authenticated using (private.my_role() is not null);
create policy avaliacoes_select_aluno on public.avaliacoes
  for select to authenticated
  using (aluno_id = (select auth.uid()) and (select private.my_role()) = 'aluno');
create policy avaliacoes_select_professor on public.avaliacoes
  for select to authenticated
  using (status = 'confirmada' and private.is_teacher_of_user(aluno_id));
-- A medida segue a visibilidade do exame (o exists respeita a RLS acima).
create policy avaliacao_medidas_select on public.avaliacao_medidas
  for select to authenticated
  using (exists (select 1 from public.avaliacoes a where a.id = avaliacao_id));
create policy avaliacoes_uso_select_own on public.avaliacoes_uso
  for select to authenticated
  using (aluno_id = (select auth.uid()) and (select private.my_role()) = 'aluno');

revoke all on public.avaliacao_metricas, public.avaliacoes, public.avaliacao_medidas,
              public.avaliacoes_uso
  from anon, authenticated;
grant select on public.avaliacao_metricas, public.avaliacoes, public.avaliacao_medidas,
                public.avaliacoes_uso
  to authenticated;

-- ---------------------------------------------------------------------
-- Helpers internos (sem EXECUTE para o app)
-- ---------------------------------------------------------------------

-- Aluno logado com vínculo ativo (regra 91: dado de saúde só com professor).
create or replace function private.avaliacao_exigir_aluno(p_exigir_vinculo boolean) returns uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if private.my_role() is distinct from 'aluno' then raise exception 'forbidden'; end if;
  if p_exigir_vinculo and private.my_active_link() is null then raise exception 'no_teacher_link'; end if;
  return auth.uid();
end $$;

create or replace function private.avaliacao_aparelho(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := nullif(btrim(coalesce(p, '')), '');
begin
  if length(v) > 80 then raise exception 'aparelho_invalido'; end if;
  return v;
end $$;

create or replace function private.avaliacao_data(p date, p_uid uuid) returns date
language plpgsql stable security definer set search_path = public as $$
begin
  if p is null then raise exception 'data_exame_obrigatoria'; end if;
  if p < date '2000-01-01' or p > private.user_today(p_uid) then raise exception 'data_exame_invalida'; end if;
  return p;
end $$;

-- Grava as medidas enviadas. p_modo:
--   'rascunho'  : leitura da IA; origem 'lido', guarda a unidade lida.
--   'digitar'   : valores digitados; origem 'digitado', unidade padrão.
--   'confirmar' : revisão do rascunho; substitui as medidas. Valor igual ao
--                 que estava mantém a origem ('lido'/'calculado'); valor
--                 mudado ou novo vira 'digitado'; medida que não veio é
--                 apagada. Faixa e escala que não vierem (chave ausente)
--                 ficam as do aparelho.
-- Formato: [{"metrica", "valor" (número), "unidade"?, "faixa_min"?,
--            "faixa_max"?, "escala"?}, ...]
create or replace function private.avaliacao_gravar_medidas(p_avaliacao uuid, p_medidas jsonb, p_modo text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_antes jsonb := '{}';
  e jsonb; v_m text; v_val numeric; v_ant jsonb; v_cat public.avaliacao_metricas;
  v_min numeric; v_max numeric; v_esc text; v_uni text; v_origem text;
begin
  if p_medidas is null or jsonb_typeof(p_medidas) <> 'array' then raise exception 'medida_invalida'; end if;
  if jsonb_array_length(p_medidas) = 0 then raise exception 'medidas_vazias'; end if;

  if p_modo = 'confirmar' then
    select coalesce(jsonb_object_agg(metrica, jsonb_build_object(
             'valor', valor, 'origem', origem_valor, 'faixa_min', faixa_min,
             'faixa_max', faixa_max, 'escala', escala, 'unidade', unidade, 'alerta', alerta)), '{}')
      into v_antes from public.avaliacao_medidas where avaliacao_id = p_avaliacao;
    delete from public.avaliacao_medidas where avaliacao_id = p_avaliacao;
  end if;

  for e in select * from jsonb_array_elements(p_medidas) loop
    if jsonb_typeof(e) <> 'object' then raise exception 'medida_invalida'; end if;
    v_m := e ->> 'metrica';
    select * into v_cat from public.avaliacao_metricas where metrica = v_m;
    if v_cat.metrica is null then raise exception 'metrica_invalida'; end if;
    if jsonb_typeof(e -> 'valor') is distinct from 'number' then raise exception 'medida_invalida'; end if;
    v_val := round((e ->> 'valor')::numeric, 3);
    if abs(v_val) >= 100000 then raise exception 'medida_invalida'; end if;
    if coalesce(jsonb_typeof(e -> 'faixa_min'), 'null') not in ('number', 'null')
       or coalesce(jsonb_typeof(e -> 'faixa_max'), 'null') not in ('number', 'null')
       or coalesce(jsonb_typeof(e -> 'escala'), 'null') not in ('string', 'null')
       or coalesce(jsonb_typeof(e -> 'unidade'), 'null') not in ('string', 'null') then
      raise exception 'medida_invalida';
    end if;

    v_ant := v_antes -> v_m;
    -- Derivado que era 'calculado' não se edita na revisão (o Figma o mostra
    -- como texto): o valor reenviado pelo app é ignorado e recalculado.
    if p_modo = 'confirmar' and v_m in ('massa_magra_kg', 'agua_pct') and v_ant ->> 'origem' = 'calculado' then
      continue;
    end if;
    v_min := round(case when e ? 'faixa_min' then (e ->> 'faixa_min')::numeric else (v_ant ->> 'faixa_min')::numeric end, 3);
    v_max := round(case when e ? 'faixa_max' then (e ->> 'faixa_max')::numeric else (v_ant ->> 'faixa_max')::numeric end, 3);
    v_esc := case when e ? 'escala' then nullif(btrim(e ->> 'escala'), '') else v_ant ->> 'escala' end;
    if (v_min is not null and v_max is not null and v_min > v_max)
       or abs(coalesce(v_min, 0)) >= 100000 or abs(coalesce(v_max, 0)) >= 100000
       or length(v_esc) > 40 then
      raise exception 'medida_invalida';
    end if;

    if p_modo = 'rascunho' then
      v_uni := coalesce(nullif(btrim(e ->> 'unidade'), ''), v_cat.unidade);
      v_origem := 'lido';
    else
      v_origem := case when p_modo = 'confirmar' and (v_ant ->> 'valor')::numeric = v_val
                       then v_ant ->> 'origem' else 'digitado' end;
      -- Valor lido com unidade estranha precisa ser corrigido na revisão
      -- (ex.: 150 lb não pode virar 150 kg calado).
      if v_ant ->> 'alerta' = 'unidade_estranha' and v_origem <> 'digitado' then
        raise exception 'unidade_nao_conferida';
      end if;
      -- Unidade lida e aceita (ex.: gordura visceral em cm²) é mantida; o
      -- resto fica na unidade padrão.
      v_uni := case when v_origem <> 'digitado' and lower(btrim(v_ant ->> 'unidade')) = any (v_cat.unidades_aceitas)
                    then v_ant ->> 'unidade' else v_cat.unidade end;
    end if;

    insert into public.avaliacao_medidas
      (avaliacao_id, metrica, valor, unidade, origem_valor, faixa_min, faixa_max, escala)
    values (p_avaliacao, v_m, v_val, left(v_uni, 20), v_origem, v_min, v_max, v_esc)
    on conflict do nothing;
    if not found then raise exception 'medida_invalida'; end if;   -- medida repetida
  end loop;
end $$;

-- Calcula massa magra (peso − massa de gordura) e % de água (água total em
-- litros ÷ peso × 100) quando o exame não traz (regra 182). Recalcula os
-- que já eram 'calculado'; não toca no que foi lido ou digitado.
create or replace function private.avaliacao_calcular(p_avaliacao uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_peso numeric; v_gord numeric; v_agua numeric;
begin
  select valor into v_peso from public.avaliacao_medidas where avaliacao_id = p_avaliacao and metrica = 'peso_kg';
  select valor into v_gord from public.avaliacao_medidas where avaliacao_id = p_avaliacao and metrica = 'massa_gordura_kg';
  select valor into v_agua from public.avaliacao_medidas where avaliacao_id = p_avaliacao and metrica = 'agua_total_l';

  if not exists (select 1 from public.avaliacao_medidas
                  where avaliacao_id = p_avaliacao and metrica = 'massa_magra_kg' and origem_valor <> 'calculado') then
    delete from public.avaliacao_medidas where avaliacao_id = p_avaliacao and metrica = 'massa_magra_kg';
    if v_peso is not null and v_gord is not null then
      insert into public.avaliacao_medidas (avaliacao_id, metrica, valor, unidade, origem_valor)
      values (p_avaliacao, 'massa_magra_kg', round(v_peso - v_gord, 2), 'kg', 'calculado');
    end if;
  end if;

  if not exists (select 1 from public.avaliacao_medidas
                  where avaliacao_id = p_avaliacao and metrica = 'agua_pct' and origem_valor <> 'calculado') then
    delete from public.avaliacao_medidas where avaliacao_id = p_avaliacao and metrica = 'agua_pct';
    if v_peso > 0 and v_agua is not null then
      insert into public.avaliacao_medidas (avaliacao_id, metrica, valor, unidade, origem_valor)
      values (p_avaliacao, 'agua_pct', round(v_agua / v_peso * 100, 1), '%', 'calculado');
    end if;
  end if;
end $$;

-- Problemas de cada medida: fora da faixa plausível, unidade estranha, e
-- peso ≠ massa de gordura + massa magra (tolerância de 0,5 kg; só quando a
-- massa magra veio do exame ou foi digitada). Um problema por medida, o
-- mais grave primeiro.
create or replace function private.avaliacao_problemas(p_avaliacao uuid)
returns table (metrica text, alerta text)
language sql stable security definer set search_path = public as $$
  select distinct on (x.metrica) x.metrica, x.alerta
  from (
    select m.metrica, 'fora_do_plausivel' as alerta, 1 as grau
      from public.avaliacao_medidas m join public.avaliacao_metricas c on c.metrica = m.metrica
     where m.avaliacao_id = p_avaliacao and m.valor not between c.min_plausivel and c.max_plausivel
    union all
    select m.metrica, 'unidade_estranha', 2
      from public.avaliacao_medidas m join public.avaliacao_metricas c on c.metrica = m.metrica
     where m.avaliacao_id = p_avaliacao and lower(btrim(m.unidade)) <> all (c.unidades_aceitas)
    union all
    select 'massa_magra_kg', 'soma_nao_confere', 3
      from public.avaliacao_medidas p
      join public.avaliacao_medidas g on g.avaliacao_id = p.avaliacao_id and g.metrica = 'massa_gordura_kg'
      join public.avaliacao_medidas l on l.avaliacao_id = p.avaliacao_id and l.metrica = 'massa_magra_kg'
     where p.avaliacao_id = p_avaliacao and p.metrica = 'peso_kg' and l.origem_valor <> 'calculado'
       and abs(p.valor - g.valor - l.valor) > 0.5
  ) x
  order by x.metrica, x.grau
$$;

-- Confirmar e digitar: exige peso e recusa valor impossível.
create or replace function private.avaliacao_exigir_valida(p_avaliacao uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.avaliacao_medidas where avaliacao_id = p_avaliacao and metrica = 'peso_kg') then
    raise exception 'peso_obrigatorio';
  end if;
  if exists (select 1 from private.avaliacao_problemas(p_avaliacao) where alerta = 'fora_do_plausivel') then
    raise exception 'medida_invalida';
  end if;
  if exists (select 1 from private.avaliacao_problemas(p_avaliacao) where alerta = 'soma_nao_confere') then
    raise exception 'medidas_inconsistentes';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Funções do aluno (escrita)
-- ---------------------------------------------------------------------

-- Digitar os valores (regra 180): nasce confirmado e não conta no limite
-- (regra 184). Exige data e peso.
create or replace function public.criar_avaliacao_manual(
  p_data_exame date, p_aparelho text, p_medidas jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_id uuid; v_data date; v_aparelho text;
begin
  v_uid := private.avaliacao_exigir_aluno(true);
  v_data := private.avaliacao_data(p_data_exame, v_uid);
  v_aparelho := private.avaliacao_aparelho(p_aparelho);
  insert into public.avaliacoes (aluno_id, data_exame, aparelho, origem, status, confirmado_em)
  values (v_uid, v_data, v_aparelho, 'manual', 'confirmada', now())
  returning id into v_id;
  perform private.avaliacao_gravar_medidas(v_id, p_medidas, 'digitar');
  perform private.avaliacao_calcular(v_id);
  perform private.avaliacao_exigir_valida(v_id);
  return v_id;
end $$;

-- Reserva uma leitura por IA no mês (regra 184). A Edge Function chama
-- ANTES de mandar o exame à IA; a leitura conta mesmo se falhar ou se o
-- rascunho for descartado. Devolve quantas ainda restam no mês.
create or replace function public.reservar_leitura_avaliacao() returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := private.avaliacao_exigir_aluno(true);
  v_mes date := date_trunc('month', private.user_today(v_uid))::date;
  v_lim integer := coalesce((select valor from private.configuracoes where chave = 'avaliacoes_limite_mensal'), 5);
  v_qtd integer;
begin
  insert into public.avaliacoes_uso as u (aluno_id, mes, qtd) values (v_uid, v_mes, 1)
  on conflict (aluno_id, mes) do update set qtd = u.qtd + 1 where u.qtd < v_lim
  returning qtd into v_qtd;
  if v_qtd is null or v_qtd > v_lim then raise exception 'limite_mensal'; end if;
  return v_lim - v_qtd;
end $$;

-- Rascunho com os números lidos pela IA (regras 179 e 180). A Edge
-- Function chama (com o JWT do aluno) depois de reservar_leitura_avaliacao:
-- cada leitura reservada no mês vale UM rascunho, então chamar direto, sem
-- reservar, dá leitura_nao_reservada (sem rascunho ilimitado e sem fugir do
-- limite). Data ou altura impossível ficam vazias para o aluno preencher;
-- valor suspeito vira alerta, não erro.
create or replace function public.criar_rascunho_avaliacao(
  p_data_exame date, p_aparelho text, p_altura_cm numeric, p_medidas jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_id uuid;
begin
  v_uid := private.avaliacao_exigir_aluno(true);
  update public.avaliacoes_uso set rascunhos = rascunhos + 1
   where aluno_id = v_uid and mes = date_trunc('month', private.user_today(v_uid))::date
     and rascunhos < qtd;
  if not found then raise exception 'leitura_nao_reservada'; end if;
  insert into public.avaliacoes (aluno_id, data_exame, aparelho, altura_exame_cm, origem, status)
  values (v_uid,
          case when p_data_exame between date '2000-01-01' and private.user_today(v_uid) then p_data_exame end,
          left(nullif(btrim(coalesce(p_aparelho, '')), ''), 80),
          case when p_altura_cm between 50 and 250 then round(p_altura_cm, 1) end,
          'ia', 'rascunho')
  returning id into v_id;
  perform private.avaliacao_gravar_medidas(v_id, p_medidas, 'rascunho');
  perform private.avaliacao_calcular(v_id);
  update public.avaliacao_medidas m set alerta = p.alerta
    from private.avaliacao_problemas(v_id) p
   where m.avaliacao_id = v_id and m.metrica = p.metrica;
  return v_id;
end $$;

-- Conferir e confirmar o rascunho (regra 180). Recebe os valores como
-- estão na revisão; valida, recalcula os derivados e só então o exame
-- passa a valer e a aparecer para o professor.
create or replace function public.confirmar_avaliacao(
  p_avaliacao_id uuid, p_data_exame date, p_aparelho text, p_medidas jsonb
) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_av public.avaliacoes; v_data date; v_aparelho text;
begin
  v_uid := private.avaliacao_exigir_aluno(true);
  select * into v_av from public.avaliacoes
   where id = p_avaliacao_id and aluno_id = v_uid for update;
  if v_av.id is null then raise exception 'avaliacao_nao_encontrada'; end if;
  if v_av.status = 'confirmada' then raise exception 'avaliacao_ja_confirmada'; end if;
  v_data := private.avaliacao_data(p_data_exame, v_uid);
  v_aparelho := private.avaliacao_aparelho(p_aparelho);

  perform private.avaliacao_gravar_medidas(v_av.id, p_medidas, 'confirmar');
  perform private.avaliacao_calcular(v_av.id);
  perform private.avaliacao_exigir_valida(v_av.id);

  update public.avaliacoes
     set data_exame = v_data, aparelho = v_aparelho, altura_exame_cm = null,
         status = 'confirmada', confirmado_em = now()
   where id = v_av.id;
end $$;

-- "Descartar e enviar outro": apaga o rascunho. Exame confirmado não se
-- exclui (ponto em aberto). A cota usada não volta (regra 184).
create or replace function public.descartar_avaliacao(p_avaliacao_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_status text;
begin
  v_uid := private.avaliacao_exigir_aluno(false);
  select status into v_status from public.avaliacoes
   where id = p_avaliacao_id and aluno_id = v_uid for update;
  if v_status is null then raise exception 'avaliacao_nao_encontrada'; end if;
  if v_status = 'confirmada' then raise exception 'avaliacao_ja_confirmada'; end if;
  delete from public.avaliacoes where id = p_avaliacao_id;
end $$;

-- ---------------------------------------------------------------------
-- Leituras (aluno e professor)
-- ---------------------------------------------------------------------

-- Cota do mês para o menu "Enviar exame" (regra 184).
create or replace function public.cota_leitura_avaliacoes() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := private.avaliacao_exigir_aluno(false);
  v_lim integer := coalesce((select valor from private.configuracoes where chave = 'avaliacoes_limite_mensal'), 5);
  v_qtd integer;
begin
  select coalesce(max(qtd), 0) into v_qtd from public.avaliacoes_uso
   where aluno_id = v_uid and mes = date_trunc('month', private.user_today(v_uid))::date;
  return jsonb_build_object('limite', v_lim, 'usados', v_qtd, 'restantes', greatest(v_lim - v_qtd, 0));
end $$;

-- Tabela do comparativo (regras 183 e 186): as 8 medidas, com o valor do
-- exame base, do atual e a variação (atual − base). aparelhos_diferentes
-- liga o aviso da regra 183; exame sem aparelho conta como diferente
-- (ponto em aberto). security invoker: só compara o que a RLS deixa ver.
create or replace function public.comparar_avaliacoes(p_base uuid, p_atual uuid)
returns table (ordem integer, metrica text, unidade text, valor_base numeric,
               valor_atual numeric, variacao numeric, aparelhos_diferentes boolean)
language plpgsql stable security invoker set search_path = public as $$
#variable_conflict use_column
declare b public.avaliacoes; a public.avaliacoes;
begin
  select * into b from public.avaliacoes x where x.id = p_base and x.status = 'confirmada';
  select * into a from public.avaliacoes x where x.id = p_atual and x.status = 'confirmada';
  if b.id is null or a.id is null or b.aluno_id <> a.aluno_id then
    raise exception 'avaliacao_nao_encontrada';
  end if;
  return query
    select k.ordem, k.metrica, c.unidade, mb.valor, ma.valor, ma.valor - mb.valor,
           (b.aparelho is null or a.aparelho is null
            or lower(btrim(b.aparelho)) <> lower(btrim(a.aparelho)))
      from (values (1, 'gordura_pct'), (2, 'musculo_esqueletico_kg'), (3, 'massa_gordura_kg'),
                   (4, 'massa_magra_kg'), (5, 'peso_kg'), (6, 'agua_pct'), (7, 'tmb_kcal'),
                   (8, 'gordura_visceral')) k (ordem, metrica)
      join public.avaliacao_metricas c on c.metrica = k.metrica
      left join public.avaliacao_medidas mb on mb.avaliacao_id = b.id and mb.metrica = k.metrica
      left join public.avaliacao_medidas ma on ma.avaliacao_id = a.id and ma.metrica = k.metrica
     order by k.ordem;
end $$;

-- Série do gráfico (regra 186): exames confirmados do aluno entre o base e
-- o atual (inclusive), por data do exame, com massa de gordura e massa
-- magra em kg e a variação desde o base. Vazia se a RLS esconder o exame.
create or replace function public.serie_avaliacoes(p_base uuid, p_atual uuid)
returns table (avaliacao_id uuid, data_exame date, massa_gordura_kg numeric, massa_magra_kg numeric,
               variacao_gordura_kg numeric, variacao_magra_kg numeric)
language sql stable security invoker set search_path = public as $$
  with b as (select * from public.avaliacoes where id = p_base and status = 'confirmada'),
       a as (select * from public.avaliacoes where id = p_atual and status = 'confirmada'),
       lim as (
         select b.aluno_id,
                least((b.data_exame, b.confirmado_em), (a.data_exame, a.confirmado_em)) as ini,
                greatest((b.data_exame, b.confirmado_em), (a.data_exame, a.confirmado_em)) as fim
           from b join a on a.aluno_id = b.aluno_id
       ),
       base as (
         select (select valor from public.avaliacao_medidas where avaliacao_id = p_base and metrica = 'massa_gordura_kg') as g,
                (select valor from public.avaliacao_medidas where avaliacao_id = p_base and metrica = 'massa_magra_kg') as l
       )
  select x.id, x.data_exame, g.valor, l.valor, g.valor - base.g, l.valor - base.l
    from lim
    join public.avaliacoes x on x.aluno_id = lim.aluno_id and x.status = 'confirmada'
                            and (x.data_exame, x.confirmado_em) between lim.ini and lim.fim
    cross join base
    left join public.avaliacao_medidas g on g.avaliacao_id = x.id and g.metrica = 'massa_gordura_kg'
    left join public.avaliacao_medidas l on l.avaliacao_id = x.id and l.metrica = 'massa_magra_kg'
   order by x.data_exame, x.confirmado_em
$$;

-- ---------------------------------------------------------------------
-- Permissões de execução
-- ---------------------------------------------------------------------
revoke all on function private.avaliacao_exigir_aluno(boolean),
                       private.avaliacao_aparelho(text),
                       private.avaliacao_data(date, uuid),
                       private.avaliacao_gravar_medidas(uuid, jsonb, text),
                       private.avaliacao_calcular(uuid),
                       private.avaliacao_problemas(uuid),
                       private.avaliacao_exigir_valida(uuid)
  from public, anon, authenticated;

revoke all on function public.criar_avaliacao_manual(date, text, jsonb),
                       public.reservar_leitura_avaliacao(),
                       public.criar_rascunho_avaliacao(date, text, numeric, jsonb),
                       public.confirmar_avaliacao(uuid, date, text, jsonb),
                       public.descartar_avaliacao(uuid),
                       public.cota_leitura_avaliacoes(),
                       public.comparar_avaliacoes(uuid, uuid),
                       public.serie_avaliacoes(uuid, uuid)
  from public, anon;
grant execute on function public.criar_avaliacao_manual(date, text, jsonb),
                          public.reservar_leitura_avaliacao(),
                          public.criar_rascunho_avaliacao(date, text, numeric, jsonb),
                          public.confirmar_avaliacao(uuid, date, text, jsonb),
                          public.descartar_avaliacao(uuid),
                          public.cota_leitura_avaliacoes(),
                          public.comparar_avaliacoes(uuid, uuid),
                          public.serie_avaliacoes(uuid, uuid)
  to authenticated;

-- =====================================================================
-- Fade Studio · paso32-plan-basico-solo-dueno.sql
--
-- 1. El plan Básico ya no incluye barberos adicionales: es solo para el
--    dueño (que atiende como barbero). Pro: hasta 5. VIP: hasta 30.
-- 2. Cuando una barbería cambia de plan, el equipo se ajusta solo:
--    · Si bajan de plan y sobran barberos, los MÁS NUEVOS pasan a
--      «pausado por plan» (no se borran: conservan historial y foto).
--    · Si suben de plan, los pausados vuelven (los más antiguos primero)
--      hasta donde alcance el cupo.
-- 3. Una persona pausada no ocupa cupo. Si el dueño la activa a mano,
--    deja de estar «pausada por plan».
-- 4. Ejecuta el ajuste ahora para todas las barberías (puede pausar
--    barberos de barberías que hoy están en un plan menor).
-- Se puede ejecutar más de una vez.
-- =====================================================================

begin;

alter table public.perfiles add column if not exists pausado_plan boolean not null default false;

-- 1. Límites por plan (barberos ADICIONALES al dueño)
create or replace function public.limite_barberos(p_plan text)
returns integer
language sql
immutable
set search_path to ''
as $$
  select case p_plan when 'basico' then 0 when 'pro' then 5 else 30 end
$$;

-- Cupo que ve el dueño en Equipo (suma cuántos están pausados)
create or replace function public.cupo_equipo()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_bar uuid;
  v_plan text;
begin
  select p.barberia_id into v_bar from public.perfiles p where p.id = auth.uid() and p.activo;
  if v_bar is null then return null; end if;
  select b.plan into v_plan from public.barberias b where b.id = v_bar;
  return jsonb_build_object(
    'plan', v_plan,
    'limite', public.limite_barberos(v_plan),
    'usados', (select count(*) from public.perfiles x where x.barberia_id = v_bar and x.rol = 'barbero' and x.activo),
    'pausados', (select count(*) from public.perfiles x where x.barberia_id = v_bar and x.pausado_plan)
  );
end $$;

-- Validación al crear o activar barberos
create or replace function public.validar_limite_barberos()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_plan text;
  v_limite int;
  v_usados int;
begin
  -- quien se activa a mano deja de estar «pausado por plan»
  if new.activo then new.pausado_plan := false; end if;

  if new.rol <> 'barbero' or not new.activo then return new; end if;
  if tg_op = 'UPDATE' and old.rol = 'barbero' and old.activo then return new; end if;

  select b.plan into v_plan from public.barberias b where b.id = new.barberia_id;
  v_limite := public.limite_barberos(v_plan);
  if v_limite is null then return new; end if;

  select count(*) into v_usados from public.perfiles x
   where x.barberia_id = new.barberia_id and x.rol = 'barbero' and x.activo and x.id <> new.id;
  if v_usados >= v_limite then
    if v_plan = 'basico' then
      raise exception 'LIMITE_PLAN: El plan Básico es solo para el dueño. Pásate a Pro para sumar hasta 5 barberos.' using errcode = 'P0001';
    elsif v_plan = 'pro' then
      raise exception 'LIMITE_PLAN: Tu plan Pro permite hasta 5 barberos adicionales. Pásate a VIP para tener barberos sin límite.' using errcode = 'P0001';
    else
      raise exception 'LIMITE_PLAN: Llegaste al tope de % barberos de tu sede. Escríbenos y lo ampliamos.', v_limite using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

-- 2. Ajusta el equipo de una barbería al cupo de su plan
create or replace function public.ajustar_equipo_a_plan(p_barberia uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_plan text;
  v_limite int;
  v_activos int;
  r record;
begin
  select b.plan into v_plan from public.barberias b where b.id = p_barberia;
  if v_plan is null then return; end if;
  v_limite := public.limite_barberos(v_plan);

  select count(*) into v_activos from public.perfiles x where x.barberia_id = p_barberia and x.rol = 'barbero' and x.activo;

  if v_limite is not null and v_activos > v_limite then
    -- sobran: se pausan los más nuevos
    for r in
      select x.id from public.perfiles x
       where x.barberia_id = p_barberia and x.rol = 'barbero' and x.activo
       order by x.creado_en desc, x.id
       limit v_activos - v_limite
    loop
      update public.perfiles set activo = false, pausado_plan = true where id = r.id;
    end loop;
  elsif v_limite is null or v_activos < v_limite then
    -- hay cupo: vuelven los pausados, los más antiguos primero
    for r in
      select x.id from public.perfiles x
       where x.barberia_id = p_barberia and x.rol = 'barbero' and x.pausado_plan and not x.activo
       order by x.creado_en, x.id
       limit coalesce(v_limite - v_activos, 1000)
    loop
      update public.perfiles set activo = true, pausado_plan = false where id = r.id;
    end loop;
  end if;
end $$;
revoke all on function public.ajustar_equipo_a_plan(uuid) from public, anon, authenticated;

create or replace function public.trg_ajustar_equipo_plan()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if new.plan is distinct from old.plan then
    perform public.ajustar_equipo_a_plan(new.id);
  end if;
  return null;
end $$;

drop trigger if exists barberias_ajustar_equipo on public.barberias;
create trigger barberias_ajustar_equipo
  after update of plan on public.barberias
  for each row execute function public.trg_ajustar_equipo_plan();

-- 4. Ajuste inicial de todas las barberías
do $$
declare b record;
begin
  for b in select id from public.barberias loop
    perform public.ajustar_equipo_a_plan(b.id);
  end loop;
end $$;

commit;

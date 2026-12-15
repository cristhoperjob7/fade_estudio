-- Paso 53: Reportes por periodo, pagos de comisión por ciclo, meta del mes y horas peak.
-- Pégalo completo en el SQL Editor de Supabase y ejecútalo una vez.
-- Todo se revisa en el servidor: plan (Pro/VIP) y rol (dueño). El barbero solo ve lo suyo.

-- 1. Ajustes de reportes (aparte de «ajustes», para que nunca se lean desde la página pública) --------------
create table if not exists public.ajustes_reportes (
  barberia_id uuid primary key references public.barberias(id) on delete cascade,
  ciclo_pago text not null default 'semana' check (ciclo_pago in ('semana', 'quincena', 'mes')),
  ciclo_desde date,                                   -- desde cuándo corren los ciclos de pago
  meta_mensual integer not null default 0 check (meta_mensual >= 0),
  actualizado_en timestamptz not null default now()
);
alter table public.ajustes_reportes enable row level security;
revoke all on public.ajustes_reportes from anon, authenticated;
grant select on public.ajustes_reportes to authenticated;
drop policy if exists ajustes_reportes_ver on public.ajustes_reportes;
create policy ajustes_reportes_ver on public.ajustes_reportes for select to authenticated
  using (barberia_id = public.mi_barberia() and public.es_dueno());

-- 2. Pagos de comisión (solo se escriben con las funciones de abajo) --------------------------------------
create table if not exists public.pagos_comision (
  id uuid primary key default gen_random_uuid(),
  barberia_id uuid not null references public.barberias(id) on delete cascade,
  barbero_id uuid references public.perfiles(id) on delete set null,
  barbero_nombre text not null default '',
  ciclo_inicio date not null,
  ciclo_fin date not null,
  cortes integer not null default 0,
  ventas integer not null default 0,
  pct numeric not null default 0,
  monto integer not null check (monto >= 0),
  medio text not null check (medio in ('transferencia', 'efectivo')),
  pagado_en timestamptz not null default now(),
  marcado_por uuid,
  anulado_en timestamptz
);
create index if not exists pagos_comision_barberia_idx on public.pagos_comision (barberia_id, ciclo_fin desc);
-- Un ciclo de un barbero no se puede pagar dos veces (los anulados no cuentan).
create unique index if not exists pagos_comision_unico on public.pagos_comision (barbero_id, ciclo_inicio, ciclo_fin) where anulado_en is null;
alter table public.pagos_comision enable row level security;
revoke all on public.pagos_comision from anon, authenticated;
grant select on public.pagos_comision to authenticated;
drop policy if exists pagos_comision_ver on public.pagos_comision;
create policy pagos_comision_ver on public.pagos_comision for select to authenticated
  using (anulado_en is null and ((barberia_id = public.mi_barberia() and public.es_dueno()) or barbero_id = auth.uid()));

-- 3. Ayudas internas (nadie las llama desde la app) -------------------------------------------------------
-- Inicio y fin del ciclo que contiene una fecha.
create or replace function public.ciclo_limites(p_fecha date, p_tipo text)
returns table (inicio date, fin date) language plpgsql stable set search_path = '' as $$
declare m date := date_trunc('month', p_fecha)::date;
begin
  if p_tipo = 'mes' then
    inicio := m; fin := (m + interval '1 month')::date - 1;
  elsif p_tipo = 'quincena' then
    if extract(day from p_fecha) <= 15 then inicio := m; fin := m + 14;
    else inicio := m + 15; fin := (m + interval '1 month')::date - 1; end if;
  else
    inicio := p_fecha - (extract(isodow from p_fecha)::int - 1); fin := inicio + 6;
  end if;
  return next;
end $$;

-- Día en que se paga un ciclo: el siguiente; en «mes», el primer día hábil (lunes a viernes, sin feriados).
create or replace function public.fecha_pago(p_fin date, p_tipo text)
returns date language plpgsql immutable set search_path = '' as $$
declare d date := p_fin + 1;
begin
  if p_tipo = 'mes' then
    if extract(isodow from d) = 6 then d := d + 2; elsif extract(isodow from d) = 7 then d := d + 1; end if;
  end if;
  return d;
end $$;

-- Comisión por barbero en un rango de fechas: usa la comisión guardada en el cobro y, si no hay, el % actual.
create or replace function public.comisiones_rango(p_b uuid, p_ini date, p_fin date)
returns table (barbero_id uuid, nombre text, iniciales text, pct numeric, cortes integer, ventas integer, monto integer)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nombre, p.iniciales, p.comision_pct, count(c.id)::int, coalesce(sum(c.precio), 0)::int,
         coalesce(sum(coalesce(o.comision_monto, round(c.precio * p.comision_pct / 100.0))), 0)::int
    from public.perfiles p
    left join public.citas c on c.barbero_id = p.id and c.estado = 'atendida' and c.fecha between p_ini and p_fin
    left join public.cobros o on o.cita_id = c.id
   where p.barberia_id = p_b and p.rol in ('barbero', 'dueno') and (p.rol = 'barbero' or p.atiende)
   group by p.id, p.nombre, p.iniciales, p.comision_pct
$$;

-- Un ciclo completo en JSON: total, quiénes y si ya se pagó.
create or replace function public.ciclo_json(p_b uuid, p_ini date, p_fin date, p_tipo text, p_hoy date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare filas jsonb; total integer; cant integer; pag integer;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
           'barbero_id', r.barbero_id, 'nombre', r.nombre, 'iniciales', r.iniciales, 'pct', r.pct,
           'cortes', r.cortes, 'ventas', r.ventas, 'monto', r.monto,
           'pago', case when g.id is null then null
                        else jsonb_build_object('id', g.id, 'medio', g.medio, 'pagado_en', g.pagado_en, 'monto', g.monto) end)
           order by r.monto desc, r.nombre), '[]'::jsonb),
         coalesce(sum(r.monto), 0)::int, count(*)::int, count(g.id)::int
    into filas, total, cant, pag
    from public.comisiones_rango(p_b, p_ini, p_fin) r
    left join public.pagos_comision g on g.barbero_id = r.barbero_id and g.ciclo_inicio = p_ini and g.ciclo_fin = p_fin and g.anulado_en is null
   where r.cortes > 0;
  return jsonb_build_object('inicio', p_ini, 'fin', p_fin, 'paga_el', public.fecha_pago(p_fin, p_tipo),
    'cerrado', p_fin < p_hoy, 'total', total, 'cantidad', cant, 'pagados', pag, 'filas', filas);
end $$;

-- Desde cuándo corren los ciclos. La primera vez se fija en el inicio del ciclo actual (lo anterior no cuenta como atrasado).
create or replace function public.ciclo_ancla(p_b uuid, p_hoy date)
returns date language plpgsql volatile security definer set search_path = '' as $$
declare a date; t text;
begin
  insert into public.ajustes_reportes (barberia_id) values (p_b) on conflict do nothing;
  select ciclo_desde, ciclo_pago into a, t from public.ajustes_reportes where barberia_id = p_b;
  if a is null then
    select l.inicio into a from public.ciclo_limites(p_hoy, t) l;
    update public.ajustes_reportes set ciclo_desde = a where barberia_id = p_b;
  end if;
  return a;
end $$;

-- Revisión común: dueño y plan Pro o VIP.
create or replace function public.exigir_reportes()
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare b uuid := public.mi_barberia();
begin
  if b is null or not public.es_dueno() then raise exception 'Solo el dueño puede ver los reportes.'; end if;
  if public.plan_de(b) = 'basico' then raise exception 'PREMIUM: los reportes son de los planes Pro y VIP.'; end if;
  return b;
end $$;

revoke all on function public.ciclo_limites(date, text), public.fecha_pago(date, text), public.comisiones_rango(uuid, date, date),
  public.ciclo_json(uuid, date, date, text, date), public.ciclo_ancla(uuid, date), public.exigir_reportes() from public, anon, authenticated;

-- 4. Reporte por periodo -----------------------------------------------------------------------------------
create or replace function public.resumen_rango(p_b uuid, p_d date, p_h date)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'ingresos', coalesce(sum(c.precio) filter (where c.estado = 'atendida'), 0),
    'cortes', count(*) filter (where c.estado = 'atendida'),
    'no_vinieron', count(*) filter (where c.estado = 'no_llego'),
    'reservas', count(*) filter (where c.estado in ('atendida', 'no_llego', 'confirmada', 'en_silla')),
    'nuevos', (select count(*) from (
        select x.cliente_telefono from public.citas x
         where x.barberia_id = p_b and x.estado = 'atendida' and x.cliente_telefono <> ''
         group by x.cliente_telefono having min(x.fecha) between p_d and p_h) n))
    from public.citas c where c.barberia_id = p_b and c.fecha between p_d and p_h
$$;
revoke all on function public.resumen_rango(uuid, date, date) from public, anon, authenticated;

create or replace function public.reporte_periodo(p_desde date, p_hasta date, p_ant_desde date, p_ant_hasta date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  b uuid := public.exigir_reportes();
  plan text := public.plan_de(b);
  jornada integer; dias_abiertos integer;
  dias jsonb; horas jsonb; equipo jsonb; servicios jsonb; meta integer;
begin
  if p_hasta < p_desde or p_hasta - p_desde > 62 or p_ant_hasta < p_ant_desde or p_ant_hasta - p_ant_desde > 62 then
    raise exception 'Rango de fechas no válido.';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('fecha', d.f::date, 'ingresos', coalesce(x.t, 0), 'cortes', coalesce(x.n, 0)) order by d.f), '[]'::jsonb)
    into dias
    from generate_series(p_desde, p_hasta, interval '1 day') as d(f)
    left join (select c.fecha, sum(c.precio)::int t, count(*)::int n from public.citas c
                where c.barberia_id = b and c.estado = 'atendida' and c.fecha between p_desde and p_hasta group by c.fecha) x
      on x.fecha = d.f::date;

  select coalesce(jsonb_agg(jsonb_build_object('hora', h.hora, 'ingresos', h.t, 'cortes', h.n) order by h.hora), '[]'::jsonb)
    into horas
    from (select c.inicio_min / 60 hora, sum(c.precio)::int t, count(*)::int n from public.citas c
           where c.barberia_id = b and c.estado = 'atendida' and c.fecha between p_desde and p_hasta group by 1) h;

  select coalesce(a.hora_cierre - a.hora_apertura, 600) into jornada from public.ajustes a where a.barberia_id = b;
  jornada := coalesce(jornada, 600);
  select count(distinct c.fecha) into dias_abiertos from public.citas c
   where c.barberia_id = b and c.estado = 'atendida' and c.fecha between p_desde and p_hasta;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', r.barbero_id, 'nombre', r.nombre, 'iniciales', r.iniciales, 'pct', r.pct,
           'cortes', r.cortes, 'ingresos', r.ventas, 'comision', r.monto, 'ingresos_ant', coalesce(a.ventas, 0),
           'ticket', case when r.cortes > 0 then round(r.ventas::numeric / r.cortes) else 0 end,
           'ocupacion', case when dias_abiertos > 0 and jornada > 0
                             then least(100, round(100.0 * coalesce(m.min, 0) / (jornada * dias_abiertos))) else 0 end)
           order by r.ventas desc, r.nombre), '[]'::jsonb)
    into equipo
    from public.comisiones_rango(b, p_desde, p_hasta) r
    left join public.comisiones_rango(b, p_ant_desde, p_ant_hasta) a on a.barbero_id = r.barbero_id
    left join (select c.barbero_id, sum(c.dur_min) min from public.citas c
                where c.barberia_id = b and c.estado = 'atendida' and c.fecha between p_desde and p_hasta group by c.barbero_id) m
      on m.barbero_id = r.barbero_id;

  select coalesce(jsonb_agg(jsonb_build_object('nombre', s.nombre, 'cortes', s.n, 'ingresos', s.t) order by s.n desc, s.t desc), '[]'::jsonb)
    into servicios
    from (select c.servicio_nombre nombre, count(*)::int n, sum(c.precio)::int t from public.citas c
           where c.barberia_id = b and c.estado = 'atendida' and c.fecha between p_desde and p_hasta
           group by 1 order by 2 desc, 3 desc limit 5) s;

  select case when plan = 'vip' then r.meta_mensual else null end into meta from public.ajustes_reportes r where r.barberia_id = b;

  return jsonb_build_object(
    'plan', plan, 'hoy', public.hoy_chile(),
    'actual', public.resumen_rango(b, p_desde, p_hasta), 'anterior', public.resumen_rango(b, p_ant_desde, p_ant_hasta),
    'por_dia', dias, 'por_hora', horas, 'equipo', equipo, 'servicios', servicios, 'meta_mensual', meta);
end $$;

-- Horas peak (solo VIP): cortes atendidos de lunes a sábado, en bloques de 2 horas de 10 a 20, últimas 4 semanas.
create or replace function public.horas_peak()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare b uuid := public.exigir_reportes(); hoy date := public.hoy_chile(); r jsonb;
begin
  if public.plan_de(b) <> 'vip' then raise exception 'PREMIUM: las horas peak son del plan VIP.'; end if;
  select jsonb_build_object('semanas', 4, 'total', coalesce(sum(x.n), 0),
           'celdas', coalesce(jsonb_agg(jsonb_build_object('dia', x.dia, 'bloque', x.bloque, 'cortes', x.n)), '[]'::jsonb))
    into r
    from (select extract(isodow from c.fecha)::int dia,
                 (10 + ((least(greatest(c.inicio_min / 60, 10), 19) - 10) / 2) * 2) bloque, count(*)::int n
            from public.citas c
           where c.barberia_id = b and c.estado = 'atendida' and c.fecha >= hoy - 28 and c.fecha < hoy
             and extract(isodow from c.fecha) between 1 and 6
           group by 1, 2) x;
  return r;
end $$;

-- 5. Ajustes de reportes: ciclo de pago y meta del mes ------------------------------------------------------
create or replace function public.guardar_ajustes_reportes(p_ciclo text default null, p_meta integer default null)
returns void language plpgsql security definer set search_path = '' as $$
declare b uuid := public.exigir_reportes(); hoy date := public.hoy_chile(); actual text; ultimo date; nuevo date;
begin
  insert into public.ajustes_reportes (barberia_id) values (b) on conflict do nothing;
  select ciclo_pago into actual from public.ajustes_reportes where barberia_id = b;

  if p_ciclo is not null and p_ciclo is distinct from actual then
    if p_ciclo not in ('semana', 'quincena', 'mes') then raise exception 'Ciclo no válido.'; end if;
    -- Lo ya pagado no cambia: el ciclo nuevo corre desde el día siguiente al último pagado.
    select max(ciclo_fin) into ultimo from public.pagos_comision where barberia_id = b and anulado_en is null;
    if ultimo is null then select l.inicio into nuevo from public.ciclo_limites(hoy, p_ciclo) l; else nuevo := ultimo + 1; end if;
    update public.ajustes_reportes set ciclo_pago = p_ciclo, ciclo_desde = nuevo, actualizado_en = now() where barberia_id = b;
  end if;

  if p_meta is not null then
    if p_meta < 0 or p_meta > 2000000000 then raise exception 'La meta no es válida.'; end if;
    if p_meta > 0 and public.plan_de(b) <> 'vip' then raise exception 'PREMIUM: la meta del mes es del plan VIP.'; end if;
    update public.ajustes_reportes set meta_mensual = p_meta, actualizado_en = now() where barberia_id = b;
  end if;
end $$;

-- 6. Pagos al equipo ---------------------------------------------------------------------------------------
create or replace function public.pagos_resumen()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  b uuid := public.exigir_reportes(); hoy date := public.hoy_chile();
  tipo text; ancla date; cur date; lim record; n integer := 0; j jsonb;
  listo jsonb := '[]'::jsonb; hist jsonb := '[]'::jsonb; encurso jsonb := null;
begin
  ancla := public.ciclo_ancla(b, hoy);
  select ciclo_pago into tipo from public.ajustes_reportes where barberia_id = b;
  cur := ancla;
  while cur <= hoy and n < 200 loop
    select * into lim from public.ciclo_limites(cur, tipo);
    j := public.ciclo_json(b, cur, lim.fin, tipo, hoy);
    if lim.fin >= hoy then
      encurso := j || jsonb_build_object('dia', hoy - cur + 1, 'dias', lim.fin - cur + 1);
    elsif (j->>'cantidad')::int > 0 then
      if (j->>'pagados')::int < (j->>'cantidad')::int then listo := listo || jsonb_build_array(j);
      else hist := jsonb_build_array(j) || hist; end if;
    end if;
    cur := lim.fin + 1; n := n + 1;
  end loop;

  -- Todos los pendientes menos el último ciclo cerrado están atrasados.
  select coalesce(jsonb_agg(e.v || jsonb_build_object('atrasado', e.o < jsonb_array_length(listo)) order by e.o), '[]'::jsonb)
    into listo from jsonb_array_elements(listo) with ordinality as e(v, o);
  select coalesce(jsonb_agg(e.v order by e.o), '[]'::jsonb)
    into hist from jsonb_array_elements(hist) with ordinality as e(v, o) where e.o <= 12;

  return jsonb_build_object('ciclo', tipo, 'hoy', hoy, 'listo', listo, 'en_curso', encurso, 'historial', hist);
end $$;

create or replace function public.pagar_comision(p_barbero uuid, p_inicio date, p_fin date, p_medio text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b uuid := public.exigir_reportes(); r record; nuevo uuid;
begin
  if p_medio not in ('transferencia', 'efectivo') then raise exception 'Elige transferencia o efectivo.'; end if;
  if p_fin < p_inicio or p_fin - p_inicio > 31 or p_fin >= public.hoy_chile() then raise exception 'Ese ciclo todavía no cierra.'; end if;
  select * into r from public.comisiones_rango(b, p_inicio, p_fin) x where x.barbero_id = p_barbero;
  if r.barbero_id is null or r.monto <= 0 then raise exception 'Esa persona no tiene comisión en ese ciclo.'; end if;
  begin
    insert into public.pagos_comision (barberia_id, barbero_id, barbero_nombre, ciclo_inicio, ciclo_fin, cortes, ventas, pct, monto, medio, marcado_por)
    values (b, r.barbero_id, r.nombre, p_inicio, p_fin, r.cortes, r.ventas, r.pct, r.monto, p_medio, auth.uid())
    returning id into nuevo;
  exception when unique_violation then
    raise exception 'Ese ciclo ya estaba pagado.';
  end;
  return jsonb_build_object('id', nuevo, 'nombre', r.nombre, 'monto', r.monto, 'medio', p_medio);
end $$;

create or replace function public.pagar_ciclo(p_inicio date, p_fin date, p_medio text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b uuid := public.exigir_reportes(); r record; cuantos integer := 0; total integer := 0;
begin
  if p_medio not in ('transferencia', 'efectivo') then raise exception 'Elige transferencia o efectivo.'; end if;
  if p_fin < p_inicio or p_fin - p_inicio > 31 or p_fin >= public.hoy_chile() then raise exception 'Ese ciclo todavía no cierra.'; end if;
  for r in
    select x.* from public.comisiones_rango(b, p_inicio, p_fin) x
     where x.monto > 0 and not exists (
       select 1 from public.pagos_comision g where g.barbero_id = x.barbero_id and g.ciclo_inicio = p_inicio and g.ciclo_fin = p_fin and g.anulado_en is null)
  loop
    insert into public.pagos_comision (barberia_id, barbero_id, barbero_nombre, ciclo_inicio, ciclo_fin, cortes, ventas, pct, monto, medio, marcado_por)
    values (b, r.barbero_id, r.nombre, p_inicio, p_fin, r.cortes, r.ventas, r.pct, r.monto, p_medio, auth.uid());
    cuantos := cuantos + 1; total := total + r.monto;
  end loop;
  return jsonb_build_object('pagados', cuantos, 'total', total, 'medio', p_medio);
end $$;

create or replace function public.deshacer_pago(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare b uuid := public.exigir_reportes();
begin
  update public.pagos_comision set anulado_en = now() where id = p_id and barberia_id = b and anulado_en is null;
  if not found then raise exception 'No encontramos ese pago.'; end if;
end $$;

-- Lo que ve cada barbero: cuánto lleva en el ciclo actual, cuándo le pagan y los pagos que ya recibió.
create or replace function public.mis_pagos()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  b uuid := public.mi_barberia(); hoy date := public.hoy_chile(); tipo text; ancla date; lim record; ini date;
  llevas integer := 0; cortes integer := 0; pagos jsonb;
begin
  if b is null or auth.uid() is null then raise exception 'No autorizado'; end if;
  ancla := public.ciclo_ancla(b, hoy);
  select ciclo_pago into tipo from public.ajustes_reportes where barberia_id = b;
  select * into lim from public.ciclo_limites(hoy, tipo);
  ini := greatest(lim.inicio, ancla);
  select coalesce(x.monto, 0), coalesce(x.cortes, 0) into llevas, cortes
    from public.comisiones_rango(b, ini, lim.fin) x where x.barbero_id = auth.uid();
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'inicio', g.ciclo_inicio, 'fin', g.ciclo_fin, 'monto', g.monto,
           'medio', g.medio, 'pagado_en', g.pagado_en) order by g.pagado_en desc), '[]'::jsonb)
    into pagos from (select * from public.pagos_comision where barbero_id = auth.uid() and anulado_en is null
                      order by pagado_en desc limit 12) g;
  return jsonb_build_object('paga_el', public.fecha_pago(lim.fin, tipo), 'llevas', coalesce(llevas, 0), 'cortes', coalesce(cortes, 0),
    'inicio', ini, 'fin', lim.fin, 'pagos', pagos);
end $$;

revoke all on function public.resumen_rango(uuid, date, date) from public, anon, authenticated;
revoke all on function public.reporte_periodo(date, date, date, date), public.horas_peak(),
  public.guardar_ajustes_reportes(text, integer), public.pagos_resumen(), public.pagar_comision(uuid, date, date, text),
  public.pagar_ciclo(date, date, text), public.deshacer_pago(uuid), public.mis_pagos() from public, anon;
grant execute on function public.reporte_periodo(date, date, date, date), public.horas_peak(),
  public.guardar_ajustes_reportes(text, integer), public.pagos_resumen(), public.pagar_comision(uuid, date, date, text),
  public.pagar_ciclo(date, date, text), public.deshacer_pago(uuid), public.mis_pagos() to authenticated;

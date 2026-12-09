-- Paso 33: confirmar/cancelar la hora, lista de espera y reportes del negocio.
-- Pégalo completo en el SQL Editor de Supabase y ejecútalo una vez.

-- 1. El cliente confirma que va a ir -------------------------------------------
alter table public.citas add column if not exists confirmada_cliente_en timestamptz;

-- «estado_reserva» ahora también dice si el cliente ya confirmó.
create or replace function public.estado_reserva(p_codigo text, p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.citas; a public.ajustes; b text;
begin
  perform public.expirar_holds();
  select * into c from public.citas ci
  where ci.codigo = upper(btrim(p_codigo)) and ci.token_seguimiento = p_token;
  if c.id is null then return null; end if;
  select * into a from public.ajustes where barberia_id = c.barberia_id;
  select p.nombre into b from public.perfiles p where p.id = c.barbero_id;
  return jsonb_build_object(
    'slug', (select x.slug from public.barberias x where x.id = c.barberia_id),
    'codigo', c.codigo, 'estado', c.estado, 'servicio', c.servicio_nombre, 'barbero', b,
    'fecha', c.fecha, 'inicio_min', c.inicio_min, 'dur_min', c.dur_min, 'precio', c.precio,
    'cliente', c.cliente_nombre, 'motivo_rechazo', c.motivo_rechazo, 'hold_hasta', c.hold_hasta,
    'direccion', a.direccion, 'whatsapp', a.whatsapp, 'tolerancia_min', a.tolerancia_min,
    'confirmada_cliente', c.confirmada_cliente_en is not null);
end $$;

create or replace function public.confirmar_asistencia(p_codigo text, p_token text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.citas set confirmada_cliente_en = coalesce(confirmada_cliente_en, now())
  where codigo = upper(btrim(p_codigo)) and token_seguimiento = p_token and estado = 'confirmada';
  if not found then raise exception 'No pudimos confirmar esta hora.'; end if;
end $$;

-- El cliente cancela su hora (hasta 3 horas antes). Queda libre para otros.
create or replace function public.cancelar_cita_cliente(p_codigo text, p_token text)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.citas; ahora timestamp := now() at time zone 'America/Santiago';
begin
  select * into c from public.citas
  where codigo = upper(btrim(p_codigo)) and token_seguimiento = p_token;
  if c.id is null or c.estado <> 'confirmada' then raise exception 'Esta hora ya no se puede cancelar.'; end if;
  if (c.fecha + make_interval(mins => c.inicio_min)) < ahora + interval '3 hours' then
    raise exception 'Faltan menos de 3 horas. Avisa por WhatsApp a la barbería.';
  end if;
  update public.citas set estado = 'cancelada' where id = c.id;
end $$;

grant execute on function public.confirmar_asistencia(text, text) to anon, authenticated;
grant execute on function public.cancelar_cita_cliente(text, text) to anon, authenticated;

-- 2. Lista de espera ----------------------------------------------------------
create table if not exists public.lista_espera (
  id uuid primary key default gen_random_uuid(),
  barberia_id uuid not null references public.barberias(id) on delete cascade,
  servicio_id uuid references public.servicios(id) on delete set null,
  servicio_nombre text not null default '',
  barbero_id uuid references public.perfiles(id) on delete set null,
  fecha date not null,
  cliente_nombre text not null,
  cliente_telefono text not null,
  estado text not null default 'esperando' check (estado in ('esperando', 'avisada', 'cerrada')),
  creada_en timestamptz not null default now()
);
create index if not exists lista_espera_barberia_idx on public.lista_espera (barberia_id, estado, fecha);
alter table public.lista_espera enable row level security;

drop policy if exists lista_espera_ver on public.lista_espera;
create policy lista_espera_ver on public.lista_espera for select to authenticated
  using (barberia_id = public.mi_barberia() and public.es_dueno());
drop policy if exists lista_espera_editar on public.lista_espera;
create policy lista_espera_editar on public.lista_espera for update to authenticated
  using (barberia_id = public.mi_barberia() and public.es_dueno())
  with check (barberia_id = public.mi_barberia() and public.es_dueno());
drop policy if exists lista_espera_borrar on public.lista_espera;
create policy lista_espera_borrar on public.lista_espera for delete to authenticated
  using (barberia_id = public.mi_barberia() and public.es_dueno());

-- El cliente se anota sin cuenta (con un tope para evitar abuso).
create or replace function public.anotar_lista_espera(
  p_slug text, p_servicio uuid, p_barbero uuid, p_fecha date, p_nombre text, p_telefono text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_bid uuid := public.barberia_por_slug(p_slug); sn text; tel text := public.normalizar_telefono(p_telefono);
begin
  if v_bid is null then raise exception 'Barbería no encontrada.'; end if;
  if tel = '' then raise exception 'Escribe un celular válido.'; end if;
  if length(btrim(coalesce(p_nombre, ''))) < 2 then raise exception 'Escribe tu nombre.'; end if;
  if p_fecha is null or p_fecha < public.hoy_chile() or p_fecha > public.hoy_chile() + 60 then raise exception 'Elige un día válido.'; end if;
  select s.nombre into sn from public.servicios s where s.id = p_servicio and s.barberia_id = v_bid and s.activo;
  if sn is null then raise exception 'Servicio no encontrado.'; end if;
  if (select count(*) from public.lista_espera where barberia_id = v_bid and cliente_telefono = tel and estado = 'esperando') >= 5
     or (select count(*) from public.lista_espera where barberia_id = v_bid and estado = 'esperando') >= 300 then
    raise exception 'Ya tienes varias solicitudes en espera.';
  end if;
  insert into public.lista_espera (barberia_id, servicio_id, servicio_nombre, barbero_id, fecha, cliente_nombre, cliente_telefono)
  values (v_bid, p_servicio, sn, p_barbero, p_fecha, left(btrim(p_nombre), 60), tel);
end $$;
grant execute on function public.anotar_lista_espera(text, uuid, uuid, date, text, text) to anon, authenticated;

-- 3. Reporte del negocio (solo el dueño) ---------------------------------------
create or replace function public.reporte_negocio()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare b uuid := public.mi_barberia(); hoy date := public.hoy_chile();
        dias jsonb; horas jsonb; servicios jsonb; inactivos jsonb; comisiones jsonb; resumen jsonb;
begin
  if b is null or not public.es_dueno() then raise exception 'Solo el dueño puede ver los reportes.'; end if;

  -- Citas por día de la semana (últimos 56 días, es decir 8 semanas de cada día).
  select coalesce(jsonb_agg(jsonb_build_object('dia', d.dia, 'citas', coalesce(x.n, 0), 'ingresos', coalesce(x.t, 0)) order by d.dia), '[]')
  into dias
  from generate_series(0, 6) as d(dia)
  left join (
    select extract(dow from fecha)::int dia, count(*) n, sum(precio) t from public.citas
    where barberia_id = b and fecha >= hoy - 56 and fecha < hoy and estado in ('confirmada', 'atendida')
    group by 1) x on x.dia = d.dia;

  -- Horas más pedidas (últimos 90 días).
  select coalesce(jsonb_agg(r), '[]') into horas from (
    select (inicio_min / 60) hora, count(*) citas, coalesce(sum(precio), 0) ingresos from public.citas
    where barberia_id = b and fecha >= hoy - 90 and estado in ('confirmada', 'atendida')
    group by 1 order by 1) r;

  -- Servicios (últimos 90 días).
  select coalesce(jsonb_agg(r), '[]') into servicios from (
    select servicio_nombre nombre, count(*) citas, coalesce(sum(precio), 0) ingresos from public.citas
    where barberia_id = b and fecha >= hoy - 90 and estado in ('confirmada', 'atendida')
    group by 1 order by 3 desc, 2 desc limit 8) r;

  -- Clientes que no vuelven hace 45 días o más (y sin hora futura).
  select coalesce(jsonb_agg(r), '[]') into inactivos from (
    select (array_agg(cliente_nombre order by fecha desc))[1] nombre, cliente_telefono telefono,
           max(fecha) ultima, count(*) visitas, (hoy - max(fecha)) dias
    from public.citas
    where barberia_id = b and estado in ('confirmada', 'atendida') and cliente_telefono <> ''
    group by cliente_telefono
    having max(fecha) <= hoy - 45
       and not exists (select 1 from public.citas f where f.barberia_id = b and f.cliente_telefono = citas.cliente_telefono
                       and f.fecha >= hoy and f.estado in ('pendiente_pago', 'por_revisar', 'confirmada'))
    order by max(fecha) desc limit 30) r;

  -- Comisiones del mes por barbero (citas atendidas).
  select coalesce(jsonb_agg(r), '[]') into comisiones from (
    select p.id, p.nombre, p.comision_pct pct, count(c.id) citas, coalesce(sum(c.precio), 0) ventas,
           round(coalesce(sum(c.precio), 0) * p.comision_pct / 100.0) comision
    from public.perfiles p
    left join public.citas c on c.barbero_id = p.id and c.estado = 'atendida'
         and c.fecha >= date_trunc('month', hoy)::date and c.fecha <= hoy
    where p.barberia_id = b and p.rol in ('barbero', 'dueno') and (p.rol = 'barbero' or p.atiende)
    group by p.id, p.nombre, p.comision_pct order by 5 desc) r;

  select jsonb_build_object(
    'citas_30d', count(*) filter (where estado in ('confirmada', 'atendida') and fecha >= hoy - 30),
    'ingresos_30d', coalesce(sum(precio) filter (where estado in ('confirmada', 'atendida') and fecha >= hoy - 30), 0),
    'no_llego_30d', count(*) filter (where estado = 'no_llego' and fecha >= hoy - 30),
    'canceladas_30d', count(*) filter (where estado = 'cancelada' and fecha >= hoy - 30))
  into resumen from public.citas where barberia_id = b;

  return jsonb_build_object('dias', dias, 'horas', horas, 'servicios', servicios, 'inactivos', inactivos,
                            'comisiones', comisiones, 'resumen', resumen, 'hoy', hoy);
end $$;
grant execute on function public.reporte_negocio() to authenticated;

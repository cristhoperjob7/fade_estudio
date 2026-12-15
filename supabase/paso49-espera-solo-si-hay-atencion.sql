-- Paso 49: no dejar anotarse en la lista de espera de hoy cuando el local ya cerró
-- (o ya no alcanza el tiempo del servicio antes del cierre).
-- Es la misma función del paso 38 con una validación más. Pégalo completo en el SQL Editor y ejecútalo una vez.

create or replace function public.anotar_lista_espera(
  p_slug text, p_servicio uuid, p_barbero uuid, p_fecha date, p_nombre text, p_telefono text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_bid uuid := public.barberia_por_slug(p_slug);
  sn text;
  dur int;
  v_cierre int;
  v_ahora int := (extract(hour from (now() at time zone 'America/Santiago'))::int * 60) + extract(minute from (now() at time zone 'America/Santiago'))::int;
  tel text := public.normalizar_telefono(p_telefono);
  v_ip text := public.hash_ip(public.ip_visitante());
begin
  if v_bid is null then raise exception 'Barbería no encontrada.'; end if;
  if tel = '' then raise exception 'Escribe un celular válido.'; end if;
  if length(btrim(coalesce(p_nombre, ''))) < 2 then raise exception 'Escribe tu nombre.'; end if;
  if p_fecha is null or p_fecha < public.hoy_chile() or p_fecha > public.hoy_chile() + 60 then raise exception 'Elige un día válido.'; end if;
  select s.nombre, s.duracion_min into sn, dur from public.servicios s where s.id = p_servicio and s.barberia_id = v_bid and s.activo;
  if sn is null then raise exception 'Servicio no encontrado.'; end if;

  -- Hoy, si el local ya cerró (o ya no alcanza el servicio), no tiene sentido esperar.
  select a.hora_cierre into v_cierre from public.ajustes a where a.barberia_id = v_bid;
  if p_fecha = public.hoy_chile() and v_cierre is not null and v_ahora + dur > v_cierre then
    raise exception 'Por hoy ya no hay atención. Elige otro día.';
  end if;

  if exists (select 1 from public.lista_espera where barberia_id = v_bid and cliente_telefono = tel and estado = 'esperando') then
    raise exception 'Ya estás en la lista de espera con este número. Te avisaremos apenas se libere una hora.';
  end if;
  if exists (select 1 from public.horas_disponibles(p_slug, p_fecha, p_servicio, p_barbero)) then
    raise exception 'Todavía quedan horas ese día. Reserva directamente.';
  end if;
  if v_ip is not null and public.contar_eventos('espera', 'ip:' || v_ip, 60) >= 3 then
    raise exception 'Hiciste muchas solicitudes. Inténtalo más tarde.';
  end if;
  if (select count(*) from public.lista_espera where barberia_id = v_bid and estado = 'esperando') >= 300 then
    raise exception 'La lista de espera está llena por ahora.';
  end if;

  insert into public.lista_espera (barberia_id, servicio_id, servicio_nombre, barbero_id, fecha, cliente_nombre, cliente_telefono)
  values (v_bid, p_servicio, sn, p_barbero, p_fecha, left(btrim(p_nombre), 60), tel);
  if v_ip is not null then perform public.anotar_evento('espera', 'ip:' || v_ip); end if;
end $$;
grant execute on function public.anotar_lista_espera(text, uuid, uuid, date, text, text) to anon, authenticated;

-- Paso 38: validaciones de seguridad de la lista de espera.
--  · Un mismo celular solo puede estar una vez en la lista de una barbería.
--  · Solo se puede anotar si ese día de verdad no hay horas libres.
--  · Máximo 3 solicitudes por hora por visitante.
-- Pégalo completo en el SQL Editor de Supabase y ejecútalo una vez.

create or replace function public.anotar_lista_espera(
  p_slug text, p_servicio uuid, p_barbero uuid, p_fecha date, p_nombre text, p_telefono text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_bid uuid := public.barberia_por_slug(p_slug);
  sn text;
  tel text := public.normalizar_telefono(p_telefono);
  v_ip text := public.hash_ip(public.ip_visitante());
begin
  if v_bid is null then raise exception 'Barbería no encontrada.'; end if;
  if tel = '' then raise exception 'Escribe un celular válido.'; end if;
  if length(btrim(coalesce(p_nombre, ''))) < 2 then raise exception 'Escribe tu nombre.'; end if;
  if p_fecha is null or p_fecha < public.hoy_chile() or p_fecha > public.hoy_chile() + 60 then raise exception 'Elige un día válido.'; end if;
  select s.nombre into sn from public.servicios s where s.id = p_servicio and s.barberia_id = v_bid and s.activo;
  if sn is null then raise exception 'Servicio no encontrado.'; end if;

  -- Un celular, una sola espera.
  if exists (select 1 from public.lista_espera where barberia_id = v_bid and cliente_telefono = tel and estado = 'esperando') then
    raise exception 'Ya estás en la lista de espera con este número. Te avisaremos apenas se libere una hora.';
  end if;
  -- Solo si ese día realmente no hay horas.
  if exists (select 1 from public.horas_disponibles(p_slug, p_fecha, p_servicio, p_barbero)) then
    raise exception 'Todavía quedan horas ese día. Reserva directamente.';
  end if;
  -- Freno por visitante y tope por barbería.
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

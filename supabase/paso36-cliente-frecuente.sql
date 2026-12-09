-- Paso 36: «¿Eres cliente frecuente?» al reservar.
-- Dado un WhatsApp, devuelve el último servicio que se hizo en esa barbería (solo si fue atendido),
-- con el primer nombre y lo mínimo para repetirlo. No devuelve teléfono, apellidos ni montos.
-- Máximo 10 búsquedas cada 10 minutos por visitante, para que nadie pruebe números al azar.
-- Pégalo completo en el SQL Editor de Supabase y ejecútalo una vez.

create or replace function public.ultima_cita_cliente(p_slug text, p_telefono text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_bid uuid := public.barberia_por_slug(p_slug);
  tel   text := public.normalizar_telefono(p_telefono);
  v_ip  text := public.hash_ip(public.ip_visitante());
  c     public.citas;
begin
  if v_bid is null then raise exception 'Barbería no encontrada.'; end if;
  if tel = '' then raise exception 'Escribe un WhatsApp válido.'; end if;
  if v_ip is not null then
    if public.contar_eventos('buscar_cliente', 'ip:' || v_ip, 10) >= 10 then
      raise exception 'Hiciste muchos intentos. Espera unos minutos o reserva como cliente nuevo.';
    end if;
    perform public.anotar_evento('buscar_cliente', 'ip:' || v_ip);
  end if;

  select * into c from public.citas ci
   where ci.barberia_id = v_bid and ci.cliente_telefono = tel and ci.estado = 'atendida'
   order by ci.fecha desc, ci.inicio_min desc limit 1;
  if c.id is null then return null; end if;

  return jsonb_build_object(
    'nombre', split_part(btrim(c.cliente_nombre), ' ', 1),
    'servicio_nombre', c.servicio_nombre,
    -- solo se ofrece repetir si el servicio y el barbero siguen disponibles
    'servicio_id', (select s.id from public.servicios s where s.id = c.servicio_id and s.activo and s.barberia_id = v_bid),
    'barbero_id', (select p.id from public.perfiles p where p.id = c.barbero_id and p.activo and p.atiende and p.barberia_id = v_bid),
    'barbero_nombre', (select p.nombre from public.perfiles p where p.id = c.barbero_id));
end $$;
grant execute on function public.ultima_cita_cliente(text, text) to anon, authenticated;

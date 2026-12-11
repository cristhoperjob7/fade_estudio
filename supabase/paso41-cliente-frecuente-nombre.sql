-- Paso 41: «cliente frecuente» pide también el primer nombre, para que saber un celular no baste.
-- Reemplaza la función anterior (la de dos datos se elimina). Pégalo y ejecútalo justo antes de publicar la web nueva.

drop function if exists public.ultima_cita_cliente(text, text);

create or replace function public.ultima_cita_cliente(p_slug text, p_telefono text, p_nombre text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_bid uuid := public.barberia_por_slug(p_slug);
  tel   text := public.normalizar_telefono(p_telefono);
  -- Primer nombre, sin mayúsculas ni tildes, para comparar.
  nom   text := translate(lower(split_part(btrim(coalesce(p_nombre, '')), ' ', 1)), 'áéíóúüñ', 'aeiouun');
  v_ip  text := public.hash_ip(public.ip_visitante());
  c     public.citas;
begin
  if v_bid is null then raise exception 'Barbería no encontrada.'; end if;
  if tel = '' then raise exception 'Escribe un WhatsApp válido.'; end if;
  if length(nom) < 2 then raise exception 'Escribe tu primer nombre.'; end if;
  if v_ip is not null then
    if public.contar_eventos('buscar_cliente', 'ip:' || v_ip, 10) >= 10 then
      raise exception 'Hiciste muchos intentos. Espera unos minutos o reserva como cliente nuevo.';
    end if;
    perform public.anotar_evento('buscar_cliente', 'ip:' || v_ip);
  end if;

  select * into c from public.citas ci
   where ci.barberia_id = v_bid and ci.cliente_telefono = tel and ci.estado = 'atendida'
     and translate(lower(split_part(btrim(ci.cliente_nombre), ' ', 1)), 'áéíóúüñ', 'aeiouun') = nom
   order by ci.fecha desc, ci.inicio_min desc limit 1;
  if c.id is null then return null; end if;

  return jsonb_build_object(
    'nombre', split_part(btrim(c.cliente_nombre), ' ', 1),
    'servicio_nombre', c.servicio_nombre,
    'servicio_id', (select s.id from public.servicios s where s.id = c.servicio_id and s.activo and s.barberia_id = v_bid),
    'barbero_id', (select p.id from public.perfiles p where p.id = c.barbero_id and p.activo and p.atiende and p.barberia_id = v_bid),
    'barbero_nombre', (select p.nombre from public.perfiles p where p.id = c.barbero_id),
    'barbero_foto', (select p.avatar_path from public.perfiles p where p.id = c.barbero_id));
end $$;
grant execute on function public.ultima_cita_cliente(text, text, text) to anon, authenticated;

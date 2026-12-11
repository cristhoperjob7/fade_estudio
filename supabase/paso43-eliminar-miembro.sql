-- Paso 43: eliminar a alguien del equipo. Ejecútalo DESPUÉS del paso42.

begin;

alter table public.perfiles add column if not exists eliminado_en timestamptz;

-- Solo la llama la función «equipo» (con la clave del servidor).
-- Devuelve «borrar» si no tiene historial, o «archivar» si tiene citas o ventas que hay que conservar.
create or replace function public.eliminar_miembro(p_id uuid, p_barberia uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_rol text;
  v_pendientes int;
begin
  select rol into v_rol from public.perfiles where id = p_id and barberia_id = p_barberia;
  if v_rol is null then raise exception 'No encontramos a esa persona'; end if;
  if v_rol = 'dueno' then raise exception 'El dueño no se puede eliminar'; end if;

  select count(*) into v_pendientes from public.citas
   where barbero_id = p_id and estado in ('pendiente_pago', 'por_revisar', 'confirmada')
     and fecha >= (now() at time zone 'America/Santiago')::date;
  if v_pendientes > 0 then
    raise exception 'Tiene % cita(s) por atender. Cancélalas o márcalas como atendidas antes de eliminar.', v_pendientes;
  end if;

  if not exists (select 1 from public.citas where barbero_id = p_id or revisada_por = p_id)
     and not exists (select 1 from public.cobros where barbero_id = p_id)
     and not exists (select 1 from public.cierres_caja where cerrado_por = p_id) then
    return 'borrar';
  end if;

  delete from public.horarios where barbero_id = p_id;
  delete from public.bloqueos where barbero_id = p_id;
  delete from public.pagina_barberos where perfil_id = p_id;
  -- Se conserva el nombre (aparece en el historial); el resto de sus datos se borra.
  update public.perfiles
     set eliminado_en = now(), activo = false, pausado_plan = false, apellidos = '', telefono = '', correo = '',
         region = '', comuna = '', avatar_path = null, edad = null, sexo = null, genero = null, genero_texto = null
   where id = p_id;
  return 'archivar';
end $$;
revoke all on function public.eliminar_miembro(uuid, uuid) from public, anon, authenticated;
grant execute on function public.eliminar_miembro(uuid, uuid) to service_role;

commit;

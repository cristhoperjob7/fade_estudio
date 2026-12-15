-- Paso 52: domicilio del dueño (calle y número), guardado aparte y solo visible para él mismo.
-- Se guarda en una tabla propia, sin políticas: nadie del equipo puede leerla; solo se accede por las funciones de abajo.
create table if not exists public.datos_personales_extra (
  usuario_id    uuid primary key references auth.users (id) on delete cascade,
  direccion     text,
  actualizado_en timestamptz not null default now()
);
alter table public.datos_personales_extra enable row level security;
revoke all on table public.datos_personales_extra from anon, authenticated;

-- Guardar mis datos (versión 3: agrega el domicilio; el dueño lo debe escribir).
create or replace function public.guardar_mi_perfil_v3(
  p_nombre text, p_apellidos text, p_celular text, p_region text, p_comuna text, p_direccion text,
  p_genero text, p_trato text, p_genero_texto text, p_acepta_genero boolean,
  p_acepta_privacidad boolean, p_version text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_dir text := btrim(regexp_replace(coalesce(p_direccion, ''), '\s+', ' ', 'g'));
  v_rol text;
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  select p.rol into v_rol from public.perfiles p where p.id = auth.uid();
  if v_rol = 'dueno' and char_length(v_dir) < 5 then raise exception 'Escribe tu dirección: calle y número'; end if;
  if char_length(v_dir) > 120 then raise exception 'La dirección es muy larga'; end if;

  perform public.guardar_mi_perfil_v2(p_nombre, p_apellidos, p_celular, p_region, p_comuna, p_genero, p_trato, p_genero_texto, p_acepta_genero, p_acepta_privacidad, p_version);

  if v_dir <> '' then
    insert into public.datos_personales_extra (usuario_id, direccion) values (auth.uid(), v_dir)
    on conflict (usuario_id) do update set direccion = excluded.direccion, actualizado_en = now();
  end if;
end $$;
revoke all on function public.guardar_mi_perfil_v3(text, text, text, text, text, text, text, text, text, boolean, boolean, text) from public, anon;
grant execute on function public.guardar_mi_perfil_v3(text, text, text, text, text, text, text, text, text, boolean, boolean, text) to authenticated;

-- Mis datos: ahora incluye el domicilio, y para el dueño «completo» exige tenerlo.
create or replace function public.mi_perfil_datos()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  r jsonb;
  v_correo text;
  v_acepto text;
  v_dir text;
begin
  if auth.uid() is null then return null; end if;
  select u.email into v_correo from auth.users u where u.id = auth.uid();
  select c.version into v_acepto from public.consentimientos c
   where c.usuario_id = auth.uid() and c.tipo = 'privacidad' and c.eleccion order by c.id desc limit 1;
  select e.direccion into v_dir from public.datos_personales_extra e where e.usuario_id = auth.uid();

  select jsonb_build_object('rol', p.rol, 'nombre', p.nombre, 'apellidos', p.apellidos,
                            'telefono', p.telefono, 'correo', coalesce(nullif(p.correo, ''), v_correo), 'avatar_path', p.avatar_path,
                            'sexo', p.sexo, 'genero', p.genero, 'genero_texto', p.genero_texto, 'region', p.region, 'comuna', p.comuna,
                            'direccion', v_dir,
                            'privacidad_version', v_acepto,
                            'completo', char_length(btrim(p.nombre)) >= 2 and char_length(btrim(coalesce(p.apellidos, ''))) >= 2
                                        and coalesce(p.telefono, '') ~ '^569[0-9]{8}$' and p.genero is not null
                                        and coalesce(p.region, '') <> '' and coalesce(p.comuna, '') <> ''
                                        and (p.rol <> 'dueno' or char_length(btrim(coalesce(v_dir, ''))) >= 5))
    into r from public.perfiles p where p.id = auth.uid();
  if r is not null then return r; end if;

  select jsonb_build_object('rol', 'superadmin', 'nombre', s.nombre, 'apellidos', s.apellidos,
                            'telefono', s.telefono, 'correo', v_correo, 'avatar_path', s.avatar_path,
                            'sexo', s.sexo, 'genero', s.genero, 'genero_texto', s.genero_texto, 'region', s.region, 'comuna', s.comuna,
                            'privacidad_version', v_acepto,
                            'completo', char_length(btrim(coalesce(s.nombre, ''))) >= 2 and char_length(btrim(coalesce(s.apellidos, ''))) >= 2
                                        and coalesce(s.telefono, '') ~ '^569[0-9]{8}$' and s.genero is not null
                                        and coalesce(s.region, '') <> '' and coalesce(s.comuna, '') <> '')
    into r from public.superadmins s where s.usuario_id = auth.uid();
  return r;
end $$;

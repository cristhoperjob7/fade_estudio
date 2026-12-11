-- Paso 42: género (como en Gmail), sin edad, y registro de aceptaciones de la Política de Privacidad.
-- Pégalo completo en el SQL Editor y ejecútalo justo antes de publicar la web nueva.

begin;

-- 1) Registro de evidencia: solo se agrega, nunca se sobrescribe.
create table if not exists public.consentimientos (
  id         bigint generated always as identity primary key,
  usuario_id uuid,
  anon_id    text,
  tipo       text not null check (tipo in ('privacidad', 'genero', 'cookies')),
  version    text not null,
  eleccion   boolean not null,
  origen     text not null check (origen in ('reserva', 'espera', 'contratar', 'perfil', 'cookies')),
  creado_en  timestamptz not null default now()
);
create index if not exists consentimientos_usuario on public.consentimientos (usuario_id, tipo, version);
alter table public.consentimientos enable row level security;   -- sin políticas: nadie la lee ni la edita desde la web
revoke all on public.consentimientos from anon, authenticated;

create or replace function public.registrar_consentimiento(p_tipo text, p_version text, p_eleccion boolean, p_origen text, p_anon text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_ip text := public.hash_ip(public.ip_visitante());
begin
  if p_eleccion is null or coalesce(p_version, '') !~ '^[0-9]+\.[0-9]+$' then raise exception 'Datos no válidos'; end if;
  if auth.uid() is null and coalesce(p_anon, '') !~ '^[a-z0-9-]{8,40}$' then raise exception 'Datos no válidos'; end if;
  if v_ip is not null then
    if public.contar_eventos('consentimiento', 'ip:' || v_ip, 60) >= 40 then raise exception 'Demasiados intentos. Inténtalo más tarde.'; end if;
    perform public.anotar_evento('consentimiento', 'ip:' || v_ip);
  end if;
  insert into public.consentimientos (usuario_id, anon_id, tipo, version, eleccion, origen)
  values (auth.uid(), left(p_anon, 40), p_tipo, p_version, p_eleccion, p_origen);
end $$;
grant execute on function public.registrar_consentimiento(text, text, boolean, text, text) to anon, authenticated;

-- 2) Género. «sexo» pasa a ser solo el trato («Referirse a mí como»); vacío = Otro o sin indicar.
alter table public.perfiles        add column if not exists genero text, add column if not exists genero_texto text;
alter table public.superadmins     add column if not exists genero text, add column if not exists genero_texto text;
alter table public.solicitudes_plan add column if not exists genero text, add column if not exists genero_texto text;
update public.perfiles         set genero = sexo where genero is null and sexo is not null;
update public.superadmins      set genero = sexo where genero is null and sexo is not null;
update public.solicitudes_plan set genero = sexo where genero is null and sexo is not null;

-- 3) Mis datos.
create or replace function public.guardar_mi_perfil_v2(
  p_nombre text, p_apellidos text, p_celular text, p_region text, p_comuna text,
  p_genero text, p_trato text, p_genero_texto text, p_acepta_genero boolean,
  p_acepta_privacidad boolean, p_version text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_nombre    text := btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g'));
  v_apellidos text := btrim(regexp_replace(coalesce(p_apellidos, ''), '\s+', ' ', 'g'));
  v_cel       text := regexp_replace(coalesce(p_celular, ''), '\D', '', 'g');
  v_region    text := btrim(coalesce(p_region, ''));
  v_comuna    text := btrim(coalesce(p_comuna, ''));
  v_texto     text := case when p_genero = 'personalizado' then nullif(left(btrim(coalesce(p_genero_texto, '')), 40), '') end;
  v_trato     text := case when p_genero in ('masculino', 'femenino') then p_genero
                           when p_genero = 'personalizado' and p_trato in ('masculino', 'femenino') then p_trato end;
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  if v_nombre !~ '^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ'' -]{2,40}$' then raise exception 'Revisa tu nombre: solo letras'; end if;
  if v_apellidos !~ '^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ'' -]{2,40}$' then raise exception 'Revisa tu apellido: solo letras'; end if;
  if v_cel !~ '^[0-9]{8}$' then raise exception 'Revisa tu celular: son 8 números después del +569'; end if;
  if coalesce(p_genero, '') not in ('masculino', 'femenino', 'no_decir', 'personalizado') then raise exception 'Elige una opción de género'; end if;
  if v_texto is not null and p_acepta_genero is not true then raise exception 'Autoriza guardar tu género o deja el campo vacío'; end if;
  if char_length(v_region) < 2 or char_length(v_region) > 80 then raise exception 'Elige tu región'; end if;
  if char_length(v_comuna) < 2 or char_length(v_comuna) > 80 then raise exception 'Elige tu comuna'; end if;

  if p_acepta_privacidad is true then
    insert into public.consentimientos (usuario_id, tipo, version, eleccion, origen) values (auth.uid(), 'privacidad', p_version, true, 'perfil');
  elsif not exists (select 1 from public.consentimientos where usuario_id = auth.uid() and tipo = 'privacidad' and version = p_version and eleccion) then
    raise exception 'Marca que leíste la Política de Privacidad';
  end if;
  if v_texto is not null then
    insert into public.consentimientos (usuario_id, tipo, version, eleccion, origen) values (auth.uid(), 'genero', p_version, true, 'perfil');
  end if;

  update public.perfiles
     set nombre = v_nombre, apellidos = v_apellidos, telefono = '569' || v_cel, sexo = v_trato, genero = p_genero, genero_texto = v_texto,
         region = v_region, comuna = v_comuna, iniciales = upper(left(v_nombre, 1) || left(v_apellidos, 1))
   where id = auth.uid();
  if found then return; end if;

  update public.superadmins
     set nombre = v_nombre, apellidos = v_apellidos, telefono = '569' || v_cel, sexo = v_trato, genero = p_genero, genero_texto = v_texto,
         region = v_region, comuna = v_comuna
   where usuario_id = auth.uid();
  if not found then raise exception 'No tienes un perfil'; end if;
end $$;
revoke all on function public.guardar_mi_perfil_v2(text, text, text, text, text, text, text, text, boolean, boolean, text) from public, anon;
grant execute on function public.guardar_mi_perfil_v2(text, text, text, text, text, text, text, text, boolean, boolean, text) to authenticated;

create or replace function public.mi_perfil_datos()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  r jsonb;
  v_correo text;
  v_acepto text;
begin
  if auth.uid() is null then return null; end if;
  select u.email into v_correo from auth.users u where u.id = auth.uid();
  select c.version into v_acepto from public.consentimientos c
   where c.usuario_id = auth.uid() and c.tipo = 'privacidad' and c.eleccion order by c.id desc limit 1;

  select jsonb_build_object('rol', p.rol, 'nombre', p.nombre, 'apellidos', p.apellidos,
                            'telefono', p.telefono, 'correo', coalesce(nullif(p.correo, ''), v_correo), 'avatar_path', p.avatar_path,
                            'sexo', p.sexo, 'genero', p.genero, 'genero_texto', p.genero_texto, 'region', p.region, 'comuna', p.comuna,
                            'privacidad_version', v_acepto,
                            'completo', char_length(btrim(p.nombre)) >= 2 and char_length(btrim(coalesce(p.apellidos, ''))) >= 2
                                        and coalesce(p.telefono, '') ~ '^569[0-9]{8}$' and p.genero is not null
                                        and coalesce(p.region, '') <> '' and coalesce(p.comuna, '') <> '')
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

-- 4) Contratar.
create or replace function public.crear_solicitud_v2(
  p_nombre text, p_apellido text, p_barberia text, p_celular text, p_correo text, p_region text, p_comuna text,
  p_plan text, p_ciclo text, p_genero text, p_trato text, p_genero_texto text, p_acepta_genero boolean,
  p_acepta_privacidad boolean, p_version text, p_anon text, p_codigo text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_cel    text := regexp_replace(coalesce(p_celular, ''), '\D', '', 'g');
  v_correo text := lower(btrim(coalesce(p_correo, '')));
  v_texto  text := case when p_genero = 'personalizado' then nullif(left(btrim(coalesce(p_genero_texto, '')), 40), '') end;
  v_trato  text := case when p_genero in ('masculino', 'femenino') then p_genero
                        when p_genero = 'personalizado' and p_trato in ('masculino', 'femenino') then p_trato end;
  v_id     uuid;
begin
  if char_length(btrim(coalesce(p_nombre, ''))) < 2 then raise exception 'Escribe tu nombre'; end if;
  if char_length(btrim(coalesce(p_apellido, ''))) < 2 then raise exception 'Escribe tu apellido'; end if;
  if char_length(btrim(coalesce(p_barberia, ''))) < 2 then raise exception 'Escribe el nombre de tu barbería'; end if;
  if v_cel !~ '^\d{8}$' then raise exception 'Revisa tu número: son 8 números después del +569'; end if;
  if coalesce(p_genero, '') not in ('masculino', 'femenino', 'no_decir', 'personalizado') then raise exception 'Elige una opción de género'; end if;
  if v_texto is not null and p_acepta_genero is not true then raise exception 'Autoriza guardar tu género o deja el campo vacío'; end if;
  if p_acepta_privacidad is not true then raise exception 'Marca que leíste la Política de Privacidad'; end if;
  if coalesce(p_anon, '') !~ '^[a-z0-9-]{8,40}$' then raise exception 'Datos no válidos'; end if;
  if v_correo !~ '^[a-z0-9._%+-]+@(gmail\.com|gmail\.cl|hotmail\.com|outlook\.com|outlook\.es)$' then
    raise exception 'Usa un correo @gmail.com, @gmail.cl, @hotmail.com, @outlook.com o @outlook.es';
  end if;
  if char_length(btrim(coalesce(p_region, ''))) < 2 then raise exception 'Elige tu región'; end if;
  if char_length(btrim(coalesce(p_comuna, ''))) < 2 then raise exception 'Elige tu comuna'; end if;

  v_id := public.crear_solicitud_plan(
    p_barberia => btrim(p_barberia),
    p_contacto => left(btrim(p_nombre) || ' ' || btrim(p_apellido), 80),
    p_telefono => '569' || v_cel,
    p_correo   => v_correo,
    p_plan     => p_plan,
    p_ciclo    => p_ciclo,
    p_codigo   => nullif(btrim(coalesce(p_codigo, '')), ''));

  update public.solicitudes_plan
     set apellido = left(btrim(p_apellido), 40), sexo = v_trato, genero = p_genero, genero_texto = v_texto,
         region = left(btrim(p_region), 80), comuna = left(btrim(p_comuna), 80)
   where id = v_id;

  insert into public.consentimientos (usuario_id, anon_id, tipo, version, eleccion, origen) values (auth.uid(), p_anon, 'privacidad', p_version, true, 'contratar');
  if v_texto is not null then
    insert into public.consentimientos (usuario_id, anon_id, tipo, version, eleccion, origen) values (auth.uid(), p_anon, 'genero', p_version, true, 'contratar');
  end if;
  return v_id;
end $$;
grant execute on function public.crear_solicitud_v2(text, text, text, text, text, text, text, text, text, text, text, text, boolean, boolean, text, text, text) to anon, authenticated;

-- 5) El superadmin crea la barbería desde una solicitud (la edad ya no se pide).
create or replace function public.admin_completar_perfil_dueno(p_barberia uuid, p_nombre text, p_apellidos text, p_celular text, p_sexo text, p_region text, p_comuna text, p_edad integer)
returns void language plpgsql security definer set search_path = '' as $$
declare v_cel text := regexp_replace(coalesce(p_celular, ''), '\D', '', 'g'); v_id uuid;
begin
  if not public.es_superadmin() then raise exception 'No autorizado'; end if;
  if v_cel ~ '^569[0-9]{8}$' then v_cel := right(v_cel, 8); end if;
  if v_cel !~ '^[0-9]{8}$' then return; end if;  -- datos dudosos: el dueño los llenará al entrar
  select id into v_id from public.perfiles where barberia_id = p_barberia and rol = 'dueno' order by creado_en limit 1;
  if v_id is null then return; end if;
  update public.perfiles
     set nombre = btrim(p_nombre), apellidos = btrim(p_apellidos), telefono = '569' || v_cel,
         sexo = case when p_sexo in ('masculino', 'femenino') then p_sexo end,
         genero = case when p_sexo in ('masculino', 'femenino') then p_sexo else 'no_decir' end,
         region = btrim(p_region), comuna = btrim(p_comuna),
         iniciales = upper(left(btrim(p_nombre), 1) || left(btrim(p_apellidos), 1))
   where id = v_id;
end $$;

-- 6) Las funciones antiguas (pedían edad y no registraban aceptación) se eliminan.
drop function if exists public.crear_solicitud_completa(text, text, text, text, text, text, text, text, text, text, integer, text);
drop function if exists public.guardar_mi_perfil_completo(text, text, text, text, text, text, integer);
drop function if exists public.guardar_mi_perfil(text, text, text, integer);

commit;

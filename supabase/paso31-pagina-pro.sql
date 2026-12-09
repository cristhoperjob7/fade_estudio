-- =====================================================================
-- Fade Studio · paso31-pagina-pro.sql · Nueva plantilla Pro
--
-- Guarda los datos nuevos de la página Pro: titular, cifras, reseña,
-- redes, secciones ocultas y, por barbero, foto, especialidad y
-- descripción. NO toca las funciones ni tablas que ya existen
-- (datos_publicos, mi_pagina, guardar_mi_pagina, barberos_publicos).
-- Las fotos de los barberos usan el mismo bucket «paginas» (carpeta
-- <id de la barbería>/...), igual que el logo y la portada.
-- Se puede ejecutar más de una vez.
-- =====================================================================

begin;

create table if not exists public.pagina_extra (
  barberia_id  uuid primary key references public.barberias(id) on delete cascade,
  titular      text not null default '',
  anios        int  check (anios is null or (anios >= 0 and anios <= 99)),
  cortes       int  check (cortes is null or (cortes >= 0 and cortes <= 999999)),
  resena_texto text not null default '',
  resena_autor text not null default '',
  instagram    text not null default '',
  tiktok       text not null default '',
  facebook     text not null default '',
  ocultas      text[] not null default '{}',
  actualizada  timestamptz not null default now()
);

create table if not exists public.pagina_barberos (
  perfil_id    uuid primary key references public.perfiles(id) on delete cascade,
  barberia_id  uuid not null references public.barberias(id) on delete cascade,
  especialidad text not null default '',
  descripcion  text not null default '',
  foto_path    text
);
create index if not exists pagina_barberos_barberia_idx on public.pagina_barberos(barberia_id);

-- Sin políticas: solo se entra por las funciones de abajo.
alter table public.pagina_extra    enable row level security;
alter table public.pagina_barberos enable row level security;

-- Barbería del dueño que inició sesión (null si no es dueño activo de una barbería Pro).
create or replace function public._pagina_pro_dueno()
returns uuid
language sql
stable
security definer
set search_path to ''
as $$
  select p.barberia_id
  from public.perfiles p
  join public.barberias b on b.id = p.barberia_id
  where p.id = auth.uid() and p.rol = 'dueno' and p.activo and b.plan = 'pro'
$$;
revoke all on function public._pagina_pro_dueno() from public, anon, authenticated;

-- Lo que ve el dueño en Ajustes → Mi página
create or replace function public.mi_pagina_extra()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_b uuid := public._pagina_pro_dueno();
begin
  if v_b is null then raise exception 'Solo el dueño de una barbería Pro puede ver esto'; end if;
  return jsonb_build_object(
    'extra', coalesce((select to_jsonb(e) - 'barberia_id' - 'actualizada' from public.pagina_extra e where e.barberia_id = v_b), '{}'::jsonb),
    'barberos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'nombre', p.nombre, 'iniciales', p.iniciales,
        'especialidad', coalesce(g.especialidad, ''), 'descripcion', coalesce(g.descripcion, ''), 'foto_path', g.foto_path
      ) order by p.nombre)
      from public.perfiles p
      left join public.pagina_barberos g on g.perfil_id = p.id
      where p.barberia_id = v_b and p.activo and p.atiende
    ), '[]'::jsonb)
  );
end $$;

-- Guarda lo que edita el dueño
create or replace function public.guardar_pagina_extra(p_extra jsonb, p_barberos jsonb)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_b uuid := public._pagina_pro_dueno();
  v_o text[];
  b jsonb;
  v_foto text;
begin
  if v_b is null then raise exception 'Solo el dueño de una barbería Pro puede guardar esto'; end if;

  select coalesce(array_agg(x), '{}') into v_o
  from jsonb_array_elements_text(coalesce(p_extra->'ocultas', '[]'::jsonb)) x
  where x in ('cifras', 'equipo', 'trabajos', 'resena', 'redes');

  insert into public.pagina_extra as e (barberia_id, titular, anios, cortes, resena_texto, resena_autor, instagram, tiktok, facebook, ocultas, actualizada)
  values (
    v_b,
    left(coalesce(p_extra->>'titular', ''), 80),
    nullif(p_extra->>'anios', '')::int,
    nullif(p_extra->>'cortes', '')::int,
    left(coalesce(p_extra->>'resena_texto', ''), 240),
    left(coalesce(p_extra->>'resena_autor', ''), 60),
    left(coalesce(p_extra->>'instagram', ''), 120),
    left(coalesce(p_extra->>'tiktok', ''), 120),
    left(coalesce(p_extra->>'facebook', ''), 120),
    v_o, now()
  )
  on conflict (barberia_id) do update set
    titular = excluded.titular, anios = excluded.anios, cortes = excluded.cortes,
    resena_texto = excluded.resena_texto, resena_autor = excluded.resena_autor,
    instagram = excluded.instagram, tiktok = excluded.tiktok, facebook = excluded.facebook,
    ocultas = excluded.ocultas, actualizada = now();

  for b in select * from jsonb_array_elements(coalesce(p_barberos, '[]'::jsonb)) loop
    -- solo personas de esta barbería
    if not exists (select 1 from public.perfiles p where p.id = (b->>'id')::uuid and p.barberia_id = v_b) then continue; end if;
    v_foto := nullif(b->>'foto_path', '');
    -- la foto tiene que estar en la carpeta de esta barbería
    if v_foto is not null and v_foto not like v_b::text || '/%' then v_foto := null; end if;
    insert into public.pagina_barberos (perfil_id, barberia_id, especialidad, descripcion, foto_path)
    values ((b->>'id')::uuid, v_b, left(coalesce(b->>'especialidad', ''), 40), left(coalesce(b->>'descripcion', ''), 160), v_foto)
    on conflict (perfil_id) do update set
      especialidad = excluded.especialidad, descripcion = excluded.descripcion, foto_path = excluded.foto_path;
  end loop;
end $$;

-- Lo que ve el público (solo barberías Pro)
create or replace function public.pagina_extra_publica(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_b uuid;
begin
  select b.id into v_b from public.barberias b where b.slug = lower(p_slug) and b.plan = 'pro';
  if v_b is null then return null; end if;
  return jsonb_build_object(
    'extra', coalesce((select to_jsonb(e) - 'barberia_id' - 'actualizada' from public.pagina_extra e where e.barberia_id = v_b), '{}'::jsonb),
    'barberos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'nombre', p.nombre, 'iniciales', p.iniciales,
        'especialidad', coalesce(g.especialidad, ''), 'descripcion', coalesce(g.descripcion, ''), 'foto_path', g.foto_path
      ) order by p.nombre)
      from public.perfiles p
      left join public.pagina_barberos g on g.perfil_id = p.id
      where p.barberia_id = v_b and p.activo and p.atiende
    ), '[]'::jsonb)
  );
end $$;

revoke all on function public.mi_pagina_extra() from public, anon;
revoke all on function public.guardar_pagina_extra(jsonb, jsonb) from public, anon;
grant execute on function public.mi_pagina_extra() to authenticated;
grant execute on function public.guardar_pagina_extra(jsonb, jsonb) to authenticated;
grant execute on function public.pagina_extra_publica(text) to anon, authenticated;

commit;

-- Paso 44: logos de las barberías fundadoras en la portada (máximo 20).
begin;

-- El cupo es la clave y va de 1 a 20: así el límite lo pone la base de datos.
create table if not exists public.logos_clientes (
  cupo        smallint primary key check (cupo between 1 and 20),
  barberia_id uuid unique references public.barberias(id) on delete set null,
  nombre      text not null check (char_length(btrim(nombre)) between 2 and 60),
  path        text not null,
  en_blanco   boolean not null default false,
  creado_en   timestamptz not null default now()
);
alter table public.logos_clientes enable row level security;

drop policy if exists logos_ver on public.logos_clientes;
create policy logos_ver on public.logos_clientes for select to anon, authenticated using (true);

drop policy if exists logos_admin on public.logos_clientes;
create policy logos_admin on public.logos_clientes for all to authenticated
  using (public.es_superadmin()) with check (public.es_superadmin());

-- La portada (sin sesión) solo puede leer lo que muestra.
revoke all on public.logos_clientes from anon, authenticated;
grant select (cupo, nombre, path, en_blanco) on public.logos_clientes to anon;
grant select, insert, update, delete on public.logos_clientes to authenticated;
grant execute on function public.es_superadmin() to authenticated;

-- Carpeta pública para las imágenes: solo el superadmin puede subir o borrar.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 524288, array['image/png'])
on conflict (id) do update set public = true, file_size_limit = 524288, allowed_mime_types = array['image/png'];

drop policy if exists logos_subir on storage.objects;
create policy logos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and public.es_superadmin());

drop policy if exists logos_listar on storage.objects;
create policy logos_listar on storage.objects for select to authenticated
  using (bucket_id = 'logos' and public.es_superadmin());

drop policy if exists logos_borrar on storage.objects;
create policy logos_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'logos' and public.es_superadmin());

commit;

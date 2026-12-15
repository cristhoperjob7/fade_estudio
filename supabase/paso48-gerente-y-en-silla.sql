-- Paso 48: rol «Gerente» y estado de cita «En la silla».
-- Gerente: ve y gestiona el día a día como la recepción (agenda, reservas, comprobantes, lista de espera, historial, clientes).
-- NO ve plan, datos de transferencia ni suscripción.
-- Importante: las pantallas de Equipo, Reportes e Inicio del dueño leen cobros y funciones que dependen de es_dueno();
-- este paso NO cambia es_dueno(). Si quieres que el gerente también vea esas tres pantallas con datos, avísame y las extendemos.
-- Pégalo completo en el SQL Editor de Supabase y ejecútalo una vez.

-- 1. Rol gerente en perfiles
do $$
declare n text;
begin
  for n in select conname from pg_constraint
           where conrelid = 'public.perfiles'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%dueno%' loop
    execute format('alter table public.perfiles drop constraint %I', n);
  end loop;
  alter table public.perfiles add constraint perfiles_rol_check check (rol in ('dueno', 'barbero', 'recepcion', 'gerente'));
end $$;

-- 2. Estado «en_silla» (el barbero toca «Llegó»)
do $$
declare n text;
begin
  for n in select conname from pg_constraint
           where conrelid = 'public.citas'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%por_revisar%' loop
    execute format('alter table public.citas drop constraint %I', n);
  end loop;
  alter table public.citas add constraint citas_estado_check
    check (estado in ('pendiente_pago', 'por_revisar', 'confirmada', 'en_silla', 'atendida', 'rechazada', 'cancelada', 'no_llego', 'expirada'));
end $$;

-- 3. Funciones de acceso
create or replace function public.es_gerente()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.perfiles p
    where p.id = auth.uid() and p.rol = 'gerente' and p.activo and public.barberia_vigente(p.barberia_id)
  )
$$;

create or replace function public.es_gestion()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.es_dueno() or public.es_recepcion() or public.es_gerente()
$$;

-- 4. Lo que puede cambiar cada rol en una cita
create or replace function public.citas_limitar_barbero()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.es_dueno() then return new; end if;
  if public.es_recepcion() or public.es_gerente() then
    if (to_jsonb(new) - 'estado' - 'actualizada_en' - 'revisada_por' - 'revisada_en' - 'motivo_rechazo' - 'hold_hasta')
       is distinct from (to_jsonb(old) - 'estado' - 'actualizada_en' - 'revisada_por' - 'revisada_en' - 'motivo_rechazo' - 'hold_hasta') then
      raise exception 'Solo puedes cambiar el estado de la cita';
    end if;
    if new.estado not in ('confirmada', 'en_silla', 'atendida', 'no_llego', 'rechazada', 'cancelada') then
      raise exception 'Estado no permitido';
    end if;
    return new;
  end if;
  if (to_jsonb(new) - 'estado' - 'actualizada_en') is distinct from (to_jsonb(old) - 'estado' - 'actualizada_en') then
    raise exception 'Solo puedes cambiar el estado de la cita';
  end if;
  if new.estado not in ('confirmada', 'en_silla', 'atendida', 'no_llego') then
    raise exception 'Estado no permitido para un barbero';
  end if;
  return new;
end $$;

-- 5. El gerente lee lo mismo que la recepción
drop policy if exists "citas gerente" on public.citas;
create policy "citas gerente" on public.citas for select to authenticated
  using (barberia_id = public.mi_barberia() and public.es_gerente());
drop policy if exists "citas gerente estado" on public.citas;
create policy "citas gerente estado" on public.citas for update to authenticated
  using (barberia_id = public.mi_barberia() and public.es_gerente())
  with check (barberia_id = public.mi_barberia() and public.es_gerente());
drop policy if exists "perfiles gerente lee" on public.perfiles;
create policy "perfiles gerente lee" on public.perfiles for select to authenticated
  using (barberia_id = public.mi_barberia() and public.es_gerente());
drop policy if exists "bloqueos gerente lee" on public.bloqueos;
create policy "bloqueos gerente lee" on public.bloqueos for select to authenticated
  using (barberia_id = public.mi_barberia() and public.es_gerente());
drop policy if exists "clientes gerente lee" on public.clientes;
create policy "clientes gerente lee" on public.clientes for select to authenticated
  using (barberia_id = public.mi_barberia() and public.es_gerente());

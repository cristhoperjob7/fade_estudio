-- Paso 35: rol «Recepcionista» (solo plan VIP).
-- Puede ver la agenda de todos, revisar comprobantes, cambiar estados de citas, usar recordatorios y lista de espera.
-- NO ve ventas, reportes, comisiones, equipo, plan ni ajustes.
-- Pégalo completo en el SQL Editor de Supabase y ejecútalo una vez.

-- 1. El rol existe en la tabla de perfiles
do $$
declare n text;
begin
  for n in select conname from pg_constraint
           where conrelid = 'public.perfiles'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%dueno%' loop
    execute format('alter table public.perfiles drop constraint %I', n);
  end loop;
  alter table public.perfiles add constraint perfiles_rol_check check (rol in ('dueno', 'barbero', 'recepcion'));
end $$;

-- 2. Funciones de acceso (una recepcionista deja de tener acceso sola si la barbería baja de VIP)
create or replace function public.es_recepcion()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.perfiles p
    where p.id = auth.uid() and p.rol = 'recepcion' and p.activo
      and public.barberia_vigente(p.barberia_id) and public.plan_de(p.barberia_id) = 'vip'
  )
$$;

create or replace function public.es_gestion()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.es_dueno() or public.es_recepcion()
$$;

-- 3. Solo el plan VIP puede tener recepcionistas; no atienden clientes ni ganan comisión
create or replace function public.validar_rol_recepcion()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.rol <> 'recepcion' then return new; end if;
  new.atiende := false;
  new.comision_pct := 0;
  if tg_op = 'INSERT' or old.rol is distinct from 'recepcion' then
    if public.plan_de(new.barberia_id) is distinct from 'vip' then
      raise exception 'LIMITE_PLAN: El rol Recepcionista es del plan VIP.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists perfiles_validar_recepcion on public.perfiles;
create trigger perfiles_validar_recepcion before insert or update on public.perfiles
  for each row execute function public.validar_rol_recepcion();

-- 4. Revisar comprobantes: dueño o recepcionista
create or replace function public.aprobar_cita(p_cita uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.citas;
begin
  if not public.es_gestion() then raise exception 'No tienes permiso para aprobar'; end if;
  select * into c from public.citas ci where ci.id = p_cita and ci.barberia_id = public.mi_barberia() for update;
  if c.id is null or c.estado <> 'por_revisar' then raise exception 'Esta reserva ya fue revisada'; end if;
  update public.citas set estado = 'confirmada', revisada_por = auth.uid(), revisada_en = now(), motivo_rechazo = ''
   where id = c.id;
  insert into public.cobros (barberia_id, cita_id, barbero_id, cliente_id, monto, metodo)
  values (c.barberia_id, c.id, c.barbero_id, c.cliente_id, c.precio, 'transferencia');
end $$;

create or replace function public.rechazar_cita(p_cita uuid, p_motivo text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare c public.citas;
begin
  if not public.es_gestion() then raise exception 'No tienes permiso para rechazar'; end if;
  select * into c from public.citas ci where ci.id = p_cita and ci.barberia_id = public.mi_barberia() for update;
  if c.id is null or c.estado <> 'por_revisar' then raise exception 'Esta reserva ya fue revisada'; end if;
  update public.citas
     set estado = 'rechazada', revisada_por = auth.uid(), revisada_en = now(),
         motivo_rechazo = left(btrim(coalesce(p_motivo, '')), 300)
   where id = c.id;
end $$;

create or replace function public.puede_ver_comprobante(p_nombre text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.es_gestion() and exists (
    select 1 from public.citas c
    where c.codigo = split_part(p_nombre, '/', 1) and c.barberia_id = public.mi_barberia()
  )
$$;

-- 5. Qué puede cambiar una recepcionista en una cita: solo su estado
create or replace function public.citas_limitar_barbero()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.es_dueno() then return new; end if;
  if public.es_recepcion() then
    if (to_jsonb(new) - 'estado' - 'actualizada_en' - 'revisada_por' - 'revisada_en' - 'motivo_rechazo')
       is distinct from (to_jsonb(old) - 'estado' - 'actualizada_en' - 'revisada_por' - 'revisada_en' - 'motivo_rechazo') then
      raise exception 'Solo puedes cambiar el estado de la cita';
    end if;
    if new.estado not in ('confirmada', 'atendida', 'no_llego', 'rechazada', 'cancelada') then
      raise exception 'Estado no permitido';
    end if;
    return new;
  end if;
  if (to_jsonb(new) - 'estado' - 'actualizada_en') is distinct from (to_jsonb(old) - 'estado' - 'actualizada_en') then
    raise exception 'Solo puedes cambiar el estado de la cita';
  end if;
  if new.estado not in ('confirmada', 'atendida', 'no_llego') then
    raise exception 'Estado no permitido para un barbero';
  end if;
  return new;
end $$;

-- 6. Lo que puede leer la recepcionista (nada de ventas ni cobros)
drop policy if exists "citas recepción" on public.citas;
create policy "citas recepción" on public.citas for select to authenticated
  using (barberia_id = public.mi_barberia() and public.es_recepcion());
drop policy if exists "citas recepción estado" on public.citas;
create policy "citas recepción estado" on public.citas for update to authenticated
  using (barberia_id = public.mi_barberia() and public.es_recepcion())
  with check (barberia_id = public.mi_barberia() and public.es_recepcion());
drop policy if exists "perfiles recepción lee" on public.perfiles;
create policy "perfiles recepción lee" on public.perfiles for select to authenticated
  using (barberia_id = public.mi_barberia() and public.es_recepcion());
drop policy if exists "bloqueos recepción lee" on public.bloqueos;
create policy "bloqueos recepción lee" on public.bloqueos for select to authenticated
  using (barberia_id = public.mi_barberia() and public.es_recepcion());
drop policy if exists "clientes recepción lee" on public.clientes;
create policy "clientes recepción lee" on public.clientes for select to authenticated
  using (barberia_id = public.mi_barberia() and public.es_recepcion());

-- 7. Lista de espera: dueño o recepcionista
drop policy if exists lista_espera_ver on public.lista_espera;
create policy lista_espera_ver on public.lista_espera for select to authenticated
  using (barberia_id = public.mi_barberia() and public.es_gestion());
drop policy if exists lista_espera_editar on public.lista_espera;
create policy lista_espera_editar on public.lista_espera for update to authenticated
  using (barberia_id = public.mi_barberia() and public.es_gestion())
  with check (barberia_id = public.mi_barberia() and public.es_gestion());
drop policy if exists lista_espera_borrar on public.lista_espera;
create policy lista_espera_borrar on public.lista_espera for delete to authenticated
  using (barberia_id = public.mi_barberia() and public.es_gestion());

-- Paso 46: cuando un cliente cancela, avisa al dueño y al barbero y anota la devolución pendiente.
begin;

-- 1. Devoluciones pendientes (solo si el cliente ya había enviado su comprobante).
--    El nombre y el teléfono no se copian: se leen de la cita, así el borrado por plazos también los cubre.
create table if not exists public.devoluciones (
  cita_id          uuid primary key references public.citas(id) on delete cascade,
  barberia_id      uuid not null references public.barberias(id) on delete cascade,
  barbero_id       uuid references public.perfiles(id) on delete set null,
  monto            numeric not null default 0,
  creada_en        timestamptz not null default now(),
  devuelta_en      timestamptz,
  devuelta_por     uuid
);
create index if not exists devoluciones_pendientes_idx on public.devoluciones (barberia_id) where devuelta_en is null;

alter table public.devoluciones enable row level security;
revoke all on public.devoluciones from anon, authenticated;
grant select on public.devoluciones to authenticated;

-- Dueño y recepción ven las de su barbería; cada barbero, las suyas.
drop policy if exists devoluciones_ver on public.devoluciones;
create policy devoluciones_ver on public.devoluciones for select to authenticated
  using (barberia_id = public.mi_barberia() and (public.es_dueno() or public.es_recepcion() or barbero_id = auth.uid()));

create or replace function public.marcar_devolucion(p_cita uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.devoluciones d set devuelta_en = now(), devuelta_por = auth.uid()
  where d.cita_id = p_cita and d.devuelta_en is null and d.barberia_id = public.mi_barberia()
    and (public.es_dueno() or public.es_recepcion() or d.barbero_id = auth.uid());
  if not found then raise exception 'No se pudo marcar la devolución.'; end if;
end $$;
revoke all on function public.marcar_devolucion(uuid) from public, anon;
grant execute on function public.marcar_devolucion(uuid) to authenticated;

-- 2. Cancelación del cliente: igual que antes, y además anota la devolución y avisa.
create or replace function public.cancelar_cita_cliente(p_codigo text, p_token text)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.citas; cfg public.push_config; ahora timestamp := now() at time zone 'America/Santiago';
begin
  select * into c from public.citas
  where codigo = upper(btrim(p_codigo)) and token_seguimiento = p_token for update;
  if c.id is null or c.estado <> 'confirmada' then raise exception 'Esta hora ya no se puede cancelar.'; end if;
  if (c.fecha + make_interval(mins => c.inicio_min)) < ahora + interval '3 hours' then
    raise exception 'Faltan menos de 3 horas. Avisa por WhatsApp a la barbería.';
  end if;
  update public.citas set estado = 'cancelada' where id = c.id;

  if c.comprobante_en is not null and coalesce(c.precio, 0) > 0 then
    insert into public.devoluciones (cita_id, barberia_id, barbero_id, monto)
    values (c.id, c.barberia_id, c.barbero_id, c.precio)
    on conflict (cita_id) do nothing;
  end if;

  -- Un error al avisar nunca debe impedir que el cliente cancele.
  begin
    select * into cfg from public.push_config where id = 1;
    if cfg.url <> '' and cfg.url not like '%TU-PROYECTO%' and cfg.secreto not in ('', 'CAMBIA-ESTE-SECRETO') then
      perform net.http_post(
        url := rtrim(cfg.url, '/') || '/functions/v1/notificar-push',
        body := jsonb_build_object(
          'tipo', 'cancelacion', 'cita_id', c.id, 'barberia_id', c.barberia_id, 'barbero_id', c.barbero_id,
          'cliente', c.cliente_nombre, 'servicio', c.servicio_nombre, 'fecha', c.fecha, 'inicio_min', c.inicio_min,
          'monto', c.precio, 'devolver', c.comprobante_en is not null),
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', cfg.secreto)
      );
    end if;
  exception when others then null;
  end;
end $$;
grant execute on function public.cancelar_cita_cliente(text, text) to anon, authenticated;

-- 3. Los barberos también pueden activar avisos en su celular.
drop function if exists public.push_registrar(text, text, text, text);
create function public.push_registrar(p_endpoint text, p_p256dh text, p_auth text, p_agente text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Inicia sesión para activar los avisos.'; end if;
  insert into public.push_suscripciones (usuario_id, endpoint, p256dh, auth, agente)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, coalesce(p_agente, ''))
  on conflict (endpoint) do update
    set usuario_id = excluded.usuario_id, p256dh = excluded.p256dh, auth = excluded.auth, agente = excluded.agente;
end $$;
revoke all on function public.push_registrar(text, text, text, text) from public, anon;
grant execute on function public.push_registrar(text, text, text, text) to authenticated;

drop policy if exists "push propias" on public.push_suscripciones;
create policy "push propias" on public.push_suscripciones for all to authenticated
  using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());

notify pgrst, 'reload schema';
commit;

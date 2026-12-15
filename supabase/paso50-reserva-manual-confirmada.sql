-- Paso 50: las reservas hechas a mano (cliente que llega o llama) quedan CONFIRMADAS al tiro,
-- así aparecen en la agenda y no expiran como las que esperan una transferencia.
-- Solo dueño, gerente o recepción. Pégalo completo en el SQL Editor de Supabase y ejecútalo una vez.

create or replace function public.confirmar_reserva_manual(p_codigo text)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.citas;
begin
  if not public.es_gestion() then raise exception 'No tienes permiso para crear reservas'; end if;
  select * into c from public.citas ci
   where ci.codigo = p_codigo and ci.barberia_id = public.mi_barberia() for update;
  if c.id is null then raise exception 'No encontramos la reserva'; end if;
  if c.estado <> 'pendiente_pago' then return; end if;
  update public.citas
     set estado = 'confirmada', hold_hasta = null, revisada_por = auth.uid(), revisada_en = now()
   where id = c.id;
end $$;
grant execute on function public.confirmar_reserva_manual(text) to authenticated;

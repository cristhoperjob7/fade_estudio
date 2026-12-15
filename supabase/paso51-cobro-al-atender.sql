-- Paso 51: al marcar una cita como ATENDIDA, si no tiene cobro todavía, se registra uno (transferencia).
-- Las citas cuyo comprobante ya se aprobó tienen su cobro desde que se aprobó el comprobante (no se duplica).
-- Sirve para las reservas manuales (cliente que llega o llama), que se cobran en el local.
-- Pégalo completo en el SQL Editor de Supabase y ejecútalo una vez.

create or replace function public.cobro_al_atender()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.estado = 'atendida' and old.estado is distinct from 'atendida'
     and new.barbero_id is not null
     and not exists (select 1 from public.cobros c where c.cita_id = new.id) then
    insert into public.cobros (barberia_id, cita_id, barbero_id, cliente_id, monto, metodo)
    values (new.barberia_id, new.id, new.barbero_id, new.cliente_id, new.precio, 'transferencia');
  end if;
  return new;
end $$;

drop trigger if exists citas_cobro_al_atender on public.citas;
create trigger citas_cobro_al_atender after update of estado on public.citas
  for each row execute function public.cobro_al_atender();

-- Arregla las citas de HOY que ya quedaron atendidas sin cobro (por ejemplo tu reserva de prueba).
insert into public.cobros (barberia_id, cita_id, barbero_id, cliente_id, monto, metodo)
select c.barberia_id, c.id, c.barbero_id, c.cliente_id, c.precio, 'transferencia'
  from public.citas c
 where c.estado = 'atendida' and c.fecha = public.hoy_chile() and c.barbero_id is not null
   and not exists (select 1 from public.cobros x where x.cita_id = c.id);

-- Paso 39: deja «barber-studio-593» limpia para empezar a agendar clientes.
-- Borra ventas, citas, clientes (frecuentes), lista de espera y avisos.
-- Se quedan: barbería, equipo, servicios, horarios, bloqueos, página, plan y pagos de suscripción.
-- OJO: no se puede deshacer. Pégalo completo en el SQL Editor de Supabase.

begin;

do $$
declare v uuid := (select id from public.barberias where slug = 'barber-studio-593');
begin
  if v is null then raise exception 'No existe la barbería barber-studio-593'; end if;

  delete from public.cobros              where barberia_id = v;  -- ventas
  delete from public.auditoria_citas     where barberia_id = v;
  delete from public.huellas_comprobante where barberia_id = v;
  delete from public.avisos              where barberia_id = v;
  delete from public.lista_espera        where barberia_id = v;
  delete from public.citas               where barberia_id = v;
  delete from public.clientes            where barberia_id = v;  -- clientes frecuentes
  delete from public.cierres_caja        where barberia_id = v;
end $$;

commit;

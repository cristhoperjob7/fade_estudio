-- Paso 40: borrado automático de datos personales según los plazos de conservación.
--  · IP cifrada de las reservas: 30 días.
--  · Lista de espera: 30 días después del día pedido.
--  · Clientes sin visitas: 2 años (la cita queda para las cuentas, sin nombre ni celular).
--  · Comprobantes: 6 meses (los borra la función «limpiar-datos»).
-- Pégalo completo en el SQL Editor de Supabase y ejecútalo una vez.

create or replace function public.limpiar_datos_vencidos()
returns void language plpgsql security definer set search_path = '' as $$
declare corte date := public.hoy_chile() - interval '2 years';
begin
  update public.citas set ip_hash = null
   where ip_hash is not null and creada_en < now() - interval '30 days';

  delete from public.lista_espera where fecha < public.hoy_chile() - 30;

  -- Citas antiguas de personas que no han vuelto: se les quitan los datos personales.
  update public.citas c set cliente_nombre = 'Cliente eliminado', cliente_telefono = '', cliente_email = null, cliente_id = null
   where c.fecha < corte and c.cliente_nombre <> 'Cliente eliminado'
     and (c.cliente_telefono = '' or not exists (
       select 1 from public.citas r
        where r.barberia_id = c.barberia_id and r.cliente_telefono = c.cliente_telefono and r.fecha >= corte));

  -- Fichas de clientes sin ninguna visita en 2 años.
  create temporary table _viejos on commit drop as
    select cl.id from public.clientes cl
     where cl.creado_en < corte
       and not exists (select 1 from public.citas c where c.cliente_id = cl.id and c.fecha >= corte);
  update public.citas  set cliente_id = null where cliente_id in (select id from _viejos);
  update public.cobros set cliente_id = null where cliente_id in (select id from _viejos);
  delete from public.clientes where id in (select id from _viejos);
end $$;
revoke all on function public.limpiar_datos_vencidos() from public, anon, authenticated;

-- Pide a la función «limpiar-datos» que borre los comprobantes antiguos.
create or replace function public.pedir_borrado_comprobantes()
returns void language plpgsql security definer set search_path = '' as $$
declare c public.push_config;
begin
  select * into c from public.push_config where id = 1;
  if c.url = '' or c.url like '%TU-PROYECTO%' or c.secreto in ('', 'CAMBIA-ESTE-SECRETO') then return; end if;
  if to_regnamespace('net') is null then return; end if;
  perform net.http_post(
    url := rtrim(c.url, '/') || '/functions/v1/limpiar-datos',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', c.secreto));
end $$;
revoke all on function public.pedir_borrado_comprobantes() from public, anon, authenticated;

-- Una vez al día, de madrugada (hora UTC).
select cron.schedule('fs-limpiar-datos', '40 7 * * *', 'select public.limpiar_datos_vencidos(); select public.pedir_borrado_comprobantes();');

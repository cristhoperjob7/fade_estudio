-- Paso 34: los reportes son solo para planes Pro y VIP (también en el servidor, no solo en pantalla).
-- Pégalo completo en el SQL Editor de Supabase y ejecútalo una vez.

do $$
begin
  if to_regprocedure('public.reporte_negocio_datos()') is null then
    alter function public.reporte_negocio() rename to reporte_negocio_datos;
  end if;
end $$;
revoke all on function public.reporte_negocio_datos() from public, anon, authenticated;

create or replace function public.reporte_negocio()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if public.mi_barberia() is null or not public.es_dueno() then
    raise exception 'Solo el dueño puede ver los reportes.';
  end if;
  if public.plan_de(public.mi_barberia()) = 'basico' then
    raise exception 'PREMIUM: los reportes son de los planes Pro y VIP.';
  end if;
  return public.reporte_negocio_datos();
end $$;
grant execute on function public.reporte_negocio() to authenticated;

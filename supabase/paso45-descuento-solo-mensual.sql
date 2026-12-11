-- Paso 45: los códigos de descuento valen solo para el plan mensual (el anual ya trae meses gratis).
-- La base lo asegura aunque alguien envíe el código por fuera de la página.
begin;

create or replace function public.quitar_descuento_anual()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.ciclo = 'anual' and new.descuento_codigo is not null then
    -- Deja las columnas del descuento «sin descuento»: vacías, o en 0 si no admiten vacío.
    new := jsonb_populate_record(new, (
      select jsonb_object_agg(c.column_name, case when c.is_nullable = 'YES' then 'null'::jsonb else '0'::jsonb end)
      from information_schema.columns c
      where c.table_schema = 'public' and c.table_name = 'solicitudes_plan'
        and c.column_name in ('descuento_codigo', 'descuento_pct', 'descuento_meses')
    ));
  end if;
  return new;
end $$;

drop trigger if exists solicitudes_sin_descuento_anual on public.solicitudes_plan;
create trigger solicitudes_sin_descuento_anual
  before insert or update on public.solicitudes_plan
  for each row execute function public.quitar_descuento_anual();

commit;

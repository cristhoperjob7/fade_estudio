-- =====================================================================
-- Fade Studio · paso30-quitar-chat.sql · Quita el chat de la comunidad
--
-- Borra todo lo del chat: tablas chat_*, sus políticas, triggers y
-- funciones, las tareas programadas (cron) que lo limpiaban y su
-- presencia en Realtime. Recrea eliminar_barberia_datos sin la línea
-- que borraba chat_mensajes.
--
-- Ojo: los mensajes del chat se pierden para siempre.
-- Ejecutar DESPUÉS de paso01 a paso29. Se puede ejecutar más de una vez.
-- =====================================================================

begin;

-- 1. eliminar_barberia_datos sin el chat (va primero para que nunca quede apuntando a una tabla borrada)
create or replace function public.eliminar_barberia_datos(p_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'No autorizado'; end if;
  if not exists (select 1 from public.barberias b where b.id = p_id) then raise exception 'No existe esa barbería'; end if;
  delete from public.auditoria_citas where barberia_id = p_id;
  delete from public.huellas_comprobante where barberia_id = p_id;
  delete from public.solicitudes_plan where barberia_id = p_id;   -- solicitudes de cambio de plan de esta barbería
  delete from public.barberias where id = p_id;                   -- el resto se borra solo (cascade)
end $function$;

-- 2. Tareas programadas (pg_cron) que mencionan el chat, si pg_cron está instalado
do $$
declare
  j record;
begin
  if to_regclass('cron.job') is not null then
    for j in execute 'select jobid, jobname from cron.job where command ilike ''%chat%''' loop
      perform cron.unschedule(j.jobid);
      raise notice 'Cron quitado: % (id %)', j.jobname, j.jobid;
    end loop;
  end if;
end $$;

-- 3. Tablas del chat. Al borrarlas se van también sus políticas, triggers e índices,
--    y salen solas de la publicación de Realtime.
drop table if exists public.chat_mensajes    cascade;
drop table if exists public.chat_fijados     cascade;
drop table if exists public.chat_lecturas    cascade;
drop table if exists public.chat_bloqueados  cascade;
drop table if exists public.chat_ajustes     cascade;
drop table if exists public.chat_baneados    cascade;
drop table if exists public.chat_estado      cascade;
drop table if exists public.chat_expulsados  cascade;
drop table if exists public.chat_registro    cascade;

-- Por si quedó alguna otra tabla chat_* que no estaba en la lista
do $$
declare
  t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'chat\_%' loop
    execute format('drop table if exists public.%I cascade', t.tablename);
    raise notice 'Tabla extra borrada: %', t.tablename;
  end loop;
end $$;

-- 4. Funciones del chat (chat_enviar, chat_comando, triggers de limpieza, etc.).
--    Se borran todas las de public con «chat» en el nombre, menos las que vienen de una extensión.
--    cascade también quita cualquier trigger de otra tabla que llamara a una de ellas.
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as firma
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname ilike '%chat%'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('drop function if exists %s cascade', f.firma);
    raise notice 'Función borrada: %', f.firma;
  end loop;
end $$;

commit;

-- 5. Revisión: debe salir vacío.
select 'tabla' tipo, tablename::text nombre from pg_tables where schemaname = 'public' and tablename ilike '%chat%'
union all
select 'funcion', p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname ilike '%chat%'
union all
select 'trigger', tgname || ' en ' || tgrelid::regclass from pg_trigger
  where not tgisinternal and (tgname ilike '%chat%' or tgfoid::regproc::text ilike '%chat%')
union all
select 'realtime', tablename::text from pg_publication_tables where pubname = 'supabase_realtime' and tablename ilike '%chat%';

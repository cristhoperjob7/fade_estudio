-- Paso 47: precios nuevos. El anual son 10 meses (2 gratis). El código FUNDADOR ya está en 30% por 3 meses.
-- No cambia lo que pagan las barberías ya creadas: cada una guarda su propio precio.
update public.planes set precio_mensual = 7990,  precio_anual = 79900  where clave = 'basico';
update public.planes set precio_mensual = 14990, precio_anual = 149900 where clave = 'pro';
update public.planes set precio_mensual = 29990, precio_anual = 299900 where clave = 'vip';

select clave, precio_mensual, precio_anual from public.planes order by orden;

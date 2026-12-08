# Fade Studio

SaaS de agenda y reservas para barberías (multi-barbería). PWA en React 18 + Vite + TypeScript. Backend en Supabase (proyecto elqvumcckodpwsqjupji). Se despliega en Cloudflare Workers. Repo en GitHub: cristhoperjob7/fade_estudio.

## Cómo trabajar
- Responde siempre en español simple y directo.
- Antes de cambios grandes de diseño, muéstrame alternativas y espera mi "dale".
- Diseño: solo tema oscuro, mobile-first. Las pantallas no deben alargarse mucho hacia abajo: usa menú lateral o pestañas.
- Colores: fondo #0a0b0f, azul #2563eb, dorado #e0b24a (dorado solo para lo premium y el plan Pro).
- Tipografía: una sola familia, Inter variable (@fontsource-variable/inter), vía var(--font-base) definida en app.css. Pesos: 400 texto, 500 etiquetas y botones, 600 títulos chicos, 700 títulos grandes. Títulos en mayúscula normal; solo las etiquetas chicas van en mayúsculas.
- Las clases CSS nuevas llevan un prefijo propio (ej. pl-, dp-, fs-) para no chocar con las existentes.

## Reglas técnicas
- TypeScript estricto con noUnusedLocals y noUnusedParameters. Cloudflare compila con `tsc --noEmit && vite build`, así que una variable sin usar rompe el despliegue.
- No ejecutes `npm run build` salvo que yo lo pida.
- El SQL nuevo va en supabase/pasoNN-nombre.sql. Yo lo pego en el SQL Editor de Supabase. No reenvíes SQL viejo.
- Las Edge functions se despliegan con: npx supabase functions deploy <nombre> --project-ref elqvumcckodpwsqjupji
- Orden al publicar un cambio: primero SQL, luego Edge functions, al final git.
- No hagas commit ni push: yo los hago. Al terminar, dime qué probaste y qué no.
- Nunca pegues claves ni secretos en el código. Van como secretos de Supabase o en .env.local (que no se sube).

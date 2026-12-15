// Edge Function: equipo
// Crea cuentas de barberos y cambia claves y correos. Solo la puede usar el dueño (con su sesión).
// Hace falta porque crear usuarios requiere la clave secreta de Supabase, que nunca va en la app.
// Subir con:  npx supabase functions deploy equipo
import { createClient } from "npm:@supabase/supabase-js@2";

const URL_SUPABASE = Deno.env.get("SUPABASE_URL") ?? "";
const CLAVE_SERVICIO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json" } });

function iniciales(nombre: string): string {
  const p = nombre.trim().split(/\s+/).filter(Boolean);
  const r = p.length >= 2 ? p[0][0] + p[1][0] : (p[0] ?? "??").slice(0, 2);
  return r.toUpperCase();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const admin = createClient(URL_SUPABASE, CLAVE_SERVICIO, { auth: { persistSession: false } });

  // 1) Solo el dueño activo.
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u } = await admin.auth.getUser(jwt);
  if (!u?.user) return json({ error: "Sesión no válida" }, 401);
  const { data: yo } = await admin.from("perfiles").select("rol,activo,barberia_id").eq("id", u.user.id).maybeSingle();
  if (!yo || yo.rol !== "dueno" || !yo.activo) return json({ error: "Solo el dueño puede hacer esto" }, 403);
  const { data: vigente } = await admin.rpc("barberia_vigente", { p_id: yo.barberia_id });
  if (!vigente) return json({ error: "La suscripción de la barbería está vencida" }, 403);

  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");

  // 2) Crear un barbero.
  if (b.accion === "crear") {
    const nombre = texto(b.nombre);
    const correo = texto(b.correo).toLowerCase();
    const clave = typeof b.clave === "string" ? b.clave : "";
    const esRecepcion = b.rol === "recepcion";
    const comision = esRecepcion ? 0 : Number(b.comision_pct);
    const telefono = texto(b.telefono).slice(0, 20);
    if (nombre.length < 2 || nombre.length > 60) return json({ error: "Escribe el nombre del barbero" }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return json({ error: "El correo no es válido" }, 400);
    if (clave.length < 8) return json({ error: "La clave debe tener al menos 8 caracteres" }, 400);
    if (!Number.isFinite(comision) || comision < 0 || comision > 100) return json({ error: "La comisión debe estar entre 0 y 100" }, 400);

    if (esRecepcion) {
      const { data: bar } = await admin.from("barberias").select("plan").eq("id", yo.barberia_id).maybeSingle();
      if (bar?.plan !== "vip") return json({ error: "El rol Recepcionista es del plan VIP." }, 403);
    }
    const nuevo = await admin.auth.admin.createUser({ email: correo, password: clave, email_confirm: true });
    if (nuevo.error || !nuevo.data.user) {
      const ya = /already|registered|exists/i.test(nuevo.error?.message ?? "");
      return json({ error: ya ? "Ese correo ya tiene una cuenta" : "No se pudo crear la cuenta" }, 400);
    }
    const id = nuevo.data.user.id;
    const { error } = await admin.from("perfiles").insert({
      id, barberia_id: yo.barberia_id, rol: esRecepcion ? "recepcion" : "barbero", nombre, iniciales: iniciales(nombre), correo, telefono,
      comision_pct: comision, atiende: !esRecepcion, activo: true,
    });
    if (error) {
      await admin.auth.admin.deleteUser(id); // no dejar una cuenta a medias
      return json({ error: "No se pudo guardar al barbero" }, 500);
    }
    return json({ ok: true, usuario_id: id });
  }

  // 3) Cambiar la clave de alguien del equipo.
  if (b.accion === "clave") {
    const id = texto(b.usuario_id);
    const clave = typeof b.clave === "string" ? b.clave : "";
    if (clave.length < 8) return json({ error: "La clave debe tener al menos 8 caracteres" }, 400);
    // Solo gente de SU barbería.
    const { data: p } = await admin.from("perfiles").select("id").eq("id", id).eq("barberia_id", yo.barberia_id).maybeSingle();
    if (!p) return json({ error: "No encontramos a esa persona" }, 404);
    const { error } = await admin.auth.admin.updateUserById(id, { password: clave });
    if (error) return json({ error: "No se pudo cambiar la clave" }, 500);
    return json({ ok: true });
  }

  // 3b) Cambiar el correo de entrada de un barbero o recepcionista (nunca el del dueño).
  if (b.accion === "correo") {
    const id = texto(b.usuario_id);
    const correo = texto(b.correo).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return json({ error: "El correo no es válido" }, 400);
    // Solo gente de SU barbería y que no sea el dueño.
    const { data: p } = await admin.from("perfiles").select("id,rol").eq("id", id).eq("barberia_id", yo.barberia_id).maybeSingle();
    if (!p) return json({ error: "No encontramos a esa persona" }, 404);
    if (p.rol === "dueno") return json({ error: "El correo del dueño se cambia desde su propia cuenta" }, 403);
    const { error } = await admin.auth.admin.updateUserById(id, { email: correo, email_confirm: true });
    if (error) {
      const ya = /already|registered|exists|duplicate/i.test(error.message ?? "");
      return json({ error: ya ? "Ese correo ya tiene una cuenta" : "No se pudo cambiar el correo" }, 400);
    }
    await admin.from("perfiles").update({ correo }).eq("id", id);
    return json({ ok: true });
  }

  // 4) Eliminar a alguien del equipo. La base decide si se borra del todo o se archiva (si tiene historial).
  if (b.accion === "eliminar") {
    const id = texto(b.usuario_id);
    const { data: modo, error } = await admin.rpc("eliminar_miembro", { p_id: id, p_barberia: yo.barberia_id });
    if (error) {
      const m = error.code === "P0001" ? error.message : "No se pudo eliminar";
      return json({ error: m }, 400);
    }
    const { data: fotos } = await admin.storage.from("avatares").list(id);
    if (fotos?.length) await admin.storage.from("avatares").remove(fotos.map((f) => `${id}/${f.name}`));
    const r = modo === "borrar"
      ? await admin.auth.admin.deleteUser(id)
      // Con historial: la cuenta queda bloqueada y sin su correo (que se puede volver a usar).
      : await admin.auth.admin.updateUserById(id, {
        email: `eliminado-${id}@eliminado.invalid`, password: crypto.randomUUID(), email_confirm: true, ban_duration: "876000h",
      });
    if (r.error) return json({ error: "No se pudo cerrar su cuenta. Inténtalo de nuevo." }, 500);
    return json({ ok: true });
  }

  return json({ error: "Acción no válida" }, 400);
});

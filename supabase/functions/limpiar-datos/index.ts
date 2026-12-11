// Borra los comprobantes de transferencia con más de 6 meses (archivo y referencia en la cita).
// La llama una vez al día la base de datos, con el mismo secreto que usan los avisos push.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const URL_SUPABASE = Deno.env.get("SUPABASE_URL") ?? "";
const CLAVE_SERVICIO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const SECRETO = Deno.env.get("PUSH_WEBHOOK_SECRET") ?? "";
const MESES = 6;

const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return responder({ error: "Método no permitido" }, 405);
  if (!SECRETO || req.headers.get("x-webhook-secret") !== SECRETO) return responder({ error: "No autorizado" }, 401);

  const admin = createClient(URL_SUPABASE, CLAVE_SERVICIO, { auth: { persistSession: false } });
  const limite = new Date();
  limite.setMonth(limite.getMonth() - MESES);

  const { data, error } = await admin
    .from("citas")
    .select("id,comprobante_path")
    .not("comprobante_path", "is", null)
    .lt("comprobante_en", limite.toISOString())
    .limit(500);
  if (error) return responder({ error: "No se pudo leer" }, 500);
  if (!data || data.length === 0) return responder({ borrados: 0 });

  const borrado = await admin.storage.from("comprobantes").remove(data.map((c) => c.comprobante_path as string));
  if (borrado.error) return responder({ error: "No se pudieron borrar los archivos" }, 500);

  const cambio = await admin.from("citas").update({ comprobante_path: null }).in("id", data.map((c) => c.id));
  if (cambio.error) return responder({ error: "No se pudo actualizar" }, 500);
  return responder({ borrados: data.length });
});

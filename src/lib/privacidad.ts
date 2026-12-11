import { supabase } from "./supabase";

/** Versión vigente de la Política de Privacidad. Al subirla se vuelve a pedir la aceptación. */
export const VERSION_POLITICA = "1.1";
export const FECHA_POLITICA = "10 de diciembre de 2026";

const CLAVE_ANON = "fs-anonimo";

/** Identificador al azar de este navegador, para dejar constancia sin saber quién es. */
export function idAnonimo(): string {
  try {
    const g = localStorage.getItem(CLAVE_ANON);
    if (g) return g;
    const n = crypto.randomUUID();
    localStorage.setItem(CLAVE_ANON, n);
    return n;
  } catch {
    return crypto.randomUUID();
  }
}

/** Deja la evidencia en el servidor. Si falla no interrumpe lo que la persona estaba haciendo. */
export async function registrarConsentimiento(tipo: "privacidad" | "cookies", eleccion: boolean, origen: "reserva" | "espera" | "cookies") {
  try {
    await supabase.rpc("registrar_consentimiento", { p_tipo: tipo, p_version: VERSION_POLITICA, p_eleccion: eleccion, p_origen: origen, p_anon: idAnonimo() });
  } catch {
    /* sin conexión: la reserva sigue su curso */
  }
}

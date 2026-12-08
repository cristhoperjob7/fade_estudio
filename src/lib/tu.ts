import type { NombreIcono } from "../components/Icon";

/**
 * Pantallas cortas que se abren desde «Tú» (/panel/tu/<seccion> o /admin/tu/<seccion>).
 * El título se usa en la barra superior y en la propia pantalla.
 */
export const SECCIONES_TU = {
  perfil: { titulo: "Editar perfil", icono: "user" },
  clave: { titulo: "Cambiar clave", icono: "lock" },
  avisos: { titulo: "Avisos en este celular", icono: "phone" },
  servicios: { titulo: "Servicios y precios", icono: "scissors" },
  pagina: { titulo: "Mi página", icono: "pagina" },
  barberia: { titulo: "Datos de la barbería", icono: "shop" },
  horario: { titulo: "Horario y reservas", icono: "clock" },
  transferencia: { titulo: "Datos de transferencia", icono: "cash" },
} as const satisfies Record<string, { titulo: string; icono: NombreIcono }>;

export type SeccionTu = keyof typeof SECCIONES_TU;

/** Secciones que solo ve el dueño (son los ajustes de su barbería). */
export const SECCIONES_DUENO: readonly SeccionTu[] = ["servicios", "pagina", "barberia", "horario", "transferencia"];

export function esSeccionTu(x: string | undefined): x is SeccionTu {
  return Boolean(x && x in SECCIONES_TU);
}

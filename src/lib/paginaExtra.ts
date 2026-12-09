import { useQuery } from "@tanstack/react-query";
import { exigir } from "./consultas";
import { supabase } from "./supabase";

/** Secciones de la página Pro que el dueño puede ocultar. */
export const SECCIONES = [
  { clave: "cifras", texto: "Cifras (años y cortes)" },
  { clave: "equipo", texto: "Barberos" },
  { clave: "trabajos", texto: "Trabajos" },
  { clave: "resena", texto: "Reseña" },
  { clave: "redes", texto: "Redes sociales" },
] as const;
export type ClaveSeccion = (typeof SECCIONES)[number]["clave"];

export type ExtraPagina = {
  titular: string;
  anios: number | null;
  cortes: number | null;
  resena_texto: string;
  resena_autor: string;
  instagram: string;
  tiktok: string;
  facebook: string;
  ocultas: string[];
};
export type BarberoPagina = { id: string; nombre: string; iniciales: string; especialidad: string; descripcion: string; foto_path: string | null };
export type DatosExtra = { extra: ExtraPagina; barberos: BarberoPagina[] };

export const EXTRA_VACIO: ExtraPagina = { titular: "", anios: null, cortes: null, resena_texto: "", resena_autor: "", instagram: "", tiktok: "", facebook: "", ocultas: [] };

export function normalizarExtra(d: Partial<DatosExtra> | null | undefined): DatosExtra {
  return {
    extra: { ...EXTRA_VACIO, ...(d?.extra ?? {}), ocultas: d?.extra?.ocultas ?? [] },
    barberos: d?.barberos ?? [],
  };
}

/** Datos nuevos de la página Pro (titular, cifras, reseña, redes y barberos). */
export function useExtraPublico(slug: string, activo: boolean) {
  return useQuery({
    queryKey: ["publico", slug, "extra"],
    enabled: activo,
    staleTime: 30_000,
    queryFn: async () => normalizarExtra(await exigir<Partial<DatosExtra> | null>(supabase.rpc("pagina_extra_publica", { p_slug: slug }))),
  }).data;
}

/** Enlace de una red: acepta @usuario o la dirección completa. */
export function enlaceRed(red: "instagram" | "tiktok" | "facebook", valor: string): string {
  const v = valor.trim();
  if (!v) return "";
  if (/^https?:\/\//i.test(v)) return v;
  const u = v.replace(/^@/, "").replace(/\s/g, "");
  if (red === "instagram") return `https://instagram.com/${u}`;
  if (red === "tiktok") return `https://tiktok.com/@${u}`;
  return `https://facebook.com/${u}`;
}

/** ¿Abierto ahora? Hora de Chile. */
export function estaAbierto(apertura: number, cierre: number): boolean {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Santiago", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
  const h = Number(p.find((x) => x.type === "hour")?.value ?? 0) % 24;
  const m = Number(p.find((x) => x.type === "minute")?.value ?? 0);
  const min = h * 60 + m;
  return min >= apertura && min < cierre;
}

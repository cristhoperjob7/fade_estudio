import { queryOptions } from "@tanstack/react-query";
import { exigir } from "./consultas";
import { supabase } from "./supabase";
import { diaSemana, sumarDias } from "./fecha";

/* Datos y cuentas de la pantalla Reportes. Todo viene de las funciones del paso 53 (se revisan plan y rol en el servidor). */

export type Periodo = "hoy" | "sem" | "mes" | "ant";
export type Resumen = { ingresos: number; cortes: number; no_vinieron: number; reservas: number; nuevos: number };
export type FilaEquipo = {
  id: string;
  nombre: string;
  iniciales: string;
  pct: number;
  cortes: number;
  ingresos: number;
  comision: number;
  ingresos_ant: number;
  ticket: number;
  ocupacion: number;
};
export type DatosPeriodo = {
  plan: "pro" | "vip";
  hoy: string;
  actual: Resumen;
  anterior: Resumen;
  por_dia: { fecha: string; ingresos: number; cortes: number }[];
  por_hora: { hora: number; ingresos: number; cortes: number }[];
  equipo: FilaEquipo[];
  servicios: { nombre: string; cortes: number; ingresos: number }[];
  meta_mensual: number | null;
};
export type Peak = { semanas: number; total: number; celdas: { dia: number; bloque: number; cortes: number }[] };
export type FilaPago = {
  barbero_id: string;
  nombre: string;
  iniciales: string;
  pct: number;
  cortes: number;
  ventas: number;
  monto: number;
  pago: { id: string; medio: "transferencia" | "efectivo"; pagado_en: string; monto: number } | null;
};
export type Ciclo = {
  inicio: string;
  fin: string;
  paga_el: string;
  cerrado: boolean;
  total: number;
  cantidad: number;
  pagados: number;
  filas: FilaPago[];
  atrasado?: boolean;
  dia?: number;
  dias?: number;
};
export type TipoCiclo = "semana" | "quincena" | "mes";
export type ResumenPagos = { ciclo: TipoCiclo; hoy: string; listo: Ciclo[]; en_curso: Ciclo | null; historial: Ciclo[] };
export type MisPagos = {
  paga_el: string;
  llevas: number;
  cortes: number;
  inicio: string;
  fin: string;
  pagos: { id: string; inicio: string; fin: string; monto: number; medio: string; pagado_en: string }[];
};

export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const MESES_CORTO = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const DIAS_CORTO = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
export const DIAS_LARGO = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

const n = (f: string) => Number(f.slice(8, 10));
const m = (f: string) => Number(f.slice(5, 7)) - 1;
const primeroDeMes = (f: string, k = 0) => {
  const d = new Date(Date.UTC(Number(f.slice(0, 4)), Number(f.slice(5, 7)) - 1 + k, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
};
export const ultimoDeMes = (f: string) => sumarDias(primeroDeMes(f, 1), -1);

/** "7 al 13 de diciembre" o "30 de nov al 6 de dic" */
export function rangoTexto(ini: string, fin: string): string {
  if (ini === fin) return `${n(ini)} de ${MESES[m(ini)]}`;
  if (m(ini) === m(fin)) return `${n(ini)} al ${n(fin)} de ${MESES[m(fin)]}`;
  return `${n(ini)} de ${MESES_CORTO[m(ini)]} al ${n(fin)} de ${MESES_CORTO[m(fin)]}`;
}
export const fechaPagoTexto = (f: string) => `${DIAS_LARGO[diaSemana(f)]} ${n(f)}`;
export const fechaPagoLarga = (f: string) => `${DIAS_LARGO[diaSemana(f)]} ${n(f)} ${MESES_CORTO[m(f)]}`;
export function nombreCiclo(c: Pick<Ciclo, "inicio" | "fin">, tipo: TipoCiclo): string {
  if (tipo === "mes") return `${MESES[m(c.inicio)]}`;
  return `${tipo === "semana" ? "semana" : "quincena"} del ${rangoTexto(c.inicio, c.fin)}`;
}

export type Rangos = { desde: string; hasta: string; pDesde: string; pHasta: string; etiqueta: string; contra: string };
/** Periodo elegido y con qué se compara (misma regla del texto de diseño). */
export function rangos(p: Periodo, hoy: string): Rangos {
  if (p === "hoy") return { desde: hoy, hasta: hoy, pDesde: sumarDias(hoy, -7), pHasta: sumarDias(hoy, -7), etiqueta: "hoy", contra: "el mismo día de la semana pasada" };
  if (p === "sem") {
    const lunes = sumarDias(hoy, -((diaSemana(hoy) + 6) % 7));
    return { desde: lunes, hasta: hoy, pDesde: sumarDias(lunes, -7), pHasta: sumarDias(hoy, -7), etiqueta: "esta semana", contra: "la semana pasada" };
  }
  if (p === "mes") {
    const ini = primeroDeMes(hoy);
    const pIni = primeroDeMes(hoy, -1);
    const pFin = sumarDias(pIni, n(hoy) - 1);
    return { desde: ini, hasta: hoy, pDesde: pIni, pHasta: pFin > ultimoDeMes(pIni) ? ultimoDeMes(pIni) : pFin, etiqueta: "este mes", contra: "el mismo tramo del mes pasado" };
  }
  const ini = primeroDeMes(hoy, -1);
  return { desde: ini, hasta: ultimoDeMes(ini), pDesde: primeroDeMes(hoy, -2), pHasta: ultimoDeMes(primeroDeMes(hoy, -2)), etiqueta: "el mes pasado", contra: "el mes anterior" };
}

/** Variación en %. `null` si no hay con qué comparar; 0 si ambos son cero. */
export function variacion(a: number, b: number): number | null {
  if (b === 0) return a === 0 ? 0 : null;
  return Math.round(((a - b) / b) * 100);
}

export type Barra = { clave: string; etiqueta: string; valor: number; cortes: number; futura: boolean; detalle: string };
/** Barras del gráfico: Hoy por hora, Semana por día, y los meses por semana (1–7, 8–14…). */
export function barras(p: Periodo, d: DatosPeriodo, r: Rangos): Barra[] {
  const hoy = d.hoy;
  if (p === "hoy") {
    const horas = d.por_hora.map((x) => x.hora);
    const a = Math.min(10, ...horas);
    const b = Math.max(19, ...horas);
    const lista: Barra[] = [];
    for (let h = a; h <= b; h++) {
      const x = d.por_hora.find((y) => y.hora === h);
      lista.push({ clave: `h${h}`, etiqueta: String(h), valor: x?.ingresos ?? 0, cortes: x?.cortes ?? 0, futura: false, detalle: `${String(h).padStart(2, "0")}:00` });
    }
    return lista;
  }
  const porFecha = new Map(d.por_dia.map((x) => [x.fecha, x]));
  if (p === "sem") {
    const lista: Barra[] = [];
    for (let i = 0; i < 7; i++) {
      const f = sumarDias(r.desde, i);
      const x = porFecha.get(f);
      lista.push({ clave: f, etiqueta: DIAS_CORTO[(i + 1) % 7], valor: x?.ingresos ?? 0, cortes: x?.cortes ?? 0, futura: f > hoy, detalle: DIAS_CORTO[(i + 1) % 7] });
    }
    return lista;
  }
  const fin = r.hasta;
  const cortes = [1, 8, 15, 22, 29];
  const lista: Barra[] = [];
  for (const c of cortes) {
    const ini = sumarDias(r.desde, c - 1);
    if (ini > fin) break;
    const hasta = c === 29 ? fin : sumarDias(ini, 6) > fin ? fin : sumarDias(ini, 6);
    let valor = 0;
    let cant = 0;
    for (let f = ini; f <= hasta; f = sumarDias(f, 1)) {
      valor += porFecha.get(f)?.ingresos ?? 0;
      cant += porFecha.get(f)?.cortes ?? 0;
    }
    lista.push({ clave: ini, etiqueta: `${n(ini)}–${n(hasta)}`, valor, cortes: cant, futura: ini > hoy, detalle: `${n(ini)}–${n(hasta)}` });
  }
  return lista;
}

export const qPeriodo = (r: Rangos) =>
  queryOptions({
    queryKey: ["reportes", "periodo", r.desde, r.hasta, r.pDesde, r.pHasta],
    queryFn: () => exigir<DatosPeriodo>(supabase.rpc("reporte_periodo", { p_desde: r.desde, p_hasta: r.hasta, p_ant_desde: r.pDesde, p_ant_hasta: r.pHasta })),
    staleTime: 30_000,
  });
export const qPeak = queryOptions({ queryKey: ["reportes", "peak"], queryFn: () => exigir<Peak>(supabase.rpc("horas_peak")), staleTime: 5 * 60_000 });
export const qPagos = queryOptions({ queryKey: ["reportes", "pagos"], queryFn: () => exigir<ResumenPagos>(supabase.rpc("pagos_resumen")), staleTime: 15_000 });
export const qMisPagos = queryOptions({ queryKey: ["reportes", "mis-pagos"], queryFn: () => exigir<MisPagos>(supabase.rpc("mis_pagos")), staleTime: 30_000 });

export const pagarComision = (barbero: string, c: Pick<Ciclo, "inicio" | "fin">, medio: string) =>
  exigir<{ id: string; nombre: string; monto: number; medio: string }>(supabase.rpc("pagar_comision", { p_barbero: barbero, p_inicio: c.inicio, p_fin: c.fin, p_medio: medio }));
export const pagarCiclo = (c: Pick<Ciclo, "inicio" | "fin">, medio: string) => exigir<{ pagados: number; total: number }>(supabase.rpc("pagar_ciclo", { p_inicio: c.inicio, p_fin: c.fin, p_medio: medio }));
export const deshacerPago = (id: string) => exigir<null>(supabase.rpc("deshacer_pago", { p_id: id }));
export const guardarAjustesReportes = (a: { ciclo?: TipoCiclo; meta?: number }) =>
  exigir<null>(supabase.rpc("guardar_ajustes_reportes", { p_ciclo: a.ciclo ?? null, p_meta: a.meta ?? null }));

/** Pide el PDF al servidor (revisa el plan allá también). */
export async function pedirPdf(p: Periodo, r: Rangos): Promise<Blob> {
  const { data, error } = await supabase.functions.invoke("reporte-pdf", { body: { periodo: p, desde: r.desde, hasta: r.hasta, p_desde: r.pDesde, p_hasta: r.pHasta } });
  if (error) {
    let msg = "";
    try {
      msg = ((await (error as { context?: Response }).context?.json()) as { error?: string } | undefined)?.error ?? "";
    } catch {
      /* sin detalle */
    }
    throw new Error(msg || "No pudimos armar el PDF. Revisa tu conexión.");
  }
  return data as Blob;
}

/** «Reporte Fade Studio semana 14-20 dic 2026.pdf» */
export function nombreArchivo(p: Periodo, r: Rangos): string {
  const a = r.hasta.slice(0, 4);
  if (p === "hoy") return `Reporte Fade Studio hoy ${n(r.desde)} ${MESES_CORTO[m(r.desde)]} ${a}.pdf`;
  if (p === "sem") {
    const fin = sumarDias(r.desde, 6);
    return `Reporte Fade Studio semana ${n(r.desde)}-${n(fin)} ${MESES_CORTO[m(fin)]} ${a}.pdf`;
  }
  return `Reporte Fade Studio mes ${MESES_CORTO[m(r.desde)]} ${a}.pdf`;
}

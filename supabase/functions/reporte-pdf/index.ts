// Edge Function: reporte-pdf
// Arma el reporte de un periodo como una sola hoja A4 (PDF). Solo para planes Pro y VIP.
// El plan y el rol los revisa la base de datos: se llama a reporte_periodo con la sesión de quien pide,
// y en Básico (o si no es el dueño) esa función falla y aquí se responde «no permitido».
// No usa claves secretas. Subir con:  npx supabase functions deploy reporte-pdf --project-ref elqvumcckodpwsqjupji
import { createClient } from "npm:@supabase/supabase-js@2";
import { PDFDocument, StandardFonts, rgb } from "npm:pdf-lib@1.17.1";
import type { PDFFont, PDFPage } from "npm:pdf-lib@1.17.1";

const URL_SUPABASE = Deno.env.get("SUPABASE_URL") ?? "";
const CLAVE_PUBLICA = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Resumen = { ingresos: number; cortes: number; no_vinieron: number; reservas: number; nuevos: number };
type Datos = {
  plan: string;
  hoy: string;
  actual: Resumen;
  anterior: Resumen;
  por_dia: { fecha: string; ingresos: number; cortes: number }[];
  por_hora: { hora: number; ingresos: number; cortes: number }[];
  equipo: { nombre: string; pct: number; cortes: number; ingresos: number; comision: number }[];
  servicios: { nombre: string; cortes: number; ingresos: number }[];
};

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const DIAS_C = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const aUTC = (f: string) => new Date(Date.UTC(Number(f.slice(0, 4)), Number(f.slice(5, 7)) - 1, Number(f.slice(8, 10))));
const dia = (f: string) => aUTC(f).getUTCDay();
const num = (f: string) => Number(f.slice(8, 10));
const mes = (f: string) => Number(f.slice(5, 7)) - 1;
const sumar = (f: string, n: number) => {
  const d = aUTC(f);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const largo = (f: string) => `${num(f)} de ${MESES[mes(f)]} de ${f.slice(0, 4)}`;
const clp = (n: number) => "$" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
/** pdf-lib con fuentes estándar solo escribe caracteres de Windows-1252. */
const lat = (s: string) => s.replace(/[−]/g, "-").replace(/[^\x20-\x7E -ÿ–—•…]/g, "?");

const PERIODOS = ["hoy", "sem", "mes", "ant"] as const;
type Periodo = (typeof PERIODOS)[number];
const CONTRA: Record<Periodo, string> = { hoy: "el mismo día de la semana pasada", sem: "la semana pasada", mes: "el mismo tramo del mes pasado", ant: "el mes anterior" };
const TITULO: Record<Periodo, string> = { hoy: "Hoy", sem: "Esta semana", mes: "Este mes", ant: "Mes pasado" };

function variacion(a: number, b: number): number | null {
  if (b === 0) return a === 0 ? 0 : null;
  return Math.round(((a - b) / b) * 100);
}

function barras(p: Periodo, d: Datos, desde: string, hasta: string): { etiqueta: string; valor: number; nombre: string }[] {
  if (p === "hoy") {
    const horas = d.por_hora.map((x) => x.hora);
    const a = Math.min(10, ...horas);
    const b = Math.max(19, ...horas);
    const l = [];
    for (let h = a; h <= b; h++) l.push({ etiqueta: String(h), valor: d.por_hora.find((x) => x.hora === h)?.ingresos ?? 0, nombre: `las ${h}:00` });
    return l;
  }
  const por = new Map(d.por_dia.map((x) => [x.fecha, x.ingresos]));
  if (p === "sem") {
    const l = [];
    for (let i = 0; i < 7; i++) {
      const f = sumar(desde, i);
      l.push({ etiqueta: DIAS_C[(i + 1) % 7], valor: por.get(f) ?? 0, nombre: `el ${DIAS[dia(f)]}` });
    }
    return l;
  }
  const l = [];
  for (const c of [1, 8, 15, 22, 29]) {
    const ini = sumar(desde, c - 1);
    if (ini > hasta) break;
    const fin = c === 29 || sumar(ini, 6) > hasta ? hasta : sumar(ini, 6);
    let v = 0;
    for (let f = ini; f <= fin; f = sumar(f, 1)) v += por.get(f) ?? 0;
    l.push({ etiqueta: `${num(ini)}-${num(fin)}`, valor: v, nombre: `la semana del ${num(ini)} al ${num(fin)}` });
  }
  return l;
}

function rangoTitulo(p: Periodo, desde: string, hasta: string): string {
  if (p === "hoy") return `${DIAS[dia(desde)][0].toUpperCase()}${DIAS[dia(desde)].slice(1)} ${largo(desde)}`;
  if (p === "sem") {
    const fin = sumar(desde, 6);
    return mes(desde) === mes(fin) ? `Semana del ${num(desde)} al ${num(fin)} de ${MESES[mes(fin)]} de ${fin.slice(0, 4)}` : `Semana del ${num(desde)} de ${MESES[mes(desde)]} al ${largo(fin)}`;
  }
  return `${MESES[mes(hasta)][0].toUpperCase()}${MESES[mes(hasta)].slice(1)} de ${hasta.slice(0, 4)}`;
}

/** Dibuja la hoja A4 vertical (fondo blanco) y devuelve el PDF. */
export async function armarPdf(d: Datos, periodo: Periodo, desde: string, hasta: string, barberia: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const pag: PDFPage = doc.addPage([595.28, 841.89]);
  const normal: PDFFont = await doc.embedFont(StandardFonts.Helvetica);
  const negrita: PDFFont = await doc.embedFont(StandardFonts.HelveticaBold);
  const H = 841.89;
  const M = 42;
  const W = 595.28 - M * 2;
  const NEGRO = rgb(0.1, 0.1, 0.1);
  const GRIS = rgb(0.45, 0.45, 0.45);
  const LINEA = rgb(0.86, 0.86, 0.84);
  const BRONCE = rgb(0.78, 0.59, 0.24);
  const VERDE = rgb(0.13, 0.5, 0.25);
  const ROJO = rgb(0.76, 0.24, 0.18);
  const y = (top: number) => H - top;
  const texto = (s: string, x: number, top: number, tam: number, f: PDFFont = normal, color = NEGRO) => pag.drawText(lat(s), { x, y: y(top) - tam * 0.8, size: tam, font: f, color });
  const derecha = (s: string, xDer: number, top: number, tam: number, f: PDFFont = normal, color = NEGRO) => texto(s, xDer - f.widthOfTextAtSize(lat(s), tam), top, tam, f, color);

  // 1) Encabezado
  texto("Fade Studio", M, 40, 11, negrita, BRONCE);
  texto(`Reporte · ${TITULO[periodo]}`, M, 56, 24, negrita);
  texto(barberia, M, 90, 13, negrita);
  texto(rangoTitulo(periodo, desde, hasta), M, 108, 11.5, normal, GRIS);
  pag.drawLine({ start: { x: M, y: y(132) }, end: { x: M + W, y: y(132) }, thickness: 1, color: LINEA });

  // 2) Cuatro números
  const A = d.actual;
  const B = d.anterior;
  const ticket = (r: Resumen) => (r.cortes ? Math.round(r.ingresos / r.cortes) : 0);
  const cuadros = [
    ["Ingresos", clp(A.ingresos), variacion(A.ingresos, B.ingresos)],
    ["Cortes", String(A.cortes), variacion(A.cortes, B.cortes)],
    ["Ticket promedio", clp(ticket(A)), variacion(ticket(A), ticket(B))],
    ["Clientes nuevos", String(A.nuevos), variacion(A.nuevos, B.nuevos)],
  ] as const;
  const gap = 10;
  const cw = (W - gap * 3) / 4;
  cuadros.forEach(([t, v, vr], i) => {
    const x = M + i * (cw + gap);
    pag.drawRectangle({ x, y: y(214), width: cw, height: 70, borderColor: LINEA, borderWidth: 1, color: rgb(0.985, 0.98, 0.97) });
    texto(t, x + 10, 152, 9.5, normal, GRIS);
    texto(v, x + 10, 168, 17, negrita);
    if (vr === null) texto("Sin datos antes", x + 10, 193, 8.5, normal, GRIS);
    else texto(`${vr > 0 ? "+" : vr < 0 ? "-" : ""}${Math.abs(vr)} % vs ${CONTRA[periodo].replace("el mismo día de la semana pasada", "mismo día sem. pasada").replace("el mismo tramo del mes pasado", "mismo tramo mes pasado")}`, x + 10, 193, 8.2, negrita, vr > 0 ? VERDE : vr < 0 ? ROJO : GRIS);
  });

  // 3) Gráfico de barras
  const lista = barras(periodo, d, desde, hasta);
  const mejor = lista.reduce((a, c) => (c.valor > a.valor ? c : a), lista[0]);
  texto("Ingresos por " + (periodo === "hoy" ? "hora" : periodo === "sem" ? "día" : "semana"), M, 234, 12, negrita);
  const gTop = 256;
  const gAlto = 120;
  const tope = Math.max(1, ...lista.map((x) => x.valor));
  const bw = W / lista.length;
  lista.forEach((x, i) => {
    const alto = Math.max(2, (x.valor / tope) * gAlto);
    const bx = M + i * bw + bw * 0.18;
    pag.drawRectangle({ x: bx, y: y(gTop + gAlto), width: bw * 0.64, height: alto, color: x === mejor && x.valor > 0 ? BRONCE : rgb(0.8, 0.8, 0.78) });
    const e = lat(x.etiqueta);
    texto(e, M + i * bw + bw / 2 - normal.widthOfTextAtSize(e, 8.5) / 2, gTop + gAlto + 5, 8.5, normal, GRIS);
  });
  pag.drawLine({ start: { x: M, y: y(gTop + gAlto) }, end: { x: M + W, y: y(gTop + gAlto) }, thickness: 0.8, color: LINEA });
  const noV = A.no_vinieron;
  const frase = `${mejor.valor > 0 ? `Tu mejor momento: ${mejor.nombre}, con ${clp(mejor.valor)}. ` : ""}No vinieron ${noV} ${noV === 1 ? "persona" : "personas"} de ${A.reservas} reservas.`;
  texto(frase, M, gTop + gAlto + 24, 10.5, normal, NEGRO);

  // 4) Equipo
  let t = 440;
  texto("Equipo", M, t, 12, negrita);
  t += 22;
  const cols = [M, M + 215, M + 300, M + 410];
  ["Barbero", "Cortes", "Ingresos", "Comisión"].forEach((h, i) => (i === 0 ? texto(h, cols[i], t, 9, negrita, GRIS) : derecha(h, i === 1 ? cols[1] + 40 : i === 2 ? cols[2] + 80 : M + W, t, 9, negrita, GRIS)));
  t += 14;
  pag.drawLine({ start: { x: M, y: y(t) }, end: { x: M + W, y: y(t) }, thickness: 0.8, color: LINEA });
  t += 6;
  const eq = d.equipo.filter((x) => x.cortes > 0).slice(0, 9);
  for (const x of eq) {
    texto(x.nombre, cols[0], t, 10.5);
    derecha(String(x.cortes), cols[1] + 40, t, 10.5);
    derecha(clp(x.ingresos), cols[2] + 80, t, 10.5);
    derecha(`${clp(x.comision)} (${x.pct}%)`, M + W, t, 10.5);
    t += 19;
  }
  pag.drawLine({ start: { x: M, y: y(t - 3) }, end: { x: M + W, y: y(t - 3) }, thickness: 0.8, color: LINEA });
  t += 4;
  texto("Total", cols[0], t, 10.5, negrita);
  derecha(String(eq.reduce((a, x) => a + x.cortes, 0)), cols[1] + 40, t, 10.5, negrita);
  derecha(clp(eq.reduce((a, x) => a + x.ingresos, 0)), cols[2] + 80, t, 10.5, negrita);
  derecha(clp(eq.reduce((a, x) => a + x.comision, 0)), M + W, t, 10.5, negrita);
  t += 34;

  // 5) Tres servicios más pedidos
  texto("Servicios más pedidos", M, t, 12, negrita);
  t += 22;
  d.servicios.slice(0, 3).forEach((s, i) => {
    texto(`${i + 1}. ${s.nombre}`, M, t, 10.5);
    derecha(`${s.cortes} ${s.cortes === 1 ? "corte" : "cortes"} · ${A.cortes ? Math.round((s.cortes / A.cortes) * 100) : 0} %`, M + W, t, 10.5);
    t += 19;
  });

  // 6) Pie
  pag.drawLine({ start: { x: M, y: y(H - 58) }, end: { x: M + W, y: y(H - 58) }, thickness: 0.8, color: LINEA });
  texto(`Generado el ${largo(d.hoy)} · Plan ${d.plan === "vip" ? "VIP" : "Pro"} · Página 1 de 1`, M, H - 46, 9, normal, GRIS);

  return await doc.save();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const auth = req.headers.get("authorization") ?? "";
  if (!auth) return json({ error: "Sesión no válida" }, 401);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const periodo = b.periodo as Periodo;
  const [desde, hasta, pDesde, pHasta] = [b.desde, b.hasta, b.p_desde, b.p_hasta].map((x) => (typeof x === "string" ? x : ""));
  if (!PERIODOS.includes(periodo) || ![desde, hasta, pDesde, pHasta].every((x) => FECHA.test(x))) return json({ error: "Datos no válidos" }, 400);

  // Todo se pide con la sesión de quien llama: la base revisa el plan y el rol.
  const cliente = createClient(URL_SUPABASE, CLAVE_PUBLICA, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data, error } = await cliente.rpc("reporte_periodo", { p_desde: desde, p_hasta: hasta, p_ant_desde: pDesde, p_ant_hasta: pHasta });
  if (error) {
    const m = error.message ?? "";
    if (/PREMIUM/.test(m)) return json({ error: "Exportar a PDF es parte de Pro y VIP." }, 403);
    if (/Solo el due/.test(m)) return json({ error: "Solo el dueño puede exportar reportes." }, 403);
    return json({ error: "No pudimos armar el reporte." }, 400);
  }
  const d = data as Datos;
  if (d.actual.cortes === 0) return json({ error: "Todavía no hay datos para exportar." }, 422);
  const { data: aj } = await cliente.from("ajustes").select("nombre").maybeSingle();
  const barberia = lat(String((aj as { nombre?: string } | null)?.nombre ?? "Mi barbería"));

  const bytes = await armarPdf(d, periodo, desde, hasta, barberia);
  return new Response(bytes, { status: 200, headers: { ...CORS, "Content-Type": "application/pdf", "Cache-Control": "no-store" } });
});

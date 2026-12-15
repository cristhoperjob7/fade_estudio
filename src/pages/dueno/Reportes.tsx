import { useQuery } from "@tanstack/react-query";
import { exigir } from "../../lib/consultas";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { clp } from "../../lib/dinero";
import { diaSemana, hm, hoyChile, sumarDias } from "../../lib/fecha";
import { qEquipo } from "../../lib/consultas";
import { useState } from "react";
import "../../styles/reportes.css";
import { enlaceWhatsapp, formatearTelefono } from "../../lib/whatsapp";
import Silueta from "../../components/Silueta";
import Icon from "../../components/Icon";
import { Link } from "react-router-dom";

type Reporte = {
  dias: { dia: number; citas: number; ingresos: number }[];
  horas: { hora: number; citas: number; ingresos: number }[];
  servicios: { nombre: string; citas: number; ingresos: number }[];
  inactivos: { nombre: string; telefono: string; ultima: string; visitas: number; dias: number }[];
  comisiones: { id: string; nombre: string; pct: number; citas: number; ventas: number; comision: number }[];
  resumen: { citas_30d: number; ingresos_30d: number; no_llego_30d: number; canceladas_30d: number };
};

const DIAS = ["domingos", "lunes", "martes", "miércoles", "jueves", "viernes", "sábados"];
const DIAS_CORTO = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const SEMANAS = 8;

type Periodo = "hoy" | "sem" | "mes" | "ant";
type Cita = { fecha: string; barbero_id: string; servicio_nombre: string; precio: number; estado: string };
const MESES_L = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const primeroDeMes = (f: string, n = 0) => {
  const [a, m] = f.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
};
/** Rango del periodo y el periodo anterior equivalente (mismos días, o el mes completo anterior). */
function rangos(p: Periodo, hoy: string): { desde: string; hasta: string; pDesde: string; pHasta: string; titulo: string } {
  if (p === "hoy") return { desde: hoy, hasta: hoy, pDesde: sumarDias(hoy, -1), pHasta: sumarDias(hoy, -1), titulo: "Hoy" };
  if (p === "sem") {
    const lunes = sumarDias(hoy, -((diaSemana(hoy) + 6) % 7));
    return { desde: lunes, hasta: hoy, pDesde: sumarDias(lunes, -7), pHasta: sumarDias(hoy, -7), titulo: "Esta semana" };
  }
  if (p === "mes") {
    const ini = primeroDeMes(hoy);
    const pIni = primeroDeMes(hoy, -1);
    const n = Number(hoy.slice(8)) - 1;
    const pFin = sumarDias(pIni, n);
    return { desde: ini, hasta: hoy, pDesde: pIni, pHasta: pFin < ini ? pFin : sumarDias(ini, -1), titulo: MESES_L[Number(hoy.slice(5, 7)) - 1] };
  }
  const ini = primeroDeMes(hoy, -1);
  return { desde: ini, hasta: sumarDias(primeroDeMes(hoy), -1), pDesde: primeroDeMes(hoy, -2), pHasta: sumarDias(ini, -1), titulo: MESES_L[Number(ini.slice(5, 7)) - 1] };
}
const delta = (a: number, b: number) => (b === 0 ? (a === 0 ? "Igual que antes" : "Sin datos antes") : `${a >= b ? "+" : "−"}${Math.abs(Math.round(((a - b) / b) * 100))}% vs. periodo anterior`);

function Kpi({ etiqueta, valor, nota, malo }: { etiqueta: string; valor: string; nota: string; malo?: boolean }) {
  return (
    <div className="rp2-kpi">
      <small>{etiqueta}</small>
      <b className="num">{valor}</b>
      <span className={malo ? "rp2-mal" : nota.startsWith("+") ? "rp2-bien" : ""}>{nota}</span>
    </div>
  );
}

/** Reporte por periodo: 4 números con comparación, ingresos por día, por barbero, servicios y comisiones a pagar. */
function PorPeriodo() {
  const hoy = hoyChile();
  const [periodo, setPeriodo] = useState<Periodo>("sem");
  const r = rangos(periodo, hoy);
  const equipo = useQuery(qEquipo).data ?? [];
  const consulta = useQuery({
    queryKey: ["citas", "reporte-periodo", r.pDesde, r.hasta],
    queryFn: async () =>
      (await exigir<Cita[] | null>(
        supabase.from("citas").select("fecha,barbero_id,servicio_nombre,precio,estado").in("estado", ["atendida", "no_llego"]).gte("fecha", r.pDesde).lte("fecha", r.hasta).limit(5000),
      )) ?? [],
  });
  const todas = consulta.data ?? null;
  const act = (todas ?? []).filter((c) => c.fecha >= r.desde && c.fecha <= r.hasta);
  const ant = (todas ?? []).filter((c) => c.fecha >= r.pDesde && c.fecha <= r.pHasta);
  const resumen = (l: Cita[]) => {
    const ok = l.filter((c) => c.estado === "atendida");
    const ing = ok.reduce((a, c) => a + c.precio, 0);
    return { ing, cortes: ok.length, ticket: ok.length ? Math.round(ing / ok.length) : 0, no: l.length - ok.length, ok };
  };
  const A = resumen(act);
  const B = resumen(ant);

  const porDia = new Map<string, number>();
  for (const c of A.ok) porDia.set(c.fecha, (porDia.get(c.fecha) ?? 0) + c.precio);
  const dias: { f: string; v: number }[] = [];
  // «Esta semana» muestra de lunes a domingo; los días que faltan quedan vacíos.
  const fin = periodo === "sem" ? sumarDias(r.desde, 6) : r.hasta;
  for (let f = r.desde; f <= fin && dias.length < 31; f = sumarDias(f, 1)) dias.push({ f, v: porDia.get(f) ?? 0 });
  const tope = Math.max(1, ...dias.map((d) => d.v));

  const porBarbero = equipo
    .filter((p) => p.atiende || p.rol === "barbero")
    .map((p) => {
      const ventas = A.ok.filter((c) => c.barbero_id === p.id).reduce((a, c) => a + c.precio, 0);
      return { p, ventas, comision: Math.round((ventas * p.comision_pct) / 100) };
    })
    .sort((a, b) => b.ventas - a.ventas);
  const serv = new Map<string, number>();
  for (const c of A.ok) serv.set(c.servicio_nombre, (serv.get(c.servicio_nombre) ?? 0) + 1);
  const servicios = [...serv.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const totalComisiones = porBarbero.reduce((a, x) => a + x.comision, 0);

  return (
    <section aria-label="Reporte por periodo">
      <div className="bq-fil" role="group" aria-label="Periodo">
        {(
          [
            ["hoy", "Hoy"],
            ["sem", "Esta semana"],
            ["mes", "Este mes"],
            ["ant", "Mes pasado"],
          ] as const
        ).map(([k, t]) => (
          <button key={k} type="button" aria-pressed={periodo === k} onClick={() => setPeriodo(k)}>
            {t}
          </button>
        ))}
      </div>
      {consulta.isError && (
        <p className="aviso error" role="alert">
          No pudimos cargar el reporte. Revisa tu conexión.
        </p>
      )}
      {!todas && !consulta.isError ? (
        <Silueta filas={2} alto={90} />
      ) : (
        <>
          <div className="rp2-kpis">
            <Kpi etiqueta="Ingresos" valor={clp(A.ing)} nota={delta(A.ing, B.ing)} />
            <Kpi etiqueta="Cortes" valor={String(A.cortes)} nota={delta(A.cortes, B.cortes)} />
            <Kpi etiqueta="Ticket promedio" valor={clp(A.ticket)} nota={delta(A.ticket, B.ticket)} />
            <Kpi etiqueta="No vinieron" valor={String(A.no)} nota={A.no === B.no ? "Igual que antes" : `${A.no > B.no ? "+" : "−"}${Math.abs(A.no - B.no)} vs. periodo anterior`} malo={A.no > B.no} />
          </div>

          <section className="rp-caja">
            <h2 className="tu-cap">Ingresos por día</h2>
            {A.ing === 0 && <p className="suave">Todavía no hay ventas en este periodo.</p>}
            <div className="rp2-dias" role="img" aria-label="Ingresos por día">
              {dias.map((d) => (
                <span key={d.f} className="rp2-col" title={`${d.f}: ${clp(d.v)}`}>
                  <i className={d.f === hoy ? "hoy" : d.f > hoy ? "futuro" : ""} style={{ height: `${Math.max(3, (d.v / tope) * 100)}%` }} />
                  {dias.length <= 8 && <small>{DIAS_CORTO[diaSemana(d.f)]}</small>}
                </span>
              ))}
            </div>
          </section>

          <section className="rp-caja">
            <h2 className="tu-cap">Ingresos por barbero</h2>
            {porBarbero.length === 0 ? <p className="suave">Aún no hay datos.</p> : <Barras datos={porBarbero.map((x) => ({ etiqueta: x.p.nombre.split(" ")[0], valor: x.ventas, texto: clp(x.ventas) }))} />}
          </section>

          <section className="rp-caja">
            <h2 className="tu-cap">Servicios más pedidos</h2>
            {servicios.length === 0 ? <p className="suave">Aún no hay datos.</p> : <Barras datos={servicios.map(([n, v]) => ({ etiqueta: n, valor: v, texto: String(v) }))} />}
          </section>

          <section className="rp-caja">
            <h2 className="tu-cap">
              Comisiones a pagar <span className="rp2-total">{clp(totalComisiones)}</span>
            </h2>
            <ul className="lista">
              {porBarbero.map((x) => (
                <li key={x.p.id} className="fila">
                  <span className="fila-cuerpo">
                    <b>{x.p.nombre}</b>
                    <small>
                      {x.p.comision_pct}% de {clp(x.ventas)}
                    </small>
                  </span>
                  <b className="num">{clp(x.comision)}</b>
                </li>
              ))}
            </ul>
            <p className="suave">Solo cuentan los cortes marcados como atendidos en {r.titulo.toLowerCase()}.</p>
          </section>
        </>
      )}
    </section>
  );
}

function Barras({ datos }: { datos: { etiqueta: string; valor: number; texto: string }[] }) {
  const max = Math.max(1, ...datos.map((d) => d.valor));
  return (
    <ul className="rp-barras">
      {datos.map((d) => (
        <li key={d.etiqueta}>
          <span className="rp-eti">{d.etiqueta}</span>
          <span className="rp-pista">
            <i style={{ width: `${Math.round((d.valor / max) * 100)}%` }} />
          </span>
          <span className="rp-val">{d.texto}</span>
        </li>
      ))}
    </ul>
  );
}

/** Reportes que dicen qué hacer: días flojos, clientes que no vuelven, servicios y horas más rentables, comisiones. */
export default function Reportes() {
  const { barberia } = useAuth();
  const bloqueado = (barberia?.plan ?? "basico") === "basico";
  const consulta = useQuery({ queryKey: ["citas", "reporte"], queryFn: () => exigir<Reporte>(supabase.rpc("reporte_negocio")), staleTime: 60_000, enabled: !bloqueado });
  const r = consulta.data;

  if (bloqueado)
    return (
      <>
        <h1 className="titulo">Reportes</h1>
        <div className="rp-candado">
          <span className="rp-cand-ico">
            <Icon nombre="lock" size={30} />
          </span>
          <b>Esta función es PREMIUM</b>
          <p>Los reportes te dicen qué días están flojos, qué clientes no vuelven y cuánto le corresponde a cada barbero. Están en los planes Pro y VIP.</p>
          <Link to="/panel/plan" className="btn btn-primario">
            Ver planes
          </Link>
        </div>
      </>
    );
  if (consulta.isError) return <p className="aviso error">No pudimos cargar los reportes. Revisa que paso33-confirmar-espera-reportes.sql esté ejecutado.</p>;
  if (!r) return <Silueta filas={5} alto={90} />;

  const conCitas = r.dias.filter((d) => d.citas > 0);
  const flojo = conCitas.length > 1 ? [...conCitas].sort((a, b) => a.citas - b.citas)[0] : null;
  const fuerte = conCitas.length > 0 ? [...conCitas].sort((a, b) => b.citas - a.citas)[0] : null;
  const topHoras = [...r.horas].sort((a, b) => b.citas - a.citas).slice(0, 3);
  const consejos: string[] = [];
  if (flojo && fuerte && flojo.dia !== fuerte.dia)
    consejos.push(`Tus ${DIAS[flojo.dia]} son los más flojos (${(flojo.citas / SEMANAS).toFixed(1)} citas por día). Prueba una promoción ese día. Los ${DIAS[fuerte.dia]} son los más fuertes (${(fuerte.citas / SEMANAS).toFixed(1)}).`);
  if (r.inactivos.length > 0) consejos.push(`${r.inactivos.length} ${r.inactivos.length === 1 ? "cliente no vuelve" : "clientes no vuelven"} hace más de 45 días. Escríbeles abajo.`);
  if (topHoras.length > 0 && topHoras[0].citas > 0) consejos.push(`Tus horas más pedidas son ${topHoras.map((h) => `${hm(h.hora * 60)}`).join(", ")}.`);
  if (r.resumen.no_llego_30d > 0) consejos.push(`${r.resumen.no_llego_30d} ${r.resumen.no_llego_30d === 1 ? "cliente no llegó" : "clientes no llegaron"} este mes. Usa «Recordatorios» el día antes.`);

  const mensaje = (nombre: string) =>
    `Hola ${nombre.trim().split(" ")[0]}, hace tiempo que no te vemos en ${barberia?.nombre ?? "la barbería"}. ¿Te agendo una hora? Reserva aquí: ${window.location.origin}/b/${barberia?.slug ?? ""}/reservar`;

  return (
    <>
      <h1 className="titulo">Reportes</h1>

      <PorPeriodo />

      <h2 className="seccion">Para decidir</h2>
      {consejos.length > 0 && (
        <section className="rp-caja" aria-label="Qué hacer">
          <h2 className="tu-cap">Qué hacer</h2>
          <ul className="rp-consejos">
            {consejos.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="rp-caja">
        <h2 className="tu-cap">Clientes que no vuelven</h2>
        {r.inactivos.length === 0 ? (
          <p className="suave">Todos tus clientes han vuelto hace poco.</p>
        ) : (
          <ul className="lista">
            {r.inactivos.map((c) => (
              <li key={c.telefono} className="fila">
                <span className="fila-cuerpo">
                  <b>{c.nombre}</b>
                  <small>
                    Hace {c.dias} días · {c.visitas} {c.visitas === 1 ? "visita" : "visitas"} · {formatearTelefono(c.telefono)}
                  </small>
                </span>
                <a className="btn btn-borde btn-chico" href={enlaceWhatsapp(c.telefono, mensaje(c.nombre))} target="_blank" rel="noreferrer">
                  <Icon nombre="whatsapp" size={16} /> Escribir
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

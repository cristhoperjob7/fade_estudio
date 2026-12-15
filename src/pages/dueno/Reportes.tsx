import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useAuth } from "../../lib/auth";
import { exigir } from "../../lib/consultas";
import { supabase } from "../../lib/supabase";
import { clp } from "../../lib/dinero";
import { hoyChile } from "../../lib/fecha";
import { enlaceWhatsapp, formatearTelefono } from "../../lib/whatsapp";
import {
  barras, DIAS_CORTO, DIAS_LARGO, deshacerPago, fechaPagoLarga, fechaPagoTexto, guardarAjustesReportes, nombreArchivo, nombreCiclo, pagarCiclo, pagarComision, pedirPdf, qPagos, qPeak, qPeriodo, rangoTexto, rangos, variacion,
} from "../../lib/reportes";
import type { Barra, Ciclo, DatosPeriodo, FilaPago, Periodo, Peak, Rangos, ResumenPagos, TipoCiclo } from "../../lib/reportes";
import Hoja from "../../components/Hoja";
import Icon from "../../components/Icon";
import { useToast } from "../../components/Toast";
import "../../styles/reportes-rq.css";

/* Reportes del dueño (diseño «Ingresos fijos y pestañas»). Clases rq-. Todo se calcula en el servidor (paso 53). */

const PERIODOS: [Periodo, string][] = [["hoy", "Hoy"], ["sem", "Semana"], ["mes", "Mes"], ["ant", "Mes pasado"]];
const PESTANAS = ["Ventas", "Equipo", "Servicios", "Pagos"] as const;
const reducido = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Número que cuenta hasta su valor nuevo en 650 ms. */
function useContar(valor: number): number {
  const [x, setX] = useState(valor);
  const actual = useRef(valor);
  useEffect(() => {
    if (reducido() || actual.current === valor) {
      actual.current = valor;
      setX(valor);
      return;
    }
    const de = actual.current;
    const t0 = performance.now();
    let id = 0;
    const paso = (t: number) => {
      const k = Math.min(1, (t - t0) / 650);
      actual.current = Math.round(de + (valor - de) * (1 - Math.pow(1 - k, 3)));
      setX(actual.current);
      if (k < 1) id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [valor]);
  return x;
}

function Chip({ a, b, invertir = false }: { a: number; b: number; invertir?: boolean }) {
  const v = variacion(a, b);
  if (v === null) return <span className="rq-chip nuevo">Nuevo</span>;
  const bueno = v === 0 ? null : invertir ? v < 0 : v > 0;
  return (
    <span className={`rq-chip${bueno === null ? "" : bueno ? " bien" : " mal"}`}>
      {v > 0 ? "+" : v < 0 ? "−" : ""}
      {Math.abs(v)} %
    </span>
  );
}

function Tarjeta4({ d, r }: { d: DatosPeriodo; r: Rangos }) {
  const { actual: A, anterior: B } = d;
  const vacio = A.cortes === 0 && A.no_vinieron === 0;
  const ticket = (x: typeof A) => (x.cortes ? Math.round(x.ingresos / x.cortes) : 0);
  const filas: { t: string; v: string; chip: ReactNode }[] = [
    { t: "Cortes", v: String(A.cortes), chip: <Chip a={A.cortes} b={B.cortes} /> },
    { t: "Ticket promedio", v: clp(ticket(A)), chip: <Chip a={ticket(A)} b={ticket(B)} /> },
    { t: "Clientes nuevos", v: String(A.nuevos), chip: <Chip a={A.nuevos} b={B.nuevos} /> },
    { t: "No vinieron", v: String(A.no_vinieron), chip: <Chip a={A.no_vinieron} b={B.no_vinieron} invertir /> },
  ];
  return (
    <div className="rq-cuatro" title={`Comparado con ${r.contra}`}>
      {filas.map((f) => (
        <div key={f.t} className="rq-kpi">
          <small>{f.t}</small>
          <b className="num">{vacio ? "0" : f.v}</b>
          {vacio ? <span className="rq-sin">Sin datos</span> : f.chip}
        </div>
      ))}
    </div>
  );
}

/* ---------- Franja fija de ingresos y meta ---------- */

function Franja({ d, r, periodo, vip, alMeta }: { d: DatosPeriodo; r: Rangos; periodo: Periodo; vip: boolean; alMeta: () => void }) {
  const monto = useContar(d.actual.ingresos);
  const vacio = d.actual.ingresos === 0 && d.actual.cortes === 0;
  const meta = d.meta_mensual ?? 0;
  const mostrarMeta = vip && (periodo === "mes" || periodo === "ant");
  const avance = meta > 0 ? Math.min(100, Math.round((d.actual.ingresos / meta) * 100)) : 0;
  return (
    <section className="rq-franja" aria-label="Ingresos">
      <div className="rq-fr-i">
        <small>Ingresos · {r.etiqueta}</small>
        <b className="num">{clp(monto)}</b>
      </div>
      {!vacio && (
        <div className="rq-fr-d">
          <Chip a={d.actual.ingresos} b={d.anterior.ingresos} />
          <small>vs {r.contra.replace("el mismo día de la semana pasada", "mismo día sem. pasada").replace("el mismo tramo del mes pasado", "mismo tramo mes pasado")}</small>
        </div>
      )}
      {vacio && <p className="rq-fr-vacio">Cuando atiendas el primer corte, aquí verás cuánto vendiste.</p>}
      {mostrarMeta && (
        <button type="button" className="rq-meta" onClick={alMeta} aria-label="Editar la meta del mes">
          {meta > 0 ? (
            <>
              <span>Meta {clp(meta)}</span>
              <i aria-hidden="true">
                <u style={{ width: `${avance}%` }} />
              </i>
              <b className="num">{avance} %</b>
            </>
          ) : (
            <span>Poner meta del mes</span>
          )}
        </button>
      )}
    </section>
  );
}

/* ---------- Pestaña Ventas ---------- */

function GraficoBarras({ lista, titulo, vacio }: { lista: Barra[]; titulo: string; vacio: boolean }) {
  const mejor = useMemo(() => lista.reduce((a, b, i) => (b.valor > lista[a].valor ? i : a), 0), [lista]);
  const [sel, setSel] = useState<number | null>(null);
  const idx = sel !== null && sel < lista.length ? sel : mejor;
  const tope = Math.max(1, ...lista.map((b) => b.valor));
  const elegida = lista[idx];
  useEffect(() => setSel(null), [lista.length]);
  return (
    <section className="rq-tarjeta rq-grafico">
      <header>
        <h2>{titulo}</h2>
        {!vacio && elegida && (
          <span className="num">
            {elegida.detalle} · {elegida.valor > 0 ? clp(elegida.valor) : "Cerrado"}
          </span>
        )}
      </header>
      <div className={`rq-barras${vacio ? " vacio" : ""}`} role="group" aria-label={titulo} style={{ "--n": lista.length } as CSSProperties}>
        {lista.map((b, i) => (
          <button key={b.clave} type="button" className={`rq-barra${i === idx && !vacio ? " on" : ""}${b.futura ? " futura" : ""}`} onClick={() => setSel(i)} disabled={vacio} aria-pressed={i === idx && !vacio} aria-label={`${b.detalle}: ${b.valor > 0 ? clp(b.valor) : "sin ventas"}`}>
            <i style={{ height: vacio ? "46%" : `${Math.max(4, (b.valor / tope) * 100)}%`, animationDelay: `${i * 45}ms` }} />
            <small>{b.etiqueta}</small>
          </button>
        ))}
        {vacio && <p className="rq-vacio-txt">Aún no hay cortes en este período.</p>}
      </div>
    </section>
  );
}

function PanVentas({ d, r, periodo }: { d: DatosPeriodo; r: Rangos; periodo: Periodo }) {
  const lista = useMemo(() => barras(periodo, d, r), [periodo, d, r]);
  const vacio = d.actual.cortes === 0;
  const titulo = periodo === "hoy" ? "Ingresos por hora" : periodo === "sem" ? "Ingresos por día" : "Ingresos por semana";
  const mejor = lista.reduce((a, b) => (b.valor > a.valor ? b : a), lista[0]);
  const lider = d.equipo[0];
  return (
    <>
      <div className="rq-c1">
        <GraficoBarras lista={lista} titulo={titulo} vacio={vacio} />
        <div className="rq-solo-cel">
          <Tarjeta4 d={d} r={r} />
        </div>
      </div>
      <div className="rq-c2 rq-solo-tab">
        <section className="rq-tarjeta">
          <h2>Lo que pasó</h2>
          {vacio ? (
            <p className="rq-suave">Todavía no hay cortes atendidos en este período.</p>
          ) : (
            <ul className="rq-frases">
              <li>
                Vendiste <b>{clp(d.actual.ingresos)}</b> en {d.actual.cortes} {d.actual.cortes === 1 ? "corte" : "cortes"}.
              </li>
              {mejor && mejor.valor > 0 && (
                <li>
                  Tu mejor momento fue <b>{mejor.detalle}</b>, con {clp(mejor.valor)}.
                </li>
              )}
              {lider && lider.cortes > 0 && (
                <li>
                  <b>{lider.nombre.split(" ")[0]}</b> lidera con {clp(lider.ingresos)} en {lider.cortes} cortes.
                </li>
              )}
              <li>
                No vinieron <b>{d.actual.no_vinieron}</b> de {d.actual.reservas} reservas.
              </li>
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

/* ---------- Pestaña Equipo ---------- */

const ini2 = (s: string) => s.slice(0, 2).toUpperCase();
const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function PanEquipo({ d, r, irAPagos }: { d: DatosPeriodo; r: Rangos; irAPagos: () => void }) {
  const eq = d.equipo.filter((x) => x.cortes > 0 || d.equipo.length <= 3);
  const tope = Math.max(1, ...d.equipo.map((x) => x.ingresos));
  const total = d.equipo.reduce((a, x) => a + x.comision, 0);
  const sin = d.actual.cortes === 0;
  return (
    <>
      <div className="rq-c1">
        <section className="rq-tarjeta">
          <h2>Ranking por ingresos</h2>
          {sin ? (
            <p className="rq-vacio-caja">Sin cortes aún</p>
          ) : (
            <ol className="rq-rank">
              {eq.map((x, i) => (
                <li key={x.id}>
                  <span className={`rq-av${i === 0 ? " oro" : ""}`} aria-hidden="true">
                    {ini2(x.iniciales)}
                  </span>
                  <div className="rq-rk-c">
                    <div className="rq-rk-t">
                      <b>{x.nombre.split(" ")[0]}</b>
                      <span className="rq-suave">{x.cortes} cortes</span>
                      <b className="num rq-rk-m">{clp(x.ingresos)}</b>
                      <Chip a={x.ingresos} b={x.ingresos_ant} />
                    </div>
                    <span className="rq-pista">
                      <i style={{ width: `${Math.round((x.ingresos / tope) * 100)}%`, animationDelay: `${i * 45}ms` }} />
                    </span>
                    <small className="rq-suave rq-solo-cel">
                      Ticket {clp(x.ticket)} · Ocup. {x.ocupacion} % · Com. {clp(x.comision)}
                    </small>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className="rq-tarjeta rq-com rq-solo-cel">
          <div>
            <small>Comisiones de {r.etiqueta}</small>
            <b className="num">{clp(total)}</b>
          </div>
          <button type="button" className="rq-btn-s" onClick={irAPagos}>
            Ver pagos
          </button>
        </section>
      </div>
      <div className="rq-c2 rq-solo-tab">
        <section className="rq-tarjeta">
          <h2>Detalle</h2>
          {sin ? (
            <p className="rq-vacio-caja">Sin cortes aún</p>
          ) : (
            <table className="rq-tabla">
              <thead>
                <tr>
                  <th>Barbero</th>
                  <th>Ticket</th>
                  <th>Ocupación</th>
                  <th>Comisión</th>
                </tr>
              </thead>
              <tbody>
                {eq.map((x) => (
                  <tr key={x.id}>
                    <td>{x.nombre.split(" ")[0]}</td>
                    <td className="num">{clp(x.ticket)}</td>
                    <td className="num">{x.ocupacion} %</td>
                    <td className="num">
                      {clp(x.comision)} <small>({x.pct}%)</small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="rq-suave rq-nota">La comisión es el % de cada barbero sobre lo que atendió en el período. La ocupación son los minutos atendidos sobre la jornada de los días con cortes.</p>
        </section>
      </div>
    </>
  );
}

/* ---------- Pestaña Servicios ---------- */

type Inactivo = { nombre: string; telefono: string; dias: number; visitas: number };

function PanServicios({ d, vip, peak }: { d: DatosPeriodo; vip: boolean; peak: Peak | undefined }) {
  const total = d.actual.cortes;
  const tope = Math.max(1, ...d.servicios.map((s) => s.cortes));
  return (
    <>
      <div className="rq-c1">
        <section className="rq-tarjeta">
          <h2>Servicios más pedidos</h2>
          {d.servicios.length === 0 ? (
            <p className="rq-vacio-caja">Sin cortes aún</p>
          ) : (
            <ol className="rq-serv">
              {d.servicios.map((s, i) => (
                <li key={s.nombre}>
                  <div className="rq-sv-t">
                    <b>{s.nombre}</b>
                    <span className="num">{s.cortes}</span>
                    <small className="rq-suave num">{total ? Math.round((s.cortes / total) * 100) : 0} %</small>
                  </div>
                  <span className="rq-pista">
                    <i style={{ width: `${Math.round((s.cortes / tope) * 100)}%`, animationDelay: `${i * 45}ms` }} />
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
      <div className="rq-c2">
        <HorasPeak vip={vip} peak={peak} />
      </div>
    </>
  );
}

function HorasPeak({ vip, peak }: { vip: boolean; peak: Peak | undefined }) {
  if (!vip)
    return (
      <section className="rq-tarjeta rq-punteada rq-peak-vip">
        <h2>Horas peak</h2>
        <p className="rq-suave">Mira qué días y horas se llenan más.</p>
        <span className="rq-pildora-vip">Solo VIP</span>
      </section>
    );
  const bloques = [10, 12, 14, 16, 18];
  const celdas = peak?.celdas ?? [];
  const max = Math.max(0, ...celdas.map((c) => c.cortes));
  const nivel = (dia: number, b: number) => {
    const c = celdas.find((x) => x.dia === dia && x.bloque === b)?.cortes ?? 0;
    return max === 0 || c === 0 ? 0 : Math.max(1, Math.ceil((c / max) * 4));
  };
  const top = celdas.reduce<(typeof celdas)[number] | null>((a, c) => (!a || c.cortes > a.cortes ? c : a), null);
  return (
    <section className="rq-tarjeta">
      <h2>Horas peak · 4 semanas</h2>
      <div className={`rq-calor${max === 0 ? " vacio" : ""}`} role="img" aria-label="Mapa de horas más llenas, de lunes a sábado">
        <span />
        {bloques.map((b) => (
          <small key={b}>{b}</small>
        ))}
        {[1, 2, 3, 4, 5, 6].map((dia) => (
          <div key={dia} className="rq-calor-f">
            <small>{DIAS_CORTO[dia]}</small>
            {bloques.map((b) => (
              <i key={b} className={`h${nivel(dia, b)}`} />
            ))}
          </div>
        ))}
      </div>
      <p className="rq-suave rq-nota">{max === 0 || !top ? "Se llena sola con tus reservas." : `Lo más lleno: ${DIAS_LARGO[top.dia % 7]} de ${top.bloque} a ${top.bloque + 2} h.`}</p>
    </section>
  );
}

/* ---------- Pestaña Pagos ---------- */

type Pendiente = { ciclo: Ciclo; fila: FilaPago } | { ciclo: Ciclo; todos: true };
type Anular = { fila: FilaPago; ciclo: Ciclo };

function PanPagos({ p, tipo, alCiclo, alPagar, alAnular, cargando }: { p: ResumenPagos | undefined; tipo: TipoCiclo; alCiclo: (t: TipoCiclo) => void; alPagar: (x: Pendiente) => void; alAnular: (x: Anular) => void; cargando: boolean }) {
  const listo = p?.listo ?? [];
  const pendientes = listo.reduce((a, c) => a + c.filas.filter((f) => !f.pago).reduce((s, f) => s + f.monto, 0), 0);
  const nombres: [TipoCiclo, string][] = [["semana", "Semana"], ["quincena", "15 días"], ["mes", "Mes"]];
  const enc = p?.en_curso ?? null;
  const reglas = tipo === "semana" ? "Va de lunes a domingo y se paga el lunes siguiente." : tipo === "quincena" ? "Se corta el 15 y el último día del mes, y se paga al día siguiente." : "Se corta el último día del mes y se paga el primer día hábil.";
  return (
    <>
      <div className="rq-c1">
        <div className="rq-seg rq-seg-ciclo" role="group" aria-label="Cada cuánto les pagas">
          {nombres.map(([k, t]) => (
            <button key={k} type="button" aria-pressed={tipo === k} onClick={() => alCiclo(k)}>
              {t}
            </button>
          ))}
        </div>
        <section className="rq-tarjeta">
          <header>
            <h2>Listo para pagar</h2>
            {listo.length > 0 && <b className="num rq-oro">{clp(pendientes)}</b>}
          </header>
          {cargando ? (
            <p className="rq-suave">Cargando…</p>
          ) : listo.length === 0 ? (
            <p className="rq-vacio-caja">Cuando cierre el primer ciclo con cortes, aquí verás cuánto pagarle a cada uno.</p>
          ) : (
            <>
              {listo.map((c) => (
                <div key={c.inicio} className="rq-ciclo">
                  <div className="rq-ciclo-t">
                    <span>
                      {mayus(nombreCiclo(c, tipo))}
                      {c.atrasado && <em className="rq-atr">Atrasado</em>}
                    </span>
                    <small className="rq-suave">
                      {c.pagados} de {c.cantidad} pagados
                    </small>
                  </div>
                  <ul className="rq-pagos">
                    {c.filas.map((f) => (
                      <li key={f.barbero_id}>
                        <span className="rq-pg-n">
                          <b>{f.nombre.split(" ")[0]}</b>
                          <small className="rq-suave">
                            {f.pct} % de {clp(f.ventas)} · {f.cortes} cortes
                          </small>
                        </span>
                        <b className="num">{clp(f.monto)}</b>
                        {f.pago ? (
                          <button type="button" className="rq-pagado" onClick={() => alAnular({ fila: f, ciclo: c })}>
                            <Icon nombre="check" size={14} /> Pagado
                          </button>
                        ) : (
                          <button type="button" className="rq-btn-p" onClick={() => alPagar({ ciclo: c, fila: f })}>
                            Pagar
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <button type="button" className="rq-btn-s rq-todo" onClick={() => alPagar({ ciclo: listo[0], todos: true })}>
                Marcar todo pagado
              </button>
            </>
          )}
        </section>
      </div>
      <div className="rq-c2">
        <section className="rq-tarjeta">
          <h2>En curso</h2>
          {enc ? (
            <>
              <p className="rq-suave">
                {mayus(nombreCiclo(enc, tipo))} · Cierra el {fechaPagoTexto(enc.fin)} y se paga el {fechaPagoTexto(enc.paga_el)}
              </p>
              <div className="rq-avance">
                <i>
                  <u style={{ width: `${Math.round(((enc.dia ?? 1) / (enc.dias ?? 1)) * 100)}%` }} />
                </i>
                <small className="rq-suave">
                  Día {enc.dia} de {enc.dias}
                </small>
              </div>
              <b className="num rq-total">{clp(enc.total)}</b>
            </>
          ) : (
            <p className="rq-vacio-caja">Sin ciclo en curso todavía.</p>
          )}
        </section>
        <section className="rq-tarjeta">
          <h2>Historial</h2>
          {(p?.historial ?? []).length === 0 ? (
            <p className="rq-suave">Aquí quedan los ciclos que ya pagaste.</p>
          ) : (
            <ul className="rq-hist">
              {(p?.historial ?? []).map((c) => {
                const ult = c.filas.map((f) => f.pago?.pagado_en ?? "").sort().pop() ?? "";
                return (
                  <li key={c.inicio}>
                    <span>{rangoTexto(c.inicio, c.fin)}</span>
                    <b className="num">{clp(c.total)}</b>
                    <small className="rq-ok">Pagado el {ult ? fechaPagoLarga(ult.slice(0, 10)) : ""}</small>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="rq-suave rq-nota">{reglas}</p>
        </section>
      </div>
    </>
  );
}

/* ---------- Hojas ---------- */

function HojaPagar({ x, tipo, alCerrar, alHecho }: { x: Pendiente; tipo: TipoCiclo; alCerrar: () => void; alHecho: (texto: string, deshacer: string[]) => void }) {
  const [medio, setMedio] = useState<"transferencia" | "efectivo">("transferencia");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const todos = "todos" in x;
  const pend = todos ? x.ciclo.filas.filter((f) => !f.pago) : [];
  const monto = todos ? pend.reduce((a, f) => a + f.monto, 0) : x.fila.monto;
  const quien = todos ? `a ${pend.length} ${pend.length === 1 ? "persona" : "personas"}` : `a ${x.fila.nombre.split(" ")[0]}`;
  const confirmar = async () => {
    setOcupado(true);
    setError("");
    try {
      if (todos) {
        const r = await pagarCiclo(x.ciclo, medio);
        alHecho(`Anotado: ${r.pagados} ${r.pagados === 1 ? "pago" : "pagos"}, ${clp(r.total)} por ${medio}.`, []);
      } else {
        const r = await pagarComision(x.fila.barbero_id, x.ciclo, medio);
        alHecho(`Anotado: ${r.nombre.split(" ")[0]}, ${clp(r.monto)} por ${medio}.`, [r.id]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : (e as { message?: string }).message ?? "No pudimos anotar el pago.");
      setOcupado(false);
    }
  };
  return (
    <Hoja titulo="Registrar pago" onCerrar={alCerrar}>
      <div className="rq-hoja">
        <p className="rq-hoja-q">
          ¿Ya le pagaste <b className="num">{clp(monto)}</b> {quien}?
        </p>
        <p className="rq-suave">Es su comisión de la {nombreCiclo(x.ciclo, tipo)}.</p>
        <div className="rq-seg" role="group" aria-label="Medio de pago">
          {(["transferencia", "efectivo"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={medio === m} onClick={() => setMedio(m)}>
              {m === "transferencia" ? "Transferencia" : "Efectivo"}
            </button>
          ))}
        </div>
        <p className="rq-nota rq-suave">Esto solo anota el pago en Fade Studio. No mueve dinero.</p>
        {error && (
          <p className="rq-error" role="alert">
            {error}
          </p>
        )}
        <div className="rq-hoja-bt">
          <button type="button" className="rq-btn-s" onClick={alCerrar} disabled={ocupado}>
            Cancelar
          </button>
          <button type="button" className="rq-btn-p grande" onClick={() => void confirmar()} disabled={ocupado}>
            {ocupado ? "Anotando…" : "Sí, ya le pagué"}
          </button>
        </div>
      </div>
    </Hoja>
  );
}

function HojaAnular({ x, alCerrar, alHecho }: { x: Anular; alCerrar: () => void; alHecho: () => void }) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  return (
    <Hoja titulo="Deshacer pago" onCerrar={alCerrar}>
      <div className="rq-hoja">
        <p className="rq-hoja-q">
          ¿Deshacer el pago de <b className="num">{clp(x.fila.pago?.monto ?? x.fila.monto)}</b> a {x.fila.nombre.split(" ")[0]}?
        </p>
        <p className="rq-suave">Vuelve a quedar pendiente. Queda anotado que se anuló.</p>
        {error && (
          <p className="rq-error" role="alert">
            {error}
          </p>
        )}
        <div className="rq-hoja-bt">
          <button type="button" className="rq-btn-s" onClick={alCerrar} disabled={ocupado}>
            Cancelar
          </button>
          <button
            type="button"
            className="rq-btn-p grande"
            disabled={ocupado}
            onClick={async () => {
              if (!x.fila.pago) return;
              setOcupado(true);
              try {
                await deshacerPago(x.fila.pago.id);
                alHecho();
              } catch (e) {
                setError((e as { message?: string }).message ?? "No pudimos deshacerlo.");
                setOcupado(false);
              }
            }}
          >
            Sí, deshacer
          </button>
        </div>
      </div>
    </Hoja>
  );
}

function HojaMeta({ actual, alCerrar, alHecho }: { actual: number; alCerrar: () => void; alHecho: () => void }) {
  const [v, setV] = useState(actual ? String(actual) : "");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  return (
    <Hoja titulo="Meta del mes" onCerrar={alCerrar}>
      <form
        className="rq-hoja"
        onSubmit={async (e) => {
          e.preventDefault();
          setOcupado(true);
          try {
            await guardarAjustesReportes({ meta: Number(v.replace(/\D/g, "")) || 0 });
            alHecho();
          } catch (er) {
            setError((er as { message?: string }).message ?? "No pudimos guardar la meta.");
            setOcupado(false);
          }
        }}
      >
        <label className="rq-campo">
          <span>¿Cuánto quieres vender este mes?</span>
          <input inputMode="numeric" autoFocus value={v ? clp(Number(v.replace(/\D/g, ""))) : ""} onChange={(e) => setV(e.target.value.replace(/\D/g, ""))} placeholder="$4.500.000" />
        </label>
        <p className="rq-nota rq-suave">Déjala vacía para quitarla.</p>
        {error && (
          <p className="rq-error" role="alert">
            {error}
          </p>
        )}
        <div className="rq-hoja-bt">
          <button type="button" className="rq-btn-s" onClick={alCerrar}>
            Cancelar
          </button>
          <button type="submit" className="rq-btn-p grande" disabled={ocupado}>
            Guardar
          </button>
        </div>
      </form>
    </Hoja>
  );
}

function HojaInactivos({ alCerrar, nombre, slug }: { alCerrar: () => void; nombre: string; slug: string }) {
  const q = useQuery({ queryKey: ["reportes", "inactivos"], queryFn: () => exigir<{ inactivos: Inactivo[] }>(supabase.rpc("reporte_negocio")), staleTime: 60_000 });
  const lista = q.data?.inactivos ?? [];
  const msj = (n: string) => `Hola ${n.trim().split(" ")[0]}, hace tiempo que no te vemos en ${nombre}. ¿Te agendo una hora? Reserva aquí: ${window.location.origin}/b/${slug}/reservar`;
  return (
    <Hoja titulo="Clientes que no vuelven" onCerrar={alCerrar}>
      <div className="rq-hoja">
        {q.isLoading ? (
          <p className="rq-suave">Cargando…</p>
        ) : lista.length === 0 ? (
          <p className="rq-suave">Todos tus clientes han vuelto hace poco.</p>
        ) : (
          <ul className="rq-pagos">
            {lista.map((c) => (
              <li key={c.telefono}>
                <span className="rq-pg-n">
                  <b>{c.nombre}</b>
                  <small className="rq-suave">
                    Hace {c.dias} días · {c.visitas} {c.visitas === 1 ? "visita" : "visitas"} · {formatearTelefono(c.telefono)}
                  </small>
                </span>
                <a className="rq-btn-s" href={enlaceWhatsapp(c.telefono, msj(c.nombre))} target="_blank" rel="noreferrer">
                  Escribir
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Hoja>
  );
}

/** Hoja con la vista previa del PDF y los botones para compartirlo o descargarlo. */
function HojaPdf({ d, r, periodo, barberia, alCerrar }: { d: DatosPeriodo; r: Rangos; periodo: Periodo; barberia: string; alCerrar: () => void }) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const nombre = nombreArchivo(periodo, r);
  const lista = useMemo(() => barras(periodo, d, r), [periodo, d, r]);
  const tope = Math.max(1, ...lista.map((b) => b.valor));
  const mejor = lista.reduce((a, b) => (b.valor > a.valor ? b : a), lista[0]);
  useEffect(() => {
    let vivo = true;
    pedirPdf(periodo, r)
      .then((b) => vivo && setBlob(b))
      .catch((e: unknown) => vivo && setError(e instanceof Error ? e.message : "No pudimos armar el PDF."));
    return () => {
      vivo = false;
    };
  }, [periodo, r]);
  const descargar = () => {
    if (!blob) return;
    const u = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = u;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(u), 4000);
  };
  const compartir = async () => {
    if (!blob) return;
    const f = new File([blob], nombre, { type: "application/pdf" });
    if (navigator.canShare?.({ files: [f] })) {
      try {
        await navigator.share({ files: [f], title: nombre });
      } catch {
        /* la persona cerró el menú de compartir */
      }
    } else descargar();
  };
  const A = d.actual;
  const tk = (x: typeof A) => (x.cortes ? Math.round(x.ingresos / x.cortes) : 0);
  return (
    <Hoja titulo="Exportar a PDF" onCerrar={alCerrar}>
      <div className="rq-hoja">
        <p className="rq-suave">
          {mayus(r.etiqueta)} · 1 página
        </p>
        <div className="rq-hoja-pdf" aria-label="Vista previa del PDF" role="img">
          <b className="rq-pv-m">Fade Studio</b>
          <b className="rq-pv-t">Reporte · {mayus(r.etiqueta)}</b>
          <span>{barberia}</span>
          <div className="rq-pv-k">
            {[["Ingresos", clp(A.ingresos)], ["Cortes", String(A.cortes)], ["Ticket", clp(tk(A))], ["Nuevos", String(A.nuevos)]].map(([t, v]) => (
              <span key={t}>
                <small>{t}</small>
                <b>{v}</b>
              </span>
            ))}
          </div>
          <div className="rq-pv-g">
            {lista.map((b) => (
              <i key={b.clave} className={b === mejor && b.valor > 0 ? "on" : ""} style={{ height: `${Math.max(4, (b.valor / tope) * 100)}%` }} />
            ))}
          </div>
          {d.equipo
            .filter((x) => x.cortes > 0)
            .slice(0, 4)
            .map((x) => (
              <p key={x.id}>
                <span>{x.nombre.split(" ")[0]}</span>
                <span>{clp(x.ingresos)}</span>
              </p>
            ))}
        </div>
        {error && (
          <p className="rq-error" role="alert">
            {error}
          </p>
        )}
        <div className="rq-hoja-bt">
          <button type="button" className="rq-btn-s" onClick={() => void compartir()} disabled={!blob}>
            <Icon nombre="compartir" size={16} /> Compartir
          </button>
          <button type="button" className="rq-btn-p grande" onClick={descargar} disabled={!blob}>
            {blob ? "Descargar" : error ? "No disponible" : "Armando el PDF…"}
          </button>
        </div>
      </div>
    </Hoja>
  );
}

/* ---------- Esqueleto, ejemplo del plan Básico y página ---------- */

function Esqueleto() {
  return (
    <div className="rq-esq" aria-busy="true" aria-label="Cargando reportes">
      <span style={{ height: 40 }} />
      <span style={{ height: 40 }} />
      <span style={{ height: 70 }} />
      <span style={{ height: 40 }} />
      <span className="rq-esq-g" />
    </div>
  );
}

const EJ_BARRAS: Barra[] = [["Lun", 180], ["Mar", 210], ["Mié", 260], ["Jue", 300], ["Vie", 410], ["Sáb", 520], ["Dom", 0]].map(([e, v]) => ({ clave: String(e), etiqueta: String(e), valor: Number(v) * 1000, cortes: 0, futura: false, detalle: String(e) }));

function Ejemplo() {
  return (
    <div className="rq-ej" aria-hidden="true">
      <div className="rq-franja">
        <div className="rq-fr-i">
          <small>Ingresos · esta semana</small>
          <b className="num">$1.880.000</b>
        </div>
        <div className="rq-fr-d">
          <span className="rq-chip bien">+18 %</span>
          <small>vs semana pasada</small>
        </div>
      </div>
      <div className="rq-tabs-ej">
        {PESTANAS.map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
      <GraficoBarras lista={EJ_BARRAS} titulo="Ingresos por día" vacio={false} />
    </div>
  );
}

export default function Reportes() {
  const { barberia } = useAuth();
  const plan = barberia?.plan ?? "basico";
  const vip = plan === "vip";
  const avisar = useToast();
  const cliente = useQueryClient();
  const hoy = hoyChile();
  const [periodo, setPeriodo] = useState<Periodo>("sem");
  const r = useMemo(() => rangos(periodo, hoy), [periodo, hoy]);
  const [tab, setTab] = useState(() => {
    const g = Number(localStorage.getItem("rq-tab"));
    return g >= 0 && g < 4 ? g : 0;
  });
  const carril = useRef<HTMLDivElement>(null);
  const [hoja, setHoja] = useState<null | { t: "pagar"; x: Pendiente } | { t: "anular"; x: Anular } | { t: "meta" } | { t: "inac" } | { t: "pdf" }>(null);

  const premium = plan !== "basico";
  const q = useQuery({ ...qPeriodo(r), enabled: premium, placeholderData: (a) => a });
  const pagos = useQuery({ ...qPagos, enabled: premium });
  const peak = useQuery({ ...qPeak, enabled: vip });
  const d = q.data;

  const ancho = () => carril.current?.clientWidth ?? 0;
  const deslizable = () => !!carril.current && carril.current.scrollWidth > carril.current.clientWidth + 4;
  const ir = (i: number) => {
    setTab(i);
    localStorage.setItem("rq-tab", String(i));
    if (deslizable()) carril.current?.scrollTo({ left: i * ancho(), behavior: reducido() ? "auto" : "smooth" });
  };
  useLayoutEffect(() => {
    if (deslizable() && carril.current) carril.current.scrollLeft = tab * ancho();
    // Solo al mostrarse la página con datos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!d]);
  const alDeslizar = () => {
    if (!deslizable()) return;
    const i = Math.max(0, Math.min(3, Math.round((carril.current?.scrollLeft ?? 0) / Math.max(1, ancho()))));
    if (i !== tab) {
      setTab(i);
      localStorage.setItem("rq-tab", String(i));
    }
  };

  const refrescar = () => Promise.all([cliente.invalidateQueries({ queryKey: ["reportes"] })]);
  const hecho = (texto: string, ids: string[]) => {
    setHoja(null);
    void refrescar();
    avisar(texto, "ok", ids.length === 1 ? { accion: { texto: "Deshacer", alHacer: () => void deshacerPago(ids[0]).then(refrescar).then(() => avisar("Pago deshecho.")).catch(() => avisar("No pudimos deshacerlo.", "error")) }, ms: 6000 } : undefined);
  };
  const cambiarCiclo = async (t: TipoCiclo) => {
    try {
      await guardarAjustesReportes({ ciclo: t });
      await refrescar();
    } catch (e) {
      avisar((e as { message?: string }).message ?? "No pudimos cambiar el ciclo.", "error");
    }
  };
  const sinDatos = !d || (d.actual.cortes === 0 && d.actual.no_vinieron === 0);
  const pdf = () => {
    if (!premium) return avisar("Exportar a PDF es parte de Pro y VIP.", "error");
    if (sinDatos) return avisar("Todavía no hay datos para exportar.", "error");
    setHoja({ t: "pdf" });
  };
  const hayPendiente = (pagos.data?.listo ?? []).length > 0;

  const cabecera = (
    <header className="rq-cab">
      <Link to="/panel" className="rq-volver" aria-label="Volver">
        <Icon nombre="back" size={20} />
      </Link>
      <h1>Reportes</h1>
      <span className={`rq-plan ${plan}`}>{plan === "basico" ? "BÁSICO" : plan.toUpperCase()}</span>
      {premium && (
        <button type="button" className="rq-ico" onClick={() => setHoja({ t: "inac" })} aria-label="Clientes que no vuelven">
          <Icon nombre="users" size={18} />
        </button>
      )}
      <button type="button" className={`rq-pdf${premium && !sinDatos ? "" : " gris"}`} onClick={pdf} aria-label="Exportar a PDF">
        <Icon nombre={premium ? "descargar" : "lock"} size={17} /> PDF
      </button>
    </header>
  );

  if (!premium)
    return (
      <div className="rq rq-basico">
        {cabecera}
        <div className="rq-borroso">
          <Ejemplo />
        </div>
        <div className="rq-candado" role="region" aria-label="Reportes es parte de Pro y VIP">
          <h2>Reportes es parte de Pro y VIP</h2>
          <ul>
            <li>Ingresos, cortes y ticket comparados con antes</li>
            <li>Ranking del equipo y pago de comisiones</li>
            <li>Exportar a PDF con lo más importante</li>
            <li>Horas peak y meta del mes, en VIP</li>
          </ul>
          <Link to="/panel/plan" className="rq-btn-p grande">
            Ver planes
          </Link>
        </div>
      </div>
    );

  return (
    <div className="rq">
      {cabecera}
      <div className="rq-seg rq-periodo" role="group" aria-label="Período">
        {PERIODOS.map(([k, t]) => (
          <button key={k} type="button" aria-pressed={periodo === k} onClick={() => setPeriodo(k)}>
            {t}
          </button>
        ))}
      </div>

      {q.isError && !d ? (
        <p className="aviso error" role="alert">
          No pudimos cargar los reportes. Revisa tu conexión o que el paso 53 esté ejecutado.
        </p>
      ) : !d ? (
        <Esqueleto />
      ) : (
        <>
          <div className="rq-fila-top">
            <Franja d={d} r={r} periodo={periodo} vip={vip} alMeta={() => setHoja({ t: "meta" })} />
            <Tarjeta4Tablet d={d} r={r} />
          </div>
          <div className="rq-tabs" role="tablist" aria-label="Secciones del reporte">
            {PESTANAS.map((t, i) => (
              <button key={t} type="button" role="tab" aria-selected={tab === i} className={i === 3 && hayPendiente ? "punto" : ""} onClick={() => ir(i)}>
                {t}
              </button>
            ))}
          </div>
          <div className="rq-carril" ref={carril} onScroll={alDeslizar}>
            <div className={`rq-pan${tab === 0 ? " on" : ""}`} role="tabpanel">
              <PanVentas d={d} r={r} periodo={periodo} />
            </div>
            <div className={`rq-pan${tab === 1 ? " on" : ""}`} role="tabpanel">
              <PanEquipo d={d} r={r} irAPagos={() => ir(3)} />
            </div>
            <div className={`rq-pan${tab === 2 ? " on" : ""}`} role="tabpanel">
              <PanServicios d={d} vip={vip} peak={peak.data} />
            </div>
            <div className={`rq-pan${tab === 3 ? " on" : ""}`} role="tabpanel">
              <PanPagos p={pagos.data} tipo={pagos.data?.ciclo ?? "semana"} alCiclo={(t) => void cambiarCiclo(t)} alPagar={(x) => setHoja({ t: "pagar", x })} alAnular={(x) => setHoja({ t: "anular", x })} cargando={pagos.isLoading} />
            </div>
          </div>
        </>
      )}

      {hoja?.t === "pagar" && <HojaPagar x={hoja.x} tipo={pagos.data?.ciclo ?? "semana"} alCerrar={() => setHoja(null)} alHecho={hecho} />}
      {hoja?.t === "anular" && (
        <HojaAnular
          x={hoja.x}
          alCerrar={() => setHoja(null)}
          alHecho={() => {
            setHoja(null);
            void refrescar();
            avisar("Pago deshecho.");
          }}
        />
      )}
      {hoja?.t === "meta" && (
        <HojaMeta
          actual={d?.meta_mensual ?? 0}
          alCerrar={() => setHoja(null)}
          alHecho={() => {
            setHoja(null);
            void refrescar();
            avisar("Meta guardada.");
          }}
        />
      )}
      {hoja?.t === "pdf" && d && <HojaPdf d={d} r={r} periodo={periodo} barberia={barberia?.nombre ?? "Mi barbería"} alCerrar={() => setHoja(null)} />}
      {hoja?.t === "inac" && <HojaInactivos alCerrar={() => setHoja(null)} nombre={barberia?.nombre ?? "la barbería"} slug={barberia?.slug ?? ""} />}
    </div>
  );
}

/** En tablet las 4 tarjetas pequeñas van fijas arriba, junto a Ingresos. */
function Tarjeta4Tablet({ d, r }: { d: DatosPeriodo; r: Rangos }) {
  return (
    <div className="rq-solo-tab rq-kpis-fijas">
      <Tarjeta4 d={d} r={r} />
    </div>
  );
}

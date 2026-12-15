import { useQuery } from "@tanstack/react-query";
import { qAdminBarberias, qAdminIngresos } from "../../lib/consultas";
import Silueta from "../../components/Silueta";
import { Link } from "react-router-dom";
import { clp } from "../../lib/dinero";
import { diasHasta, estadoSuscripcion, fechaMes } from "../../lib/admin";
import { PLAN_LABEL } from "../../lib/types";
import "../../styles/ganancias.css";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export default function Resumen() {
  const rB = useQuery(qAdminBarberias);
  const rM = useQuery(qAdminIngresos);
  const barberias = rB.data ?? null;
  const meses = rM.data ?? [];
  const error = rB.isError || rM.isError ? "No pudimos cargar el resumen. Revisa tu conexión y que paso02-superadmin.sql esté ejecutado." : "";

  const lista = barberias ?? [];
  const activas = lista.filter((b) => b.vigente);
  const mensual = activas.reduce((s, b) => s + b.precio_mensual, 0);
  const esteMes = meses.length > 0 ? meses[meses.length - 1] : null;
  const vencidas = lista.filter((b) => b.estado === "activa" && !b.vigente);
  const proximas = lista
    .filter((b) => b.estado === "activa" && b.vence_el)
    .sort((a, b) => (a.vence_el as string).localeCompare(b.vence_el as string))
    .slice(0, 6);
  // Necesita atención: vencidas, por vencer (7 días) y en prueba (todavía sin ningún pago).
  const atencion = lista
    .filter((b) => b.estado === "activa" && (!b.vigente || (b.vence_el && diasHasta(b.vence_el) <= 7) || !b.ultimo_pago))
    .sort((a, b) => (a.vence_el ?? "9").localeCompare(b.vence_el ?? "9"));
  const motivo = (b: (typeof lista)[number]) => (!b.vigente ? "Vencida" : b.vence_el && diasHasta(b.vence_el) <= 7 ? "Por vencer" : "En prueba");
  const porPlan = (["basico", "pro", "vip"] as const).map((p) => ({ p, n: lista.filter((b) => b.plan === p).length }));
  const maximo = Math.max(1, ...meses.map((m) => m.total));

  return (
    <>
      <h1 className="titulo">Resumen</h1>
      <p className="suave">Cómo va Fade Studio.</p>

      {error && (
        <p className="aviso error" role="alert">
          {error}
        </p>
      )}

      {!barberias && !error && <Silueta filas={1} alto={90} />}

      <div className="kpis">
        <div className="kpi">
          <small>Ingresos del mes</small>
          <b className="num">{clp(esteMes?.total ?? 0)}</b>
          <span>{esteMes?.pagos ?? 0} {esteMes?.pagos === 1 ? "pago" : "pagos"}</span>
        </div>
        <div className="kpi">
          <small>Mensualidad activa</small>
          <b className="num">{clp(mensual)}</b>
          <span>lo que cobrarías al mes</span>
        </div>
        <div className="kpi">
          <small>Barberías al día</small>
          <b className="num">
            {activas.length}
            <em>/{lista.length}</em>
          </b>
          <span>{vencidas.length > 0 ? `${vencidas.length} bloqueadas` : "ninguna bloqueada"}</span>
        </div>
      </div>

      <h2 className="seccion">Necesita atención</h2>
      {barberias && atencion.length === 0 ? (
        <div className="vacio">Todo al día: no hay barberías vencidas, por vencer ni en prueba.</div>
      ) : (
        <ul className="lista">
          {atencion.map((b) => {
            return (
              <li key={b.id}>
                <Link className="fila" to={`/admin/barberias?id=${b.id}`}>
                  <span className="fila-cuerpo">
                    <b>{b.nombre}</b>
                    <small>
                      Plan {PLAN_LABEL[b.plan]} · {b.vence_el ? fechaMes(b.vence_el) : "sin vencimiento"}
                    </small>
                  </span>
                  <span className={`chip sus-${motivo(b) === "Vencida" ? "mal" : motivo(b) === "Por vencer" ? "aviso" : "gris"}`}>{motivo(b)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="seccion">Barberías por plan</h2>
      <div className="rs-plan" role="img" aria-label={porPlan.map((x) => `${x.n} ${PLAN_LABEL[x.p]}`).join(", ")}>
        <div className="rs-barra">
          {porPlan.map((x) => (
            <i key={x.p} className={`rs-${x.p}`} style={{ flex: x.n }} />
          ))}
        </div>
        <ul>
          {porPlan.map((x) => (
            <li key={x.p}>
              <i className={`rs-${x.p}`} />
              <span>{PLAN_LABEL[x.p]}</span>
              <b className="num">{x.n}</b>
              <small>{lista.length ? Math.round((x.n / lista.length) * 100) : 0}%</small>
            </li>
          ))}
        </ul>
      </div>

      <h2 className="seccion">Ingresos por mes</h2>
      <div className="barras" role="img" aria-label="Ingresos de los últimos 6 meses">
        {meses.map((m) => {
          const f = new Date(`${m.mes}T12:00:00Z`);
          return (
            <div key={m.mes} className="barra">
              <span className="barra-v num">{m.total > 0 ? clp(m.total) : ""}</span>
              <div className="barra-c">
                <i style={{ height: `${Math.max(m.total > 0 ? 6 : 2, (m.total / maximo) * 100)}%` }} />
              </div>
              <small>{MESES[f.getUTCMonth()]}</small>
            </div>
          );
        })}
      </div>

      <h2 className="seccion">Próximos vencimientos</h2>
      <ul className="lista">
        {proximas.map((b) => {
          const e = estadoSuscripcion(b);
          return (
            <li key={b.id}>
              <Link className="fila" to={`/admin/barberias?id=${b.id}`}>
                <span className="fila-cuerpo">
                  <b>{b.nombre}</b>
                  <small>
                    Plan {PLAN_LABEL[b.plan]} · {clp(b.precio_mensual)} · {b.vence_el ? fechaMes(b.vence_el) : ""}
                  </small>
                </span>
                <span className={`chip sus-${e.tono}`}>{e.texto}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {barberias && proximas.length === 0 && (
        <div className="vacio">
          Aún no tienes barberías. Crea la primera en la pestaña <b>Barberías</b>.
        </div>
      )}
    </>
  );
}

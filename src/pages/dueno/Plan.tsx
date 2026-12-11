import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { exigir, qCupo, refrescar } from "../../lib/consultas";
import { qPrecios } from "../../lib/planes";
import Silueta from "../../components/Silueta";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { clp } from "../../lib/dinero";
import { diasHasta } from "../../lib/admin";
import { PLAN_LABEL } from "../../lib/types";
import type { Plan } from "../../lib/types";
import Hoja from "../../components/Hoja";
import Pestanitas from "../../components/Pestanitas";
import CodigoDescuento from "../../components/CodigoDescuento";
import type { CodigoValido } from "../../components/CodigoDescuento";
import Icon from "../../components/Icon";

type PlanFila = { clave: Plan; nombre: string; precio_mensual: number; precio_anual: number };
type Pendiente = { plan: Plan; ciclo: "mensual" | "anual"; creada_en: string } | null;
const ORDEN: Plan[] = ["basico", "pro", "vip"];
const EQUIPO: Record<Plan, string> = { basico: "Solo tú (atiendes como barbero)", pro: "Hasta 5 barberos", vip: "Barberos sin límite" };
const BENEFICIOS: Record<Plan, string[]> = {
  basico: ["Reservas con pago por transferencia", "Agenda por barbero"],
  pro: ["Página propia con tu logo y color", "Avisos al celular", "Reservas con pago por transferencia"],
  vip: ["Todo lo del plan Pro", "Página a medida", "Atención directa", "Funciones nuevas primero", "Dominio propio (tubarberia.cl)"],
};
const MES3 = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fechaChica = (f: string) => `${Number(f.slice(8, 10))} ${MES3[Number(f.slice(5, 7)) - 1]}`;
const SIGUIENTE: Partial<Record<Plan, { plan: Plan; frase: string }>> = {
  basico: { plan: "pro", frase: "Página propia con tu logo, avisos al celular y hasta 5 barberos." },
  pro: { plan: "vip", frase: "Barberos sin límite, página a medida, atención directa y dominio propio." },
};
const BARBEROS: Record<Plan, string> = { basico: "Solo tú", pro: "Hasta 5", vip: "Sin límite" };

/** Mi plan: plan actual, comparación y pedido de cambio (sin volver a llenar datos). */
export default function PlanDueno() {
  const { barberia } = useAuth();
  const precios = useQuery(qPrecios).data;
  const planes: PlanFila[] = [...(precios ?? [])].sort((x, y) => ORDEN.indexOf(x.clave) - ORDEN.indexOf(y.clave));
  const pendiente = useQuery({
    queryKey: ["plan", "solicitud"],
    queryFn: async () => (await exigir<Pendiente>(supabase.rpc("mi_solicitud_plan"))) ?? null,
  }).data;
  const [ciclo, setCiclo] = useState<"mensual" | "anual">("mensual");
  const [elegido, setElegido] = useState<Plan | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [listo, setListo] = useState(false);
  const [desc, setDesc] = useState<CodigoValido | null>(null);
  const [comparar, setComparar] = useState(false);
  const usados = useQuery(qCupo).data?.usados ?? null;

  const actual = barberia?.plan ?? "basico";
  const precio = (p: PlanFila) => (ciclo === "mensual" ? `${clp(p.precio_mensual)}/mes` : `${clp(p.precio_anual)}/año`);
  const puede = (p: Plan) => ORDEN.indexOf(p) > ORDEN.indexOf(actual) && !(pendiente && pendiente.plan !== actual);

  async function enviar() {
    if (!elegido) return;
    setEnviando(true);
    setError("");
    const { error: err } = await supabase.rpc("solicitar_cambio_plan", { p_plan: elegido, p_ciclo: ciclo, p_codigo: ciclo === "mensual" ? desc?.codigo ?? null : null });
    setEnviando(false);
    if (err) return setError(err.message);
    setListo(true);
    void refrescar("plan");
  }

  function cerrar() {
    setElegido(null);
    setDesc(null);
    setListo(false);
    setError("");
  }

  const elegidoFila = planes.find((p) => p.clave === elegido);

  const f = planes.find((x) => x.clave === actual);
  const dias = barberia?.vence_el ? diasHasta(barberia.vence_el) : null;
  const total = 30;
  const avance = dias === null ? 100 : Math.max(4, Math.min(100, Math.round((Math.max(0, dias) / total) * 100)));
  const pedido = pendiente && pendiente.plan !== actual ? pendiente : null;

  const sig = SIGUIENTE[actual];
  const sigFila = sig ? planes.find((p) => p.clave === sig.plan) : undefined;

  return (
    <>
      <h1 className="titulo">Mi plan</h1>
      {!precios && <Silueta filas={1} alto={40} />}

      {pedido && (
        <p className="aviso">
          <b>Solicitud en revisión.</b> Pediste pasar a {PLAN_LABEL[pedido.plan]} ({pedido.ciclo}). Te escribiremos por WhatsApp para coordinar el pago.
        </p>
      )}

      <section className={`mi-plan mi-plan-${actual}`} aria-label="Tu plan">
        <div className="mi-plan-cab">
          <div className="mi-plan-nombre">{PLAN_LABEL[actual]}</div>
          <span className="chip">Plan activo</span>
        </div>
        {f && (
          <p className="suave" style={{ margin: 0 }}>
            <span className="num">{clp(f.precio_mensual)}</span> al mes
            {barberia?.vence_el ? ` · vence el ${fechaChica(barberia.vence_el)}` : ""}
          </p>
        )}
        {dias !== null && (
          <>
            <div className="mi-plan-barra" aria-hidden="true">
              <i style={{ width: `${avance}%` }} />
            </div>
            <small className="suave">{dias >= 0 ? `Quedan ${dias} ${dias === 1 ? "día" : "días"}` : "Tu plan está vencido"}</small>
          </>
        )}
      </section>

      <section className="tarjeta mp-incluye" aria-labelledby="mp-inc">
        <h2 id="mp-inc">Incluye</h2>
        <ul className="mi-plan-lista">
          <li>
            <span>
              {EQUIPO[actual]}
              {usados !== null && <span className="suave"> · usas {usados}</span>}
            </span>
          </li>
          {BENEFICIOS[actual].map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </section>

      {sig && sigFila && (
        <section className={`mp-sig mp-sig-${sig.plan}`} aria-label={`Siguiente plan: ${sigFila.nombre}`}>
          <div className="mp-sig-cab">
            <b>Siguiente: {sigFila.nombre}</b>
            <span className="num suave">{clp(sigFila.precio_mensual)}/mes</span>
          </div>
          <p className="suave">{sig.frase}</p>
          <button className={`btn ${sig.plan === "pro" ? "btn-primario" : "btn-borde"}`} disabled={!puede(sig.plan)} onClick={() => setElegido(sig.plan)}>
            {pedido ? "Solicitud enviada" : sig.plan === "pro" ? "Pasar a Pro" : "Conocer VIP"}
          </button>
        </section>
      )}
      {actual === "vip" && <p className="suave">Estás en el plan más completo. Si necesitas algo especial para tu página, escríbenos.</p>}

      <button className="mp-comparar" onClick={() => setComparar(true)}>
        Comparar todos los planes
        <Icon nombre="adelante" size={18} />
      </button>

      {comparar && (
        <Hoja titulo="Comparar planes" onCerrar={() => setComparar(false)} ancha>
          <Pestanitas
            etiqueta="Pago"
            valor={ciclo}
            onCambio={setCiclo}
            opciones={[
              { valor: "mensual", etiqueta: "Mensual" },
              { valor: "anual", etiqueta: "Anual" },
            ]}
          />
          <div className="tabla-planes" role="table" aria-label="Comparación de planes">
            <div className="tp-fila tp-cab" role="row">
              <span />
              {planes.map((p) => (
                <b key={p.clave} className={`tp-${p.clave}${p.clave === actual ? " actual" : ""}`} role="columnheader">
                  {p.nombre}
                  {p.clave === actual && <small>Tu plan</small>}
                </b>
              ))}
            </div>
            <div className="tp-fila" role="row">
              <span>Precio</span>
              {planes.map((p) => (
                <span key={p.clave} className="num">
                  {precio(p)}
                </span>
              ))}
            </div>
            <div className="tp-fila" role="row">
              <span>Barberos</span>
              {planes.map((p) => (
                <span key={p.clave}>{BARBEROS[p.clave]}</span>
              ))}
            </div>
            <div className="tp-fila" role="row">
              <span>Página propia</span>
              {planes.map((p) => (
                <span key={p.clave}>{p.clave === "basico" ? "—" : p.clave === "pro" ? "Plantilla" : "A medida"}</span>
              ))}
            </div>
            <div className="tp-fila" role="row">
              <span>Avisos al celular</span>
              {planes.map((p) => (
                <span key={p.clave}>{p.clave === "basico" ? "—" : "✓"}</span>
              ))}
            </div>
          </div>
          {planes.some((p) => puede(p.clave)) && (
            <div className="tp-botones">
              {planes
                .filter((p) => puede(p.clave))
                .map((p) => (
                  <button
                    key={p.clave}
                    className={`btn ${p.clave === "pro" ? "btn-primario" : "btn-borde"}`}
                    onClick={() => {
                      setComparar(false);
                      setElegido(p.clave);
                    }}
                  >
                    {`Elegir ${p.nombre}`}
                  </button>
                ))}
            </div>
          )}
          <p className="suave chico">No necesitas llenar tus datos otra vez. El pago se coordina por WhatsApp y el plan cambia cuando lo confirmamos.</p>
        </Hoja>
      )}

      {elegido && elegidoFila && (
        <Hoja titulo={listo ? "Solicitud enviada" : `Pasar a ${elegidoFila.nombre}`} onCerrar={cerrar}>
          {listo ? (
            <>
              <p>Recibimos tu solicitud. Te escribiremos por WhatsApp para coordinar el pago y activar el plan.</p>
              <button className="btn btn-primario btn-ancho" style={{ marginTop: 14 }} onClick={cerrar}>
                Listo
              </button>
            </>
          ) : (
            <>
              <Pestanitas
                etiqueta="Pago"
                valor={ciclo}
                onCambio={setCiclo}
                opciones={[
                  { valor: "mensual", etiqueta: "Mensual" },
                  { valor: "anual", etiqueta: "Anual" },
                ]}
              />
              <div className="tarjeta">
                <p>
                  Plan <b>{elegidoFila.nombre}</b> · {ciclo}
                </p>
                <p className="num" style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
                  {precio(elegidoFila)}
                </p>
              </div>
              {ciclo === "mensual" ? (
                <CodigoDescuento valor={desc} onCambio={setDesc} />
              ) : (
                <p className="suave chico">Los códigos de descuento son solo para el plan mensual: el anual ya trae meses gratis.</p>
              )}
              {error && (
                <p className="aviso error" role="alert">
                  {error}
                </p>
              )}
              <button className="btn btn-primario btn-ancho" style={{ marginTop: 14 }} disabled={enviando} onClick={() => void enviar()}>
                {enviando ? "Enviando…" : "Enviar solicitud"}
              </button>
            </>
          )}
        </Hoja>
      )}
    </>
  );
}

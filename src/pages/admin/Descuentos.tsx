import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { qAdminDescuentos, refrescar } from "../../lib/consultas";
import Silueta from "../../components/Silueta";
import { supabase } from "../../lib/supabase";
import { hoyChile } from "../../lib/fecha";
import FichaDetalle, { ConfirmarEliminar, Dato, Interruptor, Tarjeta } from "../../components/FichaDetalle";
import { clp } from "../../lib/dinero";
import { usePlanes } from "../../lib/planes";
import "../../styles/panel-lateral.css";
import Icon from "../../components/Icon";
import FilaDeslizable from "../../components/FilaDeslizable";
import { useBorradoConDeshacer } from "../../lib/borrar";

export type Descuento = {
  id: string;
  codigo: string;
  porcentaje: number;
  meses: number;
  desde: string;
  hasta: string | null;
  usos_max: number | null;
  usos: number;
  activo: boolean;
  notas: string;
};

const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function codigoAleatorio(n = 8): string {
  const b = new Uint32Array(n);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => LETRAS[x % LETRAS.length]).join("");
}

const fechaCorta = (f: string) => {
  const [a, m, d] = f.split("-");
  return `${d}/${m}/${a}`;
};

function estadoDe(d: Descuento, hoy: string): { texto: string; tono: "ok" | "aviso" | "gris" } {
  if (!d.activo) return { texto: "Pausado", tono: "gris" };
  if (d.hasta && d.hasta < hoy) return { texto: "Vencido", tono: "gris" };
  if (d.desde > hoy) return { texto: "Aún no parte", tono: "aviso" };
  if (d.usos_max !== null && d.usos >= d.usos_max) return { texto: "Agotado", tono: "gris" };
  return { texto: "Activo", tono: "ok" };
}

/** Códigos de descuento: el superadmin los crea y los edita aquí. */
export default function Descuentos() {
  const consulta = useQuery(qAdminDescuentos);
  const lista = consulta.data ?? null;
  const error = consulta.isError ? "No pudimos cargar los descuentos. Revisa que paso12-descuentos.sql esté ejecutado." : "";
  const [editar, setEditar] = useState<Descuento | "nuevo" | null>(null);
  const [pedir, setPedir] = useState<Descuento | null>(null);
  const hoy = hoyChile();
  const cargar = () => refrescar("admin");
  const [ocultos, setOcultos] = useState<string[]>([]);
  const borrar = useBorradoConDeshacer();
  const quitar = (c: Descuento) =>
    borrar(`Código ${c.codigo} eliminado`, {
      ocultar: () => setOcultos((l) => [...l, c.id]),
      restaurar: () => setOcultos((l) => l.filter((x) => x !== c.id)),
      confirmar: async () => {
        const { error: err } = await supabase.rpc("admin_eliminar_descuento", { p_id: c.id });
        if (err) return "No pudimos eliminar el código.";
        void cargar();
      },
    });

  return (
    <>
      <h1 className="titulo">Descuentos</h1>
      <p className="suave">Códigos con un porcentaje y una vigencia. Los clientes los escriben al pedir un plan.</p>

      {error && (
        <p className="aviso error" role="alert">
          {error}
        </p>
      )}

      {!lista && !error && <Silueta filas={3} alto={60} />}
      <ul className="lista">
        {(lista ?? []).filter((d) => !ocultos.includes(d.id)).map((d) => {
          const e = estadoDe(d, hoy);
          return (
            <li key={d.id} data-ficha={d.id}>
              <FilaDeslizable delicado onDelicado={() => setPedir(d)}>
              <button className="fila fila-btn" onClick={() => setEditar(d)}>
                <span className="fila-cuerpo">
                  <b className="num">{d.codigo}</b>
                  <small>
                    −{d.porcentaje}% por {d.meses} {d.meses === 1 ? "mes" : "meses"} · {d.hasta ? `hasta ${fechaCorta(d.hasta)}` : "sin fecha de término"} · {d.usos}
                    {d.usos_max ? `/${d.usos_max}` : ""} {d.usos === 1 && !d.usos_max ? "uso" : "usos"}
                  </small>
                </span>
                <span className={`chip sus-${e.tono}`}>{e.texto}</span>
              </button>
              </FilaDeslizable>
            </li>
          );
        })}
      </ul>
      {lista && lista.length === 0 && <div className="vacio">Todavía no hay códigos. Crea el primero.</div>}

      <button className="btn btn-primario btn-ancho" style={{ marginTop: 18 }} onClick={() => setEditar("nuevo")}>
        <Icon nombre="percent" size={20} />
        Crear código
      </button>

      {editar && (
        <Editor
          key={editar === "nuevo" ? "nuevo" : editar.id}
          d={editar === "nuevo" ? null : (lista?.find((x) => x.id === editar.id) ?? editar)}
          onCerrar={() => setEditar(null)}
          onEliminar={() => editar !== "nuevo" && setPedir(editar)}
          onListo={() => void cargar()}
        />
      )}
      {pedir && (
        <ConfirmarEliminar
          titulo={`¿Seguro que deseas eliminar el código ${pedir.codigo}?`}
          texto="Las barberías que ya lo tienen aplicado lo conservan."
          onNo={() => setPedir(null)}
          onSi={() => {
            quitar(pedir);
            setPedir(null);
            setEditar(null);
          }}
        />
      )}
    </>
  );
}

const MESES_RAPIDOS = [1, 3, 6, 12];

function fechaLarga(f: string): string {
  const [a, m, d] = f.split("-");
  return `${d}/${m}/${a}`;
}

function Editor({ d, onCerrar, onListo, onEliminar }: { d: Descuento | null; onCerrar: () => void; onListo: () => void; onEliminar: () => void }) {
  const planes = usePlanes();
  const [codigo, setCodigo] = useState(d?.codigo ?? codigoAleatorio());
  const [pct, setPct] = useState(String(d?.porcentaje ?? 10));
  const [meses, setMeses] = useState(String(d?.meses ?? 1));
  const [otroMes, setOtroMes] = useState(d ? !MESES_RAPIDOS.includes(d.meses) : false);
  const [limitaFecha, setLimitaFecha] = useState(!!d?.hasta);
  const [hasta, setHasta] = useState(d?.hasta ?? "");
  const [limitaUsos, setLimitaUsos] = useState(!!d?.usos_max);
  const [usos, setUsos] = useState(d?.usos_max ? String(d.usos_max) : "");
  const [activo, setActivo] = useState(d?.activo ?? true);
  const [notas, setNotas] = useState(d?.notas ?? "");

  const n = Math.round(Number(pct));
  const m = Math.round(Number(meses));
  const base = planes.find((p) => p.clave === "pro")?.precio_mensual ?? 0;
  const conDescuento = Math.round((base * (100 - (Number.isFinite(n) ? n : 0))) / 100);

  const restaurar = () => {
    setCodigo(d?.codigo ?? codigoAleatorio());
    setPct(String(d?.porcentaje ?? 10));
    setMeses(String(d?.meses ?? 1));
    setOtroMes(d ? !MESES_RAPIDOS.includes(d.meses) : false);
    setLimitaFecha(!!d?.hasta);
    setHasta(d?.hasta ?? "");
    setLimitaUsos(!!d?.usos_max);
    setUsos(d?.usos_max ? String(d.usos_max) : "");
    setActivo(d?.activo ?? true);
    setNotas(d?.notas ?? "");
  };

  const guardar = async () => {
    if (!/^[A-Z0-9-]{3,20}$/.test(codigo)) return "El código debe tener de 3 a 20 letras, números o guiones.";
    if (!Number.isFinite(n) || n < 1 || n > 100) return "El descuento debe ser entre 1% y 100%.";
    if (!Number.isFinite(m) || m < 1 || m > 24) return "Los meses deben ser entre 1 y 24.";
    if (limitaFecha && !hasta) return "Elige la fecha límite o marca «Sin fecha límite».";
    const u = Math.round(Number(usos));
    if (limitaUsos && (!Number.isFinite(u) || u < 1)) return "Escribe cuántas veces se puede usar, o marca «Usos ilimitados».";
    const { error: err } = await supabase.rpc("admin_guardar_descuento", {
      p_id: d?.id ?? null,
      p_codigo: codigo,
      p_porcentaje: n,
      p_meses: m,
      p_desde: d?.desde ?? hoyChile(),
      p_hasta: limitaFecha ? hasta : null,
      p_usos_max: limitaUsos ? u : null,
      p_activo: activo,
      p_notas: notas,
    });
    if (err) return err.message;
    onListo();
  };

  const vigencia = `${limitaFecha && hasta ? `Hasta ${fechaLarga(hasta)}` : "Sin fecha límite"} · ${limitaUsos && usos ? `${usos} usos` : "usos ilimitados"}`;

  const ficha = {
    codigo: {
      titulo: "Código",
      cambiado: codigo !== d?.codigo,
      form: (
        <>
          <label className="campo">
            <span>Código</span>
            <input value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))} maxLength={20} />
          </label>
          <button type="button" className="btn btn-borde btn-chico" style={{ justifySelf: "start" }} onClick={() => setCodigo(codigoAleatorio())}>
            Generar código al azar
          </button>
        </>
      ),
      ver: <Dato t="Código">{d?.codigo}</Dato>,
    },
    descuento: {
      titulo: "Descuento",
      cambiado: n !== d?.porcentaje || m !== d?.meses,
      form: (
        <>
          <div className="pl-pct">
            <label>
              <input type="number" inputMode="numeric" min={1} max={100} value={pct} onChange={(e) => setPct(e.target.value)} aria-label="Porcentaje de descuento" />
              <span>%</span>
            </label>
            <span className="pl-exp">de descuento sobre el precio del plan</span>
          </div>
          <div>
            <div className="pl-lab" style={{ marginBottom: 8 }}>¿Por cuánto tiempo paga el cliente ese precio?</div>
            <div className="pl-opciones">
              {MESES_RAPIDOS.map((x) => (
                <button key={x} type="button" className={`pl-op${!otroMes && m === x ? " on" : ""}`} onClick={() => { setOtroMes(false); setMeses(String(x)); }}>
                  {x} {x === 1 ? "mes" : "meses"}
                </button>
              ))}
              <button type="button" className={`pl-op${otroMes ? " on" : ""}`} onClick={() => setOtroMes(true)}>
                Otro…
              </button>
            </div>
            {otroMes && (
              <label className="campo" style={{ marginTop: 10, maxWidth: 200 }}>
                <span>Meses (1 a 24)</span>
                <input type="number" inputMode="numeric" min={1} max={24} value={meses} onChange={(e) => setMeses(e.target.value)} />
              </label>
            )}
          </div>
          {base > 0 && Number.isFinite(n) && n >= 1 && n <= 100 && (
            <div className="pl-caja oro" aria-live="polite">
              <span className="pl-lab" style={{ color: "#d8c9a0" }}>Así lo verá el cliente · plan Pro</span>
              <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
                <s style={{ color: "var(--mut)" }}>{clp(base)}</s>
                <b style={{ fontSize: 26, color: "var(--oro)" }}>{clp(conDescuento)}</b>
                <span className="pl-exp">/mes</span>
              </div>
              <span style={{ color: "#8fe0bd", fontSize: 13.5 }}>
                Ahorra {clp(base - conDescuento)} al mes{Number.isFinite(m) && m > 0 ? ` por ${m} ${m === 1 ? "mes" : "meses"}` : ""}
              </span>
            </div>
          )}
        </>
      ),
      ver: (
        <div className="fc-dos">
          <Dato t="Descuento">{d?.porcentaje}%</Dato>
          <Dato t="Dura">{d?.meses} {d?.meses === 1 ? "mes" : "meses"}</Dato>
        </div>
      ),
    },
    vigencia: {
      titulo: "Vigencia",
      cambiado: (limitaFecha ? hasta : "") !== (d?.hasta ?? "") || (limitaUsos ? usos : "") !== (d?.usos_max ? String(d.usos_max) : ""),
      form: (
        <>
          <div className="pl-seg" role="radiogroup" aria-label="Fecha límite">
            <button type="button" role="radio" aria-checked={!limitaFecha} className={!limitaFecha ? "on" : ""} onClick={() => setLimitaFecha(false)}>
              Sin fecha límite
            </button>
            <button type="button" role="radio" aria-checked={limitaFecha} className={limitaFecha ? "on" : ""} onClick={() => setLimitaFecha(true)}>
              Hasta una fecha
            </button>
          </div>
          {limitaFecha && (
            <label className="campo">
              <span>Último día en que se puede usar</span>
              <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
              <small>Después de esa fecha nadie puede ingresarlo. Quienes ya lo usaron lo conservan.</small>
            </label>
          )}
          <div className="pl-lab" style={{ marginTop: 4 }}>Cantidad de usos</div>
          <div className="pl-seg" role="radiogroup" aria-label="Usos">
            <button type="button" role="radio" aria-checked={!limitaUsos} className={!limitaUsos ? "on" : ""} onClick={() => setLimitaUsos(false)}>
              Usos ilimitados
            </button>
            <button type="button" role="radio" aria-checked={limitaUsos} className={limitaUsos ? "on" : ""} onClick={() => setLimitaUsos(true)}>
              Límite de usos
            </button>
          </div>
          {limitaUsos && (
            <label className="campo">
              <span>Usos máximos</span>
              <input type="number" inputMode="numeric" min={1} value={usos} onChange={(e) => setUsos(e.target.value)} placeholder="Ej. 20" />
              {d && <small>Usado {d.usos} {d.usos === 1 ? "vez" : "veces"}</small>}
            </label>
          )}
        </>
      ),
      ver: (
        <>
          <Dato t="Vigencia">{vigencia}</Dato>
          <Dato t="Usado">{d?.usos} {d?.usos === 1 ? "vez" : "veces"}</Dato>
        </>
      ),
    },
    estado: {
      titulo: "Estado y nota",
      cambiado: activo !== d?.activo || notas !== (d?.notas ?? ""),
      form: (
        <>
          <Interruptor t="Código activo" sub="Si lo pausas, nadie nuevo puede usarlo." valor={activo} onCambio={setActivo} />
          <label className="campo">
            <span>Nota privada (solo tú la ves)</span>
            <input value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={200} placeholder="Ej. Promo de lanzamiento" />
          </label>
        </>
      ),
      ver: (
        <>
          <Interruptor t="Código activo" valor={d?.activo ?? true} />
          {d?.notas && <Dato t="Nota privada">{d.notas}</Dato>}
        </>
      ),
    },
  };

  return (
    <FichaDetalle
      titulo={d ? d.codigo : "Nuevo código"}
      sub={d ? `−${d.porcentaje}% por ${d.meses} ${d.meses === 1 ? "mes" : "meses"}` : undefined}
      avatar="%"
      fila={d?.id}
      menu={d ? [{ texto: "Eliminar código", icono: "trash", peligro: true, onClick: onEliminar }] : []}
      onCerrar={onCerrar}
    >
      {d ? (
        Object.entries(ficha).map(([id, f]) => (
          <Tarjeta key={id} id={id} titulo={f.titulo} cambiado={f.cambiado} onGuardar={guardar} onCancelar={restaurar} editar={f.form}>
            {f.ver}
          </Tarjeta>
        ))
      ) : (
        <Tarjeta
          id="nuevo"
          titulo="Nuevo código"
          nueva
          cambiado
          textoGuardar="Crear código"
          onGuardar={guardar}
          editar={Object.entries(ficha).map(([id, f]) => (
            <div key={id} style={{ display: "grid", gap: 12 }}>
              {f.form}
            </div>
          ))}
        />
      )}
    </FichaDetalle>
  );
}

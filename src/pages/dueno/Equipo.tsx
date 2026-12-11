import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { consultas, qCuentas, qCupo, qEquipo, refrescar } from "../../lib/consultas";
import Silueta from "../../components/Silueta";
import type { ComponentProps } from "react";
import type { CSSProperties, FormEvent, KeyboardEvent, ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../lib/auth";
import { supabase } from "../../lib/supabase";
import { claveAleatoria, llamarEquipo } from "../../lib/equipo";
import { formatearTelefono } from "../../lib/whatsapp";
import type { Perfil } from "../../lib/types";
import { ROL_LABEL } from "../../lib/types";
import { useToast } from "../../components/Toast";
import Avatar from "../../components/Avatar";
import { urlFoto } from "../../lib/perfil";
import Hoja from "../../components/Hoja";
import AsistenteBarbero from "../../components/AsistenteBarbero";
import Deslizable from "../../components/Deslizable";
import Icon from "../../components/Icon";
import { useColoresBarberos } from "../../lib/colores";
import { clp } from "../../lib/dinero";
import { hoyChile } from "../../lib/fecha";



export default function Equipo() {
  const { perfil: yo } = useAuth();
  const consulta = useQuery(qEquipo);
  // Los eliminados con historial siguen guardados (por sus citas), pero ya no son del equipo.
  const gente = consulta.data?.filter((p) => !p.eliminado_en) ?? null;
  const error = consulta.isError ? "No pudimos cargar el equipo. Revisa tu conexión." : "";
  const [nuevo, setNuevo] = useState(false);
  const [editar, setEditar] = useState<Perfil | null>(null);
  const cupo = useQuery(qCupo).data ?? null;
  const lleno = cupo?.limite != null && cupo.usados >= cupo.limite;
  const cuentas = useQuery(qCuentas(hoyChile())).data;
  const color = useColoresBarberos();
  const cargar = () => void refrescar("equipo", "citas", "publico", "perfil");
  const avisar = useToast();

  /** Activa o desactiva a una persona. Devuelve el motivo si no se pudo. */
  const poner = async (p: Perfil, activo: boolean): Promise<string> => {
    const { data, error: err } = await supabase.from("perfiles").update({ activo }).eq("id", p.id).select("id");
    if (err && /LIMITE_PLAN/.test(err.message)) return err.message.replace(/^.*LIMITE_PLAN:\s*/, "");
    if (err || !data || data.length === 0) return "No se pudo hacer el cambio.";
    // Se ve al tiro; luego se confirma con el servidor.
    consultas.setQueryData<Perfil[]>(qEquipo.queryKey, (l) => l?.map((x) => (x.id === p.id ? { ...x, activo } : x)));
    cargar();
    return "";
  };

  const alternar = async (p: Perfil) => {
    const motivo = await poner(p, !p.activo);
    if (motivo) return avisar(motivo, "error");
    if (!p.activo) return avisar(`${p.nombre} activado`);
    avisar(`${p.nombre} desactivado`, "ok", {
      accion: {
        texto: "Deshacer",
        alHacer: () =>
          void poner(p, true).then((m) => (m ? avisar(m, "error") : avisar(`${p.nombre} volvió a estar activo`))),
      },
    });
  };

  return (
    <>
      <div className="ag-cab">
        <h1 className="titulo">Equipo</h1>
        {/* En computador va aquí arriba; en celular es el botón «+» de abajo. */}
        <button className="btn btn-primario btn-chico eq-agregar" disabled={lleno} onClick={() => setNuevo(true)}>
          <Icon nombre="mas" size={18} />
          Agregar
        </button>
      </div>
      <p className="suave">Toca a una persona para ver o editar sus datos.</p>

      {error && (
        <p className="aviso error" role="alert">
          {error}
        </p>
      )}

      {gente && cupo?.limite != null && !lleno && (
        <div className="eq-cupo">
          <span>
            Barberos del plan <b className="num">{cupo.usados} de {cupo.limite}</b>
          </span>
          <span className="eq-cupo-barra" aria-hidden="true">
            <i style={{ width: `${Math.min(100, (cupo.usados / Math.max(1, cupo.limite)) * 100)}%` }} />
          </span>
        </div>
      )}

      {!gente && !error && <Silueta filas={3} alto={130} />}

      <ul className="eq-lista">
        {(gente ?? []).map((p) => {
          const atiende = p.rol === "barbero" || p.atiende;
          const k = cuentas?.[p.id] ?? { hoy: 0, mes: 0 };
          return (
            <li key={p.id}>
              <Deslizable tono={p.activo ? "peligro" : "ok"} icono={p.activo ? "close" : "check"} quitar={false} activo={p.rol !== "dueno"} onAccion={() => void alternar(p)}>
              <button className={`eq-tarjeta${!p.activo ? " off" : ""}`} onClick={() => setEditar(p)} style={{ "--c": color(p.id) } as CSSProperties}>
                <span className="eq-arriba">
                  <span className="eq-foto">
                    <Avatar sencillo iniciales={p.iniciales} foto={urlFoto(p.avatar_path)} />
                  </span>
                  <span className="eq-nombre">
                    <b>
                      {p.nombre}
                      {p.id === yo?.id ? " (tú)" : ""}
                    </b>
                    <small>
                      {ROL_LABEL[p.rol]}
                      {atiende ? ` · ${p.comision_pct}% comisión` : ""}
                    </small>
                  </span>
                  <span className={`estado-eq${!p.activo ? " off" : p.atiende ? " on" : ""}`}>
                    {p.pausado_plan ? "Pausado por plan" : !p.activo ? "Desactivado" : p.rol === "recepcion" ? "Recepción" : p.atiende ? "Atiende" : "No atiende"}
                  </span>
                </span>
                {atiende && p.activo && (
                  <span className="eq-numeros">
                    <span>
                      <small>Hoy</small>
                      <b className="num">
                        {cuentas ? `${k.hoy} ${k.hoy === 1 ? "cita" : "citas"}` : "—"}
                      </b>
                    </span>
                    <span>
                      <small>Ventas del mes</small>
                      <b className="num">{cuentas ? clp(k.mes) : "—"}</b>
                    </span>
                  </span>
                )}
              </button>
              </Deslizable>
            </li>
          );
        })}
      </ul>
      {gente && gente.length === 0 && <div className="vacio">Todavía no hay equipo.</div>}

      {cupo?.limite != null && lleno && (
        <div className="aviso-cupo">
          <div className="ic" aria-hidden="true">
            <Icon nombre="users" size={22} />
          </div>
          <div className="texto">
            <b>Llegaste al límite de tu plan</b>
            <small>
              {cupo.plan === "basico"
                ? `El plan Básico es solo para ti: atiendes tú como barbero. Con Pro puedes sumar hasta 5.${cupo.pausados ? ` Tus ${cupo.pausados} barberos pausados vuelven solos al pasar a Pro.` : ""}`
                : cupo.plan === "pro"
                  ? "El plan Pro incluye hasta 5 barberos adicionales. Con VIP tienes barberos sin límite."
                  : "Llegaste al tope de barberos de tu sede. Escríbenos y lo ampliamos."}
            </small>
          </div>
          {cupo.plan !== "vip" && (
            <Link to="/panel/plan" className="btn btn-primario btn-chico">
              {cupo.plan === "basico" ? "Pasar a Pro" : "Pasar a VIP"}
            </Link>
          )}
        </div>
      )}

      {/* Al alcance del pulgar. Si el plan está lleno no aparece: arriba se explica cómo sumar más. */}
      {gente && !lleno && (
        <button type="button" className="eq-fab" aria-label="Agregar barbero" onClick={() => setNuevo(true)}>
          <Icon nombre="mas" size={28} />
        </button>
      )}

      {nuevo && (
        <AsistenteBarbero
          onCerrar={() => setNuevo(false)}
          onListo={() => {
            setNuevo(false);
            cargar();
          }}
        />
      )}
      {editar && (
        <EditarPersona
          persona={editar}
          esYo={editar.id === yo?.id}
          onCerrar={() => setEditar(null)}
          onListo={() => {
            setEditar(null);
            cargar();
          }}
        />
      )}
    </>
  );
}

type Campo = "nombre" | "telefono" | "comision" | "clave";
type IconoNombre = ComponentProps<typeof Icon>["nombre"];

function EditarPersona({
  persona,
  esYo,
  onCerrar,
  onListo,
}: {
  persona: Perfil;
  esYo: boolean;
  onCerrar: () => void;
  onListo: () => void;
}) {
  const avisar = useToast();
  const esDueno = persona.rol === "dueno";
  const esRecepcion = persona.rol === "recepcion";
  const [nombre, setNombre] = useState(persona.nombre);
  const [telefono, setTelefono] = useState(persona.telefono);
  const [comision, setComision] = useState(String(persona.comision_pct));
  const [confirmar, setConfirmar] = useState(false);
  const [activo, setActivo] = useState(persona.activo);
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [editando, setEditando] = useState<Campo | null>(null);
  const color = useColoresBarberos();

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    const pct = Number(comision);
    if (nombre.trim().length < 2) return setError("Escribe el nombre.");
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) return setError("La comisión debe estar entre 0 y 100.");
    setOcupado(true);
    setError("");
    const { data, error: err } = await supabase
      .from("perfiles")
      .update({
        nombre: nombre.trim(),
        telefono: telefono.trim(),
        comision_pct: pct,
        atiende: !esRecepcion,
        activo,
      })
      .eq("id", persona.id)
      .select("id");
    setOcupado(false);
    if (err && /LIMITE_PLAN/.test(err.message)) return setError(err.message.replace(/^.*LIMITE_PLAN:\s*/, ""));
    if (err || !data || data.length === 0) return setError("No se pudo guardar.");
    avisar("Cambios guardados");
    onListo();
  };

  const cambiarClave = async () => {
    if (clave.length < 8) return setError("La clave debe tener al menos 8 caracteres.");
    setOcupado(true);
    setError("");
    const motivo = await llamarEquipo({ accion: "clave", usuario_id: persona.id, clave });
    setOcupado(false);
    if (motivo) return setError(motivo);
    avisar("Clave cambiada");
    setClave("");
  };

  const eliminar = async () => {
    setOcupado(true);
    setError("");
    const motivo = await llamarEquipo({ accion: "eliminar", usuario_id: persona.id });
    setOcupado(false);
    if (motivo) return setError(motivo);
    avisar(`${persona.nombre} fue eliminado del equipo`);
    onListo();
  };

  const estado = persona.pausado_plan ? "Pausado por plan" : !persona.activo ? "Desactivado" : esRecepcion ? "Recepción" : persona.atiende || persona.rol === "barbero" ? "Atiende" : "No atiende";
  const fila = (clave: Campo, icono: IconoNombre, etiqueta: string, valor: string, entrada: ReactNode) => (
    <div className={`ep-fila${editando === clave ? " abierta" : ""}`}>
      <button type="button" className="ep-fila-b" onClick={() => setEditando(editando === clave ? null : clave)} aria-expanded={editando === clave}>
        <span className="ep-ico">
          <Icon nombre={icono} size={18} />
        </span>
        <b>{etiqueta}</b>
        <span className="ep-val">{valor || "Agregar"}</span>
        <Icon nombre="chev" size={18} />
      </button>
      {editando === clave && <div className="ep-entrada">{entrada}</div>}
    </div>
  );
  const cerrarAlEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      setEditando(null);
    }
  };

  // El dueño solo se muestra: sus datos y si atiende se cambian en «Tú».
  if (esDueno) {
    return (
      <Hoja titulo={persona.nombre} onCerrar={onCerrar}>
        <div className="ep">
          <div className="ep-cab" style={{ "--c": color(persona.id) } as CSSProperties}>
            <span className="ep-foto">
              <Avatar sencillo grande iniciales={persona.iniciales} foto={urlFoto(persona.avatar_path)} />
            </span>
            <p className="ep-correo">{ROL_LABEL[persona.rol]} · miembro del equipo</p>
            <span className="ep-estado on">{persona.atiende ? "Atiende" : "No atiende"}</span>
          </div>
        </div>
      </Hoja>
    );
  }

  return (
    <Hoja titulo={persona.nombre} onCerrar={onCerrar}>
      <form className="ep" onSubmit={guardar}>
        <div className="ep-cab" style={{ "--c": color(persona.id) } as CSSProperties}>
          <span className="ep-foto">
            <Avatar sencillo grande iniciales={persona.iniciales} foto={urlFoto(persona.avatar_path)} />
          </span>
          {persona.correo && <p className="ep-correo">{persona.correo}</p>}
          <span className={`ep-estado${persona.activo ? " on" : ""}`}>{estado}</span>
        </div>

        <div className="ep-grupo">
          {fila("nombre", "user", "Nombre", nombre, <input autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} onKeyDown={cerrarAlEnter} maxLength={60} aria-label="Nombre" />)}
          {fila(
            "telefono",
            "whatsapp",
            "WhatsApp",
            telefono ? formatearTelefono(telefono) : "",
            <input autoFocus type="tel" inputMode="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} onKeyDown={cerrarAlEnter} aria-label="WhatsApp" />,
          )}
          {!esRecepcion && fila("comision", "percent", "Comisión", `${comision || 0} %`, <input autoFocus type="number" inputMode="numeric" min={0} max={100} value={comision} onChange={(e) => setComision(e.target.value)} onKeyDown={cerrarAlEnter} aria-label="Comisión (%)" />)}
        </div>

        <label className="ep-acceso">
          <span>
            <b>Tiene acceso</b>
            <small>Si lo apagas, no puede entrar ni recibir reservas. Sus citas se conservan.</small>
          </span>
          <input
            className="ep-sw"
            type="checkbox"
            role="switch"
            checked={activo}
            onChange={(e) => setActivo(e.target.checked)}
          />
        </label>

        {!esYo && (
          <div className="ep-grupo">
            <div className={`ep-fila${editando === "clave" ? " abierta" : ""}`}>
              <button type="button" className="ep-fila-b" onClick={() => setEditando(editando === "clave" ? null : "clave")} aria-expanded={editando === "clave"}>
                <span className="ep-ico">
                  <Icon nombre="key" size={18} />
                </span>
                <b>Cambiar clave</b>
                <span className="ep-val" />
                <Icon nombre="chev" size={18} />
              </button>
              {editando === "clave" && (
                <div className="ep-entrada ep-clave">
                  <input value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="off" placeholder="Mínimo 8 caracteres" aria-label="Clave nueva" />
                  <div className="fila-dos">
                    <button type="button" className="btn btn-borde btn-chico" onClick={() => setClave(claveAleatoria())}>
                      Generar
                    </button>
                    <button type="button" className="btn btn-borde btn-chico" disabled={ocupado || !clave} onClick={cambiarClave}>
                      Cambiar clave
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {error && (
          <p className="aviso error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primario ep-guardar" disabled={ocupado}>
          {ocupado ? "Guardando…" : "Guardar cambios"}
        </button>

        {!esYo &&
          (confirmar ? (
            <div className="ep-borrar">
              <p>¿Eliminar a {persona.nombre} del equipo? Pierde su acceso y no se puede deshacer. Las citas y ventas anteriores se conservan.</p>
              <div className="fila-dos">
                <button type="button" className="btn btn-borde btn-chico" onClick={() => setConfirmar(false)}>
                  Cancelar
                </button>
                <button type="button" className="btn btn-chico ep-borrar-si" disabled={ocupado} onClick={eliminar}>
                  Sí, eliminar
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="ep-borrar-b" onClick={() => setConfirmar(true)}>
              <Icon nombre="trash" size={18} /> Eliminar
            </button>
          ))}
      </form>
    </Hoja>
  );
}

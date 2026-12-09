import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { consultas, qCuentas, qCupo, qEquipo, refrescar } from "../../lib/consultas";
import Silueta from "../../components/Silueta";
import type { CSSProperties, FormEvent } from "react";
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
  const gente = consulta.data ?? null;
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
      <p className="suave">Toca a una persona para editar sus datos.</p>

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
              <Deslizable texto={p.activo ? "Desactivar" : "Activar"} tono={p.activo ? "peligro" : "ok"} activo={p.rol !== "dueno"} onAccion={() => void alternar(p)}>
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
                    {p.pausado_plan ? "Pausado por plan" : !p.activo ? "Desactivado" : p.atiende ? "Atiende" : "No atiende"}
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
  const [nombre, setNombre] = useState(persona.nombre);
  const [telefono, setTelefono] = useState(persona.telefono);
  const [comision, setComision] = useState(String(persona.comision_pct));
  const [atiende, setAtiende] = useState(persona.atiende);
  const [activo, setActivo] = useState(persona.activo);
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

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
        atiende: esDueno ? atiende : true,
        activo: esDueno ? true : activo,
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

  return (
    <Hoja titulo={persona.nombre} onCerrar={onCerrar}>
      <form className="form-hoja" onSubmit={guardar}>
        {persona.correo && <p className="suave">{persona.correo}</p>}
        <label className="campo">
          <span>Nombre</span>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} required maxLength={60} />
        </label>
        <label className="campo">
          <span>WhatsApp</span>
          <input type="tel" inputMode="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
          {telefono && <small>{formatearTelefono(telefono)}</small>}
        </label>
        <label className="campo">
          <span>Comisión (%)</span>
          <input type="number" inputMode="numeric" min={0} max={100} value={comision} onChange={(e) => setComision(e.target.value)} />
        </label>

        {esDueno ? (
          <label className="interruptor">
            <input type="checkbox" checked={atiende} onChange={(e) => setAtiende(e.target.checked)} />
            <span>
              <b>Yo también atiendo clientes</b>
              <small>Si lo activas, apareces como barbero al reservar.</small>
            </span>
          </label>
        ) : (
          <label className="interruptor">
            <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} />
            <span>
              <b>Tiene acceso</b>
              <small>Si lo apagas, no puede entrar ni recibir reservas. Sus citas se conservan.</small>
            </span>
          </label>
        )}

        {error && (
          <p className="aviso error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primario" disabled={ocupado}>
          {ocupado ? "Guardando…" : "Guardar cambios"}
        </button>
      </form>

      {!esYo && (
        <div className="tarjeta" style={{ marginTop: 16 }}>
          <h2>Nueva clave</h2>
          <label className="campo">
            <span>Clave nueva</span>
            <input value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="off" placeholder="Mínimo 8 caracteres" />
          </label>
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
    </Hoja>
  );
}

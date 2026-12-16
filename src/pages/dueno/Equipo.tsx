import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { qCuentas, qCupo, qEquipo, refrescar } from "../../lib/consultas";
import Silueta from "../../components/Silueta";
import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../lib/auth";
import { supabase } from "../../lib/supabase";
import { claveAleatoria, llamarEquipo } from "../../lib/equipo";
import { formatearTelefono, normalizarTelefono } from "../../lib/whatsapp";
import CampoWhatsapp from "../../components/CampoWhatsapp";
import type { Perfil } from "../../lib/types";
import { ROL_LABEL } from "../../lib/types";
import { useToast } from "../../components/Toast";
import Avatar from "../../components/Avatar";
import { urlFoto } from "../../lib/perfil";
import FichaDetalle, { ConfirmarEliminar, Dato, Interruptor, Tarjeta } from "../../components/FichaDetalle";
import { useBorradoConDeshacer } from "../../lib/borrar";
import AsistenteBarbero from "../../components/AsistenteBarbero";
import FilaDeslizable from "../../components/FilaDeslizable";
import Icon from "../../components/Icon";
import { useColoresBarberos } from "../../lib/colores";
import { clp } from "../../lib/dinero";
import { hoyChile } from "../../lib/fecha";



export default function Equipo() {
  const { perfil: yo } = useAuth();
  const consulta = useQuery(qEquipo);
  // Los eliminados con historial siguen guardados (por sus citas), pero ya no son del equipo.
  const [ocultos, setOcultos] = useState<string[]>([]);
  const gente = consulta.data?.filter((p) => !p.eliminado_en && !ocultos.includes(p.id)) ?? null;
  const error = consulta.isError ? "No pudimos cargar el equipo. Revisa tu conexión." : "";
  const [nuevo, setNuevo] = useState(false);
  const [editar, setEditar] = useState<Perfil | null>(null);
  const [quitar, setQuitar] = useState<Perfil | null>(null); // pide confirmar (desde la lista o el menú)
  const borrar = useBorradoConDeshacer();
  const cupo = useQuery(qCupo).data ?? null;
  const lleno = cupo?.limite != null && cupo.usados >= cupo.limite;
  const cuentas = useQuery(qCuentas(hoyChile())).data;
  const color = useColoresBarberos();
  const cargar = () => void refrescar("equipo", "citas", "publico", "perfil");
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
            <li key={p.id} data-ficha={p.id}>
              <FilaDeslizable etiqueta="Quitar" icono="close" delicado activo={p.rol !== "dueno" && p.id !== yo?.id} onDelicado={() => setQuitar(p)}>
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
              </FilaDeslizable>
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
          key={editar.id}
          persona={gente?.find((x) => x.id === editar.id) ?? editar}
          esYo={editar.id === yo?.id}
          onCerrar={() => setEditar(null)}
          onEliminar={() => setQuitar(editar)}
          onListo={cargar}
        />
      )}
      {quitar && (
        <ConfirmarEliminar
          titulo={`¿Seguro que deseas eliminar a ${quitar.nombre} del equipo?`}
          texto="Pierde el acceso a su panel. Su historial se mantiene."
          onNo={() => setQuitar(null)}
          onSi={() => {
            const p = quitar;
            setQuitar(null);
            setEditar(null);
            borrar(`${p.nombre} ya no está en el equipo`, {
              ocultar: () => setOcultos((l) => [...l, p.id]),
              restaurar: () => setOcultos((l) => l.filter((x) => x !== p.id)),
              confirmar: async () => {
                const motivo = await llamarEquipo({ accion: "eliminar", usuario_id: p.id });
                if (motivo) return motivo;
                cargar();
              },
            });
          }}
        />
      )}
    </>
  );
}

function EditarPersona({ persona, esYo, onCerrar, onEliminar, onListo }: { persona: Perfil; esYo: boolean; onCerrar: () => void; onEliminar: () => void; onListo: () => void }) {
  const avisar = useToast();
  const esDueno = persona.rol === "dueno";
  const esRecepcion = persona.rol === "recepcion";
  const tel0 = normalizarTelefono(persona.telefono).slice(3); // los 8 números después del +56 9
  const [nombre, setNombre] = useState(persona.nombre);
  const [telefono, setTelefono] = useState(tel0);
  const [correo, setCorreo] = useState(persona.correo ?? "");
  const [comision, setComision] = useState(String(persona.comision_pct));
  const [activo, setActivo] = useState(persona.activo);
  const [clave, setClave] = useState("");
  const [errorClave, setErrorClave] = useState("");
  const [claveLista, setClaveLista] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const color = useColoresBarberos();
  const estado = persona.pausado_plan ? "Pausado por plan" : !persona.activo ? "Desactivado" : esRecepcion ? "Recepción" : persona.atiende || persona.rol === "barbero" ? "Atiende" : "No atiende";

  const actualizar = async (campos: Record<string, unknown>) => {
    const { data, error } = await supabase.from("perfiles").update(campos).eq("id", persona.id).select("id");
    if (error && /LIMITE_PLAN/.test(error.message)) return error.message.replace(/^.*LIMITE_PLAN:\s*/, "");
    if (error || !data || data.length === 0) return "No se pudo guardar.";
  };

  const cambioDatos = nombre !== persona.nombre || telefono !== tel0;
  const cambioCorreo = correo.trim().toLowerCase() !== (persona.correo ?? "").toLowerCase();
  const guardarPerfil = async () => {
    if (nombre.trim().length < 2) return "Escribe el nombre.";
    if (telefono && telefono.length !== 8) return `Al WhatsApp le faltan ${8 - telefono.length} números (son 8 después del +56 9).`;
    const c = correo.trim().toLowerCase();
    if (cambioCorreo && !/^\S+@\S+\.\S+$/.test(c)) return "Escribe un correo válido.";
    if (cambioDatos) {
      const falla = await actualizar({ nombre: nombre.trim(), telefono: telefono ? `569${telefono}` : "", atiende: !esRecepcion });
      if (falla) return falla;
    }
    if (cambioCorreo) {
      const motivo = await llamarEquipo({ accion: "correo", usuario_id: persona.id, correo: c });
      if (motivo) return motivo;
    }
    onListo();
  };
  const guardarTrabajo = async () => {
    const pct = Number(comision);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) return "La comisión debe estar entre 0 y 100.";
    const falla = await actualizar({ comision_pct: pct, activo, atiende: !esRecepcion });
    if (falla) return falla;
    onListo();
  };
  const cambiarClave = async () => {
    if (clave.length < 8) return setErrorClave("La clave debe tener al menos 8 caracteres.");
    setOcupado(true);
    setErrorClave("");
    const motivo = await llamarEquipo({ accion: "clave", usuario_id: persona.id, clave });
    setOcupado(false);
    if (motivo) return setErrorClave(motivo);
    avisar("Clave cambiada");
    setClaveLista(true);
  };
  const paso = (d: number) => setComision(String(Math.min(100, Math.max(0, (Number(comision) || 0) + d))));

  return (
    <FichaDetalle
      titulo={persona.nombre}
      sub={`${ROL_LABEL[persona.rol]}${esRecepcion ? "" : ` · ${persona.comision_pct}% comisión`} · ${estado}`}
      avatar={<Avatar sencillo iniciales={persona.iniciales} foto={urlFoto(persona.avatar_path)} />}
      fila={persona.id}
      menu={!esDueno && !esYo ? [{ texto: "Eliminar del equipo", icono: "trash", peligro: true, onClick: onEliminar }] : []}
      onCerrar={onCerrar}
    >
      <div style={{ "--c": color(persona.id) } as CSSProperties}>
        <Tarjeta
          id="perfil"
          titulo="Perfil"
          cambiado={cambioDatos || cambioCorreo}
          onGuardar={guardarPerfil}
          onCancelar={() => {
            setNombre(persona.nombre);
            setTelefono(tel0);
            setCorreo(persona.correo ?? "");
          }}
          editar={
            esDueno ? undefined : (
              <>
                <label className="fc-campo">
                  <span>Nombre</span>
                  <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} />
                </label>
                <div className="fc-campo">
                  <span>WhatsApp</span>
                  <CampoWhatsapp valor={telefono} onCambio={setTelefono} />
                </div>
                {!esYo && (
                  <label className="fc-campo">
                    <span>Correo de entrada</span>
                    <input type="email" inputMode="email" autoCapitalize="none" autoComplete="off" value={correo} onChange={(e) => setCorreo(e.target.value)} />
                  </label>
                )}
                <Dato t="Rol">{ROL_LABEL[persona.rol]}</Dato>
              </>
            )
          }
        >
          <Dato t="Nombre">{persona.nombre}</Dato>
          <Dato t="WhatsApp">{tel0 ? formatearTelefono(`569${tel0}`) : ""}</Dato>
          <Dato t="Correo">{persona.correo}</Dato>
          <Dato t="Rol">{ROL_LABEL[persona.rol]}</Dato>
          {esDueno && <small className="suave">Sus datos se cambian en «Tú».</small>}
        </Tarjeta>

        {!esDueno && (
          <Tarjeta
            id="trabajo"
            titulo="Trabajo"
            cambiado={comision !== String(persona.comision_pct) || activo !== persona.activo}
            onGuardar={guardarTrabajo}
            onCancelar={() => {
              setComision(String(persona.comision_pct));
              setActivo(persona.activo);
            }}
            editar={
              <>
                {!esRecepcion && (
                  <div className="fc-campo">
                    <span>Comisión (%)</span>
                    <div className="fc-paso">
                      <button type="button" className="fc-cuadro" aria-label="Menos comisión" onClick={() => paso(-5)}>
                        −
                      </button>
                      <input type="number" inputMode="numeric" min={0} max={100} value={comision} onChange={(e) => setComision(e.target.value)} aria-label="Comisión (%)" />
                      <button type="button" className="fc-cuadro" aria-label="Más comisión" onClick={() => paso(5)}>
                        +
                      </button>
                    </div>
                  </div>
                )}
                <Interruptor t="Tiene acceso" sub="Si lo apagas, no puede entrar ni recibir reservas. Sus citas se conservan." valor={activo} onCambio={setActivo} />
              </>
            }
          >
            {!esRecepcion && <Dato t="Comisión">{persona.comision_pct} %</Dato>}
            <Interruptor t="Tiene acceso" valor={persona.activo} />
          </Tarjeta>
        )}

        {!esDueno && !esYo && (
          <Tarjeta id="acceso" titulo="Acceso">
            <label className="fc-campo fc-form">
              <span>Clave nueva de su panel</span>
              <input value={clave} onChange={(e) => { setClave(e.target.value); setClaveLista(false); }} autoComplete="off" placeholder="Mínimo 8 caracteres" />
            </label>
            <div className="fc-dos">
              <button type="button" className="fc-btn sec" onClick={() => { setClave(claveAleatoria()); setClaveLista(false); }}>
                Generar
              </button>
              <button type="button" className="fc-btn sec" disabled={ocupado || !clave || claveLista} onClick={() => void cambiarClave()}>
                {claveLista ? <><Icon nombre="check" size={18} /> Cambiada</> : "Cambiar clave"}
              </button>
            </div>
            {errorClave && (
              <p className="fc-error" role="alert">
                {errorClave}
              </p>
            )}
          </Tarjeta>
        )}
      </div>
    </FichaDetalle>
  );
}

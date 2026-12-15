import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { claveAleatoria, llamarEquipo } from "../lib/equipo";
import { enlaceWhatsapp } from "../lib/whatsapp";
import { clp } from "../lib/dinero";
import { useAuth } from "../lib/auth";
import Icon from "./Icon";
import CampoWhatsapp from "./CampoWhatsapp";
import { centrarCampo, useBloquearFondo } from "../lib/bloquear";

type Rol = "barbero" | "recepcion";
type Paso = "rol" | "nombre" | "correo" | "comision" | "clave";
const COMISIONES = [20, 30, 40, 50];
const sinAnimar = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Agregar barbero paso a paso, a pantalla completa en azul.
 * Se abre creciendo desde el botón «+» y se cierra volviendo a él.
 */
export default function AsistenteBarbero({ onCerrar, onListo }: { onCerrar: () => void; onListo: () => void }) {
  const { barberia } = useAuth();
  const esVip = barberia?.plan === "vip";
  const [rol, setRol] = useState<Rol>("barbero");
  const [paso, setPaso] = useState(1);
  const [dir, setDir] = useState<"adelante" | "atras">("adelante");
  const [saliendo, setSaliendo] = useState(false);
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [telefono, setTelefono] = useState("");
  const [comision, setComision] = useState("50");
  const [clave, setClave] = useState(claveAleatoria());
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [creado, setCreado] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  useBloquearFondo();
  const foco = useRef<HTMLInputElement>(null);
  const pasos: Paso[] = rol === "recepcion" ? ["rol", "nombre", "correo", "clave"] : ["rol", "nombre", "correo", "comision", "clave"];
  const k = pasos[paso - 1];
  const TOTAL = pasos.length;
  const primero = nombre.trim().split(" ")[0] || "el barbero";
  const pct = Number(comision);

  const salir = () => {
    const fin = creado ? onListo : onCerrar;
    if (sinAnimar()) return fin();
    setSaliendo(true);
    window.setTimeout(fin, 330);
  };
  const salirRef = useRef(salir);
  salirRef.current = salir;

  // Escape cierra.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && salirRef.current();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);

  // En iPhone el teclado tapa lo de abajo: el asistente se ajusta al área visible.
  useEffect(() => {
    const vv = window.visualViewport;
    const el = raiz.current;
    if (!vv || !el) return;
    const ajustar = () => {
      el.style.height = `${vv.height}px`;
      el.style.top = `${vv.offsetTop}px`;
    };
    vv.addEventListener("resize", ajustar);
    vv.addEventListener("scroll", ajustar);
    return () => {
      vv.removeEventListener("resize", ajustar);
      vv.removeEventListener("scroll", ajustar);
    };
  }, []);

  // Cada paso lleva el cursor al campo (esperando a que termine la animación).
  useEffect(() => {
    const t = window.setTimeout(() => foco.current?.focus({ preventScroll: true }), paso === 1 ? 520 : 300);
    return () => window.clearTimeout(t);
  }, [paso]);

  const validar = (): string => {
    if (k === "nombre" && nombre.trim().length < 2) return "Escribe el nombre.";
    if (k === "correo" && !/^\S+@\S+\.\S+$/.test(correo.trim())) return "Escribe un correo válido.";
    if (k === "correo" && telefono && telefono.length !== 8) return `Al WhatsApp le faltan ${8 - telefono.length} números (son 8 después del +56 9).`;
    if (k === "comision" && !(Number.isFinite(pct) && comision !== "" && pct >= 0 && pct <= 100)) return "La comisión debe estar entre 0 y 100.";
    if (k === "clave" && clave.length < 8) return "La clave debe tener al menos 8 caracteres.";
    return "";
  };

  const crear = async () => {
    setOcupado(true);
    const motivo = await llamarEquipo({ accion: "crear", rol, nombre: nombre.trim(), correo: correo.trim(), telefono: telefono ? `569${telefono}` : "", clave, comision_pct: pct });
    setOcupado(false);
    if (motivo) return setError(motivo);
    setCreado(true);
  };

  const siguiente = (e: FormEvent) => {
    e.preventDefault();
    const motivo = validar();
    if (motivo) return setError(motivo);
    setError("");
    if (paso < TOTAL) {
      setDir("adelante");
      setPaso(paso + 1);
    } else void crear();
  };

  const atras = () => {
    setError("");
    setDir("atras");
    setPaso((p) => Math.max(1, p - 1));
  };

  const copiar = () => {
    void navigator.clipboard?.writeText(clave).then(() => {
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 1600);
    });
  };

  const mensaje = `Hola ${primero}, ya puedes entrar a ${barberia?.nombre ?? "la barbería"}.\nEntra en ${window.location.origin}\nCorreo: ${correo.trim().toLowerCase()}\nClave: ${clave}\nPuedes cambiarla después en «Mi cuenta».`;

  return (
    <div className={`as${saliendo ? " saliendo" : ""}`} ref={raiz} role="dialog" aria-modal="true" aria-label="Agregar al equipo" onFocusCapture={centrarCampo}>
      <div className="as-in">
        <header className="as-cab">
          <button type="button" className="as-ic" aria-label="Atrás" onClick={atras} style={{ visibility: paso > 1 && !creado ? "visible" : "hidden" }}>
            <Icon nombre="back" size={22} />
          </button>
          {!creado && (
            <span className="as-cuenta">
              Paso {paso} de {TOTAL}
            </span>
          )}
          <button type="button" className="as-ic" aria-label="Cerrar" onClick={salir}>
            <Icon nombre="close" size={22} />
          </button>
        </header>

        {creado ? (
          <>
            <div className="as-cuerpo">
              <div className="as-paso adelante as-fin">
                <div className="as-ok">
                  <Icon nombre="check" size={46} />
                </div>
                <h1 className="as-tit">{primero} ya puede entrar</h1>
                <p className="as-pista">Pásale estos datos para que inicie sesión. La clave no se vuelve a mostrar.</p>
                <div className="as-datos">
                  <small>Correo</small>
                  <b>{correo.trim().toLowerCase()}</b>
                  <small>Clave inicial</small>
                  <b className="num as-clave-fin">{clave}</b>
                </div>
              </div>
            </div>
            <div className="as-pie">
              <a className="as-sig" href={enlaceWhatsapp(telefono, mensaje)} target="_blank" rel="noreferrer">
                Enviar por WhatsApp
              </a>
              <button type="button" className="as-lis" onClick={salir}>
                Listo
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={siguiente} noValidate className="as-form">
            <div className="as-barra" aria-hidden="true">
              {Array.from({ length: TOTAL }, (_, i) => (
                <i key={i} className={i < paso ? "on" : ""} />
              ))}
            </div>
            <div className="as-cuerpo">
              <div key={paso} className={`as-paso ${dir}`}>
                {k === "rol" && (
                  <>
                    <div className="as-eti">Nueva persona</div>
                    <h1 className="as-tit">¿Qué rol tendrá?</h1>
                    <div className="as-roles" role="group" aria-label="Rol">
                      <button type="button" className={`as-rol${rol === "barbero" ? " on" : ""}`} aria-pressed={rol === "barbero"} onClick={() => setRol("barbero")}>
                        <b>Barbero</b>
                        <small>Atiende clientes y ve solo su agenda</small>
                      </button>
                      <button type="button" className={`as-rol${rol === "recepcion" ? " on" : ""}`} aria-pressed={rol === "recepcion"} disabled={!esVip} onClick={() => setRol("recepcion")}>
                        <b>
                          Recepcionista
                          {!esVip && <em className="as-etq">Solo VIP</em>}
                        </b>
                        <small>Ve la agenda de todos y revisa comprobantes</small>
                      </button>
                      <button type="button" className="as-rol" disabled>
                        <b>
                          Gerente
                          <em className="as-etq">Próximamente</em>
                        </b>
                        <small>Todo menos plan y pagos</small>
                      </button>
                    </div>
                  </>
                )}
                {k === "nombre" && (
                  <>
                    <div className="as-eti">{rol === "recepcion" ? "Nueva recepcionista" : "Nuevo barbero"}</div>
                    <h1 className="as-tit">¿Cómo se llama?</h1>
                    <input ref={foco} className="as-input" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} autoComplete="off" autoCapitalize="words" placeholder="Nombre completo" aria-label="Nombre completo" enterKeyHint="next" />
                    <p className="as-pista">{rol === "recepcion" ? "Así aparecerá en tu equipo." : "Así lo verán tus clientes al reservar."}</p>
                  </>
                )}
                {k === "correo" && (
                  <>
                    <div className="as-eti">Acceso</div>
                    <h1 className="as-tit">¿Con qué correo entra?</h1>
                    <input ref={foco} className="as-input" type="email" inputMode="email" value={correo} onChange={(e) => setCorreo(e.target.value)} autoComplete="off" autoCapitalize="none" placeholder="correo@ejemplo.cl" aria-label="Correo" enterKeyHint="next" aria-invalid={/correo/i.test(error) ? true : undefined} />
                    <label className="as-mini" htmlFor="as-tel">
                      WhatsApp (opcional)
                    </label>
                    <CampoWhatsapp id="as-tel" valor={telefono} onCambio={setTelefono} error={/WhatsApp/.test(error)} />
                  </>
                )}
                {k === "comision" && (
                  <>
                    <div className="as-eti">Comisión</div>
                    <h1 className="as-tit">¿Cuánto gana por cada servicio?</h1>
                    <div className="as-chips" role="group" aria-label="Porcentaje de comisión">
                      {COMISIONES.map((v) => (
                        <button type="button" key={v} className={`as-chip${pct === v && comision !== "" ? " on" : ""}`} aria-pressed={pct === v} onClick={() => setComision(String(v))}>
                          {v}%
                        </button>
                      ))}
                    </div>
                    <label className="as-mini" htmlFor="as-otro">
                      O escribe otro valor (%)
                    </label>
                    <input id="as-otro" ref={foco} className="as-input chico" type="number" inputMode="numeric" min={0} max={100} value={comision} onChange={(e) => setComision(e.target.value)} enterKeyHint="next" />
                    <p className="as-pista">
                      Si un servicio cuesta $10.000, {primero} recibe <b>{clp(10000 * (Number.isFinite(pct) ? pct : 0) / 100)}</b>.
                    </p>
                  </>
                )}
                {k === "clave" && (
                  <>
                    <div className="as-eti">Acceso</div>
                    <h1 className="as-tit">Su clave para entrar</h1>
                    <input ref={foco} className="as-clave" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-label="Clave inicial" enterKeyHint="done" />
                    <div className="as-fila">
                      <button type="button" className="as-sec" onClick={copiar}>
                        {copiado ? "Copiada" : "Copiar"}
                      </button>
                      <button type="button" className="as-sec" onClick={() => setClave(claveAleatoria())}>
                        Generar otra
                      </button>
                    </div>
                    <p className="as-pista">Ya viene una lista. Puede cambiarla después en «Mi cuenta».</p>
                  </>
                )}
              </div>
            </div>
            <div className="as-pie">
              {error && (
                <p className="as-error" role="alert">
                  {error}
                </p>
              )}
              <button className="as-sig" disabled={ocupado}>
                {paso < TOTAL ? "Continuar" : ocupado ? "Creando…" : rol === "recepcion" ? "Crear recepcionista" : "Crear barbero"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

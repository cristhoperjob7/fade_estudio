import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { claveAleatoria, llamarEquipo } from "../lib/equipo";
import { enlaceWhatsapp } from "../lib/whatsapp";
import { clp } from "../lib/dinero";
import { vibrar } from "../lib/haptica";
import { useAuth } from "../lib/auth";
import Icon from "./Icon";

const TOTAL = 4;
const COMISIONES = [20, 30, 40, 50];
const sinAnimar = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Agregar barbero paso a paso, a pantalla completa en azul.
 * Se abre creciendo desde el botón «+» y se cierra volviendo a él.
 */
export default function AsistenteBarbero({ onCerrar, onListo }: { onCerrar: () => void; onListo: () => void }) {
  const { barberia } = useAuth();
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
  const foco = useRef<HTMLInputElement>(null);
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
    if (paso === 1 && nombre.trim().length < 2) return "Escribe el nombre.";
    if (paso === 2 && !/^\S+@\S+\.\S+$/.test(correo.trim())) return "Escribe un correo válido.";
    if (paso === 3 && !(Number.isFinite(pct) && comision !== "" && pct >= 0 && pct <= 100)) return "La comisión debe estar entre 0 y 100.";
    if (paso === 4 && clave.length < 8) return "La clave debe tener al menos 8 caracteres.";
    return "";
  };

  const crear = async () => {
    setOcupado(true);
    const motivo = await llamarEquipo({ accion: "crear", nombre: nombre.trim(), correo: correo.trim(), telefono, clave, comision_pct: pct });
    setOcupado(false);
    if (motivo) return setError(motivo);
    vibrar("ok");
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
      vibrar("suave");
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
    <div className={`as${saliendo ? " saliendo" : ""}`} ref={raiz} role="dialog" aria-modal="true" aria-label="Agregar barbero">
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
                {paso === 1 && (
                  <>
                    <div className="as-eti">Nuevo barbero</div>
                    <h1 className="as-tit">¿Cómo se llama?</h1>
                    <input ref={foco} className="as-input" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} autoComplete="off" autoCapitalize="words" placeholder="Nombre completo" aria-label="Nombre completo" enterKeyHint="next" />
                    <p className="as-pista">Así lo verán tus clientes al reservar.</p>
                  </>
                )}
                {paso === 2 && (
                  <>
                    <div className="as-eti">Acceso</div>
                    <h1 className="as-tit">¿Con qué correo entra?</h1>
                    <input ref={foco} className="as-input" type="email" inputMode="email" value={correo} onChange={(e) => setCorreo(e.target.value)} autoComplete="off" autoCapitalize="none" placeholder="correo@ejemplo.cl" aria-label="Correo" enterKeyHint="next" />
                    <label className="as-mini" htmlFor="as-tel">
                      WhatsApp (opcional)
                    </label>
                    <input id="as-tel" className="as-input chico" type="tel" inputMode="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="9 1234 5678" enterKeyHint="next" />
                  </>
                )}
                {paso === 3 && (
                  <>
                    <div className="as-eti">Comisión</div>
                    <h1 className="as-tit">¿Cuánto gana por cada servicio?</h1>
                    <div className="as-chips" role="group" aria-label="Porcentaje de comisión">
                      {COMISIONES.map((v) => (
                        <button type="button" key={v} className={`as-chip${pct === v && comision !== "" ? " on" : ""}`} aria-pressed={pct === v} onClick={() => { setComision(String(v)); vibrar("suave"); }}>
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
                {paso === 4 && (
                  <>
                    <div className="as-eti">Acceso</div>
                    <h1 className="as-tit">Su clave para entrar</h1>
                    <input ref={foco} className="as-clave" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-label="Clave inicial" enterKeyHint="done" />
                    <div className="as-fila">
                      <button type="button" className="as-sec" onClick={copiar}>
                        {copiado ? "Copiada" : "Copiar"}
                      </button>
                      <button type="button" className="as-sec" onClick={() => { setClave(claveAleatoria()); vibrar("suave"); }}>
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
                {paso < TOTAL ? "Continuar" : ocupado ? "Creando…" : "Crear barbero"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

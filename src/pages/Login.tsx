import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { configurado, supabase } from "../lib/supabase";
import { useInstalar } from "../lib/instalar";
import "../styles/login.css";

type Vista = "correo" | "clave";

const MAX_FALLOS = 5; // al quinto fallo seguido se pausa el formulario
const PAUSA_MS = 30_000;
const K_FALLOS = "fs-login-fallos";
const K_PAUSA = "fs-login-pausa";

const MSG = {
  correoVacio: "Escribe tu correo.",
  correoMalo: "Revisa el correo, debe verse como nombre@correo.com.",
  claveVacia: "Escribe tu clave.",
  credenciales: "El correo o la clave no coinciden. Revisa y prueba de nuevo.",
  limite: "Hubo varios intentos seguidos. Por seguridad, espera unos minutos.",
  red: "No pudimos conectar. Revisa tu internet y prueba de nuevo.",
};

const FORMATO_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const validarCorreo = (c: string) => (!c ? MSG.correoVacio : FORMATO_CORREO.test(c) ? "" : MSG.correoMalo);

/** Solo rutas internas: empiezan con «/» y no con «//» (ni llevan barras invertidas). */
function rutaInterna(x: string | null): string | null {
  return x && x.startsWith("/") && !x.startsWith("//") && !x.includes("\\") ? x : null;
}

const tiempo = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Error de red (sin conexión, servidor caído) frente a uno de credenciales. */
function esRed(e: { status?: number; name?: string }) {
  return !navigator.onLine || e.status === 0 || e.name === "AuthRetryableFetchError" || (e.status !== undefined && e.status >= 500);
}

function Marca() {
  const barras: [number, number, number][] = [
    [6, 14, 92],
    [30, 24, 72],
    [54, 36, 48],
    [78, 46, 28],
  ];
  const opacidad = [1, 0.7, 0.45, 0.25];
  return (
    <svg viewBox="0 0 100 120" height="26" width="21.67" aria-hidden="true">
      {barras.map(([x, y, h], i) => (
        <rect key={x} x={x} y={y} width="16" height={h} rx="3" fill="currentColor" opacity={opacidad[i]} />
      ))}
    </svg>
  );
}

function Logo() {
  return (
    <Link to="/" className="ig-logo" aria-label="Fade Studio, ir al inicio">
      <Marca />
      <span>
        FADE <b>STUDIO</b>
      </span>
    </Link>
  );
}

export default function Login() {
  const { perfil, esAdmin, sesion, cargando, cerrarSesion } = useAuth();
  const navegar = useNavigate();
  const [params] = useSearchParams();
  const regreso = rutaInterna(params.get("next"));
  const app = useInstalar();

  const [vista, setVista] = useState<Vista>("correo");
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [ver, setVer] = useState(false);
  const [mayus, setMayus] = useState(false);
  const [errorCorreo, setErrorCorreo] = useState("");
  const [errorClave, setErrorClave] = useState("");
  const [tocado, setTocado] = useState(false); // desde que se valida por primera vez, el correo se revisa al escribir
  const [alerta, setAlerta] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [fallos, setFallos] = useState(() => Number(sessionStorage.getItem(K_FALLOS)) || 0);
  const [pausaHasta, setPausaHasta] = useState(() => {
    const t = Number(sessionStorage.getItem(K_PAUSA)) || 0;
    return t > Date.now() ? t : 0;
  });
  const [ahora, setAhora] = useState(() => Date.now());
  const correoRef = useRef<HTMLInputElement>(null);
  const claveRef = useRef<HTMLInputElement>(null);
  const espera = useRef<number | undefined>(undefined);

  // Después de entrar: a la ruta de regreso (si es interna) o al panel que corresponde.
  useEffect(() => {
    if (esAdmin) navegar(regreso ?? "/admin", { replace: true });
    else if (perfil) navegar(regreso ?? "/panel", { replace: true });
  }, [perfil, esAdmin, regreso, navegar]);

  useEffect(() => () => window.clearTimeout(espera.current), []);

  // Cuenta regresiva de la pausa.
  useEffect(() => {
    if (!pausaHasta) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setAhora(t);
      if (t >= pausaHasta) {
        setPausaHasta(0);
        setFallos(0);
        sessionStorage.removeItem(K_PAUSA);
        sessionStorage.removeItem(K_FALLOS);
        setAlerta("");
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [pausaHasta]);

  // El foco sigue al paso.
  useEffect(() => {
    const el = vista === "clave" ? claveRef.current : correoRef.current;
    const id = window.requestAnimationFrame(() => el?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [vista]);

  // Si el autocompletar llena también la clave estando en el paso del correo, se pasa al paso de la clave ya llena.
  useEffect(() => {
    if (vista === "correo" && clave && !validarCorreo(correo.trim().toLowerCase())) {
      setCorreo(correo.trim().toLowerCase());
      setVista("clave");
    }
  }, [vista, clave, correo]);

  const enPausa = pausaHasta > ahora;
  const sinAcceso = !cargando && !!sesion && !perfil && !esAdmin && !enviando;

  const alCorreo = (v: string) => {
    setCorreo(v);
    if (tocado) setErrorCorreo(validarCorreo(v.trim().toLowerCase()));
  };
  const limpiarCorreo = () => {
    const c = correo.trim().toLowerCase();
    setCorreo(c);
    return c;
  };
  const alSalirCorreo = () => {
    if (!correo) return setErrorCorreo(tocado ? MSG.correoVacio : "");
    setTocado(true);
    setErrorCorreo(validarCorreo(limpiarCorreo()));
  };

  /** Paso 1 → 2. Nunca se le pregunta nada al servidor: así no se revela qué correos tienen cuenta. */
  const continuar = (e: FormEvent) => {
    e.preventDefault();
    const c = limpiarCorreo();
    const m = validarCorreo(c);
    setTocado(true);
    setErrorCorreo(m);
    if (m) return correoRef.current?.focus();
    setAlerta("");
    setVista("clave");
  };

  const cambiarCorreo = () => {
    setClave("");
    setErrorClave("");
    setAlerta("");
    setVista("correo");
  };

  const registrarFallo = () => {
    const n = fallos + 1;
    if (n >= MAX_FALLOS) {
      const hasta = Date.now() + PAUSA_MS;
      sessionStorage.setItem(K_PAUSA, String(hasta));
      sessionStorage.removeItem(K_FALLOS);
      setFallos(0);
      setAhora(Date.now());
      setPausaHasta(hasta);
      return MSG.credenciales;
    }
    sessionStorage.setItem(K_FALLOS, String(n));
    setFallos(n);
    return n >= 3 ? `${MSG.credenciales} Te quedan ${MAX_FALLOS - n} intentos antes de una pausa.` : MSG.credenciales;
  };

  const entrar = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando || enPausa) return;
    if (!clave) {
      setErrorClave(MSG.claveVacia);
      return claveRef.current?.focus();
    }
    setErrorClave("");
    setAlerta("");
    setEnviando(true);
    let fallo: { status?: number; name?: string; code?: string } | null = null;
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: correo, password: clave });
      if (error || !data.session) fallo = error ?? { status: 400 };
    } catch {
      fallo = { status: 0 };
    }
    if (!fallo) {
      // Entró: la sesión ya está guardada y el perfil se carga solo; el aviso «sin acceso» espera unos segundos.
      sessionStorage.removeItem(K_FALLOS);
      setFallos(0);
      espera.current = window.setTimeout(() => setEnviando(false), 6000);
      return;
    }
    setEnviando(false);
    if (fallo.status === 429 || fallo.code === "over_request_rate_limit") return setAlerta(MSG.limite);
    if (esRed(fallo)) return setAlerta(MSG.red);
    setAlerta(registrarFallo());
    setClave("");
    claveRef.current?.focus();
  };

  const bajada = vista === "correo" ? "Primero tu correo." : "Ahora tu clave.";

  return (
    <div className="ig">
      <header className="ig-barra">
        <Logo />
      </header>
      <main className="ig-cuerpo">
        <section className="ig-frase">
          <h1 className="ig-h1">
            Tu agenda te <span>espera.</span>
          </h1>
        </section>

        <section className="ig-caja" aria-labelledby="ig-titulo">
          <h2 id="ig-titulo" className="ig-titulo">
            Ingresar
          </h2>
          {!sinAcceso && <p className="ig-bajada">{bajada}</p>}

          {!configurado && (
            <p className="ig-alerta" role="alert">
              Falta conectar Supabase: copia <b>.env.example</b> como <b>.env.local</b> y completa los dos valores.
            </p>
          )}

          {sinAcceso ? (
            <>
              <p className="ig-alerta" role="alert">
                Tu usuario existe, pero todavía no tiene acceso al sistema. Pídele al dueño que active tu cuenta.
              </p>
              <button type="button" className="ig-btn ig-btn-borde" onClick={() => void cerrarSesion()}>
                Salir
              </button>
            </>
          ) : (
            <>
              {alerta && (
                <p className="ig-alerta" role="alert">
                  {alerta}
                </p>
              )}

              {/* Un solo formulario con correo y clave: así el autocompletar de Google llena los dos de una vez. */}
              <form onSubmit={(e) => (vista === "correo" ? continuar(e) : void entrar(e))} noValidate>
                <fieldset className="ig-grupo" disabled={enPausa}>
                  {vista === "correo" ? (
                    <div className="ig-campo">
                      <label htmlFor="ig-correo">Correo</label>
                      <input
                        ref={correoRef}
                        id="ig-correo"
                        type="email"
                        name="email"
                        autoComplete="username"
                        inputMode="email"
                        autoCapitalize="none"
                        spellCheck={false}
                        value={correo}
                        onChange={(e) => alCorreo(e.target.value)}
                        onBlur={alSalirCorreo}
                        aria-invalid={errorCorreo ? true : undefined}
                        aria-describedby={errorCorreo ? "ig-correo-error" : undefined}
                      />
                      {errorCorreo && (
                        <p id="ig-correo-error" className="ig-error">
                          {errorCorreo}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="ig-fijo">
                      <input type="email" name="email" autoComplete="username" aria-label="Correo" readOnly value={correo} tabIndex={-1} />
                      <button type="button" className="ig-enlace" onClick={cambiarCorreo}>
                        Cambiar
                      </button>
                    </div>
                  )}
                  <div className={vista === "clave" ? "ig-campo" : "ig-campo ig-oculto"} aria-hidden={vista === "correo" ? true : undefined}>
                    <label htmlFor="ig-clave">Clave</label>
                    <div className="ig-clave">
                      <input
                        ref={claveRef}
                        id="ig-clave"
                        type={ver && vista === "clave" ? "text" : "password"}
                        name="password"
                        autoComplete="current-password"
                        autoCapitalize="none"
                        spellCheck={false}
                        tabIndex={vista === "correo" ? -1 : undefined}
                        value={clave}
                        onChange={(e) => {
                          setClave(e.target.value);
                          if (errorClave) setErrorClave("");
                        }}
                        onKeyDown={(e) => setMayus(e.getModifierState("CapsLock"))}
                        onKeyUp={(e) => setMayus(e.getModifierState("CapsLock"))}
                        onBlur={() => setMayus(false)}
                        aria-invalid={errorClave ? true : undefined}
                        aria-describedby={[errorClave && "ig-clave-error", mayus && "ig-mayus"].filter(Boolean).join(" ") || undefined}
                      />
                      {vista === "clave" && (
                        <button type="button" className="ig-ojo" aria-label={ver ? "Ocultar clave" : "Mostrar clave"} onClick={() => setVer((v) => !v)}>
                          {ver ? (
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                              <path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0112 6c5 0 8.500 4 9.500 6a14 14 0 01-2.700 3.400M6.600 6.700A14 14 0 002.500 12c1 2 4.500 6 9.500 6a9.500 9.500 0 004-.9M9.900 9.900a3 3 0 004.200 4.200" />
                            </svg>
                          ) : (
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                              <path d="M2.500 12c1-2 4.500-6 9.500-6s8.500 4 9.500 6c-1 2-4.500 6-9.500 6s-8.500-4-9.500-6zM12 9a3 3 0 100 6 3 3 0 000-6z" />
                            </svg>
                          )}
                        </button>
                      )}
                    </div>
                    {vista === "clave" && mayus && (
                      <p id="ig-mayus" className="ig-nota" role="status">
                        Tienes las mayúsculas activadas.
                      </p>
                    )}
                    {vista === "clave" && errorClave && (
                      <p id="ig-clave-error" className="ig-error">
                        {errorClave}
                      </p>
                    )}
                  </div>
                </fieldset>
                {vista === "correo" ? (
                  <button type="submit" className="ig-btn" disabled={!configurado}>
                    Continuar
                  </button>
                ) : (
                  <button type="submit" className="ig-btn" disabled={enviando || enPausa || !configurado} aria-busy={enviando || undefined}>
                    {enviando && <span className="ig-giro" aria-hidden="true" />}
                    {enPausa ? `Espera ${tiempo(pausaHasta - ahora)}` : enviando ? "Entrando…" : "Entrar"}
                  </button>
                )}
              </form>

            </>
          )}

          <p className="ig-ayuda">¿Eres barbero o recepción? Tu clave te la da el dueño de tu barbería.</p>
          <div className="ig-pie">
            {app.estado === "listo" && (
              <button type="button" className="ig-enlace ig-instalar" onClick={() => void app.instalar()}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 4v11M7.500 11L12 15.500 16.500 11M5 20h14" />
                </svg>
                Instalar app
              </button>
            )}
            {app.estado === "ios" && (
              <p className="ig-nota">
                Para instalar la app: toca <b>Compartir</b> y luego <b>Agregar a inicio</b>.
              </p>
            )}
            <Link state={{ volver: true }} to="/" className="ig-enlace">
              Volver al inicio
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}

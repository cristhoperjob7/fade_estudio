import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { enlaceWhatsapp } from "../lib/whatsapp";
import { ahorroAnual, DIAS_PRUEBA, mesesGratis, usePlanes, usePreciosListos } from "../lib/planes";
import { clp } from "../lib/dinero";
import { useQuery } from "@tanstack/react-query";
import CintaLogos from "../components/CintaLogos";
import { CUPOS_LOGOS, qLogos } from "../lib/logos";
import { IMG } from "../lib/imagenes";
import { FadeMark } from "../components/FadeLogo";
import EncabezadoLanding from "../components/EncabezadoLanding";
import { Ic, Monto, PLANES_DEF } from "../components/Portada";
import type { Ico } from "../components/Portada";
import "../styles/landing2.css";

const SOPORTE = ((import.meta.env.VITE_SOPORTE_WHATSAPP as string | undefined) ?? "").replace(/\D/g, "");

/** Oferta de lanzamiento. El descuento real se configura en Superadmin → Descuentos; esto es solo el texto de la portada. */
const FUNDADOR = { codigo: "FUNDADOR", pct: 30, cupos: 20 };

/**
 * Prueba social con Barber Studio 593. Mientras sea false, la sección solo se ve en desarrollo (npm run dev)
 * con un aviso de «pendiente»; en el sitio publicado no aparece. Ponlo en true cuando el dueño dé permiso.
 */

/* ---------- Contenido ---------- */
/** Un icono por cada beneficio de la tarjeta VIP, en el mismo orden. */
const ICONOS_VIP = [
  "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5",
  "M9 4.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM3 20c0-4 3-6 6-6s6 2 6 6M16 5a3.500 3.500 0 0 1 0 7M18 14c2 1 3 3 3 6",
  "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3",
  "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
];

const REDES: [string, string][] = [
  ["Instagram", "M8 3h8a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5zm4 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm5.3-1.8h.01"],
  ["TikTok", "M14 3v11.5a4 4 0 1 1-4-4M14 3c.4 3 2.4 4.8 5 5"],
  ["Facebook", "M14 21v-8h3l.5-3.5H14V7.5c0-1 .5-1.8 2-1.8h1.7V2.8S16.300 2.500 15 2.500c-2.700 0-4.300 1.600-4.300 4.500v2.500H8V13h2.700v8"],
];

const FUNCIONES: { i: Ico; t: string; d: string; pro?: boolean }[] = [
  { i: "cal", t: "Reservan solos 24/7", d: "Eligen día, hora y barbero desde tu link." },
  { i: "cash", t: "Pagan antes", d: "Suben el comprobante de transferencia y tú apruebas." },
  { i: "users", t: "Panel por barbero", d: "Cada uno ve su agenda en su celular." },
  { i: "bell", t: "Avisos al celular", d: "Te llega un aviso con cada reserva nueva.", pro: true },
  { i: "tag", t: "Promos por día", d: "Llena los días flojos con un descuento.", pro: true },
  { i: "link", t: "Tu link propio", d: "Lo pegas en Instagram y en tu WhatsApp." },
  { i: "chart", t: "Caja y comisiones", d: "Cuánto entró y cuánto le toca a cada uno.", pro: true },
  { i: "phone", t: "Se instala como app", d: "En el celular, sin tiendas de apps." },
];

const PREGUNTAS: { p: string; r: string }[] = [
  { p: "¿Mis clientes tienen que crear una cuenta?", r: "No. Reservan con su nombre y su teléfono, nada más." },
  { p: "¿Cómo me llega la plata?", r: "Directo a tu cuenta, por transferencia. Tú ves el comprobante y apruebas." },
  { p: "¿Tengo que instalar algo?", r: "No. Funciona desde el navegador y se puede dejar como ícono en el celular." },
  { p: "¿Cómo parto?", r: `Nos escribes por WhatsApp, creamos tu barbería y te entregamos tu link y tu clave. Al contratar tienes ${DIAS_PRUEBA} días de prueba gratis; después empiezas a pagar tu plan.` },
  { p: "¿Hay permanencia?", r: "No. Cancelas cuando quieras." },
];

/** Baja suave hasta una sección. Se detiene si la persona toca o rueda la pantalla. */
let pararScroll: (() => void) | null = null;
function suaveA(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const destino = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 64);
  const desde = window.scrollY;
  const dist = destino - desde;
  const quieto = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (quieto || Math.abs(dist) < 4) {
    window.scrollTo({ top: destino, behavior: "instant" });
    return;
  }
  pararScroll?.();
  const dur = Math.min(1400, Math.max(700, Math.abs(dist) * 0.5));
  const t0 = performance.now();
  let raf = 0;
  const eventos = ["wheel", "touchstart", "keydown", "mousedown"];
  const parar = () => {
    cancelAnimationFrame(raf);
    eventos.forEach((e) => window.removeEventListener(e, parar));
    pararScroll = null;
  };
  eventos.forEach((e) => window.addEventListener(e, parar, { passive: true }));
  pararScroll = parar;
  const suave = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  const paso = (t: number) => {
    const p = Math.min(1, (t - t0) / dur);
    window.scrollTo({ top: desde + dist * suave(p), behavior: "instant" });
    if (p < 1) raf = requestAnimationFrame(paso);
    else parar();
  };
  raf = requestAnimationFrame(paso);
}

/** Enlace de una sección de la misma página, con la bajada suave. */
function Ancla({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
  return (
    <a
      className={className}
      href={`#${id}`}
      onClick={(e) => {
        e.preventDefault();
        suaveA(id);
      }}
    >
      {children}
    </a>
  );
}

/** Portada de Fade Studio (diseño editorial): para vender el sistema a dueños de barberías. */
export default function Landing() {
  const [anual, setAnual] = useState(false);
  const [activa, setActiva] = useState(1);
  const [copiado, setCopiado] = useState(false);
  const riel = useRef<HTMLDivElement>(null);
  const precios = usePlanes();
  const listos = usePreciosListos();
  const gratis = listos ? Math.max(0, ...precios.map(mesesGratis)) : 0;
  const pro = precios.find((p) => p.clave === "pro");
  const proFundador = pro ? Math.round(pro.precio_mensual * (1 - FUNDADOR.pct / 100)) : 0;

  const enlace = (texto: string) => (SOPORTE ? enlaceWhatsapp(SOPORTE, texto) : "");
  const hablar = enlace("Hola, quiero conocer Fade Studio para mi barbería");

  const logos = useQuery(qLogos).data ?? [];

  // Preguntas frecuentes: solo una abierta a la vez.
  const [pregunta, setPregunta] = useState<number | null>(null);

  /** Planes en celular: el carrusel parte centrado en Pro y los puntitos siguen a la carta del medio. */
  useEffect(() => {
    const el = riel.current;
    if (!el) return;
    const centrar = (k: number, suave: boolean) => {
      const c = el.children[k] as HTMLElement | undefined;
      if (c) el.scrollTo({ left: c.offsetLeft - (el.clientWidth - c.offsetWidth) / 2, behavior: suave ? "smooth" : "instant" });
    };
    if (getComputedStyle(el).overflowX === "auto") centrar(1, false);
    const alMover = () => {
      const centro = el.scrollLeft + el.clientWidth / 2;
      let mejor = 0;
      [...el.children].forEach((c, k) => {
        const h = c as HTMLElement;
        const m = el.children[mejor] as HTMLElement;
        if (Math.abs(h.offsetLeft + h.offsetWidth / 2 - centro) < Math.abs(m.offsetLeft + m.offsetWidth / 2 - centro)) mejor = k;
      });
      setActiva(mejor);
    };
    el.addEventListener("scroll", alMover, { passive: true });
    return () => el.removeEventListener("scroll", alMover);
  }, []);
  const irA = (k: number) => {
    const el = riel.current;
    const c = el?.children[k] as HTMLElement | undefined;
    if (el && c) el.scrollTo({ left: c.offsetLeft - (el.clientWidth - c.offsetWidth) / 2, behavior: "smooth" });
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(FUNDADOR.codigo);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 1800);
    } catch {
      /* Si el navegador no deja copiar, el código igual se ve en grande. */
    }
  };


  return (
    <div className="la">
      <EncabezadoLanding onIr={suaveA} hablar={hablar} copiado={copiado} onCopiar={() => void copiar()} cupon={FUNDADOR} />

      <main>
        {/* ---------- 1. Portada ---------- */}
        <section id="inicio" className="la-hero" aria-labelledby="la-h1">
          <img src={IMG.landing.portada} alt="Barbero cortando el pelo con máquina" />
          <div className="la-hero-in">
            <h1 id="la-h1" className="la-h1">
              <span>Tu barbería,</span>
              <span>reservando sola.</span>
            </h1>
            <p className="la-sub">Agenda y reservas para barberías en Chile. Empieza hoy y pruébalo con tus propios clientes.</p>
            <p className="lc-catorce">
              <strong>{DIAS_PRUEBA}</strong>
              <span>
                <b>Días gratis</b>
                <small>Usas todo sin pagar. Desde el día {DIAS_PRUEBA + 1} empiezas a pagar tu plan.</small>
              </span>
            </p>
            <div className="la-ctas">
              <Link className="lc-btn" to="/contratar?plan=pro">
                Prueba {DIAS_PRUEBA} días gratis
              </Link>
              <Ancla id="planes" className="lc-enlace">
                Ver planes y precios
              </Ancla>
            </div>
          </div>
        </section>

        {/* ---------- 2. Funciones ---------- */}
        <section id="funciones" className="la-sec" aria-labelledby="la-fun-t">
          <div className="la-cab">
            <span className="la-num">Funciones</span>
            <h2 id="la-fun-t" className="la-h2">
              Ocho cosas que ya no haces a mano <span className="la-det">Adiós al cuaderno y a los audios de WhatsApp.</span>
            </h2>
          </div>
          <div className="la-fun">
            <figure className="la-fun-foto">
              <img src={IMG.landing.funciones} alt="Interior de una barbería" loading="lazy" />
              <figcaption className="la-det">Mientras tú cortas…</figcaption>
            </figure>
            <ol className="la-lista">
              {FUNCIONES.map((f, k) => (
                <li key={f.t}>
                  <i>{String(k + 1).padStart(2, "0")}</i>
                  <b>
                    {f.t} {f.pro && <span className="la-pro">PRO</span>}
                  </b>
                  <small>{f.d}</small>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <div className="la-regla" />

        {/* ---------- 3. Planes ---------- */}
        <section id="planes" className="la-sec" aria-labelledby="la-pl-t">
          <div className="la-cab">
            <span className="la-num">Planes</span>
            <h2 id="la-pl-t" className="la-h2">
              Elige tu plan <span className="la-det">{DIAS_PRUEBA} días de prueba gratis. Después empiezas a pagar.</span>
            </h2>
          </div>

          <div className="la-ciclo" role="group" aria-label="Forma de pago">
            <button type="button" aria-pressed={!anual} onClick={() => setAnual(false)}>
              Mensual
            </button>
            <button type="button" aria-pressed={anual} onClick={() => setAnual(true)}>
              Anual {gratis > 0 && <em>{gratis} {gratis === 1 ? "mes gratis" : "meses gratis"}</em>}
            </button>
          </div>

          <div className="la-planes" ref={riel} role="list">
            {PLANES_DEF.map((d) => {
              const p = precios.find((x) => x.clave === d.clave);
              if (!p) return null;
              const ahorro = ahorroAnual(p);
              return (
                <article key={d.clave} role="listitem" className={`la-plan la-plan-${d.clave}`}>
                  {d.clave === "pro" && <span className="la-recom">Recomendado</span>}
                  <h3>{p.nombre}</h3>
                  <p className="la-para la-det">{d.lema}</p>
                  <div className="la-precio">
                    {listos ? <Monto valor={anual ? p.precio_anual : p.precio_mensual} /> : <span className="la-cargando" aria-label="Cargando precio" />}
                    <small>{anual ? "/año" : "/mes"}</small>
                  </div>
                  <p className="la-ahorro" aria-live="polite">
                    {listos && anual && ahorro > 0 ? <>Ahorras {clp(ahorro)} al año</> : " "}
                  </p>
                  <ul>
                    {[...(d.incluye ? [d.incluye] : []), ...d.hab.map((h) => h.t)].map((t, k) => (
                      <li key={t}>
                        {d.clave === "vip" && (
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d={ICONOS_VIP[k % ICONOS_VIP.length]} />
                          </svg>
                        )}
                        {t}
                      </li>
                    ))}
                  </ul>
                  <Link
                    className={`la-btn ${d.clave === "pro" ? "la-btn-oro" : d.clave === "basico" ? "la-btn-azul" : "la-btn-vip la-brilla"}`}
                    to={`/contratar?plan=${d.clave}&ciclo=${anual ? "anual" : "mensual"}`}
                  >
                    Contratar {p.nombre}
                  </Link>
                  <p className="la-prueba">
                    {DIAS_PRUEBA} días gratis. Pagas desde el día {DIAS_PRUEBA + 1}.
                  </p>
                </article>
              );
            })}
          </div>
          <div className="la-puntos" role="group" aria-label="Ver plan">
            {PLANES_DEF.map((d, k) => (
              <button key={d.clave} type="button" aria-label={d.clave} aria-pressed={activa === k} className={activa === k ? "on" : ""} onClick={() => irA(k)} />
            ))}
          </div>
          <p className="la-sinperm">Sin permanencia · Cancelas cuando quieras</p>
        </section>

        {/* ---------- 4. Oferta fundador ---------- */}
        <section id="fundador" className="la-sec la-sec-pegada" aria-labelledby="la-fd-t">
          <div className="la-cab">
            <span className="la-num">Cupón</span>
          </div>
          <div className="la-cupon">
            <div className="la-cupon-txt">
              <span className="la-det">Para las primeras {FUNDADOR.cupos} barberías</span>
              <h2 id="la-fd-t" className="la-codigo">
                {FUNDADOR.codigo}
              </h2>
              <p>Usa este código al contratar el plan mensual y paga un {FUNDADOR.pct}% menos.</p>
              <button type="button" className="la-copiar" onClick={() => void copiar()}>
                {copiado ? "¡Copiado!" : "Copiar código"}
              </button>
            </div>
            {listos && pro && (
              <div className="la-ej">
                <small>Ejemplo con el plan Pro</small>
                <s>{clp(pro.precio_mensual)}/mes</s>
                <b>{clp(proFundador)}</b>
                <small>al mes con {FUNDADOR.codigo}</small>
              </div>
            )}
          </div>
        </section>

        <div className="la-regla" />

        {/* ---------- 5. Clientes ---------- */}
        <section id="clientes" className="la-sec" aria-labelledby="la-so-t">
          <div className="la-cab">
            <span className="la-num">Clientes</span>
            <h2 id="la-so-t" className="la-h2">
              {logos.length ? "Barberías fundadoras" : "Tu logo puede estar aquí"}{" "}
              <span className="la-det">
                {logos.length ? `Las primeras ${CUPOS_LOGOS} en sumarse a Fade Studio.` : "Barber Studio 593 ya usa Fade Studio. Los demás logos son de ejemplo."}
              </span>
            </h2>
          </div>
          <CintaLogos logos={logos} />
        </section>

        <div className="la-regla" />

        {/* ---------- 6. Preguntas y cierre ---------- */}
        <section id="preguntas" className="la-sec" aria-labelledby="la-fq-t">
          <div className="la-faq">
            <div>
              <div className="la-cab">
                <span className="la-num">Preguntas</span>
                <h2 id="la-fq-t" className="la-h2">
                  Lo que todos preguntan
                </h2>
              </div>
              <div className="la-preg">
                {PREGUNTAS.map((q, k) => {
                  const ver = pregunta === k;
                  return (
                    <div key={q.p} className={`la-q${ver ? " la-q-abierta" : ""}`}>
                      <h3>
                        <button type="button" id={`la-q-${k}`} aria-expanded={ver} aria-controls={`la-r-${k}`} onClick={() => setPregunta(ver ? null : k)}>
                          {q.p}
                        </button>
                      </h3>
                      <div id={`la-r-${k}`} className="la-r" role="region" aria-labelledby={`la-q-${k}`}>
                        <div>
                          <p>{q.r}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div id="contacto" className="la-cierre">
              <img src={IMG.landing.cierre} alt="" loading="lazy" />
              <p className="la-det">¿Lo conversamos?</p>
              <h3>Escríbenos y te dejamos andando hoy</h3>
              {hablar ? (
                <a className="la-btn la-btn-wsp" href={hablar} target="_blank" rel="noreferrer">
                  <Ic n="chat" s={20} /> Escríbenos por WhatsApp
                </a>
              ) : (
                <Link className="la-btn la-btn-azul" to="/contratar?plan=pro">
                  Contratar ahora
                </Link>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="la-pie">
        <span className="la-marca">
          <FadeMark size={22} />
          <span>
            FADE <b>STUDIO</b>
          </span>
        </span>
        <p>Agenda y reservas para barberías en Chile.</p>
        {/* Aún sin enlace: se agrega cuando existan las cuentas. */}
        <ul className="la-redes" aria-label="Redes sociales">
          {REDES.map(([nombre, trazo]) => (
            <li key={nombre} title={nombre} aria-label={nombre}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={trazo} />
              </svg>
            </li>
          ))}
        </ul>
        <div className="la-firma">
          <Link to="/privacidad">Privacidad</Link>
          <span>
            Un producto de <b>Verlab Studio</b>
          </span>
        </div>
      </footer>
    </div>
  );
}

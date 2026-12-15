import { useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { enlaceWhatsapp } from "../lib/whatsapp";
import { DIAS_PRUEBA, usePlanes, usePreciosListos } from "../lib/planes";
import { clp } from "../lib/dinero";
import { useQuery } from "@tanstack/react-query";
import CintaLogos from "../components/CintaLogos";
import { CUPOS_LOGOS, qLogos } from "../lib/logos";
import { IMG } from "../lib/imagenes";
import { FadeMark } from "../components/FadeLogo";
import EncabezadoLanding from "../components/EncabezadoLanding";
import { Ic } from "../components/Portada";
import "../styles/landing2.css";
import "../styles/funciones.css";

const SOPORTE = ((import.meta.env.VITE_SOPORTE_WHATSAPP as string | undefined) ?? "").replace(/\D/g, "");

/** Oferta de lanzamiento. El descuento real se configura en Superadmin → Descuentos; esto es solo el texto de la portada. */
const FUNDADOR = { codigo: "FUNDADOR", pct: 30, cupos: 20 };

/**
 * Prueba social con Barber Studio 593. Mientras sea false, la sección solo se ve en desarrollo (npm run dev)
 * con un aviso de «pendiente»; en el sitio publicado no aparece. Ponlo en true cuando el dueño dé permiso.
 */

/* ---------- Contenido ---------- */
const REDES: [string, string][] = [
  ["Instagram", "M8 3h8a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5zm4 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm5.3-1.8h.01"],
  ["TikTok", "M14 3v11.5a4 4 0 1 1-4-4M14 3c.4 3 2.4 4.8 5 5"],
  ["Facebook", "M14 21v-8h3l.5-3.5H14V7.5c0-1 .5-1.8 2-1.8h1.7V2.8S16.300 2.500 15 2.500c-2.700 0-4.300 1.600-4.300 4.500v2.500H8V13h2.700v8"],
];

/** Los tres planes y lo que incluye cada uno: una línea por función. */
const INCLUYE: { clave: string; nombre: string; para: string; linea: string; marca?: string; items: string[] }[] = [
  {
    clave: "basico",
    nombre: "Básico",
    para: "Para 1 barbero",
    linea: "Para partir",
    items: ["Reservas online 24/7", "Pago por adelantado con comprobante", "Tu link para Instagram y WhatsApp", "Se instala como app", "Tu propio panel de barbero"],
  },
  {
    clave: "pro",
    nombre: "Pro",
    para: "Para equipos",
    linea: "Todo lo de Básico, más",
    marca: "Recomendado",
    items: ["Panel para cada barbero, hasta 5", "Aviso al celular con cada reserva", "Promos para los días flojos", "Caja y comisiones", "Página propia de tu barbería"],
  },
  { clave: "vip", nombre: "VIP", para: "Para marcas", linea: "Todo lo de Pro, más", items: ["Barberos sin límite", "Página hecha a medida"] },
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
  // «Contacto» es el cierre de la página: se baja hasta el final, no solo hasta su título.
  const final = document.documentElement.scrollHeight - window.innerHeight;
  const destino = id === "contacto" ? Math.max(0, final) : Math.max(0, el.getBoundingClientRect().top + window.scrollY - 64);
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
  const [activa, setActiva] = useState(1);
  const [copiado, setCopiado] = useState(false);
  const riel = useRef<HTMLDivElement>(null);
  const precios = usePlanes();
  const listos = usePreciosListos();
  const pro = precios.find((p) => p.clave === "pro");
  const proFundador = pro ? Math.round(pro.precio_mensual * (1 - FUNDADOR.pct / 100)) : 0;

  const enlace = (texto: string) => (SOPORTE ? enlaceWhatsapp(SOPORTE, texto) : "");
  const hablar = enlace("Hola, quiero conocer Fade Studio para mi barbería");

  const logos = useQuery(qLogos).data ?? [];

  // Preguntas frecuentes: solo una abierta a la vez.
  const [pregunta, setPregunta] = useState<number | null>(null);

  /** Planes en celular: el carrusel parte centrado en Pro (sin animación) y la tarjeta activa es la más cercana al centro. */
  useLayoutEffect(() => {
    const el = riel.current;
    if (!el) return;
    const izq = (c: HTMLElement) => c.offsetLeft - (el.clientWidth - c.offsetWidth) / 2;
    if (getComputedStyle(el).overflowX === "auto") {
      const pro = el.children[1] as HTMLElement | undefined;
      if (pro) el.scrollLeft = izq(pro);
    }
    let raf = 0;
    const medir = () => {
      raf = 0;
      const centro = el.scrollLeft + el.clientWidth / 2;
      let mejor = 0;
      let dist = Infinity;
      [...el.children].forEach((c, k) => {
        const h = c as HTMLElement;
        const d = Math.abs(h.offsetLeft + h.offsetWidth / 2 - centro);
        if (d < dist) {
          dist = d;
          mejor = k;
        }
      });
      setActiva(mejor);
    };
    const alMover = () => {
      if (!raf) raf = requestAnimationFrame(medir);
    };
    medir();
    el.addEventListener("scroll", alMover, { passive: true });
    window.addEventListener("resize", alMover);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("scroll", alMover);
      window.removeEventListener("resize", alMover);
    };
  }, []);
  const irA = (k: number) => {
    const el = riel.current;
    const c = el?.children[k] as HTMLElement | undefined;
    if (!el || !c) return;
    const sinMovimiento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: c.offsetLeft - (el.clientWidth - c.offsetWidth) / 2, behavior: sinMovimiento ? "auto" : "smooth" });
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
        <section id="planes" className="fx" aria-labelledby="la-pl-t">
          <span id="funciones" className="fx-ancla" aria-hidden="true" />
          <div className="fx-in">
            <header className="fx-cab">
              <h2 id="la-pl-t" className="fx-h2">
                Elige tu plan
              </h2>
              <p className="fx-baja">
                Todos parten con {DIAS_PRUEBA} días gratis. Con el cupón {FUNDADOR.codigo} pagas {FUNDADOR.pct}% menos.
              </p>
            </header>
            <div className="fx-fila" ref={riel} role="region" aria-roledescription="carrusel" aria-label="Planes">
              {INCLUYE.map((c, k) => {
                const p = precios.find((x) => x.clave === c.clave);
                return (
                  <article key={c.clave} aria-label={`${c.nombre}, ${k + 1} de ${INCLUYE.length}`} className={`fx-col fx-${c.clave}${activa === k ? " fx-activa" : ""}`}>
                    {c.marca && <span className="fx-marca">{c.marca}</span>}
                    <div className="fx-tit">
                      <h3>{c.nombre}</h3>
                      <span className="fx-para">{c.para}</span>
                    </div>
                    <p className="fx-precio">
                      {listos && p ? (
                        <>
                          <b>{clp(p.precio_mensual)}</b>
                          <small>/mes</small>
                        </>
                      ) : (
                        <span className="la-cargando" aria-label="Cargando precio" />
                      )}
                    </p>
                    <Link className={`fx-btn${c.clave === "pro" ? "" : " fx-btn-borde"}`} to={`/contratar?plan=${c.clave}&ciclo=mensual`}>
                      Probar {c.nombre}
                    </Link>
                    <div className="fx-incluye">
                      <p className="fx-linea">{c.linea}</p>
                      <ul>
                        {c.items.map((t) => (
                          <li key={t}>
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                              <path d="M4.5 12.5l5 5 10-11" />
                            </svg>
                            {t}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </article>
                );
              })}
            </div>
            <div className="fx-puntos" role="group" aria-label="Elegir plan">
              {INCLUYE.map((c, k) => (
                <button key={c.clave} type="button" className="fx-punto" aria-label={`Ver ${c.nombre}`} aria-current={activa === k ? "true" : undefined} onClick={() => irA(k)} />
              ))}
            </div>
          </div>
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

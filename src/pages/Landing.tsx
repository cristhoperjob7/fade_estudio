import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { enlaceWhatsapp, formatearTelefono } from "../lib/whatsapp";
import { ahorroAnual, DIAS_PRUEBA, mesesGratis, usePlanes } from "../lib/planes";
import { clp } from "../lib/dinero";
import { IMG } from "../lib/imagenes";
import { FadeMark } from "../components/FadeLogo";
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
const PERMISO_593 = false;
const VER_593 = PERMISO_593 || import.meta.env.DEV;

/* ---------- Contenido ---------- */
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
  { p: "¿Cómo parto?", r: `Nos escribes por WhatsApp, creamos tu barbería y te entregamos tu link y tu clave. Puedes partir con ${DIAS_PRUEBA} días gratis en el plan Básico.` },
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
  const gratis = Math.max(0, ...precios.map(mesesGratis));
  const pro = precios.find((p) => p.clave === "pro");
  const proFundador = pro ? Math.round(pro.precio_mensual * (1 - FUNDADOR.pct / 100)) : 0;

  const enlace = (texto: string) => (SOPORTE ? enlaceWhatsapp(SOPORTE, texto) : "");
  const hablar = enlace("Hola, quiero conocer Fade Studio para mi barbería");
  const pruebaWsp = enlace(`Hola, quiero probar el plan Básico de Fade Studio ${DIAS_PRUEBA} días gratis en mi barbería`);
  const numero = SOPORTE ? formatearTelefono(SOPORTE) : "";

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

  /** Botón de prueba gratis: por WhatsApp si está configurado; si no, al formulario. */
  const BotonPrueba = ({ clase = "la-btn la-btn-azul" }: { clase?: string }) =>
    pruebaWsp ? (
      <a className={clase} href={pruebaWsp} target="_blank" rel="noreferrer">
        Prueba {DIAS_PRUEBA} días gratis
      </a>
    ) : (
      <Link className={clase} to="/contratar?plan=basico&ciclo=prueba">
        Prueba {DIAS_PRUEBA} días gratis
      </Link>
    );

  let num = 0;
  const seccion = (t: string) => `${String(++num).padStart(2, "0")} — ${t}`;

  return (
    <div className="la">
      <header className="la-top">
        <Link to="/fade-studio" className="la-marca" aria-label="Fade Studio">
          <FadeMark size={26} />
          <span>
            FADE <b>STUDIO</b>
          </span>
        </Link>
        <nav className="la-nav" aria-label="Secciones">
          <Ancla id="funciones">Funciones</Ancla>
          <Ancla id="planes">Planes</Ancla>
          <Ancla id="fundador">Fundador</Ancla>
          <Ancla id="preguntas">Preguntas</Ancla>
        </nav>
        <Link to="/login" className="la-ingresar">
          Ingresar
        </Link>
      </header>

      <main>
        {/* ---------- 1. Portada ---------- */}
        <section className="la-hero" aria-labelledby="la-h1">
          <img src={IMG.landing.portada} alt="Barbero cortando el pelo con máquina" />
          <div className="la-hero-in">
            <p className="la-kick la-det">Agenda y reservas para barberías en Chile</p>
            <h1 id="la-h1" className="la-h1">
              Tu barbería
              <br />
              recibe reservas <em>sola.</em>
            </h1>
            <p className="la-sub">Las 24 horas, los 7 días. Tú solo te dedicas a cortar.</p>
            <div className="la-ctas">
              <BotonPrueba />
              {hablar && (
                <a className="la-btn la-btn-borde" href={hablar} target="_blank" rel="noreferrer">
                  <Ic n="chat" s={20} /> {numero}
                </a>
              )}
            </div>
            <p className="la-nota">Sin permanencia · Cancelas cuando quieras</p>
          </div>
        </section>

        {/* ---------- 2. Funciones ---------- */}
        <section id="funciones" className="la-sec" aria-labelledby="la-fun-t">
          <div className="la-cab">
            <span className="la-num">{seccion("Lo que hace por ti")}</span>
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
            <span className="la-num">{seccion("Planes")}</span>
            <h2 id="la-pl-t" className="la-h2">
              Elige cómo partir <span className="la-det">{DIAS_PRUEBA} días gratis en el plan Básico.</span>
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
                    <Monto valor={anual ? p.precio_anual : p.precio_mensual} />
                    <small>{anual ? "/año" : "/mes"}</small>
                  </div>
                  <p className="la-ahorro" aria-live="polite">
                    {anual && ahorro > 0 ? <>Ahorras {clp(ahorro)} al año</> : " "}
                  </p>
                  <ul>
                    {d.incluye && <li>{d.incluye}</li>}
                    {d.hab.map((h) => (
                      <li key={h.t}>
                        {h.t}
                        {h.pronto && <em className="la-pronto">Próximamente</em>}
                      </li>
                    ))}
                  </ul>
                  {d.clave === "basico" ? (
                    <Link className="la-btn la-btn-azul" to="/contratar?plan=basico&ciclo=prueba">
                      Prueba {DIAS_PRUEBA} días gratis
                    </Link>
                  ) : (
                    <Link className={`la-btn ${d.clave === "pro" ? "la-btn-oro" : "la-btn-borde"}`} to={`/contratar?plan=${d.clave}&ciclo=${anual ? "anual" : "mensual"}`}>
                      Quiero {p.nombre}
                    </Link>
                  )}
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
          <div className="la-cupon">
            <div className="la-cupon-txt">
              <span className="la-det">Para las primeras {FUNDADOR.cupos} barberías</span>
              <h2 id="la-fd-t" className="la-codigo">
                {FUNDADOR.codigo}
              </h2>
              <p>Usa este código al contratar y paga un {FUNDADOR.pct}% menos.</p>
              <button type="button" className="la-copiar" onClick={() => void copiar()}>
                {copiado ? "¡Copiado!" : "Copiar código"}
              </button>
            </div>
            {pro && (
              <div className="la-ej">
                <small>Ejemplo con el plan Pro</small>
                <s>{clp(pro.precio_mensual)}/mes</s>
                <b>{clp(proFundador)}</b>
                <small>al mes con {FUNDADOR.codigo}</small>
              </div>
            )}
          </div>
        </section>

        {/* ---------- 5. Prueba social (solo con permiso del dueño) ---------- */}
        {VER_593 && (
          <>
            <div className="la-regla" />
            <section className="la-sec" aria-labelledby="la-so-t">
              <div className="la-social">
                <div className="la-social-txt">
                  <span className="la-num">{seccion("Ya está funcionando")}</span>
                  <p id="la-so-t" className="la-cita">
                    Ya lo usa Barber Studio 593 <span className="la-det">en Santiago</span>
                  </p>
                  {!PERMISO_593 && <span className="la-pendiente">Pendiente: permiso del dueño. Esta sección no se publica hasta activar PERMISO_593.</span>}
                </div>
                <div className="la-tira" aria-label="Cortes de Barber Studio 593">
                  {IMG.barber593.cortes.map((f) => (
                    <img key={f.src} src={f.src} alt={f.pie} loading="lazy" />
                  ))}
                </div>
              </div>
            </section>
          </>
        )}

        <div className="la-regla" />

        {/* ---------- 6. Preguntas y cierre ---------- */}
        <section id="preguntas" className="la-sec" aria-labelledby="la-fq-t">
          <div className="la-faq">
            <div>
              <div className="la-cab">
                <span className="la-num">{seccion("Preguntas")}</span>
                <h2 id="la-fq-t" className="la-h2">
                  Lo que todos preguntan
                </h2>
              </div>
              <div className="la-preg">
                {PREGUNTAS.map((q) => (
                  <details key={q.p}>
                    <summary>{q.p}</summary>
                    <p>{q.r}</p>
                  </details>
                ))}
              </div>
            </div>
            <div className="la-cierre">
              <img src={IMG.landing.cierre} alt="" loading="lazy" />
              <p className="la-det">¿Lo conversamos?</p>
              <h3>Escríbenos y te dejamos andando hoy</h3>
              {hablar ? (
                <a className="la-btn la-btn-wsp" href={hablar} target="_blank" rel="noreferrer">
                  <Ic n="chat" s={20} /> WhatsApp {numero}
                </a>
              ) : (
                <BotonPrueba />
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="la-pie">
        <span className="la-marca">
          <FadeMark size={20} />
          <span>
            FADE <b>STUDIO</b>
          </span>
        </span>
        <Link to="/privacidad">Privacidad</Link>
        <Link to="/login">Ingresar</Link>
      </footer>
    </div>
  );
}

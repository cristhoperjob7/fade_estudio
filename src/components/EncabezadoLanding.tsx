import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent as EventoPuntero } from "react";
import { Link, useLocation } from "react-router-dom";
import { DIAS_PRUEBA } from "../lib/planes";
import "../styles/landing-cab.css";

/** Secciones del menú, en el orden en que aparecen en la página. */
const LINKS = [
  ["planes", "Planes"],
  ["preguntas", "Preguntas"],
  ["contacto", "Contacto"],
] as const;

/** Secciones que no están en el menú y a qué link pertenecen mientras se leen ("" = ninguno). */
const PERTENECE: Record<string, string> = { fundador: "planes", clientes: "" };
const VIGILADAS = ["planes", "fundador", "clientes", "preguntas"]; // «Funciones» y «Planes» llevan ahora a la misma sección

/** Las cuatro barras del logo, en un solo color con la opacidad bajando. */
function Marca({ alto = 26 }: { alto?: number }) {
  const barras: [number, number, number][] = [
    [6, 14, 92],
    [30, 24, 72],
    [54, 36, 48],
    [78, 46, 28],
  ];
  const opacidad = [1, 0.7, 0.45, 0.25];
  return (
    <svg viewBox="0 0 100 120" height={alto} width={(alto * 100) / 120} aria-hidden="true" className="lc-marca">
      {barras.map(([x, y, h], i) => (
        <rect key={x} x={x} y={y} width="16" height={h} rx="3" fill="currentColor" opacity={opacidad[i]} />
      ))}
    </svg>
  );
}

function Logo({ alClick }: { alClick: (e: React.MouseEvent) => void }) {
  return (
    <Link to="/" className="lc-logo" aria-label="Fade Studio, ir al inicio" onClick={alClick}>
      <Marca />
      <span>
        FADE <b>STUDIO</b>
      </span>
    </Link>
  );
}

const quieto = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Franja del cupón, barra superior y hoja de menú del celular de la portada. */
export default function EncabezadoLanding({
  onIr,
  hablar,
  copiado,
  onCopiar,
  cupon,
}: {
  onIr: (id: string) => void;
  hablar: string;
  copiado: boolean;
  onCopiar: () => void;
  cupon: { codigo: string; pct: number; cupos: number };
}) {
  const [solido, setSolido] = useState(false); // se bajó algo: el fondo sólido evita que el texto de la portada pase bajo los links
  const [bajo, setBajo] = useState(false); // se bajó más de 80 px: sin franja y barra más baja
  const [seccion, setSeccion] = useState(""); // link de la sección que se está leyendo
  const [encima, setEncima] = useState<string | null>(null); // link bajo el mouse o con foco
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();
  const abrir = useRef<HTMLButtonElement>(null);
  const hoja = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const pastilla = useRef<HTMLSpanElement>(null);
  const arrastre = useRef<{ y0: number; t0: number; dy: number; activo: boolean } | null>(null);
  const sinClick = useRef(false);

  // Estado de la barra (scroll).
  useEffect(() => {
    let raf = 0;
    const medir = () => {
      raf = 0;
      setSolido(window.scrollY > 8);
      setBajo(window.scrollY > 80);
    };
    const pedir = () => {
      if (!raf) raf = requestAnimationFrame(medir);
    };
    medir();
    window.addEventListener("scroll", pedir, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", pedir);
    };
  }, []);

  // Sección que se está viendo: IntersectionObserver sobre una franja bajo la barra. «Contacto» es el final de la página.
  useEffect(() => {
    const visibles = new Set<string>();
    let abajo = false;
    const decidir = () => {
      let act = "";
      for (const id of VIGILADAS) if (visibles.has(id)) act = id;
      if (abajo) act = "contacto";
      setSeccion(act in PERTENECE ? PERTENECE[act]! : act);
    };
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          if (e.isIntersecting) visibles.add(e.target.id);
          else visibles.delete(e.target.id);
        }
        decidir();
      },
      { rootMargin: "-120px 0px -60% 0px" },
    );
    VIGILADAS.forEach((id) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    const alScroll = () => {
      const ab = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24;
      if (ab !== abajo) {
        abajo = ab;
        decidir();
      }
    };
    alScroll();
    window.addEventListener("scroll", alScroll, { passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", alScroll);
    };
  }, []);

  // Pastilla: un solo elemento que se mueve con transform hasta el link marcado (mouse encima o sección visible).
  const marcado = encima ?? seccion;
  const colocar = useCallback(() => {
    const p = pastilla.current;
    const n = nav.current;
    if (!p || !n) return;
    const a = marcado ? n.querySelector<HTMLElement>(`[data-id="${marcado}"]`) : null;
    if (!a) {
      p.style.opacity = "0";
      return;
    }
    p.style.setProperty("--x", `${a.offsetLeft}px`);
    p.style.setProperty("--w", String(a.offsetWidth / 100));
    p.style.opacity = "1";
  }, [marcado]);
  useLayoutEffect(colocar, [colocar]);
  useEffect(() => {
    window.addEventListener("resize", colocar);
    return () => window.removeEventListener("resize", colocar);
  }, [colocar]);

  // Hoja abierta: la página no se mueve, Escape la cierra, Tab queda dentro y el foco vuelve al botón.
  useEffect(() => {
    if (!menu) return;
    const raiz = document.documentElement;
    const antes = raiz.style.overflow;
    raiz.style.overflow = "hidden";
    hoja.current?.focus({ preventScroll: true });
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setMenu(false);
      if (e.key !== "Tab" || !hoja.current) return;
      const f = [...hoja.current.querySelectorAll<HTMLElement>("a[href], button")];
      if (!f.length) return;
      const primero = f[0]!;
      const ultimo = f[f.length - 1]!;
      const act = document.activeElement;
      if (e.shiftKey && (act === primero || act === hoja.current)) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && act === ultimo) {
        e.preventDefault();
        primero.focus();
      } else if (!hoja.current.contains(act)) {
        e.preventDefault();
        primero.focus();
      }
    };
    const ancho = window.matchMedia("(min-width: 768px)");
    const alAncho = () => ancho.matches && setMenu(false);
    window.addEventListener("keydown", tecla);
    ancho.addEventListener("change", alAncho);
    const boton = abrir.current;
    return () => {
      raiz.style.overflow = antes;
      window.removeEventListener("keydown", tecla);
      ancho.removeEventListener("change", alAncho);
      boton?.focus({ preventScroll: true });
    };
  }, [menu]);

  // El logo lleva a «/» sin recargar; si ya se está en la portada, solo sube.
  const alInicio = (e: React.MouseEvent) => {
    setMenu(false);
    if (pathname === "/" || pathname === "/fade-studio") {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: quieto() ? "instant" : "smooth" });
    }
  };
  const irDesdeMenu = (id: string) => {
    setMenu(false);
    window.setTimeout(() => onIr(id), 120);
  };

  // Arrastrar la hoja hacia abajo: sigue el dedo; más de 80 px (o un gesto rápido) la cierra.
  const alBajar = (e: EventoPuntero<HTMLDivElement>) => {
    arrastre.current = { y0: e.clientY, t0: e.timeStamp, dy: 0, activo: false };
  };
  const alMover = (e: EventoPuntero<HTMLDivElement>) => {
    const a = arrastre.current;
    const el = hoja.current;
    if (!a || !el) return;
    const dy = e.clientY - a.y0;
    if (!a.activo) {
      if (Math.abs(dy) < 6) return;
      a.activo = true;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* sin puntero activo (pruebas): se sigue igual */
      }
      el.style.transition = "none";
    }
    a.dy = Math.max(0, dy);
    el.style.transform = `translateY(${a.dy}px)`;
  };
  const alSoltar = (e: EventoPuntero<HTMLDivElement>) => {
    const a = arrastre.current;
    const el = hoja.current;
    arrastre.current = null;
    if (!a || !el || !a.activo) return;
    sinClick.current = true;
    window.setTimeout(() => (sinClick.current = false), 0);
    const rapido = a.dy / Math.max(1, e.timeStamp - a.t0) > 0.6 && a.dy > 20;
    el.style.transition = "";
    el.style.transform = "";
    if (a.dy > 80 || rapido) setMenu(false);
  };

  const prueba = `Prueba ${DIAS_PRUEBA} días gratis`;

  return (
    <>
      <div className={`lc${solido ? " lc-solido" : ""}${bajo ? " lc-bajo" : ""}`}>
        <div className="lc-franja">
          <p>
            <span className="lc-solo-pc">
              Primeras {cupon.cupos} barberías: <b>{cupon.codigo}</b> te da {cupon.pct}% menos en el plan mensual
            </span>
            <span className="lc-solo-cel">
              {cupon.pct}% menos con <b>{cupon.codigo}</b> · primeras {cupon.cupos}
            </span>
          </p>
          <button type="button" className="lc-copiar lc-solo-pc" onClick={onCopiar}>
            {copiado ? "¡Copiado!" : "Copiar código"}
          </button>
        </div>
        <header className="lc-cab">
          <div className="lc-fila">
            <Logo alClick={alInicio} />
            <nav
              ref={nav}
              className="lc-nav"
              aria-label="Secciones"
              onMouseLeave={() => setEncima(null)}
              onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setEncima(null)}
            >
              <span ref={pastilla} className="lc-pastilla" aria-hidden="true" />
              {LINKS.map(([id, t]) => (
                <a
                  key={id}
                  href={`#${id}`}
                  data-id={id}
                  className={marcado === id ? "lc-on" : undefined}
                  aria-current={seccion === id ? "location" : undefined}
                  onMouseEnter={() => setEncima(id)}
                  onFocus={() => setEncima(id)}
                  onClick={(e) => {
                    e.preventDefault();
                    onIr(id);
                  }}
                >
                  {t}
                </a>
              ))}
            </nav>
            <div className="lc-der">
              <Link to="/login" className="lc-ingresar">
                Ingresar
              </Link>
              <Link to="/contratar?plan=pro" className="lc-btn lc-btn-cab">
                <span className="lc-solo-pc">{prueba}</span>
                <span className="lc-solo-cel">Probar gratis</span>
              </Link>
              <button
                ref={abrir}
                type="button"
                className={`lc-ham${menu ? " lc-ham-x" : ""}`}
                onClick={() => setMenu((m) => !m)}
                aria-label={menu ? "Cerrar menú" : "Abrir menú"}
                aria-expanded={menu}
                aria-controls="lc-menu"
              >
                <i />
                <i />
                <i />
              </button>
            </div>
          </div>
        </header>
      </div>

      <div className={`lc-velo${menu ? " lc-velo-on" : ""}`} onClick={() => setMenu(false)} aria-hidden="true" />
      <div
        id="lc-menu"
        ref={hoja}
        tabIndex={-1}
        className={`lc-menu${menu ? " lc-menu-on" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Menú"
        aria-hidden={!menu}
        onPointerDown={alBajar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
        onClickCapture={(e) => {
          if (sinClick.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        <span className="lc-manija" aria-hidden="true" />
        <nav className="lc-menu-nav" aria-label="Secciones">
          {LINKS.map(([id, t], k) => (
            <a
              key={id}
              href={`#${id}`}
              style={{ "--k": k } as React.CSSProperties}
              onClick={(e) => {
                e.preventDefault();
                irDesdeMenu(id);
              }}
            >
              {t}
            </a>
          ))}
        </nav>
        <div className="lc-menu-pie">
          <Link to="/contratar?plan=pro" className="lc-btn lc-btn-ancho" onClick={() => setMenu(false)}>
            {prueba}
          </Link>
          <Link to="/login" className="lc-btn lc-btn-ancho lc-btn-borde" onClick={() => setMenu(false)}>
            Ingresar a mi barbería
          </Link>
          {hablar && (
            <a href={hablar} target="_blank" rel="noreferrer" className="lc-wsp">
              Escríbenos por WhatsApp
            </a>
          )}
        </div>
      </div>
    </>
  );
}

import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { DIAS_PRUEBA } from "../lib/planes";
import "../styles/landing-cab.css";

/** Secciones del menú, en el orden en que aparecen en la página. */
const LINKS = [
  ["funciones", "Funciones"],
  ["planes", "Planes"],
  ["preguntas", "Preguntas"],
  ["contacto", "Contacto"],
] as const;

/** Secciones que no están en el menú y a qué link pertenecen mientras se leen ("" = ninguno). */
const PERTENECE: Record<string, string> = { fundador: "planes", clientes: "" };
const VIGILADAS = ["funciones", "planes", "fundador", "clientes", "preguntas"];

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

/** Franja del cupón, barra superior y menú del celular de la portada. */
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
  const [activa, setActiva] = useState("");
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();
  const cerrar = useRef<HTMLButtonElement>(null);
  const abrir = useRef<HTMLButtonElement>(null);

  // Estado de la barra y sección que se está viendo.
  useEffect(() => {
    let raf = 0;
    const medir = () => {
      raf = 0;
      const y = window.scrollY;
      setSolido(y > 8);
      setBajo(y > 80);
      let act = "";
      if (window.innerHeight + y >= document.documentElement.scrollHeight - 4) act = "contacto";
      else
        for (const id of VIGILADAS) {
          const el = document.getElementById(id);
          if (el && el.getBoundingClientRect().top <= 120) act = id;
        }
      setActiva(act in PERTENECE ? PERTENECE[act]! : act);
    };
    const pedir = () => {
      if (!raf) raf = requestAnimationFrame(medir);
    };
    medir();
    window.addEventListener("scroll", pedir, { passive: true });
    window.addEventListener("resize", pedir);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", pedir);
      window.removeEventListener("resize", pedir);
    };
  }, []);

  // Menú abierto: la página no se mueve, Escape lo cierra y el foco vuelve al botón.
  useEffect(() => {
    if (!menu) return;
    const raiz = document.documentElement;
    const antes = raiz.style.overflow;
    raiz.style.overflow = "hidden";
    cerrar.current?.focus();
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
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

  // El logo lleva al inicio sin recargar; si ya se está en la portada, solo sube.
  const alInicio = (e: React.MouseEvent) => {
    setMenu(false);
    if (pathname === "/" || pathname === "/fade-studio") {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
  };
  const irDesdeMenu = (id: string) => {
    setMenu(false);
    window.setTimeout(() => onIr(id), 170);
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
            <nav className="lc-nav" aria-label="Secciones">
              {LINKS.map(([id, t]) => (
                <a
                  key={id}
                  href={`#${id}`}
                  className={activa === id ? "lc-on" : undefined}
                  aria-current={activa === id ? "location" : undefined}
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
              <button ref={abrir} type="button" className="lc-ham" onClick={() => setMenu(true)} aria-label="Abrir menú" aria-expanded={menu} aria-controls="lc-menu">
                <i />
                <i />
                <i />
              </button>
            </div>
          </div>
        </header>
      </div>

      <div id="lc-menu" className={`lc-menu${menu ? " lc-menu-on" : ""}`} role="dialog" aria-modal="true" aria-label="Menú" aria-hidden={!menu}>
        <div className="lc-menu-top">
          <Logo alClick={alInicio} />
          <button ref={cerrar} type="button" className="lc-ham" onClick={() => setMenu(false)} aria-label="Cerrar menú">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </button>
        </div>
        <nav className="lc-menu-nav" aria-label="Secciones">
          {LINKS.map(([id, t]) => (
            <a
              key={id}
              href={`#${id}`}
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
          <Link to="/contratar?plan=pro" className="lc-btn lc-btn-ancho">
            {prueba}
          </Link>
          <Link to="/login" className="lc-btn lc-btn-ancho lc-btn-borde">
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

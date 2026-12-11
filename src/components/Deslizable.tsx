import { useEffect, useRef, useState } from "react";
import type { ReactNode, PointerEvent as EventoPuntero } from "react";
import Icon from "./Icon";
import type { NombreIcono } from "./Icon";

const UMBRAL = 0.4; // fracción del ancho a partir de la cual, al soltar, se ejecuta la acción
const RAPIDO = 0.55; // px por ms: un tirón rápido también la ejecuta

/**
 * Fila que se desliza hacia la IZQUIERDA: el fondo de color y el ícono van apareciendo detrás (solo ícono, sin texto);
 * al pasar el umbral el ícono «se arma» y al soltar la acción se ejecuta sola.
 * - quitar (por defecto): la fila sale por la izquierda y el hueco se cierra suavemente.
 * - quitar = false: la acción se ejecuta y la fila vuelve a su lugar (por ejemplo activar o desactivar).
 * El scroll vertical sigue funcionando; solo el gesto horizontal mueve la fila.
 */
export default function Deslizable({
  children,
  tono = "peligro",
  icono = "trash",
  activo = true,
  quitar = true,
  onAccion,
}: {
  children: ReactNode;
  tono?: "peligro" | "ok";
  icono?: NombreIcono;
  activo?: boolean;
  quitar?: boolean;
  onAccion: () => void;
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const fila = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const [arrastrando, setArrastrando] = useState(false);
  const [fase, setFase] = useState<"quieta" | "sale" | "cierra" | "fuera">("quieta");
  const [alto, setAlto] = useState<number | null>(null);
  const gesto = useRef<{ id: number; sx: number; sy: number; t0: number; modo: "" | "h" | "v"; pasado: boolean } | null>(null);
  const movio = useRef(false);
  const accion = useRef(onAccion);
  accion.current = onAccion;
  const temporizadores = useRef<number[]>([]);
  useEffect(() => () => temporizadores.current.forEach((t) => window.clearTimeout(t)), []);
  const luego = (fn: () => void, ms: number) => temporizadores.current.push(window.setTimeout(fn, ms));

  const ancho = () => raiz.current?.offsetWidth ?? 320;
  const listo = x >= ancho() * UMBRAL;

  const alBajar = (e: EventoPuntero<HTMLDivElement>) => {
    if (!activo || fase !== "quieta" || (e.pointerType === "mouse" && e.button !== 0)) return;
    gesto.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, t0: performance.now(), modo: "", pasado: false };
    movio.current = false;
  };

  const alMover = (e: EventoPuntero<HTMLDivElement>) => {
    const g = gesto.current;
    if (!g || g.id !== e.pointerId || g.modo === "v") return;
    const dx = e.clientX - g.sx;
    const dy = e.clientY - g.sy;
    if (g.modo === "") {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        g.modo = "v";
        return;
      }
      if (Math.abs(dx) < 8) return;
      if (dx > 0) {
        g.modo = "v"; // hacia la derecha no hace nada
        return;
      }
      g.modo = "h";
      movio.current = true;
      setArrastrando(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* sin captura el gesto igual funciona dentro de la fila */
      }
    }
    const n = Math.max(0, -dx); // cuánto se ha corrido hacia la izquierda
    // Una pequeña vibración al cruzar el umbral (donde el celular lo permite).
    const pasa = n >= ancho() * UMBRAL;
    if (pasa !== g.pasado) {
      g.pasado = pasa;
      if (pasa) navigator.vibrate?.(8);
    }
    setX(n);
  };

  const ejecutar = () => {
    if (!quitar) {
      accion.current();
      setX(0);
      return;
    }
    // 1) la fila sale por la izquierda  2) el hueco se cierra  3) se ejecuta la acción
    setAlto(raiz.current?.offsetHeight ?? 0);
    setFase("sale");
    setX(ancho() + 24);
    luego(() => {
      setFase("cierra");
      setAlto(0);
    }, 230);
    luego(() => {
      setFase("fuera");
      accion.current();
    }, 520);
  };

  const alSoltar = (e: EventoPuntero<HTMLDivElement>) => {
    const g = gesto.current;
    gesto.current = null;
    if (!g || g.modo !== "h") return;
    setArrastrando(false);
    const v = (g.sx - e.clientX) / Math.max(1, performance.now() - g.t0);
    if (x >= ancho() * UMBRAL || (v > RAPIDO && x > 40)) ejecutar();
    else setX(0);
    window.setTimeout(() => (movio.current = false), 0);
  };

  // Tras deslizar no debe contar como toque.
  const alTocar = (e: React.MouseEvent) => {
    if (movio.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const progreso = Math.min(1, x / (ancho() * UMBRAL));
  return (
    <div
      className={`dz ${fase}`}
      ref={raiz}
      style={alto !== null ? { height: alto } : undefined}
    >
      <div className={`dz-fondo ${tono}${listo ? " listo" : ""}`} aria-hidden="true" style={{ opacity: x > 0 ? 1 : 0 }}>
        <span className="dz-icono" style={{ transform: `scale(${listo ? 1.15 : 0.6 + progreso * 0.4})`, opacity: 0.35 + progreso * 0.65 }}>
          <Icon nombre={icono} size={24} />
        </span>
      </div>
      <div
        ref={fila}
        className={`dz-fila${arrastrando ? " mueve" : ""}`}
        style={{ transform: `translateX(${-x}px)` }}
        onPointerDown={alBajar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
        onClickCapture={alTocar}
      >
        {children}
      </div>
    </div>
  );
}

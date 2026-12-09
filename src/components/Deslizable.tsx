import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode, PointerEvent as EventoPuntero } from "react";
import { vibrar } from "../lib/haptica";

const ANCHO = 96; // lo que se descubre al deslizar
const CERRAR = "fs-cerrar-deslizables";

/**
 * Fila que se desliza hacia la izquierda y deja ver un botón de acción (como en Mensajes del iPhone).
 * El scroll vertical sigue funcionando; solo el gesto horizontal mueve la fila.
 */
export default function Deslizable({
  children,
  texto,
  tono = "peligro",
  activo = true,
  onAccion,
}: {
  children: ReactNode;
  texto: string;
  tono?: "peligro" | "ok";
  activo?: boolean;
  onAccion: () => void;
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const [arrastrando, setArrastrando] = useState(false);
  const gesto = useRef<{ id: number; sx: number; sy: number; base: number; modo: "" | "h" | "v" } | null>(null);
  const movio = useRef(false);
  const abierto = x <= -ANCHO / 2;
  const abiertoRef = useRef(false);
  abiertoRef.current = x < 0 && !arrastrando && x <= -ANCHO + 1;

  const cerrar = useCallback(() => setX(0), []);

  // Solo una fila abierta a la vez, y se cierra al tocar fuera.
  useEffect(() => {
    const otra = (e: Event) => {
      if ((e as CustomEvent).detail !== raiz.current) cerrar();
    };
    const fuera = (e: PointerEvent) => {
      if (abiertoRef.current && !raiz.current?.contains(e.target as Node)) cerrar();
    };
    window.addEventListener(CERRAR, otra);
    document.addEventListener("pointerdown", fuera);
    return () => {
      window.removeEventListener(CERRAR, otra);
      document.removeEventListener("pointerdown", fuera);
    };
  }, [cerrar]);

  const alBajar = (e: EventoPuntero<HTMLDivElement>) => {
    if (!activo || (e.pointerType === "mouse" && e.button !== 0)) return;
    gesto.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, base: x, modo: "" };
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
      g.modo = "h";
      movio.current = true;
      setArrastrando(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* sin captura el gesto igual funciona dentro de la fila */
      }
    }
    // Más allá del tope cuesta más seguir (resistencia).
    let n = g.base + dx;
    if (n > 0) n = 0;
    if (n < -ANCHO) n = -ANCHO - (-n - ANCHO) * 0.25;
    setX(n);
  };

  const alSoltar = () => {
    const g = gesto.current;
    gesto.current = null;
    if (!g || g.modo !== "h") return;
    setArrastrando(false);
    const abrir = x < -ANCHO / 2;
    setX(abrir ? -ANCHO : 0);
    if (abrir) {
      vibrar("suave");
      window.dispatchEvent(new CustomEvent(CERRAR, { detail: raiz.current }));
    }
    window.setTimeout(() => (movio.current = false), 0);
  };

  // Tras deslizar no debe contar como toque; con la fila abierta, tocarla solo la cierra.
  const alTocar = (e: React.MouseEvent) => {
    if (movio.current || x < 0) {
      e.preventDefault();
      e.stopPropagation();
      if (!movio.current) cerrar();
    }
  };

  return (
    <div className="dz" ref={raiz}>
      <button
        type="button"
        className={`dz-accion ${tono}`}
        tabIndex={abierto ? 0 : -1}
        aria-hidden={!abierto}
        style={{ width: ANCHO, visibility: x === 0 ? "hidden" : "visible" }}
        onClick={() => {
          cerrar();
          onAccion();
        }}
      >
        {texto}
      </button>
      <div
        className={`dz-fila${arrastrando ? " mueve" : ""}`}
        style={{ transform: `translateX(${x}px)` }}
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

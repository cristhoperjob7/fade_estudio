import { useEffect, useRef, useState } from "react";
import type { ReactNode, PointerEvent as EventoPuntero } from "react";
import Icon from "./Icon";
import "../styles/fila-deslizable.css";

const ABIERTA = 96; // px que deja ver el botón
const MITAD = 0.5; // más de la mitad del ancho: se elimina al soltar
const RAPIDO = 0.6; // px por ms

/**
 * Fila común de todas las listas que se borran.
 * - Deslizar un poco a la izquierda deja ver el botón (fondo --del).
 * - Deslizar más de la mitad y soltar: la fila se cierra y se llama a `onEliminar` (el aviso con «Deshacer» lo pone quien la usa).
 * - `delicado`: no se borra al soltar; se llama a `onDelicado` (para abrir una confirmación) y la fila vuelve a su lugar.
 * - En computador aparece un basurero al pasar el mouse.
 */
export default function FilaDeslizable({
  children,
  etiqueta = "Eliminar",
  icono = "trash",
  delicado = false,
  activo = true,
  onEliminar,
  onDelicado,
}: {
  children: ReactNode;
  etiqueta?: string;
  icono?: "trash" | "close";
  delicado?: boolean;
  activo?: boolean;
  onEliminar?: () => void;
  onDelicado?: () => void;
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const [arrastra, setArrastra] = useState(false);
  const [cierra, setCierra] = useState<number | null>(null); // alto durante el cierre
  const [fuera, setFuera] = useState(false);
  const g = useRef<{ id: number; sx: number; sy: number; t0: number; base: number; modo: "" | "h" | "v" } | null>(null);
  const movio = useRef(false);
  const tm = useRef<number[]>([]);
  useEffect(() => () => tm.current.forEach((t) => window.clearTimeout(t)), []);
  const ancho = () => raiz.current?.offsetWidth ?? 320;

  const accionar = () => {
    if (delicado) {
      setX(0);
      onDelicado?.();
      return;
    }
    setCierra(raiz.current?.offsetHeight ?? 0);
    setX(ancho() + 24);
    tm.current.push(
      window.setTimeout(() => setCierra(0), 200),
      window.setTimeout(() => {
        setFuera(true);
        onEliminar?.();
      }, 480),
    );
  };

  const bajar = (e: EventoPuntero<HTMLDivElement>) => {
    if (!activo || cierra !== null || (e.pointerType === "mouse" && e.button !== 0)) return;
    if ((e.target as HTMLElement).closest("input,select,textarea")) return;
    g.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, t0: performance.now(), base: x, modo: "" };
    movio.current = false;
  };
  const mover = (e: EventoPuntero<HTMLDivElement>) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId || s.modo === "v") return;
    const dx = e.clientX - s.sx;
    const dy = e.clientY - s.sy;
    if (s.modo === "") {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) return void (s.modo = "v");
      if (Math.abs(dx) < 8) return;
      s.modo = "h";
      movio.current = true;
      setArrastra(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* sin captura el gesto sigue dentro de la fila */
      }
    }
    const lim = ancho() * 0.7;
    setX(Math.min(lim, Math.max(0, s.base - dx)));
  };
  const soltar = (e: EventoPuntero<HTMLDivElement>) => {
    const s = g.current;
    g.current = null;
    if (!s || s.modo !== "h") return;
    setArrastra(false);
    const v = (s.sx - e.clientX) / Math.max(1, performance.now() - s.t0);
    if (x > ancho() * MITAD || (v > RAPIDO && x > ABIERTA)) accionar();
    else setX(x > 48 ? ABIERTA : 0);
    window.setTimeout(() => (movio.current = false), 0);
  };
  // Tras deslizar no cuenta como toque; con la fila abierta, un toque la cierra.
  const alTocar = (e: React.MouseEvent) => {
    if (movio.current || x > 0) {
      e.preventDefault();
      e.stopPropagation();
      if (!movio.current) setX(0);
    }
  };

  if (fuera) return null;
  const todo = x > ancho() * MITAD;
  return (
    <div className={`fd${cierra !== null ? " cierra" : ""}${todo ? " todo" : ""}`} ref={raiz} style={cierra !== null ? { height: cierra } : undefined}>
      <div className="fd-fondo" aria-hidden={x === 0}>
        <button type="button" className="fd-btn" tabIndex={x > 0 ? 0 : -1} onClick={accionar}>
          <Icon nombre={icono} size={20} />
          {etiqueta}
        </button>
      </div>
      <div
        className={`fd-fila${arrastra ? " mueve" : ""}`}
        style={{ transform: `translateX(${-x}px)` }}
        onPointerDown={bajar}
        onPointerMove={mover}
        onPointerUp={soltar}
        onPointerCancel={soltar}
        onClickCapture={alTocar}
      >
        {children}
        {activo && (
          <button type="button" className="fd-basurero" aria-label={etiqueta} onClick={accionar}>
            <Icon nombre={icono} size={18} />
          </button>
        )}
      </div>
    </div>
  );
}

import { useEffect, useRef } from "react";
import type { ReactNode, PointerEvent as EventoPuntero } from "react";
import Icon from "./Icon";

/**
 * Panel que sube desde abajo (celular; se cierra arrastrándolo hacia abajo) o aparece al centro (PC).
 * Con `lado`, en tablet y computador entra desde la derecha (detalle de una reserva).
 */
export default function Hoja({ titulo, onCerrar, children, ancha = false, lado = false }: { titulo: string; onCerrar: () => void; children: ReactNode; ancha?: boolean; lado?: boolean }) {
  const hoja = useRef<HTMLDivElement>(null);
  const arrastre = useRef<{ y0: number; dy: number } | null>(null);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onCerrar]);

  // Arrastrar la cabecera hacia abajo (solo en celular, donde la hoja sube desde abajo).
  const bajar = (e: EventoPuntero<HTMLDivElement>) => {
    if (window.innerWidth >= 640 || (e.target as HTMLElement).closest("button")) return;
    arrastre.current = { y0: e.clientY, dy: 0 };
    if (hoja.current) hoja.current.style.animation = "none";
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* sin captura sigue funcionando dentro de la cabecera */
    }
  };
  const mover = (e: EventoPuntero<HTMLDivElement>) => {
    const a = arrastre.current;
    if (!a || !hoja.current) return;
    a.dy = Math.max(0, e.clientY - a.y0);
    hoja.current.style.transform = `translateY(${a.dy}px)`;
  };
  const soltar = () => {
    const a = arrastre.current;
    arrastre.current = null;
    if (!a || !hoja.current) return;
    if (a.dy > 110) return onCerrar();
    hoja.current.style.transition = "transform 300ms cubic-bezier(.32,.72,0,1)";
    hoja.current.style.transform = "";
  };

  return (
    <div
      className={`hoja-fondo${lado ? " lado" : ""}`}
      onMouseDown={(e) => {
        // Solo cierra si el clic EMPIEZA y TERMINA en el fondo (así no se cierra al seleccionar texto)
        (e.currentTarget as HTMLElement).dataset.ini = e.target === e.currentTarget ? "1" : "";
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && e.currentTarget.dataset.ini === "1") onCerrar();
      }}
    >
      <div ref={hoja} className={`hoja${ancha ? " ancha" : ""}`} role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="hoja-asa" aria-hidden="true" onPointerDown={bajar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar} />
        <div className="hoja-cab" onPointerDown={bajar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar}>
          <h2>{titulo}</h2>
          <button className="icono-btn" aria-label="Cerrar" onClick={onCerrar}>
            <Icon nombre="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

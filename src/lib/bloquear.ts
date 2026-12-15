import { useEffect } from "react";

/**
 * Mientras una pantalla completa está abierta, la página de atrás no se mueve (en iPhone, al abrir el teclado,
 * el dedo arrastraba el fondo en vez del formulario). Al cerrar vuelve a la misma posición.
 */
export function useBloquearFondo() {
  useEffect(() => {
    const y = window.scrollY;
    const b = document.body;
    const antes = { position: b.style.position, top: b.style.top, width: b.style.width, overflow: b.style.overflow };
    b.style.position = "fixed";
    b.style.top = `-${y}px`;
    b.style.width = "100%";
    b.style.overflow = "hidden";
    return () => {
      b.style.position = antes.position;
      b.style.top = antes.top;
      b.style.width = antes.width;
      b.style.overflow = antes.overflow;
      window.scrollTo(0, y);
    };
  }, []);
}

/** Al tocar un campo, lo sube al centro del área visible (cuando el teclado ya terminó de abrirse). */
export function centrarCampo(e: { target: EventTarget }) {
  const el = e.target as HTMLElement;
  if (!/^(INPUT|TEXTAREA)$/.test(el.tagName)) return;
  window.setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 320);
}

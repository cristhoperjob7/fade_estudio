import { useEffect, useLayoutEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/** Dónde quedó cada pantalla (se olvida al recargar). */
const posiciones = new Map<string, number>();

/** Baja hasta `y` aunque la pantalla todavía esté cargando. Se rinde si la persona toca o mueve la rueda. */
function volverA(y: number): () => void {
  const hasta = performance.now() + 2500;
  let listo = 0;
  let cuadro = 0;
  const parar = () => {
    cancelAnimationFrame(cuadro);
    for (const e of ["wheel", "touchstart", "mousedown", "keydown"]) window.removeEventListener(e, parar);
  };
  const paso = () => {
    // Con la pestaña en segundo plano los cuadros llegan tarde: pasado el plazo ya no se mueve nada.
    if (performance.now() > hasta) return parar();
    window.scrollTo({ top: y, behavior: "instant" });
    // Se insiste unos cuadros después de llegar: las imágenes y los datos todavía pueden mover la página.
    listo = Math.abs(window.scrollY - y) < 2 ? listo + 1 : 0;
    if (listo < 20) cuadro = requestAnimationFrame(paso);
    else parar();
  };
  for (const e of ["wheel", "touchstart", "mousedown", "keydown"]) window.addEventListener(e, parar, { passive: true });
  paso();
  return parar;
}

/**
 * Al volver (botón atrás del navegador o un enlace «Volver») te deja donde estabas.
 * Al entrar a una página pública nueva, parte desde arriba.
 */
export function useMemoriaDeScroll() {
  const { pathname, search, state } = useLocation();
  const tipo = useNavigationType();

  useEffect(() => {
    window.history.scrollRestoration = "manual";
  }, []);

  useLayoutEffect(() => {
    // «/fade-studio» y «/» son la misma portada.
    const clave = (pathname === "/fade-studio" ? "/" : pathname) + search;
    const guardada = posiciones.get(clave);
    const anotar = () => {
      // Con una ventana abierta la página queda fija y marca 0: eso no se anota.
      if (document.body.style.position !== "fixed") posiciones.set(clave, window.scrollY);
    };
    window.addEventListener("scroll", anotar, { passive: true });
    // También justo antes de salir, por si el último aviso de scroll no alcanzó a llegar.
    window.addEventListener("click", anotar, true);
    window.addEventListener("popstate", anotar, true);
    const vuelve = tipo === "POP" || Boolean((state as { volver?: boolean } | null)?.volver);
    let parar: (() => void) | undefined;
    if (vuelve && guardada !== undefined) parar = volverA(guardada);
    else if (tipo !== "POP" && !/^\/(panel|admin)(\/|$)/.test(pathname)) window.scrollTo(0, 0);
    return () => {
      parar?.();
      window.removeEventListener("scroll", anotar);
      window.removeEventListener("click", anotar, true);
      window.removeEventListener("popstate", anotar, true);
    };
    // Solo cuando cambia de pantalla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, search]);
}

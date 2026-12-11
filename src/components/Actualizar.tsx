import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { registerSW } from "virtual:pwa-register";

/** Pantallas donde nunca se recarga solo: alguien está contratando o reservando. */
const OCUPADAS = /\/(contratar|reservar|reserva)(\/|$)/;
/** Al volver a la app tampoco se recarga aquí: se perdería la clave que se muestra al crear una barbería. */
const NO_AL_VOLVER = /\/admin\/barberias/;
/** Cuánto se espera, recién abierta, a que baje la versión nueva (si la persona todavía no tocó nada). */
const AL_ABRIR = 20_000;
const UN_RATO = 30 * 60 * 1000;

let hayNueva = false;
let aplicar: (() => void) | null = null;

/** Solo se recarga si no hay nada abierto ni escrito que se pueda perder. */
function seguro() {
  if (OCUPADAS.test(window.location.pathname)) return false;
  if (document.querySelector('dialog[open], [aria-modal="true"]')) return false;
  const campos = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    "textarea, input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit])",
  );
  return !Array.from(campos).some((c) => c.value !== "");
}

/** `recienAbierta`: se acaba de abrir o refrescar y nadie tocó nada, así que no hay nada que perder. */
function intentar(recienAbierta = false) {
  if (hayNueva && aplicar && (recienAbierta || seguro())) {
    hayNueva = false;
    aplicar();
  }
}

/** La app se actualiza sola: al refrescar, al abrirla, al volver a ella y al cambiar de pantalla. */
export default function Actualizar() {
  const { pathname } = useLocation();
  const primera = useRef(true);

  useEffect(() => {
    const inicio = Date.now();
    let registro: ServiceWorkerRegistration | undefined;
    let tocada = false;
    const tocar = () => {
      tocada = true;
    };
    window.addEventListener("pointerdown", tocar, { once: true });
    window.addEventListener("keydown", tocar, { once: true });
    const buscar = () => void registro?.update().catch(() => undefined);
    const actualizarSW = registerSW({
      onNeedRefresh() {
        hayNueva = true;
        intentar(!tocada && Date.now() - inicio < AL_ABRIR);
      },
      onRegisteredSW(_url, r) {
        registro = r;
      },
    });
    aplicar = () => void actualizarSW(true);
    const alCambiar = () => {
      if (document.visibilityState === "hidden") return;
      buscar();
      if (!NO_AL_VOLVER.test(window.location.pathname)) intentar();
    };
    document.addEventListener("visibilitychange", alCambiar);
    const reloj = window.setInterval(buscar, UN_RATO);
    return () => {
      document.removeEventListener("visibilitychange", alCambiar);
      window.removeEventListener("pointerdown", tocar);
      window.removeEventListener("keydown", tocar);
      window.clearInterval(reloj);
    };
  }, []);

  useEffect(() => {
    if (primera.current) {
      primera.current = false;
      return;
    }
    // Se espera a que la pantalla nueva esté dibujada antes de decidir.
    const t = window.setTimeout(() => intentar(), 400);
    return () => window.clearTimeout(t);
  }, [pathname]);

  return null;
}

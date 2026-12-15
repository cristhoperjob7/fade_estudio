import { useCallback } from "react";
import { useToast } from "../components/Toast";

/**
 * Borrado con «Deshacer» por 5 segundos: la fila se oculta al tiro y lo de verdad (`confirmar`) recién se hace
 * pasado ese tiempo. Si la persona toca «Deshacer», no se hace nada y la fila vuelve (`restaurar`).
 */
export function useBorradoConDeshacer() {
  const avisar = useToast();
  return useCallback(
    (mensaje: string, o: { ocultar: () => void; restaurar: () => void; confirmar: () => Promise<string | void> | string | void }) => {
      o.ocultar();
      let deshecho = false;
      const id = window.setTimeout(() => {
        if (deshecho) return;
        void Promise.resolve(o.confirmar()).then((falla) => {
          if (falla) {
            o.restaurar();
            avisar(falla, "error");
          }
        });
      }, 5000);
      avisar(mensaje, "ok", {
        ms: 5000,
        accion: {
          texto: "Deshacer",
          alHacer: () => {
            deshecho = true;
            window.clearTimeout(id);
            o.restaurar();
          },
        },
      });
    },
    [avisar],
  );
}

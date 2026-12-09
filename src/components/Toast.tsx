import { createContext, useCallback, useContext, useRef, useState } from "react";
import type { ReactNode } from "react";
import { vibrar } from "../lib/haptica";

type Opciones = {
  /** Botón del aviso (por ejemplo «Deshacer»). El aviso dura más para dar tiempo a tocarlo. */
  accion?: { texto: string; alHacer: () => void };
  ms?: number;
};
type Avisar = (mensaje: string, tipo?: "ok" | "error", opciones?: Opciones) => void;
type Mensaje = { texto: string; tipo: "ok" | "error"; accion?: Opciones["accion"] };
const Ctx = createContext<Avisar>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  // El mensaje se queda guardado al ocultarse, para que no desaparezca el texto mientras baja.
  const [msg, setMsg] = useState<Mensaje | null>(null);
  const [visible, setVisible] = useState(false);
  const timer = useRef<number>();

  const avisar = useCallback<Avisar>((texto, tipo = "ok", opciones) => {
    setMsg({ texto, tipo, accion: opciones?.accion });
    setVisible(true);
    vibrar(tipo === "error" ? "error" : "ok");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setVisible(false), opciones?.ms ?? (opciones?.accion ? 7000 : 3200));
  }, []);

  const clases = ["toast", visible ? "show" : "", msg?.tipo === "error" ? "error" : "", msg?.accion ? "con-accion" : ""].filter(Boolean).join(" ");

  return (
    <Ctx.Provider value={avisar}>
      {children}
      <div className={clases} role="status" aria-live="polite">
        <span className="toast-texto">{msg?.texto}</span>
        {msg?.accion && (
          <button
            type="button"
            className="toast-accion"
            tabIndex={visible ? 0 : -1}
            onClick={() => {
              window.clearTimeout(timer.current);
              setVisible(false);
              msg.accion?.alHacer();
            }}
          >
            {msg.accion.texto}
          </button>
        )}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);

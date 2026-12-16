import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode, PointerEvent as EventoPuntero } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon";
import { useToast } from "./Toast";
import { useBloquearFondo } from "../lib/bloquear";
import "../styles/ficha.css";

const destino = () => document.querySelector<HTMLElement>(".panel") ?? document.body;
const sinMovimiento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const ENFOCABLES = 'button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])';

/** Ventana centrada para confirmar (eliminar, cancelar una reserva, descartar cambios). Nunca es la ficha. */
export function ConfirmarEliminar({
  titulo,
  texto,
  si = "Confirmar",
  no = "Cancelar",
  icono = "trash",
  suave = false,
  escribir,
  extra,
  listo = true,
  onSi,
  onNo,
}: {
  titulo: string;
  texto: ReactNode;
  si?: string;
  no?: string;
  icono?: "trash" | "close" | "edit";
  /** Sin rojo: para preguntas que no borran nada. */
  suave?: boolean;
  /** Hay que escribir este nombre para activar Confirmar. */
  escribir?: string;
  extra?: ReactNode;
  listo?: boolean;
  /** Si devuelve un texto, es un error y la ventana queda abierta. */
  onSi: () => Promise<string | void> | string | void;
  onNo: () => void;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [tiembla, setTiembla] = useState(false);
  const coincide = !escribir || nombre.trim().toLowerCase() === escribir.trim().toLowerCase();
  const noRef = useRef(onNo);
  noRef.current = onNo;

  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    caja.current?.querySelector<HTMLElement>("input,.fc-no")?.focus({ preventScroll: true });
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        noRef.current();
      }
    };
    window.addEventListener("keydown", tecla, true);
    return () => {
      window.removeEventListener("keydown", tecla, true);
      antes?.focus?.({ preventScroll: true });
    };
  }, []);

  const confirmar = async () => {
    if (!coincide) return setTiembla(true);
    setOcupado(true);
    const motivo = await onSi();
    setOcupado(false);
    if (motivo) {
      setError(motivo);
      setTiembla(true);
    }
  };

  return createPortal(
    <div className="fc-dialogo" onMouseDown={(e) => e.target === e.currentTarget && onNo()} onClick={(e) => e.stopPropagation()}>
      <div ref={caja} className={`fc-modal${tiembla ? " tiembla" : ""}`} role="alertdialog" aria-modal="true" aria-label={titulo} onAnimationEnd={(e) => e.animationName === "fc-tiembla" && setTiembla(false)}>
        <div className={`fc-modal-ic${suave ? " suave" : ""}`} aria-hidden="true">
          <Icon nombre={icono} size={24} />
        </div>
        <h3>{titulo}</h3>
        <p>{texto}</p>
        {escribir && (
          <label className="fc-modal-campo">
            <span>Escribe {escribir} para confirmar</span>
            <input value={nombre} placeholder={escribir} autoComplete="off" onChange={(e) => setNombre(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void confirmar()} />
          </label>
        )}
        {extra}
        {error && (
          <p className="fc-error" role="alert">
            {error}
          </p>
        )}
        <div className="fc-modal-bt">
          <button type="button" className="fc-btn sec fc-no" onClick={onNo}>
            {no}
          </button>
          <button type="button" className={`fc-btn ${suave ? "pri" : "del"}`} disabled={!coincide || !listo || ocupado} onClick={() => void confirmar()}>
            {ocupado ? <span className="fc-giro" /> : si}
          </button>
        </div>
      </div>
    </div>,
    destino(),
  );
}

type Ctx = { editando: string | null; editar: (id: string | null) => void; marcar: (cambiado: boolean) => void; cerrar: () => void; fila?: string };
const Ficha = createContext<Ctx | null>(null);

export type OpcionFicha = { texto: string; icono: "trash" | "key"; peligro?: boolean; onClick: () => void };

/**
 * Ficha común de detalle: sube desde abajo en celular y entra por la derecha en tablet y computador.
 * Cabecera fija (avatar, nombre, línea gris, menú y X) y debajo una sola lista con scroll de tarjetas.
 */
export default function FichaDetalle({
  titulo,
  sub,
  avatar,
  menu = [],
  fila,
  onCerrar,
  children,
}: {
  titulo: string;
  sub?: ReactNode;
  avatar?: ReactNode;
  menu?: OpcionFicha[];
  /** Valor de `data-ficha` de la fila de atrás: brilla al guardar. */
  fila?: string;
  onCerrar: () => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const [abreMenu, setAbreMenu] = useState(false);
  const [descartar, setDescartar] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const cambiado = useRef(false);
  const arrastre = useRef<{ y0: number; dy: number } | null>(null);
  useBloquearFondo();

  const salir = () => {
    if (sinMovimiento()) return onCerrar();
    setSaliendo(true);
    window.setTimeout(onCerrar, 440);
  };
  const cerrar = () => {
    if (editando && cambiado.current) {
      if (panel.current) panel.current.style.transform = "";
      return setDescartar(true);
    }
    salir();
  };
  const cerrarRef = useRef(cerrar);
  cerrarRef.current = cerrar;
  const menuRef = useRef(abreMenu);
  menuRef.current = abreMenu;

  useLayoutEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    return () => {
      if (antes?.isConnected) antes.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (menuRef.current) setAbreMenu(false);
        else cerrarRef.current();
        return;
      }
      if (e.key !== "Tab" || !panel.current || document.querySelector(".fc-dialogo")) return;
      const l = [...panel.current.querySelectorAll<HTMLElement>(ENFOCABLES)].filter((x) => x.offsetParent !== null);
      if (!l.length) return;
      const i = l.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey ? i <= 0 : i === -1 || i === l.length - 1) {
        e.preventDefault();
        l[e.shiftKey ? l.length - 1 : 0].focus();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);

  // Celular: arrastrar la manija o la cabecera hacia abajo; la ficha sigue al dedo.
  const bajar = (e: EventoPuntero<HTMLDivElement>) => {
    if (window.innerWidth >= 768 || (e.target as HTMLElement).closest("button")) return;
    arrastre.current = { y0: e.clientY, dy: 0 };
    if (panel.current) {
      panel.current.style.animation = "none";
      panel.current.style.transition = "none";
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* sin captura sigue funcionando dentro de la cabecera */
    }
  };
  const mover = (e: EventoPuntero<HTMLDivElement>) => {
    const a = arrastre.current;
    if (!a || !panel.current) return;
    a.dy = Math.max(0, e.clientY - a.y0);
    panel.current.style.transform = `translateY(${a.dy}px)`;
  };
  const soltar = () => {
    const a = arrastre.current;
    arrastre.current = null;
    if (!a || !panel.current) return;
    panel.current.style.transition = "";
    if (a.dy > 110) return cerrar();
    panel.current.style.transform = "";
  };
  const gesto = { onPointerDown: bajar, onPointerMove: mover, onPointerUp: soltar, onPointerCancel: soltar };

  const ctx: Ctx = {
    editando,
    editar: (id) => {
      cambiado.current = false;
      setEditando(id);
    },
    marcar: (c) => (cambiado.current = c),
    cerrar: salir,
    fila,
  };

  return createPortal(
    <Ficha.Provider value={ctx}>
      <div className={`fc-fondo${saliendo ? " saliendo" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && cerrar()}>
        <div ref={panel} className="fc" role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} onClick={() => abreMenu && setAbreMenu(false)}>
          <div className="fc-asa" aria-hidden="true" {...gesto}>
            <i />
          </div>
          <header className="fc-cab" {...gesto}>
            {avatar && <span className="fc-avatar">{avatar}</span>}
            <div className="fc-tit">
              <h2>{titulo}</h2>
              {sub && <span>{sub}</span>}
            </div>
            {menu.length > 0 && (
              <button
                type="button"
                className="fc-cuadro"
                aria-label="Más opciones"
                aria-haspopup="menu"
                aria-expanded={abreMenu}
                onClick={(e) => {
                  e.stopPropagation();
                  setAbreMenu(!abreMenu);
                }}
              >
                <Icon nombre="puntos" size={20} />
              </button>
            )}
            <button type="button" className="fc-cuadro" aria-label="Cerrar" onClick={cerrar}>
              <Icon nombre="close" size={20} />
            </button>
          </header>
          {abreMenu && (
            <div className="fc-menu" role="menu">
              {[...menu.filter((m) => !m.peligro), ...menu.filter((m) => m.peligro)].map((m) => (
                <button
                  key={m.texto}
                  type="button"
                  role="menuitem"
                  className={m.peligro ? "peligro" : ""}
                  onClick={() => {
                    setAbreMenu(false);
                    m.onClick();
                  }}
                >
                  <Icon nombre={m.icono} size={18} />
                  {m.texto}
                </button>
              ))}
            </div>
          )}
          <div className="fc-cuerpo">{children}</div>
        </div>
      </div>
      {descartar && (
        <ConfirmarEliminar
          suave
          icono="edit"
          titulo="¿Descartar los cambios?"
          texto={`Tienes cambios sin guardar en ${titulo}.`}
          no="Seguir editando"
          si="Descartar"
          onNo={() => setDescartar(false)}
          onSi={() => {
            setDescartar(false);
            cambiado.current = false;
            salir();
          }}
        />
      )}
    </Ficha.Provider>,
    destino(),
  );
}

/** Una sección de la ficha. Sin `editar` es solo de lectura (o de acciones inmediatas). */
export function Tarjeta({
  id,
  titulo,
  children,
  editar,
  cambiado = false,
  nueva = false,
  textoGuardar = "Guardar",
  onGuardar,
  onCancelar,
}: {
  id: string;
  titulo?: string;
  children?: ReactNode;
  editar?: ReactNode;
  cambiado?: boolean;
  /** Algo que se está creando: parte en edición y al guardar se cierra la ficha. */
  nueva?: boolean;
  textoGuardar?: string;
  /** Si devuelve un texto, es el error. */
  onGuardar?: () => Promise<string | void>;
  onCancelar?: () => void;
}) {
  const ctx = useContext(Ficha);
  const avisar = useToast();
  const ref = useRef<HTMLElement>(null);
  const [paso, setPaso] = useState<"" | "guardando" | "ok">("");
  const [error, setError] = useState("");
  const activa = ctx?.editando === id;
  const otra = Boolean(ctx?.editando) && !activa;

  useEffect(() => {
    if (nueva) ctx?.editar(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (activa) ctx?.marcar(cambiado);
  }, [activa, cambiado, ctx]);
  useEffect(() => {
    if (!activa) return;
    ref.current?.querySelector<HTMLElement>(".fc-form input,.fc-form button")?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: "nearest", behavior: sinMovimiento() ? "auto" : "smooth" });
  }, [activa]);

  const cancelar = () => {
    setError("");
    onCancelar?.();
    if (nueva) return ctx?.cerrar();
    ctx?.editar(null);
  };
  const guardar = async () => {
    if (!onGuardar || paso) return;
    setPaso("guardando");
    setError("");
    const motivo = await onGuardar();
    if (motivo) {
      setPaso("");
      return setError(motivo);
    }
    setPaso("ok");
    ctx?.marcar(false);
    window.setTimeout(() => {
      setPaso("");
      if (nueva) {
        ctx?.cerrar();
      } else {
        ctx?.editar(null);
        const f = ctx?.fila ? document.querySelector(`[data-ficha="${ctx.fila}"]`) : null;
        f?.classList.add("fc-brilla");
        window.setTimeout(() => f?.classList.remove("fc-brilla"), 1200);
      }
      avisar("Cambios guardados");
    }, 600);
  };

  return (
    <section ref={ref} className={`fc-tarjeta${activa ? " edita" : ""}${otra ? " otra" : ""}`}>
      {titulo && (
        <div className="fc-th">
          <h3>{titulo}</h3>
          {editar && !activa && (
            <button type="button" className="fc-editar" disabled={otra} onClick={() => ctx?.editar(id)}>
              <Icon nombre="edit" size={16} /> Editar
            </button>
          )}
        </div>
      )}
      {activa ? (
        <form
          className="fc-tb fc-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (cambiado) void guardar();
          }}
        >
          {editar}
          {error && (
            <p className="fc-error" role="alert">
              {error}
            </p>
          )}
          <div className="fc-pie">
            <button type="button" className="fc-btn sec" disabled={paso !== ""} onClick={cancelar}>
              Cancelar
            </button>
            <button type="submit" className="fc-btn pri" disabled={!cambiado || paso !== ""}>
              {paso === "guardando" ? (
                <>
                  <span className="fc-giro" /> Guardando
                </>
              ) : paso === "ok" ? (
                <>
                  <Icon nombre="check" size={18} /> Guardado
                </>
              ) : (
                textoGuardar
              )}
            </button>
          </div>
        </form>
      ) : (
        <div className="fc-tb">{children}</div>
      )}
    </section>
  );
}

/** Dato en modo lectura. */
export function Dato({ t, children }: { t: string; children: ReactNode }) {
  return (
    <div className="fc-dato">
      <small>{t}</small>
      <span>{children || "—"}</span>
    </div>
  );
}

/** Interruptor; sin `onCambio` se ve pero no se puede tocar. */
export function Interruptor({ t, sub, valor, onCambio }: { t: string; sub?: string; valor: boolean; onCambio?: (v: boolean) => void }) {
  return (
    <div className="fc-sw-fila">
      <span>
        <b>{t}</b>
        {sub && <small>{sub}</small>}
      </span>
      <button type="button" role="switch" aria-checked={valor} aria-label={t} className="fc-sw" disabled={!onCambio} onClick={() => onCambio?.(!valor)} />
    </div>
  );
}

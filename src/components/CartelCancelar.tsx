import { useEffect, useRef } from "react";
import { ahorroAnual } from "../lib/planes";
import type { PlanPrecio } from "../lib/planes";
import { clp } from "../lib/dinero";
import "../styles/cancelar.css";

/** Aviso antes de abandonar la contratación: muestra cuánto se ahorra de verdad con el plan anual. */
export default function CartelCancelar({
  plan,
  anual,
  onSeguir,
  onAnual,
  onCancelar,
}: {
  plan: PlanPrecio;
  anual: boolean;
  onSeguir: () => void;
  onAnual: () => void;
  onCancelar: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) {
      d.showModal();
      d.focus({ preventScroll: true });
      d.scrollTop = 0;
    }
    return () => d?.close();
  }, []);

  // Siempre contra el precio normal: los códigos son solo del mensual y no cambian lo que cuesta el año.
  const mesAMes = plan.precio_mensual * 12;
  const ahorro = ahorroAnual(plan);

  return (
    <dialog
      ref={ref}
      className="cx"
      tabIndex={-1}
      aria-labelledby="cx-tit"
      onCancel={(e) => {
        e.preventDefault();
        onSeguir();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onSeguir();
      }}
    >
      <div className="cx-hoja">
        <button type="button" className="cx-x" aria-label="Cerrar" onClick={onSeguir}>
          ×
        </button>
        <div id="cx-tit">
          {ahorro > 0 ? (
            <>
              <p className="cx-k">{anual ? "Con tu plan anual" : "Si pagas el año completo"}</p>
              <b className="cx-monto">{clp(ahorro)}</b>
              <p className="cx-frase">{anual ? "ya son tuyos. No los dejes ir." : "se quedan en tu barbería."}</p>
            </>
          ) : (
            <p className="cx-frase cx-sola">¿Seguro que quieres cancelar?</p>
          )}
        </div>
        {ahorro > 0 && (
          <dl className="cx-det">
            <div>
              <dt>Mes a mes, precio normal</dt>
              <dd>
                <s>{clp(mesAMes)}</s>
              </dd>
            </div>
            <div>
              <dt>Anual</dt>
              <dd>{clp(plan.precio_anual)}</dd>
            </div>
          </dl>
        )}
        <button type="button" className="cx-si" onClick={anual || ahorro <= 0 ? onSeguir : onAnual}>
          {anual || ahorro <= 0 ? "Seguir con mi plan" : "Pasar al plan anual"}
        </button>
        <button type="button" className="cx-no" onClick={onCancelar}>
          Cancelar contratación
        </button>
      </div>
    </dialog>
  );
}

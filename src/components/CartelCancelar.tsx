import { useEffect, useRef } from "react";
import { DIAS_PRUEBA } from "../lib/planes";
import type { PlanPrecio } from "../lib/planes";
import { clp } from "../lib/dinero";
import type { CodigoValido } from "./CodigoDescuento";
import "../styles/cancelar.css";

/** Aviso antes de abandonar la contratación: hoy no se paga, y el plan mensual puede partir con descuento. */
export default function CartelCancelar({
  plan,
  anual,
  descuento,
  oferta,
  onSeguir,
  onMensual,
  onCancelar,
}: {
  plan: PlanPrecio;
  anual: boolean;
  /** El código que la persona ya aplicó. */
  descuento: CodigoValido | null;
  /** El código fundador, solo si el servidor dice que sigue disponible. */
  oferta: CodigoValido | null;
  onSeguir: () => void;
  onMensual: (codigo: CodigoValido | null) => void;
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

  const codigo = descuento ?? oferta;
  const rebajado = codigo ? plan.precio_mensual - Math.round((plan.precio_mensual * codigo.porcentaje) / 100) : 0;
  const meses = codigo ? (codigo.meses === 1 ? "Primer mes" : `${codigo.meses} primeros meses`) : "";

  const titulo = anual ? "También puedes partir mes a mes" : descuento ? "Tu descuento ya está puesto" : "Antes de irte";
  const boton = anual
    ? codigo
      ? `Pasar al mensual con ${codigo.porcentaje}%`
      : "Pasar al mensual"
    : !descuento && oferta
      ? `Usar el código ${oferta.codigo}`
      : "Seguir y probar gratis";

  const aceptar = () => {
    if (anual || (!descuento && oferta)) onMensual(codigo);
    else onSeguir();
  };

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
          <p className="cx-k">{titulo}</p>
          <b className="cx-monto">$0</b>
          <p className="cx-frase">hoy. Pruébalo {DIAS_PRUEBA} días en tu barbería.</p>
        </div>
        <dl className="cx-det">
          <div>
            <dt>Días 1 al {DIAS_PRUEBA}</dt>
            <dd>$0</dd>
          </div>
          {codigo && (
            <div>
              <dt>
                {meses} {descuento ? "con tu código" : `con ${codigo.codigo}`}
              </dt>
              <dd>{clp(rebajado)}</dd>
            </div>
          )}
          <div>
            <dt>Después, cada mes</dt>
            <dd>{clp(plan.precio_mensual)}</dd>
          </div>
        </dl>
        <button type="button" className="cx-si" onClick={aceptar}>
          {boton}
        </button>
        <button type="button" className="cx-no" onClick={onCancelar}>
          Cancelar contratación
        </button>
      </div>
    </dialog>
  );
}

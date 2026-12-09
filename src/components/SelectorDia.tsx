import { diaSemana, fechaLarga, hoyChile, sumarDias } from "../lib/fecha";
import Icon from "./Icon";

const DIA3 = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

/** Lunes de la semana de esa fecha. */
const lunesDe = (f: string) => sumarDias(f, -((diaSemana(f) + 6) % 7));

/**
 * Selector de día compacto: arriba el mes (al tocarlo abre el calendario), «Hoy» si se está en otro día
 * y flechas para cambiar de semana; abajo la semana completa (lun a dom).
 */
export default function SelectorDia({ fecha, onCambiar }: { fecha: string; onCambiar: (f: string) => void }) {
  const hoy = hoyChile();
  const lunes = lunesDe(fecha);
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
  const anio = fecha.slice(0, 4);
  const mes = `${MESES[Number(fecha.slice(5, 7)) - 1]}${anio !== hoy.slice(0, 4) ? ` ${anio}` : ""}`;
  const esMes = (f: string) => f.slice(0, 7);

  // El campo de fecha va transparente ENCIMA del mes: en iPhone hay que tocar el campo de verdad para que
  // se abra el calendario (abrirlo desde otro botón no funciona). En computador se abre con showPicker.
  const abrirEnComputador = (el: HTMLInputElement) => {
    try {
      el.showPicker?.();
    } catch {
      /* en iPhone el toque ya abre el calendario */
    }
  };

  return (
    <div className="selector-dia">
      <div className="selector-barra">
        <span className="selector-mes-caja">
          <span className="selector-mes" aria-hidden="true">
            <span>{mes}</span>
            <Icon nombre="cal" size={17} />
          </span>
          <input
            type="date"
            className="selector-fecha"
            value={fecha}
            aria-label={`${fechaLarga(fecha)}. Elegir otra fecha`}
            onClick={(e) => abrirEnComputador(e.currentTarget)}
            onChange={(e) => e.target.value && onCambiar(e.target.value)}
          />
        </span>
        {fecha !== hoy && (
          <button type="button" className="selector-hoy" onClick={() => onCambiar(hoy)}>
            Hoy
          </button>
        )}
        <button type="button" className="icono-btn chico" aria-label="Semana anterior" onClick={() => onCambiar(sumarDias(lunes, -7))}>
          <Icon nombre="back" size={20} />
        </button>
        <button type="button" className="icono-btn chico" aria-label="Semana siguiente" onClick={() => onCambiar(sumarDias(lunes, 7))}>
          <Icon nombre="adelante" size={20} />
        </button>
      </div>

      <div className="selector-semana" role="tablist" aria-label="Día de la semana">
        {dias.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={f === fecha}
            aria-label={fechaLarga(f)}
            className={`${f === fecha ? "on" : ""}${f === hoy ? " hoy" : ""}`}
            onClick={() => onCambiar(f)}
          >
            <small>{DIA3[diaSemana(f)]}</small>
            <b className="num">{Number(f.slice(8))}</b>
            {esMes(f) !== esMes(fecha) && <i aria-hidden="true" />}
          </button>
        ))}
      </div>
    </div>
  );
}

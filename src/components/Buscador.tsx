import Icon from "./Icon";
import "../styles/buscador.css";

/** Campo de búsqueda con el conteo de resultados debajo. */
export default function Buscador({ valor, onCambio, placeholder, cuenta }: { valor: string; onCambio: (v: string) => void; placeholder: string; cuenta?: string }) {
  return (
    <div className="bq">
      <div className="bq-campo">
        <Icon nombre="search" size={20} />
        <input type="search" value={valor} onChange={(e) => onCambio(e.target.value)} placeholder={placeholder} aria-label={placeholder} autoComplete="off" enterKeyHint="search" />
        {valor && (
          <button type="button" className="bq-x" aria-label="Borrar búsqueda" onClick={() => onCambio("")}>
            <Icon nombre="close" size={18} />
          </button>
        )}
      </div>
      <p className="bq-cuenta" aria-live="polite">
        {cuenta ?? ""}
      </p>
    </div>
  );
}

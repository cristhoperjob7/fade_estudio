import "../styles/privacidad-formularios.css";

/** «He leído la Política de Privacidad»: nunca viene marcada. */
export default function CasillaPrivacidad({ marcada, onCambio, error }: { marcada: boolean; onCambio: (v: boolean) => void; error?: string }) {
  return (
    <div className="gp-casilla">
      <label>
        <input type="checkbox" checked={marcada} onChange={(e) => onCambio(e.target.checked)} aria-invalid={error ? true : undefined} />
        <span>
          He leído la{" "}
          <a href="/privacidad" target="_blank" rel="noreferrer">
            Política de Privacidad
          </a>
          .
        </span>
      </label>
      {error && (
        <small className="gp-error" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}

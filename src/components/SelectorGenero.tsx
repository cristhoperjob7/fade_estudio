import "../styles/privacidad-formularios.css";

export type ValorGenero = { genero: string; trato: string; generoTexto: string; aceptaGenero: boolean };

export const GENEROS = [
  ["femenino", "Femenino"],
  ["masculino", "Masculino"],
  ["no_decir", "Prefiero no decirlo"],
  ["personalizado", "Personalizado"],
] as const;

/** Mensaje de error del género, o "" si está bien. */
export function validarGenero(v: ValorGenero): string {
  if (!v.genero) return "Elige una opción.";
  if (v.genero !== "personalizado") return "";
  if (!v.trato) return "Elige cómo referirnos a ti.";
  if (v.generoTexto.trim() && !v.aceptaGenero) return "Autoriza guardar este dato o deja el campo vacío.";
  return "";
}

/** Como en Gmail: lista de género y, al elegir «Personalizado», el texto libre (opcional) y cómo referirse. */
export default function SelectorGenero({ v, onCambio, error }: { v: ValorGenero; onCambio: (v: ValorGenero) => void; error?: string }) {
  const poner = (c: Partial<ValorGenero>) => onCambio({ ...v, ...c });
  return (
    <div className="gp-genero">
      <label className="gp-campo">
        <span>Género</span>
        <select value={v.genero} onChange={(e) => poner({ genero: e.target.value })} aria-invalid={error ? true : undefined}>
          <option value="" disabled>
            Seleccione
          </option>
          {GENEROS.map(([valor, texto]) => (
            <option key={valor} value={valor}>
              {texto}
            </option>
          ))}
        </select>
      </label>
      {v.genero === "personalizado" && (
        <>
          <label className="gp-campo">
            <span>¿Cuál es tu género? (opcional)</span>
            <input value={v.generoTexto} onChange={(e) => poner({ generoTexto: e.target.value })} maxLength={40} autoComplete="off" />
          </label>
          {v.generoTexto.trim() && (
            <div className="gp-casilla">
              <label>
                <input type="checkbox" checked={v.aceptaGenero} onChange={(e) => poner({ aceptaGenero: e.target.checked })} />
                <span>Autorizo que se guarde este dato en mi perfil.</span>
              </label>
            </div>
          )}
          <label className="gp-campo">
            <span>Referirse a mí como</span>
            <select value={v.trato} onChange={(e) => poner({ trato: e.target.value })}>
              <option value="" disabled>
                Seleccione
              </option>
              <option value="femenino">Femenino</option>
              <option value="masculino">Masculino</option>
              <option value="otro">Otro</option>
            </select>
          </label>
        </>
      )}
      {error && (
        <small className="gp-error" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}

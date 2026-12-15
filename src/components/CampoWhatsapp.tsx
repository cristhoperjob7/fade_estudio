/** Bandera de Chile (SVG, para que se vea igual en todos los celulares y computadores). */
export function BanderaChile() {
  return (
    <svg className="pw-bandera" viewBox="0 0 30 20" width="24" height="16" aria-hidden="true" focusable="false">
      <rect width="30" height="10" fill="#ffffff" />
      <rect y="10" width="30" height="10" fill="#d52b1e" />
      <rect width="10" height="10" fill="#0039a6" />
      <polygon fill="#ffffff" points="5,1.6 5.9,4 8.4,4 6.4,5.5 7.1,8 5,6.5 2.9,8 3.6,5.5 1.6,4 4.1,4" />
    </svg>
  );
}

/** Deja solo los 8 dígitos que siguen al «+56 9» (acepta pegar el número completo). */
export function soloOchoDigitos(texto: string): string {
  let d = texto.replace(/\D/g, "").replace(/^0+/, "");
  if (d.startsWith("56")) d = d.slice(2);
  if (d.length > 8 && d.startsWith("9")) d = d.slice(1);
  return d.slice(0, 8);
}

/**
 * Campo de WhatsApp chileno: la bandera y el «+56 9» van fijos; la persona solo escribe los 8 números.
 * `valor` son esos 8 dígitos (sirven directo para guardar: «normalizarTelefono» les agrega el 56 9).
 */
export default function CampoWhatsapp({ valor, onCambio, id, error = false, autoFocus = false }: { valor: string; onCambio: (digitos: string) => void; id?: string; error?: boolean; autoFocus?: boolean }) {
  const visible = valor.length > 4 ? `${valor.slice(0, 4)} ${valor.slice(4)}` : valor;
  return (
    <span className={`pw-campo${error ? " pw-mal" : ""}`}>
      <span className="pw-prefijo">
        <BanderaChile />
        <b>+56 9</b>
      </span>
      <input
        id={id}
        autoFocus={autoFocus}
        aria-invalid={error || undefined}
        className="pw-num"
        value={visible}
        onChange={(e) => onCambio(soloOchoDigitos(e.target.value))}
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        placeholder="1234 5678"
        aria-label="WhatsApp, 8 números después del +56 9"
      />
    </span>
  );
}

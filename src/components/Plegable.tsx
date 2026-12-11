import type { ReactNode } from "react";

/**
 * Bloque que se abre y se cierra sin saltos: sigue montado y anima su alto de 0 al real.
 * `--hueco` es la separación (gap) del contenedor, que se descuenta mientras está cerrado.
 */
export default function Plegable({ abierto, children }: { abierto: boolean; children: ReactNode }) {
  return (
    <div className={`fa-p${abierto ? " abierto" : ""}`}>
      <div>{children}</div>
    </div>
  );
}

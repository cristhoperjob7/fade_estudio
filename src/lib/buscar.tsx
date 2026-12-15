import type { ReactNode } from "react";

/** Minúsculas y sin tildes, para comparar textos. */
export const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** ¿Alguno de los textos contiene lo buscado? (sin importar tildes ni mayúsculas) */
export const coincide = (q: string, ...campos: (string | null | undefined)[]) => {
  const k = norm(q.trim());
  return !k || campos.some((c) => c && norm(c).includes(k));
};

/** Texto con lo encontrado resaltado. */
export function Resaltar({ texto, q }: { texto: string; q: string }): ReactNode {
  const k = norm(q.trim());
  if (!k) return texto;
  const i = norm(texto).indexOf(k);
  if (i < 0 || norm(texto).length !== texto.length) return texto;
  return (
    <>
      {texto.slice(0, i)}
      <mark className="bq-marca">{texto.slice(i, i + k.length)}</mark>
      {texto.slice(i + k.length)}
    </>
  );
}

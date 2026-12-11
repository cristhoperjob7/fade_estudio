import type { ReactNode } from "react";
import { urlLogo, type LogoCliente } from "../lib/logos";

/* Doble cinta de logos (portada). Mientras no haya logos subidos desde el superadmin
   muestra ejemplos; después, solo los reales y los espacios libres. */

const LOGOS: { nombre: string; trazo: string; estilo?: "cursiva" | "angosta" }[] = [
  { nombre: "Barber Studio 593", trazo: "M5 19L19 5M8 5h-3v3M16 19h3v-3M9 12a3 3 0 1 0 6 0a3 3 0 0 0-6 0" },
  { nombre: "La Tijera", trazo: "M6 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm0 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm2.5-5L21 18M8.500 15L21 6" },
  { nombre: "Don Fade", trazo: "M8 5h8v14H8zM8 10l8-4M8 15l8-4M8 19l8-4M7 3h10M7 21h10", estilo: "angosta" },
  { nombre: "Navaja Norte", trazo: "M3 15l13-9c3-2 5 1 3 3.500L10 16zM10 16l11 3", estilo: "cursiva" },
  { nombre: "El Bigote", trazo: "M12 11c-3-4-7 1-10-1.500C2 16 9 18 12 12.500c3 5.500 10 3.500 10-3-3 2.500-7-2.500-10 1.500z" },
  { nombre: "Corte Fino", trazo: "M3 7h18v4H3zM5 11v6M8 11v6M11 11v6M14 11v6M17 11v6M19.500 11v6" },
  { nombre: "Rey del Corte", trazo: "M4 17L2.500 7 8 11.500 12 5l4 6.500L21.500 7 20 17zM4.500 20h15", estilo: "cursiva" },
];

const MINIMO = 8; // para que la fila siempre sea más ancha que la pantalla

type Item = { clave: string; clase?: string; contenido: ReactNode };

const dibujo = (trazo: string) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={trazo} />
  </svg>
);

const ejemplos = (): Item[] =>
  LOGOS.map((l) => ({ clave: l.nombre, clase: l.estilo ? `la-logo-${l.estilo}` : undefined, contenido: <>{dibujo(l.trazo)}{l.nombre}</> }));

function reales(lista: LogoCliente[]): Item[] {
  const items: Item[] = lista.map((l) => ({
    clave: `cupo-${l.cupo}`,
    contenido: <img src={urlLogo(l.path)} alt={l.nombre} className={l.en_blanco ? "la-logo-blanco" : undefined} />,
  }));
  for (let k = items.length; k < MINIMO; k++) items.push({ clave: `libre-${k}`, clase: "la-logo-libre", contenido: "Tu logo aquí" });
  return items;
}

function Fila({ items, inversa }: { items: Item[]; inversa?: boolean }) {
  // La fila va dos veces para que el movimiento no tenga corte.
  return (
    <div className="la-cinta">
      <div className={`la-pista${inversa ? " la-pista-inversa" : ""}`}>
        {[0, 1].map((copia) => (
          <ul key={copia} aria-hidden={copia === 1 || inversa ? true : undefined}>
            {items.map((it) => (
              <li key={it.clave} className={it.clase}>
                {it.contenido}
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}

export default function CintaLogos({ logos }: { logos: LogoCliente[] }) {
  const items = logos.length ? reales(logos) : ejemplos();
  const segunda = [...items.slice(3), ...items.slice(0, 3)]; // la fila de abajo parte en otro logo
  return (
    <div className="la-cintas">
      <Fila items={items} />
      <Fila items={segunda} inversa />
    </div>
  );
}

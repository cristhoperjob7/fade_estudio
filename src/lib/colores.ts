import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { qEquipo } from "./consultas";

/**
 * Color fijo de cada barbero, el mismo en Inicio, Agenda y donde se muestren citas.
 * Sin dorado (queda reservado para lo premium) ni rojo/verde (se usan para estados).
 */
const PALETA = ["#6f9bff", "#5dcaa5", "#f0997b", "#b58cff", "#ed93b1", "#85c8f0", "#c3a6ff"];

function hash(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h;
}

/**
 * Devuelve una función id → color. Ordena a las personas de la barbería por id para que
 * cada una tenga un color distinto y siempre el mismo (no cambia al agregar a alguien con otro nombre).
 */
export function useColoresBarberos(): (id: string) => string {
  const equipo = useQuery(qEquipo).data;
  const ids = useMemo(() => (equipo ?? []).map((p) => p.id).sort(), [equipo]);

  return useCallback(
    (id: string) => {
      const i = ids.indexOf(id);
      return PALETA[(i >= 0 ? i : hash(id)) % PALETA.length];
    },
    [ids],
  );
}

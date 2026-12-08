import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";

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
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    let vivo = true;
    supabase
      .from("perfiles")
      .select("id")
      .order("id")
      .then(({ data }) => {
        if (vivo) setIds(((data ?? []) as { id: string }[]).map((p) => p.id));
      });
    return () => {
      vivo = false;
    };
  }, []);

  return useCallback(
    (id: string) => {
      const i = ids.indexOf(id);
      return PALETA[(i >= 0 ? i : hash(id)) % PALETA.length];
    },
    [ids],
  );
}

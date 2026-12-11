import { useQuery } from "@tanstack/react-query";
import { configurado, supabase } from "./supabase";
import type { CodigoValido } from "../components/CodigoDescuento";

/** El código de las barberías fundadoras, solo si el servidor dice que sigue vigente (si no, null). */
export function useCodigoFundador(): CodigoValido | null {
  const { data } = useQuery({
    queryKey: ["descuento", "fundador"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("validar_descuento", { p_codigo: "FUNDADOR" });
      if (error) throw error;
      const r = data as ({ ok: boolean } & CodigoValido) | null;
      return r?.ok ? { codigo: r.codigo, porcentaje: r.porcentaje, meses: r.meses } : null;
    },
    enabled: configurado,
    staleTime: 5 * 60_000,
  });
  return data ?? null;
}

import { useEffect } from "react";
import { consultas, qAdminBarberias, qAdminDescuentos, qAdminIngresos, qAdminSolicitudes, qAgenda, qAjustes, qCuentas, qCupo, qEquipo, qInicio, qMiAgenda, qReservas, refrescar } from "./consultas";
import { qPrecios } from "./planes";
import { urlFoto } from "./perfil";
import { hoyChile } from "./fecha";
import { supabase } from "./supabase";
import type { Perfil } from "./types";

/**
 * Pide por adelantado los datos de las pestañas principales (y las fotos del equipo)
 * para que al tocarlas ya estén. Se hace una vez al entrar al panel.
 */
export function usePrecarga(perfil: Perfil | null, esAdmin: boolean) {
  const id = perfil?.id ?? "";
  const rol = perfil ? perfil.rol : esAdmin ? "admin" : "";

  useEffect(() => {
    if (!rol) return;
    // Un instante después, para no competir con la pantalla que se está abriendo.
    const espera = window.setTimeout(() => {
      const hoy = hoyChile();
      if (rol === "admin") {
        void consultas.prefetchQuery(qAdminBarberias);
        void consultas.prefetchQuery(qAdminIngresos);
        void consultas.prefetchQuery(qAdminSolicitudes);
        void consultas.prefetchQuery(qAdminDescuentos);
        void consultas.prefetchQuery(qPrecios);
        return;
      }
      void consultas.prefetchQuery(qAjustes);
      if (rol === "barbero") {
        void consultas.prefetchQuery(qMiAgenda(id, hoy));
        return;
      }
      if (rol === "recepcion") {
        void consultas.prefetchQuery(qAgenda(hoy));
        void consultas.prefetchQuery(qReservas);
        return;
      }
      void consultas.prefetchQuery(qInicio(hoy));
      void consultas.prefetchQuery(qAgenda(hoy));
      void consultas.prefetchQuery(qReservas);
      void consultas.prefetchQuery(qCupo);
      void consultas.prefetchQuery(qCuentas(hoy));
      void consultas.fetchQuery(qEquipo).then(
        (equipo) => {
          for (const p of equipo) {
            const url = urlFoto(p.avatar_path);
            if (url) new Image().src = url;
          }
        },
        () => {},
      );
    }, 300);
    return () => window.clearTimeout(espera);
  }, [rol, id]);
}

/**
 * Una sola escucha en vivo para todo el panel: cuando cambian las citas o los cobros,
 * se actualizan también las pantallas que no están a la vista.
 */
export function useCitasEnVivo(activo: boolean) {
  useEffect(() => {
    if (!activo) return;
    const avisar = () => void refrescar("citas");
    const canal = supabase
      .channel("panel-citas")
      .on("postgres_changes", { event: "*", schema: "public", table: "citas" }, avisar)
      .on("postgres_changes", { event: "*", schema: "public", table: "cobros" }, avisar)
      .subscribe();
    return () => {
      void supabase.removeChannel(canal);
    };
  }, [activo]);
}

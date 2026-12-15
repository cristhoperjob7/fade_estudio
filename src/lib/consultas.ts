import { QueryClient, queryOptions } from "@tanstack/react-query";
import { supabase } from "./supabase";
import { hoyChile, sumarDias } from "./fecha";
import type { Solicitud } from "../pages/admin/Solicitudes";
import type { Descuento } from "../pages/admin/Descuentos";
import type { Ajustes, BarberiaAdmin, Cita, DatosTransferencia, EstadoCita, PagoSuscripcion, Perfil, Servicio } from "./types";

/**
 * Caché de datos de toda la app. Al volver a una pantalla se muestra lo guardado al instante
 * y se actualiza por detrás. Vive solo en memoria: no queda nada de los clientes en el disco.
 */
export const consultas = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 0,
      gcTime: 30 * 60_000,
      retry: 1,
      // Sin conexión se intenta igual y se muestra el aviso de siempre (no se queda esperando).
      networkMode: "always",
    },
  },
});

const MINUTO = 60_000;

/** Devuelve los datos de una respuesta de Supabase o lanza el error. */
export async function exigir<T>(pedido: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const r = await pedido;
  if (r.error) throw r.error;
  return r.data as T;
}

/** Marca como viejo todo lo que empiece con esas claves; lo que está en pantalla se vuelve a pedir. */
export function refrescar(...claves: string[]): Promise<void> {
  return Promise.all(claves.map((c) => consultas.invalidateQueries({ queryKey: [c] }))).then(() => undefined);
}

/* ---------- Barbería ---------- */

export const qAjustes = queryOptions({
  queryKey: ["barberia", "ajustes"],
  queryFn: () => exigir<Ajustes | null>(supabase.from("ajustes").select("*").maybeSingle()),
  staleTime: MINUTO,
});

export const qTransferencia = queryOptions({
  queryKey: ["barberia", "transferencia"],
  queryFn: () => exigir<DatosTransferencia | null>(supabase.from("datos_transferencia").select("*").maybeSingle()),
  staleTime: MINUTO,
});

export const qServicios = queryOptions({
  queryKey: ["barberia", "servicios"],
  queryFn: async () => (await exigir<Servicio[] | null>(supabase.from("servicios").select("*").order("orden").order("precio"))) ?? [],
  staleTime: MINUTO,
});

export const qUbicacion = queryOptions({
  queryKey: ["barberia", "ubicacion"],
  queryFn: async () => {
    const d = await exigir<{ region?: string; comuna?: string } | null>(supabase.rpc("mi_ubicacion"));
    return { region: d?.region ?? "", comuna: d?.comuna ?? "" };
  },
  staleTime: MINUTO,
});

/* ---------- Equipo ---------- */

const CAMPOS_EQUIPO = "id,rol,nombre,apellidos,avatar_path,iniciales,correo,telefono,comision_pct,activo,atiende,pausado_plan,eliminado_en";

export const qEquipo = queryOptions({
  queryKey: ["equipo", "lista"],
  queryFn: async () => (await exigir<Perfil[] | null>(supabase.from("perfiles").select(CAMPOS_EQUIPO).order("rol").order("nombre"))) ?? [],
  staleTime: MINUTO,
});

export type Cupo = { plan: string; limite: number | null; usados: number; pausados?: number };
export const qCupo = queryOptions({
  queryKey: ["equipo", "cupo"],
  queryFn: () => exigir<Cupo | null>(supabase.rpc("cupo_equipo")),
  staleTime: MINUTO,
});

/** Citas de hoy y ventas atendidas del mes, por barbero. */
export type Cuentas = Record<string, { hoy: number; mes: number }>;
export const qCuentas = (hoy: string) =>
  queryOptions({
    queryKey: ["citas", "cuentas", hoy],
    queryFn: async () => {
      const filas = await exigir<{ barbero_id: string; fecha: string; estado: string; precio: number }[] | null>(
        supabase
          .from("citas")
          .select("barbero_id,fecha,estado,precio")
          .gte("fecha", `${hoy.slice(0, 8)}01`)
          .lte("fecha", hoy)
          .in("estado", ["confirmada", "por_revisar", "atendida"]),
      );
      const c: Cuentas = {};
      for (const x of filas ?? []) {
        const k = (c[x.barbero_id] ??= { hoy: 0, mes: 0 });
        if (x.fecha === hoy) k.hoy += 1;
        if (x.estado === "atendida") k.mes += x.precio;
      }
      return c;
    },
  });

/* ---------- Citas ---------- */

export type FilaInicio = {
  id: string;
  inicio_min: number;
  dur_min: number;
  servicio_nombre: string;
  cliente_nombre: string;
  estado: EstadoCita;
  barbero_id: string;
  barbero: { nombre: string } | { nombre: string }[] | null;
};
export type Cobro = { monto: number; metodo: string; comision_monto: number | null };

export const qInicio = (hoy: string) =>
  queryOptions({
    queryKey: ["citas", "inicio", hoy],
    queryFn: async () => {
      const [cobros, citas, pend] = await Promise.all([
        supabase.from("cobros").select("monto,metodo,comision_monto").eq("fecha", hoy),
        supabase
          .from("citas")
          .select("id,inicio_min,dur_min,servicio_nombre,cliente_nombre,estado,barbero_id,barbero:perfiles!barbero_id(nombre)")
          .eq("fecha", hoy)
          .in("estado", ["confirmada", "atendida"])
          .order("inicio_min"),
        supabase.from("citas").select("id", { count: "exact", head: true }).eq("estado", "por_revisar"),
      ]);
      if (cobros.error) throw cobros.error;
      if (citas.error) throw citas.error;
      return {
        cobros: (cobros.data ?? []) as Cobro[],
        citas: (citas.data ?? []) as unknown as FilaInicio[],
        porRevisar: pend.count ?? 0,
      };
    },
  });

const CAMPOS_AGENDA = "id,codigo,barbero_id,servicio_nombre,precio,fecha,inicio_min,dur_min,cliente_nombre,cliente_telefono,estado";

/** Agenda general del dueño para un día. */
export const qAgenda = (fecha: string) =>
  queryOptions({
    queryKey: ["citas", "agenda", fecha],
    queryFn: async () =>
      (await exigir<Cita[] | null>(
        supabase.from("citas").select(CAMPOS_AGENDA).eq("fecha", fecha).in("estado", ["por_revisar", "confirmada", "en_silla", "atendida", "no_llego"]).order("inicio_min"),
      )) ?? [],
  });

/** Agenda de un barbero para un día. */
export const qMiAgenda = (barberoId: string, fecha: string) =>
  queryOptions({
    queryKey: ["citas", "mia", barberoId, fecha],
    queryFn: async () =>
      (await exigir<Cita[] | null>(
        supabase.from("citas").select(CAMPOS_AGENDA).eq("fecha", fecha).eq("barbero_id", barberoId).in("estado", ["confirmada", "en_silla", "atendida", "no_llego"]).order("inicio_min"),
      )) ?? [],
  });

export type FilaReserva = {
  id: string;
  codigo: string;
  servicio_nombre: string;
  precio: number;
  fecha: string;
  inicio_min: number;
  cliente_nombre: string;
  cliente_telefono: string;
  estado: EstadoCita;
  comprobante_path: string | null;
  comprobante_en: string | null;
  comprobante_mime: string | null;
  comprobante_bytes: number | null;
  barbero_id: string;
  barbero: { nombre: string } | { nombre: string }[] | null;
};
export type FilaSinPagar = Omit<FilaReserva, "estado" | "comprobante_path" | "comprobante_en" | "comprobante_mime" | "comprobante_bytes"> & { hold_hasta: string | null };

const CAMPOS_RESERVA =
  "id,codigo,servicio_nombre,precio,fecha,inicio_min,cliente_nombre,cliente_telefono,estado,comprobante_path,comprobante_en,comprobante_mime,comprobante_bytes,barbero_id,barbero:perfiles!barbero_id(nombre)";
const CAMPOS_SIN_PAGAR =
  "id,codigo,servicio_nombre,precio,fecha,inicio_min,cliente_nombre,cliente_telefono,hold_hasta,barbero:perfiles!barbero_id(nombre)";

export const qReservas = queryOptions({
  queryKey: ["citas", "reservas"],
  queryFn: async () => {
    const hoy = hoyChile();
    const [a, b, c] = await Promise.all([
      supabase.from("citas").select(CAMPOS_RESERVA).eq("estado", "por_revisar").order("fecha").order("inicio_min"),
      supabase.from("citas").select(CAMPOS_RESERVA).eq("estado", "confirmada").gte("fecha", sumarDias(hoy, -1)).order("fecha").order("inicio_min").limit(40),
      supabase.from("citas").select(CAMPOS_SIN_PAGAR).eq("estado", "pendiente_pago").gt("hold_hasta", new Date().toISOString()).order("fecha").order("inicio_min"),
    ]);
    const error = a.error ?? b.error ?? c.error;
    if (error) throw error;
    return {
      porRevisar: (a.data ?? []) as unknown as FilaReserva[],
      confirmadas: (b.data ?? []) as unknown as FilaReserva[],
      sinPagar: (c.data ?? []) as unknown as FilaSinPagar[],
    };
  },
});

/** Reservas canceladas de los últimos 60 días (para el filtro «Canceladas» y el buscador). */
export const qCanceladas = queryOptions({
  queryKey: ["citas", "canceladas"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("citas")
      .select(CAMPOS_RESERVA)
      .eq("estado", "cancelada")
      .gte("fecha", sumarDias(hoyChile(), -60))
      .order("fecha", { ascending: false })
      .order("inicio_min")
      .limit(80);
    if (error) throw error;
    return (data ?? []) as unknown as FilaReserva[];
  },
});

export const qPendientes = queryOptions({
  queryKey: ["citas", "pendientes"],
  queryFn: async () => {
    const { count, error } = await supabase.from("citas").select("id", { count: "exact", head: true }).eq("estado", "por_revisar");
    if (error) throw error;
    return count ?? 0;
  },
});

/* ---------- Miniaturas de comprobantes ---------- */

// El enlace temporal dura 10 minutos. Se reutiliza para que la foto no se descargue otra vez en cada visita.
const enlaces = new Map<string, { url: string; hasta: number }>();

export const qMiniaturas = (rutas: string[]) =>
  queryOptions({
    queryKey: ["comprobantes", rutas],
    queryFn: async () => {
      const limite = Date.now() + 2 * MINUTO;
      const faltan = rutas.filter((r) => (enlaces.get(r)?.hasta ?? 0) < limite);
      if (faltan.length) {
        const { data, error } = await supabase.storage.from("comprobantes").createSignedUrls(faltan, 600);
        if (error) throw error;
        for (const d of data ?? []) if (d.path && d.signedUrl) enlaces.set(d.path, { url: d.signedUrl, hasta: Date.now() + 10 * MINUTO });
      }
      const m: Record<string, string> = {};
      for (const r of rutas) {
        const e = enlaces.get(r);
        if (e) m[r] = e.url;
      }
      return m;
    },
    staleTime: 7 * MINUTO,
    gcTime: 7 * MINUTO,
  });

/* ---------- Superadmin ---------- */

export const qAdminBarberias = queryOptions({
  queryKey: ["admin", "barberias"],
  queryFn: async () => (await exigir<BarberiaAdmin[] | null>(supabase.rpc("admin_barberias"))) ?? [],
  staleTime: 30_000,
});

export type IngresoMes = { mes: string; total: number; pagos: number };
export const qAdminIngresos = queryOptions({
  queryKey: ["admin", "ingresos"],
  queryFn: async () => (await exigir<IngresoMes[] | null>(supabase.rpc("admin_ingresos_mensuales"))) ?? [],
  staleTime: 30_000,
});

export const qAdminPagos = (id: string) =>
  queryOptions({
    queryKey: ["admin", "barberia", id, "pagos"],
    queryFn: async () =>
      (await exigir<PagoSuscripcion[] | null>(
        supabase.from("pagos_suscripcion").select("*").eq("barberia_id", id).order("fecha", { ascending: false }).order("creado_en", { ascending: false }).limit(12),
      )) ?? [],
  });

type ExtraSolicitud = Pick<Solicitud, "id" | "apellido" | "edad" | "sexo" | "region" | "comuna">;
export const qAdminSolicitudes = queryOptions({
  queryKey: ["admin", "solicitudes"],
  queryFn: async () => {
    const lista = (await exigir<Solicitud[] | null>(supabase.rpc("admin_solicitudes"))) ?? [];
    // Datos del formulario nuevo (sexo, región, comuna). Si el paso25 aún no se ejecutó, simplemente no aparecen.
    const ex = await supabase.rpc("admin_solicitudes_extra");
    const extra = new Map(((ex.error ? [] : ex.data ?? []) as ExtraSolicitud[]).map((x) => [x.id, x]));
    return lista.map((s) => ({ ...s, ...extra.get(s.id) }));
  },
});

export const qAdminDescuentos = queryOptions({
  queryKey: ["admin", "descuentos"],
  queryFn: async () => (await exigir<Descuento[] | null>(supabase.rpc("admin_descuentos"))) ?? [],
  staleTime: 30_000,
});

/** Al salir o cambiar de cuenta no puede quedar nada de la cuenta anterior. */
export function limpiarCache() {
  enlaces.clear();
  consultas.clear();
}

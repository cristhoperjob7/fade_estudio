import { supabase } from "./supabase";
import type { Barbero, EstadoCita } from "./types";

/** Texto de un error de Supabase para mostrárselo al cliente. */
export function textoError(e: unknown): string {
  const m = (e as { message?: string } | null)?.message ?? "";
  if (!m || /fetch|network|failed/i.test(m)) return "No pudimos conectar. Revisa tu internet e inténtalo de nuevo.";
  return m;
}

export async function cargarBarberos(slug: string): Promise<Barbero[]> {
  const { data, error } = await supabase.rpc("barberos_publicos", { p_slug: slug });
  if (error) throw error;
  return (data ?? []) as Barbero[];
}

/** Horas libres de un día (sin repetir si hay varios barberos). */
export async function cargarHoras(slug: string, fecha: string, servicio: string, barbero: string | null): Promise<number[]> {
  const { data, error } = await supabase.rpc("horas_disponibles", {
    p_slug: slug,
    p_fecha: fecha,
    p_servicio: servicio,
    p_barbero: barbero,
  });
  if (error) throw error;
  const horas = (data ?? []) as { inicio_min: number }[];
  return [...new Set(horas.map((h) => h.inicio_min))].sort((a, b) => a - b);
}

export type ReservaCreada = { codigo: string; token: string; hold_hasta: string; monto: number; barbero_id: string };

export async function crearReserva(p: {
  slug: string;
  servicio: string;
  barbero: string | null;
  fecha: string;
  inicio: number;
  nombre: string;
  telefono: string;
}): Promise<ReservaCreada> {
  const { data, error } = await supabase.rpc("crear_reserva", {
    p_slug: p.slug,
    p_servicio: p.servicio,
    p_barbero: p.barbero,
    p_fecha: p.fecha,
    p_inicio: p.inicio,
    p_nombre: p.nombre,
    p_telefono: p.telefono,
  });
  if (error) throw error;
  return data as ReservaCreada;
}

export type DatosPago = {
  monto: number;
  hold_hasta: string;
  banco: string;
  tipo_cuenta: string;
  numero_cuenta: string;
  rut: string;
  titular: string;
  correo: string;
};

export async function datosPago(codigo: string, token: string): Promise<DatosPago> {
  const { data, error } = await supabase.rpc("datos_pago", { p_codigo: codigo, p_token: token });
  if (error) throw error;
  return data as DatosPago;
}

export const TIPOS_COMPROBANTE = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
export const MAX_COMPROBANTE = 5 * 1024 * 1024;

/** Achica la foto en el celular antes de subirla (lado mayor 1600 px, JPG). Los PDF van tal cual; si algo falla, se sube la original. */
export async function comprimirComprobante(archivo: File): Promise<File> {
  if (!archivo.type.startsWith("image/")) return archivo;
  try {
    const bmp = await createImageBitmap(archivo);
    const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(bmp.width * escala);
    lienzo.height = Math.round(bmp.height * escala);
    const ctx = lienzo.getContext("2d");
    if (!ctx || Math.min(lienzo.width, lienzo.height) < 200) return archivo; // el servidor exige al menos 200 px por lado
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.drawImage(bmp, 0, 0, lienzo.width, lienzo.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, "image/jpeg", 0.72));
    if (!blob || blob.size >= archivo.size || blob.size < 4 * 1024) return archivo;
    return new File([blob], "comprobante.jpg", { type: "image/jpeg" });
  } catch {
    return archivo;
  }
}

/** Envía el comprobante a la función del servidor, que lo revisa, lo guarda y pasa la reserva a revisión. */
export async function enviarComprobante(codigo: string, token: string, archivo: File): Promise<void> {
  if (archivo.size > MAX_COMPROBANTE) throw new Error("El archivo pesa más de 5 MB.");
  const form = new FormData();
  form.append("codigo", codigo);
  form.append("token", token);
  form.append("archivo", await comprimirComprobante(archivo));
  const llave = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
  let resp: Response;
  try {
    resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/subir-comprobante`, {
      method: "POST",
      headers: { apikey: llave, Authorization: `Bearer ${llave}` },
      body: form,
    });
  } catch {
    throw new Error("No hay conexión. Revisa tu internet e inténtalo de nuevo.");
  }
  if (resp.ok) return;
  const datos = (await resp.json().catch(() => ({}))) as { error?: string };
  throw new Error(datos.error || "No pudimos subir el archivo. Inténtalo de nuevo.");
}

export type EstadoReserva = {
  codigo: string;
  estado: EstadoCita;
  servicio: string;
  barbero: string | null;
  fecha: string;
  inicio_min: number;
  dur_min: number;
  precio: number;
  cliente: string;
  motivo_rechazo: string;
  hold_hasta: string | null;
  direccion: string;
  whatsapp: string;
  tolerancia_min: number;
  confirmada_cliente?: boolean;
};

export async function estadoReserva(codigo: string, token: string): Promise<EstadoReserva | null> {
  const { data, error } = await supabase.rpc("estado_reserva", { p_codigo: codigo, p_token: token });
  if (error) throw error;
  return (data as EstadoReserva | null) ?? null;
}

const DIAS_LARGO = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const DIAS_CORTO = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** [1,2,3,4] -> "lunes a jueves" (o "lunes, martes y sábado" si no son seguidos) */
export function diasTexto(dias: number[], corto = false): string {
  const n = corto ? DIAS_CORTO : DIAS_LARGO;
  const orden = [...dias].sort((a, b) => a - b);
  if (orden.length === 0) return "";
  if (orden.length === 1) return n[orden[0]];
  const seguidos = orden.every((d, i) => i === 0 || d === orden[i - 1] + 1);
  if (seguidos && orden.length > 2) return `${n[orden[0]]} a ${n[orden[orden.length - 1]]}`;
  return orden.length === 2 ? `${n[orden[0]]} y ${n[orden[1]]}` : `${orden.slice(0, -1).map((d) => n[d]).join(", ")} y ${n[orden[orden.length - 1]]}`;
}

/** Hora desde "2026-11-17T20:00:00Z" hasta ahora, en segundos (nunca negativo). */
export const segundosHasta = (iso: string) => Math.max(0, Math.floor((new Date(iso).getTime() - Date.now()) / 1000));

export type UltimaCita = { nombre: string; servicio_nombre: string; servicio_id: string | null; barbero_id: string | null; barbero_nombre: string | null; barbero_foto?: string | null };

/** Última cita atendida de un cliente (WhatsApp y primer nombre), para ofrecerle repetirla. */
export async function ultimaCitaCliente(slug: string, telefono: string, nombre: string): Promise<UltimaCita | null> {
  const { data, error } = await supabase.rpc("ultima_cita_cliente", { p_slug: slug, p_telefono: telefono, p_nombre: nombre });
  if (error) throw error;
  return (data as UltimaCita | null) ?? null;
}

export async function confirmarAsistencia(codigo: string, token: string): Promise<void> {
  const { error } = await supabase.rpc("confirmar_asistencia", { p_codigo: codigo, p_token: token });
  if (error) throw error;
}

export async function cancelarCitaCliente(codigo: string, token: string): Promise<void> {
  const { error } = await supabase.rpc("cancelar_cita_cliente", { p_codigo: codigo, p_token: token });
  if (error) throw error;
}

export async function anotarListaEspera(p: { slug: string; servicio: string; barbero: string | null; fecha: string; nombre: string; telefono: string }): Promise<void> {
  const { error } = await supabase.rpc("anotar_lista_espera", {
    p_slug: p.slug,
    p_servicio: p.servicio,
    p_barbero: p.barbero,
    p_fecha: p.fecha,
    p_nombre: p.nombre,
    p_telefono: p.telefono,
  });
  if (error) throw error;
}

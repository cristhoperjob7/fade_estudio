import { useQuery } from "@tanstack/react-query";
import { exigir, refrescar } from "./consultas";
import { supabase } from "./supabase";
import { VERSION_POLITICA } from "./privacidad";

export type MiPerfil = {
  rol: "dueno" | "gerente" | "barbero" | "recepcion" | "superadmin";
  nombre: string;
  apellidos: string;
  telefono: string;
  correo: string;
  avatar_path: string | null;
  sexo?: "masculino" | "femenino" | null;
  genero?: string | null;
  genero_texto?: string | null;
  privacidad_version?: string | null;
  region?: string;
  comuna?: string;
  /** Domicilio del dueño (calle y número). Solo lo ve él mismo. */
  direccion?: string | null;
  /** Solo viene después de ejecutar paso29; si falta, no se bloquea a nadie. */
  completo?: boolean;
};

/** Dirección pública de una foto guardada en el bucket «avatares». */
export function urlFoto(path: string | null | undefined): string | null {
  if (!path) return null;
  // Cada foto nueva se guarda con otro nombre, así que la dirección no necesita nada más y el navegador la recuerda.
  return supabase.storage.from("avatares").getPublicUrl(path).data.publicUrl;
}

export const qMiPerfil = {
  queryKey: ["perfil"],
  queryFn: async () => (await exigir<MiPerfil | null>(supabase.rpc("mi_perfil_datos"))) ?? null,
  staleTime: 60_000,
};

/** Mis datos personales (dueño, barbero o superadmin). Se actualiza solo al guardar. */
export function useMiPerfil(activo = true) {
  const datos = useQuery({ ...qMiPerfil, enabled: activo }).data ?? null;
  return { datos, foto: urlFoto(datos?.avatar_path) };
}

/** Mi nombre y mi foto también salen en la lista del equipo. */
export function avisarCambioPerfil() {
  void refrescar("perfil", "equipo");
}

/** Guarda los datos personales (la base vuelve a validar cada campo y deja constancia de la aceptación). */
export async function guardarDatosCompletos(
  d: { nombre: string; apellidos: string; celular: string; region: string; comuna: string; direccion: string; genero: string; trato: string; generoTexto: string; aceptaGenero: boolean },
  aceptaPrivacidad = false,
) {
  const { error } = await supabase.rpc("guardar_mi_perfil_v3", {
    p_nombre: d.nombre,
    p_apellidos: d.apellidos,
    p_celular: d.celular,
    p_region: d.region,
    p_comuna: d.comuna,
    p_direccion: d.direccion,
    p_genero: d.genero,
    p_trato: d.trato,
    p_genero_texto: d.generoTexto,
    p_acepta_genero: d.aceptaGenero,
    p_acepta_privacidad: aceptaPrivacidad,
    p_version: VERSION_POLITICA,
  });
  if (error) throw new Error(error.message);
  avisarCambioPerfil();
}

/** Achica la foto a un cuadrado de 320 px (JPG): la más grande se ve a 96 px, así que sobra y pesa poco. */
async function achicar(archivo: File): Promise<Blob> {
  const bmp = await createImageBitmap(archivo);
  const lado = Math.min(bmp.width, bmp.height);
  const lienzo = document.createElement("canvas");
  lienzo.width = lienzo.height = 320;
  const ctx = lienzo.getContext("2d");
  if (!ctx) throw new Error("No se pudo preparar la foto");
  ctx.drawImage(bmp, (bmp.width - lado) / 2, (bmp.height - lado) / 2, lado, lado, 0, 0, 320, 320);
  return new Promise((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo leer la foto"))), "image/jpeg", 0.82));
}

export async function subirFoto(archivo: File, anterior: string | null) {
  if (!/^image\/(jpeg|png|webp)$/.test(archivo.type)) throw new Error("Usa una foto JPG, PNG o WEBP");
  const { data: s } = await supabase.auth.getSession();
  const uid = s.session?.user.id;
  if (!uid) throw new Error("Tu sesión expiró");
  const blob = await achicar(archivo);
  const path = `${uid}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from("avatares").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) throw new Error("No se pudo subir la foto");
  const r = await supabase.rpc("guardar_mi_foto", { p_path: path });
  if (r.error) throw new Error(r.error.message);
  if (anterior) void supabase.storage.from("avatares").remove([anterior]);
  avisarCambioPerfil();
}

export async function quitarFoto(anterior: string | null) {
  const r = await supabase.rpc("guardar_mi_foto", { p_path: null });
  if (r.error) throw new Error(r.error.message);
  if (anterior) void supabase.storage.from("avatares").remove([anterior]);
  avisarCambioPerfil();
}

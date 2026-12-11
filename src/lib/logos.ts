import { queryOptions } from "@tanstack/react-query";
import { exigir } from "./consultas";
import { configurado, supabase } from "./supabase";

/** Logos de las barberías fundadoras que se muestran en la portada. */
export const CUPOS_LOGOS = 20;
export type LogoCliente = { cupo: number; nombre: string; path: string; en_blanco: boolean };

export const urlLogo = (path: string) => supabase.storage.from("logos").getPublicUrl(path).data.publicUrl;

export const qLogos = queryOptions({
  queryKey: ["logos"],
  queryFn: async () => (await exigir<LogoCliente[] | null>(supabase.from("logos_clientes").select("cupo, nombre, path, en_blanco").order("cupo"))) ?? [],
  enabled: configurado,
  staleTime: 5 * 60_000,
  retry: false,
});

/** Achica la imagen (máximo 480 × 160) y la guarda como PNG para conservar la transparencia. */
export async function achicarLogo(archivo: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(archivo.type)) throw new Error("Usa una imagen PNG, JPG o WEBP");
  const bmp = await createImageBitmap(archivo);
  const escala = Math.min(1, 480 / bmp.width, 160 / bmp.height);
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.max(1, Math.round(bmp.width * escala));
  lienzo.height = Math.max(1, Math.round(bmp.height * escala));
  const ctx = lienzo.getContext("2d");
  if (!ctx) throw new Error("No se pudo preparar la imagen");
  ctx.drawImage(bmp, 0, 0, lienzo.width, lienzo.height);
  return new Promise((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo leer la imagen"))), "image/png"));
}

/**
 * Todas las fotos del sitio, en un solo lugar. Viven en public/img, una carpeta por sección.
 *
 * Para cambiar una foto: reemplaza el archivo en public/img con otro del mismo nombre
 * (sin tocar código), o cambia aquí la ruta para usar otro archivo.
 *
 * public/img/
 *   landing/              Portada de Fade Studio (/fade-studio)
 *     portada.jpg         Foto grande del inicio
 *     funciones.jpg       Foto junto a las 8 funciones (solo en computador)
 *     cierre.jpg          Fondo del cierre con WhatsApp
 *   barber-studio-593/    Fotos de Barber Studio 593 (su página y la prueba social de la portada)
 *     corte-1.jpg … corte-4.jpg
 *     dueno.jpg
 */
export const IMG = {
  landing: {
    portada: "/img/landing/portada.jpg",
    funciones: "/img/landing/funciones.jpg",
    cierre: "/img/landing/cierre.jpg",
  },
  barber593: {
    cortes: [
      { src: "/img/barber-studio-593/corte-1.jpg", pie: "Clásico peinado" },
      { src: "/img/barber-studio-593/corte-2.jpg", pie: "Fade con barba" },
      { src: "/img/barber-studio-593/corte-3.jpg", pie: "Diseño lateral" },
      { src: "/img/barber-studio-593/corte-4.jpg", pie: "Degradado texturado" },
    ],
    dueno: "/img/barber-studio-593/dueno.jpg",
  },
} as const;

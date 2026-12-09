/** Bloques grises que ocupan el lugar del contenido. Solo se ven la primera vez, cuando aún no hay nada guardado. */
export default function Silueta({ filas = 3, alto = 68 }: { filas?: number; alto?: number }) {
  return (
    <div className="sk-lista" role="status" aria-label="Cargando">
      {Array.from({ length: filas }, (_, i) => (
        <span key={i} className="sk-bloque" style={{ height: alto }} />
      ))}
    </div>
  );
}

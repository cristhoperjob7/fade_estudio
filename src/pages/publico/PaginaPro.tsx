import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import PubNav from "../../components/PubNav";
import { cargarBarberos } from "../../lib/reserva";
import { urlPagina, useBarberiaPublica, useRutas, useSlug, useTemaPublico } from "../../lib/publico";
import { clp } from "../../lib/dinero";
import { hm } from "../../lib/fecha";
import { iniciales } from "../../components/Avatar";
import { enlaceWhatsapp } from "../../lib/whatsapp";
import type { Barbero } from "../../lib/types";

const IconoWhatsapp = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 21l1.5-4.6A9 9 0 1112 21a9 9 0 01-4.4-1.1z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M8.8 7.4c.3-.3.9-.3 1.1 0l1 2.2c.1.2 0 .5-.2.7l-.5.6c.8 1.500 2 2.600 3.500 3.300l.6-.7c.2-.2.4-.3.7-.2l2.100 1c.3.1.3.5.2.9-.3 1-1.400 1.600-2.400 1.500-3.800-.4-7.200-3.900-7.400-7 0-.9.5-1.700 1.300-2.300z" fill="currentColor" />
  </svg>
);

/** Plantilla Pro «Clásica»: blanco y negro. Portada grande, logo, servicios, fotos de trabajos y mapa. La edita el dueño en Ajustes → Mi página. */
export default function PaginaPro() {
  const slug = useSlug();
  const rutas = useRutas();
  const tema = useTemaPublico();
  const { datos, aj } = useBarberiaPublica();
  const equipo: Barbero[] = useQuery({ queryKey: ["publico", slug, "barberos"], queryFn: () => cargarBarberos(slug), staleTime: 60_000 }).data ?? [];
  const pag = datos?.pagina;
  const portada = urlPagina(pag?.portada_path);
  const logo = urlPagina(pag?.logo_path);
  const fotos = pag?.fotos ?? [];

  const servicios = datos?.servicios ?? [];
  const lugar = [aj.direccion, datos?.comuna].filter(Boolean).join(", ");
  const mapa = lugar ? `https://maps.google.com/maps?q=${encodeURIComponent(`${lugar}, Chile`)}&z=16&output=embed` : "";
  // A Google Maps se entra tocando el propio mapa; este enlace es para navegar con Waze.
  const abrirWaze = `https://waze.com/ul?q=${encodeURIComponent(`${lugar || aj.nombre}, Chile`)}&navigate=yes`;

  return (
    <div className="pb pp pp-home" style={tema}>
      <PubNav inicio />
      {datos && !datos.activa && (
        <p className="pb-aviso-cerrada" role="status">
          Esta barbería no está recibiendo reservas por ahora. Escríbenos por WhatsApp.
        </p>
      )}

      <div className="pp-portada" role="img" aria-label={`Portada de ${aj.nombre}`} style={portada ? { backgroundImage: `url(${portada})` } : undefined} />

      <div className="pp-cuerpo">
        <div className="pp-logo" aria-hidden="true">
          {logo ? <img src={logo} alt="" /> : <span>{iniciales(aj.nombre)}</span>}
        </div>
        <h1 className="pp-nombre">{aj.nombre}</h1>
        {pag?.descripcion && <p className="pp-desc">{pag.descripcion}</p>}
        <Link to={rutas.reservar} className="pp-reservar-uno">
          Reservar hora
        </Link>

        <section id="servicios" className="pp-sec">
          <h2>Servicios</h2>
          <ul className="pp-servicios">
            {servicios.map((s) => (
              <li key={s.id}>
                <b>{s.nombre}</b>
                <i aria-hidden="true" />
                <small>{s.duracion_min} min</small>
                <span className="pp-precio">
                  {s.precio_promo !== null && <s>{clp(s.precio)}</s>}
                  {clp(s.precio_promo ?? s.precio)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {fotos.length > 0 && (
          <section id="trabajos" className="pp-sec">
            <h2>Trabajos</h2>
            <ul className="pp-galeria">
              {fotos.map((f, n) => (
                <li key={f}>
                  <img src={urlPagina(f) ?? ""} alt={`Trabajo ${n + 1} de ${aj.nombre}`} loading="lazy" />
                </li>
              ))}
            </ul>
          </section>
        )}

        {equipo.length > 1 && (
          <section id="equipo" className="pp-sec">
            <h2>Equipo</h2>
            <ul className="pp-equipo">
              {equipo.map((b) => (
                <li key={b.id}>
                  <span>{b.iniciales || iniciales(b.nombre)}</span>
                  {b.nombre}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section id="llegar" className="pp-sec">
          <h2>Cómo llegar</h2>
          {mapa && <iframe className="pp-mapa" title={`Mapa de ${aj.nombre}`} src={mapa} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />}
          <p className="pp-dir">
            {lugar && <span>{lugar}</span>}
            <span>Todos los días · {hm(aj.hora_apertura)} a {hm(aj.hora_cierre)}</span>
          </p>
          <div className="pp-links">
            <a className="pp-pildora pp-waze" href={abrirWaze} target="_blank" rel="noreferrer" aria-label="Abrir con Waze">
              Abrir con <img src="/img/waze.png" alt="" width="28" height="28" />
            </a>
            {aj.whatsapp && (
              <a className="pp-wsp" href={enlaceWhatsapp(aj.whatsapp, "Hola, quiero consultar por una hora")} target="_blank" rel="noreferrer">
                <IconoWhatsapp />
                <span>¿Alguna duda? Haz clic para escribirnos</span>
              </a>
            )}
          </div>
        </section>
      </div>

      <div className="pp-fijo">
        <Link to={rutas.reservar} className="pp-reservar">
          Reservar hora
        </Link>
      </div>
    </div>
  );
}

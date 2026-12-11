import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import PubNav from "../../components/PubNav";
import MapaConPermiso from "../../components/MapaConPermiso";
import { urlPagina, useBarberiaPublica, useRutas, useSlug, useTemaPublico } from "../../lib/publico";
import { clp } from "../../lib/dinero";
import { hm } from "../../lib/fecha";
import { iniciales } from "../../components/Avatar";
import { enlaceWhatsapp } from "../../lib/whatsapp";
import { enlaceRed, estaAbierto, useExtraPublico } from "../../lib/paginaExtra";

const IconoWhatsapp = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 21l1.5-4.6A9 9 0 1112 21a9 9 0 01-4.4-1.1z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M8.8 7.4c.3-.3.9-.3 1.1 0l1 2.2c.1.2 0 .5-.2.7l-.5.6c.8 1.500 2 2.600 3.500 3.300l.6-.7c.2-.2.4-.3.7-.2l2.100 1c.3.1.3.5.2.9-.3 1-1.400 1.600-2.400 1.500-3.800-.4-7.200-3.900-7.400-7 0-.9.5-1.700 1.300-2.300z" fill="currentColor" />
  </svg>
);

const sinMovimiento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Carrusel con flechas y bordes que se difuminan cuando hay más para ver a un lado. */
function Carrusel({ clase, children }: { clase: string; children: ReactNode }) {
  const ref = useRef<HTMLUListElement>(null);
  const [lado, setLado] = useState({ izq: false, der: false });
  const medir = useCallback(() => {
    const e = ref.current;
    if (!e) return;
    setLado({ izq: e.scrollLeft > 8, der: e.scrollLeft + e.clientWidth < e.scrollWidth - 8 });
  }, []);
  useEffect(() => {
    medir();
    const e = ref.current;
    if (!e) return;
    const o = new ResizeObserver(medir);
    o.observe(e);
    return () => o.disconnect();
  }, [medir, children]);
  const mover = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * Math.max(200, ref.current.clientWidth * 0.8), behavior: sinMovimiento() ? "auto" : "smooth" });
  return (
    <div className={`pq-car${lado.izq ? " m-izq" : ""}${lado.der ? " m-der" : ""}`}>
      <ul ref={ref} className={`pq-carrusel ${clase}`} onScroll={medir}>
        {children}
      </ul>
      {lado.izq && (
        <button type="button" className="pq-fl pq-fl-izq" aria-label="Ver anteriores" onClick={() => mover(-1)}>
          ‹
        </button>
      )}
      {lado.der && (
        <button type="button" className="pq-fl pq-fl-der" aria-label="Ver más" onClick={() => mover(1)}>
          ›
        </button>
      )}
    </div>
  );
}

/** Plantilla Pro (blanco y negro): portada grande, barberos en carrusel con «Reservar con…», trabajos, reseña y mapa. La edita el dueño en Ajustes → Mi página. */
export default function PaginaPro() {
  const slug = useSlug();
  const rutas = useRutas();
  const tema = useTemaPublico();
  const { datos, aj } = useBarberiaPublica();
  const eq = useExtraPublico(slug, Boolean(datos));
  const extra = eq?.extra;
  const barberos = eq?.barberos ?? [];
  const oculta = (c: string) => extra?.ocultas.includes(c) ?? false;
  const pag = datos?.pagina;
  const portada = urlPagina(pag?.portada_path);
  const logo = urlPagina(pag?.logo_path);
  const fotos = pag?.fotos ?? [];

  const servicios = datos?.servicios ?? [];
  const lugar = [aj.direccion, datos?.comuna].filter(Boolean).join(", ");
  const mapa = lugar ? `https://maps.google.com/maps?q=${encodeURIComponent(`${lugar}, Chile`)}&z=16&output=embed` : "";
  // A Google Maps se entra tocando el propio mapa; este enlace es para navegar con Waze.
  const abrirWaze = `https://waze.com/ul?q=${encodeURIComponent(`${lugar || aj.nombre}, Chile`)}&navigate=yes`;
  const abierto = datos ? estaAbierto(aj.hora_apertura, aj.hora_cierre) : false;
  const reservarCon = (id: string) => `${rutas.reservar}?barbero=${id}`;

  const cifras = [
    extra?.anios ? { n: `+${extra.anios}`, t: extra.anios === 1 ? "año" : "años" } : null,
    extra?.cortes ? { n: `+${extra.cortes.toLocaleString("es-CL")}`, t: "cortes" } : null,
  ].filter((x): x is { n: string; t: string } => x !== null);
  const redes = (["instagram", "tiktok", "facebook"] as const)
    .map((r) => ({ r, href: enlaceRed(r, extra?.[r] ?? "") }))
    .filter((x) => x.href);

  return (
    <div className="pb pp pq-home" style={tema}>
      <PubNav inicio />
      {datos && !datos.activa && (
        <p className="pb-aviso-cerrada" role="status">
          Esta barbería no está recibiendo reservas por ahora. Escríbenos por WhatsApp.
        </p>
      )}

      <header className="pq-hero" style={portada ? { backgroundImage: `url(${portada})` } : undefined} role="img" aria-label={`Portada de ${aj.nombre}`}>
        <div className="pq-hero-top">
          <span className="pq-logo" aria-hidden="true">
            {logo ? <img src={logo} alt="" /> : <span>{iniciales(aj.nombre)}</span>}
          </span>
          {datos && (
            <span className="pq-estado">
              <i className={abierto ? "on" : ""} />
              {abierto ? `Abierto · cierra ${hm(aj.hora_cierre)}` : `Cerrado · abre ${hm(aj.hora_apertura)}`}
            </span>
          )}
        </div>
        <div className="pq-hero-txt">
          {lugar && <small className="pq-kicker">{datos?.comuna ? `Barbería · ${datos.comuna}` : "Barbería"}</small>}
          <h1 className="pq-nombre">{aj.nombre}</h1>
          {(extra?.titular || pag?.descripcion) && <p className="pq-desc">{extra?.titular || pag?.descripcion}</p>}
          <div className="pq-botones">
            <Link to={rutas.reservar} className="pq-btn pq-btn-lleno">
              Reservar hora
            </Link>
            <a
              href="#servicios"
              className="pq-btn pq-btn-borde"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById("servicios")?.scrollIntoView({ behavior: sinMovimiento() ? "auto" : "smooth", block: "start" });
              }}
            >
              Servicios
            </a>
          </div>
        </div>
      </header>

      <div className="pq-cuerpo">
        {!oculta("cifras") && cifras.length > 0 && (
          <ul className="pq-cifras" style={{ gridTemplateColumns: `repeat(${cifras.length}, 1fr)` }}>
            {cifras.map((c) => (
              <li key={c.t}>
                <b>{c.n}</b>
                <span>{c.t}</span>
              </li>
            ))}
          </ul>
        )}

        {extra?.titular && pag?.descripcion && <p className="pq-sobre">{pag.descripcion}</p>}

        <section id="servicios" className="pq-sec">
          <small className="pq-kicker">Servicios</small>
          <h2>Elige tu corte</h2>
          <ul className="pq-servicios">
            {servicios.map((s) => (
              <li key={s.id}>
                <Link to={`${rutas.reservar}?servicio=${s.id}`}>
                  <span className="pq-serv-n">
                    <b>{s.nombre}</b>
                    <small>{s.duracion_min} min</small>
                  </span>
                  <span className="pq-precio">
                    {s.precio_promo !== null && <s>{clp(s.precio)}</s>}
                    {clp(s.precio_promo ?? s.precio)}
                  </span>
                  <span className="pq-flecha" aria-hidden="true">
                    ›
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {!oculta("equipo") && barberos.length > 0 && (
          <section id="equipo" className="pq-sec pq-ancho">
            <div className="pq-cab">
              <small className="pq-kicker">Equipo</small>
              <h2>Conoce a tus barberos</h2>
            </div>
            <Carrusel clase="pq-barberos">
              {barberos.map((b) => {
                const foto = urlPagina(b.foto_path);
                return (
                  <li key={b.id} className="pq-barbero">
                    <div className="pq-bfoto">
                      {foto ? <img src={foto} alt={`Foto de ${b.nombre}`} className="pq-bimg" decoding="async" /> : <span>{b.iniciales || iniciales(b.nombre)}</span>}
                      {b.especialidad && <em>{b.especialidad}</em>}
                    </div>
                    <div className="pq-binfo">
                      <h3>{b.nombre}</h3>
                      {b.descripcion && <p>{b.descripcion}</p>}
                      <Link to={reservarCon(b.id)} className="pq-btn pq-btn-lleno">
                        Reservar con {b.nombre}
                      </Link>
                    </div>
                  </li>
                );
              })}
            </Carrusel>
          </section>
        )}

        {!oculta("trabajos") && fotos.length > 0 && (
          <section id="trabajos" className="pq-sec pq-ancho">
            <div className="pq-cab">
              <small className="pq-kicker">Trabajos</small>
              <h2>Resultados reales</h2>
            </div>
            <Carrusel clase="pq-fotos">
              {fotos.map((f, n) => (
                <li key={f}>
                  <img src={urlPagina(f) ?? ""} alt={`Trabajo ${n + 1} de ${aj.nombre}`} loading="lazy" />
                </li>
              ))}
            </Carrusel>
          </section>
        )}

        {!oculta("resena") && extra?.resena_texto && (
          <section className="pq-sec">
            <figure className="pq-resena">
              <span aria-label="5 estrellas">★★★★★</span>
              <blockquote>“{extra.resena_texto}”</blockquote>
              {extra.resena_autor && <figcaption>{extra.resena_autor}</figcaption>}
            </figure>
          </section>
        )}

        <section id="llegar" className="pq-sec">
          <small className="pq-kicker">Cómo llegar</small>
          <h2>Te esperamos</h2>
          {mapa && <MapaConPermiso src={mapa} titulo={`Mapa de ${aj.nombre}`} />}
          <p className="pq-dir">
            {lugar && <span>{lugar}</span>}
            <span>Todos los días · {hm(aj.hora_apertura)} a {hm(aj.hora_cierre)}</span>
          </p>
          <div className="pq-links">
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
          {!oculta("redes") && redes.length > 0 && (
            <p className="pq-redes">
              {redes.map((x) => (
                <a key={x.r} href={x.href} target="_blank" rel="noreferrer">
                  {x.r === "instagram" ? "Instagram" : x.r === "tiktok" ? "TikTok" : "Facebook"}
                </a>
              ))}
            </p>
          )}
          <p className="pq-redes">
            <a href="/privacidad" target="_blank" rel="noreferrer">
              Política de Privacidad
            </a>
          </p>
        </section>
      </div>
    </div>
  );
}

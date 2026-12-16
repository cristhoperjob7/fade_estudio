import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import PubNav from "../../components/PubNav";
import { anotarListaEspera, cargarBarberos, cargarHoras, crearReserva, diasTexto, textoError, ultimaCitaCliente } from "../../lib/reserva";
import { useBarberiaPublica, useRutas, useSlug, useEsPlantilla, useTemaPublico } from "../../lib/publico";
import NoEncontrada from "./NoEncontrada";
import CampoWhatsapp from "../../components/CampoWhatsapp";
import { urlFoto } from "../../lib/perfil";
import CasillaPrivacidad from "../../components/CasillaPrivacidad";
import { registrarConsentimiento } from "../../lib/privacidad";
import { precioPara, esDiaPromo } from "../../lib/precios";
import { clp } from "../../lib/dinero";
import { fechaCorta, fechaLarga, hm, hoyChile, minutosChile, sumarDias } from "../../lib/fecha";
import { enlaceWhatsapp, normalizarTelefono } from "../../lib/whatsapp";
import type { UltimaCita } from "../../lib/reserva";
import type { Barbero, Servicio } from "../../lib/types";

type Paso = "servicio" | "barbero" | "hora" | "datos";
const TITULO: Record<Paso, string> = {
  servicio: "¿Qué te vas a hacer?",
  barbero: "¿Con quién?",
  hora: "Elige día y hora",
  datos: "Tus datos",
};

export default function Reservar() {
  const slug = useSlug();
  const rutas = useRutas();
  const tema = useTemaPublico();
  const plantilla = useEsPlantilla();
  const { datos, estado: estadoDatos, aj } = useBarberiaPublica();
  const navegar = useNavigate();
  const hoy = hoyChile();

  const servicios: Servicio[] | null = datos ? datos.servicios : null;
  const rBarberos = useQuery({ queryKey: ["publico", slug, "barberos"], queryFn: () => cargarBarberos(slug), enabled: Boolean(datos?.activa), staleTime: 60_000 });
  const barberos: Barbero[] | null = rBarberos.data ?? null;
  const [falla, setFalla] = useState("");

  const [servicioElegido, setServicio] = useState<Servicio | null>(null);
  const [barbero, setBarbero] = useState<string | null>(null); // null = cualquiera
  const [fecha, setFecha] = useState(hoy);
  const [horas, setHoras] = useState<number[] | null>(null);
  const [hora, setHora] = useState<number | null>(null);
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [pasoElegido, setPaso] = useState<Paso | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [espera, setEspera] = useState<"cerrada" | "form" | "lista">("cerrada");
  const [esperaNombre, setEsperaNombre] = useState("");
  const [esperaTel, setEsperaTel] = useState("");
  const [esperaError, setEsperaError] = useState("");
  const [esperaOcupado, setEsperaOcupado] = useState(false);

  const [busqueda] = useSearchParams();
  const barberoPedido = busqueda.get("barbero");
  const servicioPedido = busqueda.get("servicio");
  // «¿Eres cliente frecuente?»: solo si no llegó con un servicio o barbero ya elegido.
  const [modo, setModo] = useState<"pregunta" | "telefono" | "resultado" | "listo">(servicioPedido || barberoPedido ? "listo" : "pregunta");
  const [frecTel, setFrecTel] = useState("");
  const [frecNombre, setFrecNombre] = useState("");
  const [acepta, setAcepta] = useState(false);
  const [aceptaEspera, setAceptaEspera] = useState(false);
  const [frecError, setFrecError] = useState("");
  const [frecBuscando, setFrecBuscando] = useState(false);
  const [ultima, setUltima] = useState<UltimaCita | null>(null);
  useEffect(() => {
    if (rBarberos.data?.length === 1) setBarbero(rBarberos.data[0].id);
    // «Reservar con Carlos» en la página Pro llega con ?barbero=<id>
    else if (barberoPedido && rBarberos.data?.some((b) => b.id === barberoPedido)) setBarbero(barberoPedido);
  }, [rBarberos.data, barberoPedido]);
  useEffect(() => {
    if (rBarberos.error) setFalla(textoError(rBarberos.error));
  }, [rBarberos.error]);

  useEffect(() => {
    if (estadoDatos === "error") setFalla("No pudimos conectar. Revisa tu internet e inténtalo de nuevo.");
  }, [estadoDatos]);

  // Si el cliente llega desde la página con un servicio o un barbero ya elegido, ese paso se salta.
  const servicioFijo = servicioPedido ? servicios?.find((s) => s.id === servicioPedido) ?? null : null;
  const barberoFijo = Boolean(barberoPedido && barberos && barberos.length > 1 && barberos.some((b) => b.id === barberoPedido));
  const hayVariosBarberos = Boolean(barberos && barberos.length > 1);
  const pasos: Paso[] = useMemo(
    () => [...(servicioFijo ? [] : ["servicio" as const]), ...(hayVariosBarberos && !barberoFijo ? ["barbero" as const] : []), "hora", "datos"],
    [servicioFijo, hayVariosBarberos, barberoFijo],
  );
  // Todo se calcula al dibujar (sin efectos): así no se alcanza a ver un paso que se salta.
  const servicio = servicioElegido ?? servicioFijo;
  const paso: Paso = pasoElegido && pasos.includes(pasoElegido) ? pasoElegido : pasos[0];
  const idx = Math.max(0, pasos.indexOf(paso));

  const dias = useMemo(() => Array.from({ length: aj.dias_agenda + 1 }, (_, i) => sumarDias(hoy, i)), [aj.dias_agenda, hoy]);

  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    if (paso !== "hora" || !servicio || barberos === null) return;
    let vivo = true;
    setHoras(null);
    setHora(null);
    cargarHoras(slug, fecha, servicio.id, barbero)
      .then((h) => vivo && setHoras(h))
      .catch((e) => {
        if (!vivo) return;
        setHoras([]);
        setError(textoError(e));
      });
    return () => {
      vivo = false;
    };
  }, [paso, fecha, servicio, barbero, recarga, barberos]);

  const buscarFrecuente = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!normalizarTelefono(frecTel)) return setFrecError("Escribe los 8 números de tu WhatsApp.");
    if (frecNombre.trim().length < 2) return setFrecError("Escribe tu primer nombre.");
    setFrecBuscando(true);
    setFrecError("");
    try {
      setUltima(await ultimaCitaCliente(slug, frecTel, frecNombre));
      setModo("resultado");
    } catch (err) {
      setFrecError(textoError(err));
    }
    setFrecBuscando(false);
  };
  const ultimaServicio = ultima?.servicio_id ? servicios?.find((x) => x.id === ultima.servicio_id) ?? null : null;
  const repetirUltima = () => {
    const s = ultima?.servicio_id ? servicios?.find((x) => x.id === ultima.servicio_id) : null;
    setTelefono(frecTel);
    if (ultima?.nombre) setNombre(ultima.nombre);
    if (s) {
      setServicio(s);
      if (ultima?.barbero_id && barberos?.some((b) => b.id === ultima.barbero_id)) setBarbero(ultima.barbero_id);
      setPaso("hora");
    }
    setModo("listo");
    window.scrollTo({ top: 0 });
  };
  const elegirOtra = () => {
    setTelefono(frecTel);
    if (ultima?.nombre) setNombre(ultima.nombre);
    setModo("listo");
    window.scrollTo({ top: 0 });
  };

  const ir = (p: Paso) => {
    setError("");
    setPaso(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const siguiente = () => ir(pasos[idx + 1]);
  const atras = () => ir(pasos[idx - 1]);

  const precio = servicio ? precioPara(servicio, fecha) : 0;
  const nombreBarbero = barbero ? barberos?.find((b) => b.id === barbero)?.nombre : null;

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!servicio || hora === null) return;
    setError("");
    if (nombre.trim().length < 2) return setError("Escribe tu nombre.");
    if (!normalizarTelefono(telefono)) return setError("Escribe los 8 números de tu WhatsApp, por ejemplo 1234 5678.");
    if (!acepta) return setError("Marca que leíste la Política de Privacidad.");
    setEnviando(true);
    try {
      await registrarConsentimiento("privacidad", true, "reserva");
      const r = await crearReserva({ slug, servicio: servicio.id, barbero, fecha, inicio: hora, nombre: nombre.trim(), telefono });
      navegar(rutas.reserva(r.codigo, r.token), { replace: true });
    } catch (err) {
      const m = textoError(err);
      setError(m);
      if (/ya no está disponible/i.test(m)) {
        setRecarga((n) => n + 1);
        setPaso("hora");
      }
    } finally {
      setEnviando(false);
    }
  };

  const cerrada = datos !== null && !datos.activa;
  const cargando = !falla && !cerrada && (servicios === null || barberos === null);
  if (estadoDatos === "no_existe") return <NoEncontrada />;
  const sinBarberos = barberos !== null && barberos.length === 0;

  return (
    <div className={`pb${plantilla ? " pp" : ""}`} style={tema}>
      <PubNav />
      <main className="pb-w pb-flujo">
        {falla ? (
          <div className="pb-caja">
            <h1 className="pb-t1">No pudimos cargar la reserva</h1>
            <p className="pb-p">{falla}</p>
            <a className="pb-btn pb-btn-azul" href={enlaceWhatsapp(aj.whatsapp, "Hola, quiero reservar una hora")} target="_blank" rel="noreferrer">
              Reservar por WhatsApp
            </a>
          </div>
        ) : cerrada ? (
          <div className="pb-caja">
            <h1 className="pb-t1">Reservas online no disponibles</h1>
            <p className="pb-p">Esta barbería no está recibiendo reservas por ahora. Escríbenos por WhatsApp.</p>
            <a className="pb-btn pb-btn-azul" href={enlaceWhatsapp(aj.whatsapp, "Hola, quiero reservar una hora")} target="_blank" rel="noreferrer">
              Reservar por WhatsApp
            </a>
          </div>
        ) : cargando ? (
          <p className="pb-p">Cargando…</p>
        ) : sinBarberos ? (
          <div className="pb-caja">
            <h1 className="pb-t1">Reservas online no disponibles</h1>
            <p className="pb-p">Por ahora no hay barberos con agenda abierta. Escríbenos y te ayudamos.</p>
            <a className="pb-btn pb-btn-azul" href={enlaceWhatsapp(aj.whatsapp, "Hola, quiero reservar una hora")} target="_blank" rel="noreferrer">
              Escribir por WhatsApp
            </a>
          </div>
        ) : (
          modo !== "listo" ? (
            <>
              {modo === "pregunta" && (
                <>
                  <h1 className="pb-t1">¿Eres cliente frecuente?</h1>
                  <p className="pb-p">Si ya te atendimos antes, te ahorramos pasos y repites tu último servicio.</p>
                  <div className="pb-opciones">
                    <button type="button" className="pb-btn pb-btn-azul pb-ancho" onClick={() => setModo("telefono")}>
                      Sí, ya vine antes
                    </button>
                    <button type="button" className="pb-btn pb-btn-borde pb-ancho" onClick={() => setModo("listo")}>
                      No, es mi primera vez
                    </button>
                  </div>
                </>
              )}
              {modo === "telefono" && (
                <form className="pb-form" onSubmit={buscarFrecuente} noValidate>
                  <h1 className="pb-t1">¿Con qué WhatsApp reservaste?</h1>
                  <label className="pb-campo">
                    Tu WhatsApp
                    <CampoWhatsapp valor={frecTel} onCambio={setFrecTel} />
                  </label>
                  <label className="pb-campo">
                    Tu primer nombre
                    <input value={frecNombre} onChange={(e) => setFrecNombre(e.target.value)} autoComplete="given-name" maxLength={40} placeholder="Como lo escribiste al reservar" />
                  </label>
                  {frecError && (
                    <p className="pb-error" role="alert">
                      {frecError}
                    </p>
                  )}
                  <button className="pb-btn pb-btn-azul pb-ancho" disabled={frecBuscando}>
                    {frecBuscando ? "Buscando…" : "Buscar mi última cita"}
                  </button>
                  <button type="button" className="pb-btn pb-btn-borde pb-ancho" onClick={() => setModo("pregunta")}>
                    Atrás
                  </button>
                </form>
              )}
              {modo === "resultado" && (
                <>
                  {ultima ? (
                    <>
                      <h1 className="pb-t1">Hola de nuevo, {ultima.nombre}</h1>
                      <div className="pm-card">
                        <span className="pm-foto">
                          {urlFoto(ultima.barbero_foto) ? <img src={urlFoto(ultima.barbero_foto) ?? ""} alt="" /> : <b>{(ultima.barbero_nombre ?? "?").trim().charAt(0).toUpperCase()}</b>}
                        </span>
                        <span className="pm-datos">
                          <small>Tu última vez</small>
                          <b>{ultima.servicio_nombre}</b>
                          <small>
                            {ultima.barbero_nombre ? `con ${ultima.barbero_nombre}` : ""}
                            {ultimaServicio ? `${ultima.barbero_nombre ? " · " : ""}${ultimaServicio.duracion_min} min` : ""}
                          </small>
                        </span>
                        {ultimaServicio && <span className="pm-precio">{clp(precioPara(ultimaServicio, hoy))}</span>}
                      </div>
                      {ultima.servicio_id ? (
                        <button type="button" className="pm-principal" onClick={repetirUltima}>
                          <span>Repetir esta cita</span>
                          <span aria-hidden="true">→</span>
                        </button>
                      ) : (
                        <p className="pb-p">Ese servicio ya no está disponible, pero tus datos quedan listos.</p>
                      )}
                      <button type="button" className="pm-enlace" onClick={elegirOtra}>
                        Elegir otra cosa
                      </button>
                    </>
                  ) : (
                    <>
                      <h1 className="pb-t1">No encontramos citas con esos datos</h1>
                      <p className="pb-p">Puede que hayas reservado con otro WhatsApp o con otro nombre. Reserva normalmente y quedarás registrado.</p>
                      <button type="button" className="pb-btn pb-btn-azul pb-ancho" onClick={elegirOtra}>
                        Reservar como cliente nuevo
                      </button>
                    </>
                  )}
                </>
              )}
            </>
          ) : (
          <>
            <div className="pb-prog" aria-label={`Paso ${idx + 1} de ${pasos.length}`}>
              <span className="pb-prog-t">
                Paso {idx + 1} de {pasos.length}
              </span>
              <div className="pb-prog-b">
                <i style={{ width: `${((idx + 1) / pasos.length) * 100}%` }} />
              </div>
            </div>
            <h1 key={paso} className="pb-t1">{TITULO[paso]}</h1>

            {paso === "servicio" && (
              <ul className="pb-opciones">
                {(servicios ?? []).map((s) => {
                  const promo = s.precio_promo !== null;
                  return (
                    <li key={s.id}>
                      <button
                        className={`pb-op ${servicio?.id === s.id ? "on" : ""}`}
                        onClick={() => {
                          setServicio(s);
                          setHora(null);
                        }}
                      >
                        <span className="pb-op-n">
                          {s.nombre}
                          <small>
                            {s.duracion_min} min
                            {promo ? ` · oferta ${diasTexto(s.dias_promo, true)}` : ""}
                          </small>
                        </span>
                        <span className="pb-op-p">
                          {promo && <s>{clp(s.precio)}</s>}
                          <b>{clp(s.precio_promo ?? s.precio)}</b>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {paso === "barbero" && (
              <ul className="pb-opciones">
                <li>
                  <button className={`pb-op ${barbero === null ? "on" : ""}`} onClick={() => setBarbero(null)}>
                    <span className="pb-op-n">
                      Cualquiera disponible
                      <small>Te asignamos al primero que tenga la hora</small>
                    </span>
                  </button>
                </li>
                {(barberos ?? []).map((b) => (
                  <li key={b.id}>
                    <button className={`pb-op ${barbero === b.id ? "on" : ""}`} onClick={() => setBarbero(b.id)}>
                      <span className="pb-op-ini">{b.iniciales || b.nombre.slice(0, 2).toUpperCase()}</span>
                      <span className="pb-op-n">{b.nombre}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {paso === "hora" && servicio && (
              <>
                <div className="pb-dias" role="listbox" aria-label="Día">
                  {dias.map((d) => (
                    <button key={d} role="option" aria-selected={d === fecha} className={d === fecha ? "on" : ""} onClick={() => {
                      setFecha(d);
                      setEspera("cerrada");
                    }}>
                      <small>{fechaCorta(d).split(" ")[0]}</small>
                      <b>{fechaCorta(d).split(" ")[1]}</b>
                      {esDiaPromo(servicio, d) && <em>oferta</em>}
                    </button>
                  ))}
                </div>
                <p className="pb-p pb-cap">{fechaLarga(fecha)}</p>
                {horas === null ? (
                  <p className="pb-p">Buscando horas…</p>
                ) : horas.length === 0 ? (
                  <div className="pb-vacio">
                    <span>{fecha === hoy && minutosChile() + servicio.duracion_min > aj.hora_cierre ? "Por hoy ya no hay atención. Elige otro día." : "No quedan horas este día. Prueba con otro."}</span>
                    {fecha === hoy && minutosChile() + servicio.duracion_min > aj.hora_cierre ? null : espera === "lista" ? (
                      <span>Listo, te avisaremos si se libera una hora este día.</span>
                    ) : espera === "form" ? (
                      <form
                        className="pb-form"
                        noValidate
                        onSubmit={async (ev) => {
                          ev.preventDefault();
                          if (!aceptaEspera) return setEsperaError("Marca que leíste la Política de Privacidad.");
                          setEsperaOcupado(true);
                          setEsperaError("");
                          try {
                            await registrarConsentimiento("privacidad", true, "espera");
                            await anotarListaEspera({ slug, servicio: servicio.id, barbero, fecha, nombre: esperaNombre, telefono: esperaTel });
                            setEspera("lista");
                          } catch (err) {
                            setEsperaError(textoError(err));
                          }
                          setEsperaOcupado(false);
                        }}
                      >
                        <label className="pb-campo">
                          Tu nombre
                          <input value={esperaNombre} onChange={(ev) => setEsperaNombre(ev.target.value)} maxLength={60} autoComplete="name" />
                        </label>
                        <label className="pb-campo">
                          Tu celular
                          <CampoWhatsapp valor={esperaTel} onCambio={setEsperaTel} />
                        </label>
                        <CasillaPrivacidad marcada={aceptaEspera} onCambio={setAceptaEspera} />
                        {esperaError && <span role="alert">{esperaError}</span>}
                        <button className="pb-btn pb-btn-azul" disabled={esperaOcupado || !aceptaEspera}>
                          {esperaOcupado ? "Anotando…" : "Avisarme si se libera"}
                        </button>
                      </form>
                    ) : (
                      <button type="button" className="pb-btn pb-btn-borde" onClick={() => setEspera("form")}>
                        Avisarme si se libera una hora
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="pb-horas">
                    {horas.map((h) => (
                      <button key={h} className={h === hora ? "on" : ""} onClick={() => setHora(h)}>
                        {hm(h)}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {paso === "datos" && servicio && hora !== null && (
              <form onSubmit={enviar} className="pb-form" noValidate>
                <div className="pb-resumen">
                  <div>
                    <small>Servicio</small>
                    <b>{servicio.nombre}</b>
                  </div>
                  <div>
                    <small>Día y hora</small>
                    <b className="cap">
                      {fechaLarga(fecha)}, {hm(hora)}
                    </b>
                  </div>
                  {nombreBarbero && (
                    <div>
                      <small>Barbero</small>
                      <b>{nombreBarbero}</b>
                    </div>
                  )}
                  <div>
                    <small>Total</small>
                    <b className="pb-total">{clp(precio)}</b>
                  </div>
                </div>
                <label className="pb-campo">
                  Tu nombre
                  <input value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" maxLength={80} placeholder="Nombre y apellido" />
                </label>
                <label className="pb-campo">
                  Tu WhatsApp
                  <CampoWhatsapp valor={telefono} onCambio={setTelefono} />
                  <small>Te avisamos por aquí cuando confirmemos tu hora.</small>
                </label>
                <CasillaPrivacidad marcada={acepta} onCambio={setAcepta} />
                {error && (
                  <p className="pb-error" role="alert">
                    {error}
                  </p>
                )}
                <button className="pb-btn pb-btn-azul pb-ancho" disabled={enviando || !acepta}>
                  {enviando ? "Guardando tu hora…" : "Continuar al pago"}
                </button>
                <p className="pb-p pb-peq">Guardamos tu hora unos minutos mientras pagas por transferencia.</p>
              </form>
            )}

            {paso !== "datos" && error && (
              <p className="pb-error" role="alert">
                {error}
              </p>
            )}

            {paso !== "datos" && (
              <div className="pb-pie-flujo">
                {idx > 0 ? (
                  <button className="pb-btn pb-btn-borde" onClick={atras}>
                    Atrás
                  </button>
                ) : (
                  <Link state={{ volver: true }} className="pb-btn pb-btn-borde" to={rutas.inicio}>
                    Cancelar
                  </Link>
                )}
                <button
                  className="pb-btn pb-btn-azul"
                  disabled={(paso === "servicio" && !servicio) || (paso === "hora" && hora === null)}
                  onClick={siguiente}
                >
                  Continuar
                </button>
              </div>
            )}
            {paso === "datos" && (
              <div className="pb-pie-flujo pb-solo">
                <button className="pb-btn pb-btn-borde" onClick={atras}>
                  Atrás
                </button>
              </div>
            )}
          </>
          )
        )}
      </main>
      {datos?.plan === "basico" && <p className="pb-marca-fs">Hecho con Fade Studio</p>}
    </div>
  );
}

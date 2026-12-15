import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../lib/auth";
import { exigir, refrescar } from "../lib/consultas";
import { supabase } from "../lib/supabase";
import { cargarBarberos, cargarHoras, crearReserva, textoError } from "../lib/reserva";
import type { DatosPublicos } from "../lib/publico";
import { diaSemana, fechaLarga, hm, hoyChile, sumarDias } from "../lib/fecha";
import { clp } from "../lib/dinero";
import { normalizarTelefono } from "../lib/whatsapp";
import { coincide, Resaltar } from "../lib/buscar";
import { centrarCampo, useBloquearFondo } from "../lib/bloquear";
import { useToast } from "./Toast";
import Icon from "./Icon";
import CampoWhatsapp from "./CampoWhatsapp";
import "../styles/nueva-reserva.css";

/** true en tablet y computador: ahí la reserva se muestra en una sola pantalla de tres columnas. */
function useAncha() {
  const q = "(min-width: 700px) and (min-height: 520px)";
  const [v, setV] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const f = () => setV(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return v;
}

type Paso = "servicio" | "barbero" | "cuando" | "cliente" | "listo";
const DIA3 = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

/**
 * Reserva para clientes que llegan o llaman, paso a paso: al elegir algo avanza solo.
 * Usa el mismo camino que la página pública (horas libres reales, sin choques) y queda «por confirmar pago».
 */
export default function NuevaReservaRapida({ onCerrar }: { onCerrar: () => void }) {
  const { barberia } = useAuth();
  const avisar = useToast();
  const slug = barberia?.slug ?? "";
  const hoy = hoyChile();
  const [paso, setPaso] = useState<Paso>("servicio");
  const [atras, setAtras] = useState(false);
  const [q, setQ] = useState("");
  const [servicio, setServicio] = useState("");
  const [barbero, setBarbero] = useState<string | null>(null);
  const [fecha, setFecha] = useState(hoy);
  const [hora, setHora] = useState<number | null>(null);
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [confirmada, setConfirmada] = useState(true);
  const [creada, setCreada] = useState<{ hora: number } | null>(null);
  const tira = useRef<HTMLDivElement>(null);
  useBloquearFondo();
  const ancha = useAncha();
  const raiz = useRef<HTMLDivElement>(null);
  const [saliendo, setSaliendo] = useState(false);
  const salir = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return onCerrar();
    setSaliendo(true);
    window.setTimeout(onCerrar, 330);
  };
  const salirRef = useRef(salir);
  salirRef.current = salir;
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && salirRef.current();
    window.addEventListener("keydown", tecla);
    // En iPhone el teclado tapa lo de abajo: se ajusta al área visible.
    const vv = window.visualViewport;
    const el = raiz.current;
    const ajustar = () => {
      if (!vv || !el) return;
      el.style.height = `${vv.height}px`;
      el.style.top = `${vv.offsetTop}px`;
    };
    vv?.addEventListener("resize", ajustar);
    vv?.addEventListener("scroll", ajustar);
    return () => {
      window.removeEventListener("keydown", tecla);
      vv?.removeEventListener("resize", ajustar);
      vv?.removeEventListener("scroll", ajustar);
    };
  }, []);

  const datos = useQuery({
    queryKey: ["publico", slug, "datos"],
    enabled: Boolean(slug),
    queryFn: async () => (await exigir<DatosPublicos | null>(supabase.rpc("datos_publicos", { p_slug: slug }))) ?? null,
  }).data;
  const servicios = (datos?.servicios ?? []).filter((s) => s.activo);
  const barberos = useQuery({ queryKey: ["publico", slug, "barberos"], enabled: Boolean(slug), queryFn: () => cargarBarberos(slug) }).data ?? [];
  const horas = useQuery({
    queryKey: ["publico", slug, "horas", fecha, servicio, barbero],
    enabled: Boolean(slug && servicio && (paso === "cuando" || ancha)),
    queryFn: () => cargarHoras(slug, fecha, servicio, barbero),
  });
  const s = servicios.find((x) => x.id === servicio);
  const nb = barbero ? (barberos.find((b) => b.id === barbero)?.nombre ?? "") : "Cualquiera";
  const dias = Array.from({ length: (datos?.dias_agenda ?? 15) + 1 }, (_, i) => sumarDias(hoy, i));
  const pasos: Paso[] = barberos.length > 1 ? ["servicio", "barbero", "cuando", "cliente"] : ["servicio", "cuando", "cliente"];
  const n = pasos.indexOf(paso);

  useEffect(() => {
    tira.current?.querySelector<HTMLElement>(".sel")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [paso]);

  const ir = (p: Paso) => {
    setAtras(p !== "listo" && pasos.indexOf(p) < n);
    setQ("");
    setError("");
    setPaso(p);
  };
  const siguiente = () => ir(pasos[n + 1] ?? "cliente");
  const elegirServicio = (id: string) => {
    setServicio(id);
    setHora(null);
    window.setTimeout(siguiente, 240);
  };
  const elegirBarbero = (id: string | null) => {
    setBarbero(id);
    setHora(null);
    window.setTimeout(siguiente, 240);
  };
  const elegirHora = (h: number) => {
    setHora(h);
    window.setTimeout(() => ir("cliente"), 260);
  };

  const guardar = async () => {
    if (nombre.trim().length < 2) return setError("Escribe el nombre del cliente.");
    if (telefono.replace(/\D/g, "").length < 8) return setError("Escribe los 8 números del WhatsApp.");
    if (!servicio || hora === null) return setError("Faltan datos de la reserva.");
    setOcupado(true);
    setError("");
    try {
      const r = await crearReserva({ slug, servicio, barbero, fecha, inicio: hora, nombre: nombre.trim(), telefono: normalizarTelefono(telefono) });
      // Una reserva hecha a mano queda confirmada al tiro: aparece en la agenda y no expira.
      const { error: errConf } = await supabase.rpc("confirmar_reserva_manual", { p_codigo: r.codigo });
      if (errConf) {
        setConfirmada(false);
        avisar("La reserva se guardó, pero quedó sin confirmar. Falta ejecutar paso50 en Supabase.", "error");
      }
      void refrescar("citas");
      setCreada({ hora });
      setAtras(false);
      setPaso("listo");
      avisar(`Reserva guardada para las ${hm(hora)}`);
    } catch (err) {
      setError(textoError(err));
    } finally {
      setOcupado(false);
    }
  };

  const chips: { p: Paso; t: string }[] = [];
  if (paso !== "servicio" && paso !== "listo" && s) chips.push({ p: "servicio", t: s.nombre });
  if (paso !== "servicio" && paso !== "barbero" && paso !== "listo" && barberos.length > 1) chips.push({ p: "barbero", t: nb.split(" ")[0] });
  if (paso === "cliente" && hora !== null) chips.push({ p: "cuando", t: `${fecha === hoy ? "Hoy" : `${DIA3[diaSemana(fecha)]} ${Number(fecha.slice(8))}`} · ${hm(hora)}` });

  const filtrar = <T extends { nombre: string }>(l: T[]) => (q.trim().length >= 2 ? l.filter((x) => coincide(q, x.nombre)) : l);
  const buscador = (ph: string) => (
    <label className="nw-bus">
      <Icon nombre="search" size={18} />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={ph} autoComplete="off" enterKeyHint="search" />
    </label>
  );

  const hayBarberos = barberos.length > 1;
  const guardable = !ocupado && nombre.trim().length >= 2 && telefono.replace(/\D/g, "").length >= 8 && Boolean(servicio) && hora !== null;
  const vistaAncha = (
    <div className={`nw-pc${saliendo ? " saliendo" : ""}`} role="dialog" aria-modal="true" aria-label="Nueva reserva" onMouseDown={(e) => e.target === e.currentTarget && salir()}>
      <div className="nw-pc-caja">
        <header className="nw-pc-cab">
          <h1>{paso === "listo" ? "Reserva creada" : "Nueva reserva"}</h1>
          <button type="button" className="as-ic" aria-label="Cerrar" onClick={salir}>
            <Icon nombre="close" size={22} />
          </button>
        </header>
        {paso === "listo" && creada ? (
          <div className="nw-pc-listo">
            <div className="nw-listo">
              <svg viewBox="0 0 60 60" aria-hidden="true">
                <circle cx="30" cy="30" r="26" />
                <path d="M18 31l8 8 16-17" />
              </svg>
              <h3>Reserva creada</h3>
              <p>
                {nombre} · {s?.nombre}
                <br />
                {nb.split(" ")[0]} · {fecha === hoy ? "hoy" : fechaLarga(fecha)} a las {hm(creada.hora)}
              </p>
              <p className="nw-por">{confirmada ? "Confirmada · ya está en la agenda" : "Sin confirmar"}</p>
              <button type="button" className="as-sig" onClick={onCerrar}>
                Cerrar
              </button>
            </div>
          </div>
        ) : (
          <form
            id="nw-form-pc"
            className="nw-pc-cuerpo"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void guardar();
            }}
          >
            <div className={`nw-pc-cols${hayBarberos ? "" : " dos"}`}>
              <section className="nw-col">
                <h2>
                  <i>1</i> Servicio
                </h2>
                {buscador("Buscar servicio…")}
                <div className="nw-col-lista">
                  {filtrar(servicios).map((x) => (
                    <button key={x.id} type="button" className={`nw-op${servicio === x.id ? " sel" : ""}`} onClick={() => { setServicio(x.id); setHora(null); }}>
                      <span>
                        <b>
                          <Resaltar texto={x.nombre} q={q} />
                        </b>
                        <small>
                          {x.duracion_min} min · {clp(x.precio)}
                        </small>
                      </span>
                    </button>
                  ))}
                  {filtrar(servicios).length === 0 && <p className="nw-vacio">{q.trim() ? `No hay servicios con «${q}».` : "Aún no hay servicios activos."}</p>}
                </div>
              </section>
              {hayBarberos && (
                <section className={`nw-col${servicio ? "" : " off"}`}>
                  <h2>
                    <i>2</i> Barbero
                  </h2>
                  <div className="nw-col-lista">
                    <button type="button" className={`nw-op${barbero === null ? " sel" : ""}`} onClick={() => { setBarbero(null); setHora(null); }}>
                      <span>
                        <b>Cualquiera</b>
                        <small>El primero que tenga la hora</small>
                      </span>
                    </button>
                    {barberos.map((b) => (
                      <button key={b.id} type="button" className={`nw-op${barbero === b.id ? " sel" : ""}`} onClick={() => { setBarbero(b.id); setHora(null); }}>
                        <span>
                          <b>{b.nombre}</b>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
              <section className={`nw-col${servicio ? "" : " off"}`}>
                <h2>
                  <i>{hayBarberos ? 3 : 2}</i> Día y hora
                </h2>
                <div className="nw-dias" ref={tira} role="listbox" aria-label="Día">
                  {dias.map((d) => (
                    <button key={d} type="button" role="option" aria-selected={fecha === d} className={fecha === d ? "sel" : ""} onClick={() => { setFecha(d); setHora(null); }}>
                      <small>{d === hoy ? "Hoy" : DIA3[diaSemana(d)]}</small>
                      <b className="num">{Number(d.slice(8))}</b>
                    </button>
                  ))}
                </div>
                <div className="nw-col-lista">
                  {!servicio ? (
                    <p className="nw-vacio">Elige un servicio para ver las horas.</p>
                  ) : horas.isLoading ? (
                    <p className="nw-vacio">Buscando horas libres…</p>
                  ) : (horas.data ?? []).length === 0 ? (
                    <p className="nw-vacio">No quedan horas este día. Prueba con otro.</p>
                  ) : (
                    (["Mañana", "Tarde"] as const).map((g, gi) => {
                      const l = (horas.data ?? []).filter((h) => (gi === 0 ? h < 720 : h >= 720));
                      return (
                        l.length > 0 && (
                          <div key={g}>
                            <p className="nw-grupo">{g}</p>
                            <div className="nw-horas">
                              {l.map((h) => (
                                <button key={h} type="button" className={hora === h ? "sel" : ""} onClick={() => setHora(h)}>
                                  {hm(h)}
                                </button>
                              ))}
                            </div>
                          </div>
                        )
                      );
                    })
                  )}
                </div>
              </section>
            </div>
            <footer className="nw-pc-pie">
              <p className="nw-pc-res">
                {s ? s.nombre : "Sin servicio"}
                {hayBarberos && s ? ` · ${nb.split(" ")[0]}` : ""}
                {hora !== null ? ` · ${fecha === hoy ? "Hoy" : `${DIA3[diaSemana(fecha)]} ${Number(fecha.slice(8))}`} ${hm(hora)}` : ""}
                {s ? ` · ${clp(s.precio)}` : ""}
              </p>
              <label className="nw-campo">
                <span>Nombre</span>
                <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre del cliente" autoComplete="off" />
              </label>
              <div className="nw-campo">
                <span>WhatsApp</span>
                <CampoWhatsapp valor={telefono} onCambio={setTelefono} />
              </div>
              <button type="submit" className="as-sig" disabled={!guardable}>
                {ocupado ? "Reservando…" : "Reservar"}
              </button>
              {error && (
                <p className="as-error nw-pc-err" role="alert">
                  {error}
                </p>
              )}
            </footer>
          </form>
        )}
      </div>
    </div>
  );
  if (ancha) return vistaAncha;

  const titulos: Record<Paso, string> = { servicio: "¿Qué servicio quiere?", barbero: "¿Con quién?", cuando: "¿Cuándo?", cliente: "¿A nombre de quién?", listo: "Reserva creada" };
  return (
    <div className={`as nw-as${saliendo ? " saliendo" : ""}`} ref={raiz} role="dialog" aria-modal="true" aria-label="Nueva reserva" onFocusCapture={centrarCampo} style={{ "--x": "calc(100% - 90px)", "--y": "44px" } as CSSProperties}>
      <div className="as-in">
        <header className="as-cab">
          <button type="button" className="as-ic" aria-label="Atrás" onClick={() => ir(pasos[n - 1])} style={{ visibility: paso !== "servicio" && paso !== "listo" ? "visible" : "hidden" }}>
            <Icon nombre="back" size={22} />
          </button>
          {paso !== "listo" && (
            <span className="as-cuenta">
              Paso {n + 1} de {pasos.length}
            </span>
          )}
          <button type="button" className="as-ic" aria-label="Cerrar" onClick={salir}>
            <Icon nombre="close" size={22} />
          </button>
        </header>
        <div className="as-form">
          <div className="as-barra" aria-hidden="true">
            {[...pasos, "listo" as Paso].map((p, i) => (
              <i key={p} className={i <= (paso === "listo" ? pasos.length : n) ? "on" : ""} />
            ))}
          </div>
          <div className="as-cuerpo">
            <div className="as-eti">Nueva reserva</div>
            <h1 className="as-tit" key={`t${paso}`}>
              {titulos[paso]}
            </h1>
            {chips.length > 0 && (
              <div className="nw-chips">
                {chips.map((c) => (
                  <button key={c.p} type="button" onClick={() => ir(c.p)}>
                    {c.t} <Icon nombre="edit" size={13} />
                  </button>
                ))}
              </div>
            )}
            <div key={paso} className={`as-paso ${atras ? "atras" : "adelante"}`}>
          {paso === "servicio" && (
            <>
              {buscador("Buscar servicio…")}
              {filtrar(servicios).map((x, i) => (
                <button key={x.id} type="button" className={`nw-op${servicio === x.id ? " sel" : ""}`} style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }} onClick={() => elegirServicio(x.id)}>
                  <span>
                    <b>
                      <Resaltar texto={x.nombre} q={q} />
                    </b>
                    <small>
                      {x.duracion_min} min · {clp(x.precio)}
                    </small>
                  </span>
                  <Icon nombre="adelante" size={18} />
                </button>
              ))}
              {filtrar(servicios).length === 0 && <p className="nw-vacio">{q.trim() ? `No hay servicios con «${q}».` : "Aún no hay servicios activos."}</p>}
            </>
          )}

          {paso === "barbero" && (
            <>
              {buscador("Buscar barbero…")}
              {(q.trim().length < 2 || coincide(q, "cualquiera")) && (
                <button type="button" className={`nw-op${barbero === null ? " sel" : ""}`} onClick={() => elegirBarbero(null)}>
                  <span>
                    <b>Cualquiera</b>
                    <small>El primero que tenga la hora</small>
                  </span>
                  <Icon nombre="adelante" size={18} />
                </button>
              )}
              {filtrar(barberos).map((b, i) => (
                <button key={b.id} type="button" className={`nw-op${barbero === b.id ? " sel" : ""}`} style={{ animationDelay: `${Math.min(i + 1, 8) * 40}ms` }} onClick={() => elegirBarbero(b.id)}>
                  <span>
                    <b>
                      <Resaltar texto={b.nombre} q={q} />
                    </b>
                  </span>
                  <Icon nombre="adelante" size={18} />
                </button>
              ))}
            </>
          )}

          {paso === "cuando" && (
            <>
              <div className="nw-dias" ref={tira} role="listbox" aria-label="Día">
                {dias.map((d) => (
                  <button key={d} type="button" role="option" aria-selected={fecha === d} className={fecha === d ? "sel" : ""} onClick={() => { setFecha(d); setHora(null); }}>
                    <small>{d === hoy ? "Hoy" : DIA3[diaSemana(d)]}</small>
                    <b className="num">{Number(d.slice(8))}</b>
                  </button>
                ))}
              </div>
              <p className="nw-fecha">{fechaLarga(fecha)}</p>
              {horas.isLoading ? (
                <p className="nw-vacio">Buscando horas libres…</p>
              ) : (horas.data ?? []).length === 0 ? (
                <p className="nw-vacio">No quedan horas este día. Prueba con otro.</p>
              ) : (
                (["Mañana", "Tarde"] as const).map((g, gi) => {
                  const l = (horas.data ?? []).filter((h) => (gi === 0 ? h < 720 : h >= 720));
                  return (
                    l.length > 0 && (
                      <div key={g}>
                        <p className="nw-grupo">{g}</p>
                        <div className="nw-horas">
                          {l.map((h, i) => (
                            <button key={h} type="button" className={hora === h ? "sel" : ""} style={{ animationDelay: `${Math.min(i, 12) * 22}ms` }} onClick={() => elegirHora(h)}>
                              {hm(h)}
                            </button>
                          ))}
                        </div>
                      </div>
                    )
                  );
                })
              )}
              <p className="nw-nota">Solo aparecen horas realmente libres: no se puede chocar con otra reserva.</p>
            </>
          )}

          {paso === "cliente" && (
            <form
              id="nw-form"
              className="nw-form"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void guardar();
              }}
            >
              <label className="nw-campo">
                <span>Nombre</span>
                <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre del cliente" autoComplete="off" autoFocus />
              </label>
              <div className="nw-campo">
                <span>WhatsApp</span>
                <CampoWhatsapp valor={telefono} onCambio={setTelefono} />
              </div>
              <p className="nw-nota">Queda confirmada y aparece en la agenda.{s ? ` Valor: ${clp(s.precio)}, se cobra al atenderlo.` : ""}</p>
            </form>
          )}

          {paso === "listo" && creada && (
            <div className="nw-listo">
              <svg viewBox="0 0 60 60" aria-hidden="true">
                <circle cx="30" cy="30" r="26" />
                <path d="M18 31l8 8 16-17" />
              </svg>
              <h3>Reserva creada</h3>
              <p>
                {nombre} · {s?.nombre}
                <br />
                {nb.split(" ")[0]} · {fecha === hoy ? "hoy" : fechaLarga(fecha)} a las {hm(creada.hora)}
              </p>
              <p className="nw-por">{confirmada ? "Confirmada · ya está en la agenda" : "Sin confirmar"}</p>
              <button type="button" className="as-sig" onClick={onCerrar}>
                Cerrar
              </button>
            </div>
          )}
        </div>
          </div>
          {paso === "cliente" && (
            <div className="as-pie">
              {error && (
                <p className="as-error" role="alert">
                  {error}
                </p>
              )}
              <button type="submit" form="nw-form" className="as-sig" disabled={ocupado || nombre.trim().length < 2 || telefono.replace(/\D/g, "").length < 8}>
                {ocupado ? "Reservando…" : "Reservar"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

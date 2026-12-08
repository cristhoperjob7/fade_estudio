import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { useColoresBarberos } from "../../lib/colores";
import { supabase } from "../../lib/supabase";
import { clp } from "../../lib/dinero";
import { fechaCorta, fechaLarga, hm, hoyChile, sumarDias } from "../../lib/fecha";
import { enlaceWhatsapp, formatearTelefono, mensajeConfirmacion, mensajeRechazo } from "../../lib/whatsapp";
import { useToast } from "../../components/Toast";
import Hoja from "../../components/Hoja";
import Icon from "../../components/Icon";
import type { EstadoCita } from "../../lib/types";

type Fila = {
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

const CAMPOS =
  "id,codigo,servicio_nombre,precio,fecha,inicio_min,cliente_nombre,cliente_telefono,estado,comprobante_path,comprobante_en,comprobante_mime,comprobante_bytes,barbero_id,barbero:perfiles!barbero_id(nombre)";
const CAMPOS_SP =
  "id,codigo,servicio_nombre,precio,fecha,inicio_min,cliente_nombre,cliente_telefono,hold_hasta,barbero:perfiles!barbero_id(nombre)";
const MOTIVOS = ["No llegó la transferencia", "El monto no coincide", "El comprobante no se ve bien"];

type SinPagar = Omit<Fila, "estado" | "comprobante_path" | "comprobante_en" | "comprobante_mime" | "comprobante_bytes"> & { hold_hasta: string | null };

const nombreBarbero = (b: Fila["barbero"]) => (Array.isArray(b) ? b[0]?.nombre : b?.nombre) ?? "—";
const primerNombre = (n: string) => n.trim().split(/\s+/)[0] ?? n;

/** «Hoy», «Mañana», «Ayer» o la fecha corta. */
function etiquetaDia(fecha: string): string {
  const hoy = hoyChile();
  if (fecha === hoy) return "Hoy";
  if (fecha === sumarDias(hoy, 1)) return "Mañana";
  if (fecha === sumarDias(hoy, -1)) return "Ayer";
  const t = fechaCorta(fecha);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** «recién», «hace 5 min», «hace 2 h» o «hace 3 días». */
function hace(iso: string | null): string {
  if (!iso) return "";
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "Subido recién";
  if (min < 60) return `Subido hace ${min} min`;
  if (min < 60 * 24) return `Subido hace ${Math.floor(min / 60)} h`;
  const d = Math.floor(min / (60 * 24));
  return `Subido hace ${d} ${d === 1 ? "día" : "días"}`;
}

export default function Reservas() {
  const avisar = useToast();
  const [porRevisar, setPorRevisar] = useState<Fila[] | null>(null);
  const [confirmadas, setConfirmadas] = useState<Fila[]>([]);
  const [sinPagar, setSinPagar] = useState<SinPagar[]>([]);
  const [confirmar, setConfirmar] = useState("");
  const [, setTic] = useState(0);
  const [error, setError] = useState("");
  const [sel, setSel] = useState<Fila | null>(null);
  const [aj, setAj] = useState({ direccion: "", tolerancia: 15 });
  const [miniaturas, setMiniaturas] = useState<Record<string, string>>({});
  const color = useColoresBarberos();

  const cargar = useCallback(async () => {
    const hoy = hoyChile();
    const [a, b, c] = await Promise.all([
      supabase.from("citas").select(CAMPOS).eq("estado", "por_revisar").order("fecha").order("inicio_min"),
      supabase
        .from("citas")
        .select(CAMPOS)
        .eq("estado", "confirmada")
        .gte("fecha", sumarDias(hoy, -1))
        .order("fecha")
        .order("inicio_min")
        .limit(40),
      supabase.from("citas").select(CAMPOS_SP).eq("estado", "pendiente_pago").gt("hold_hasta", new Date().toISOString()).order("fecha").order("inicio_min"),
    ]);
    if (a.error || b.error || c.error) {
      setError("No pudimos cargar las reservas. Revisa tu conexión.");
      return;
    }
    setError("");
    const pr = (a.data ?? []) as unknown as Fila[];
    setPorRevisar(pr);
    // Miniaturas de los comprobantes (enlaces temporales de 10 minutos, pedidos de una vez).
    const rutas = pr.map((c) => c.comprobante_path).filter((x): x is string => Boolean(x) && !x!.toLowerCase().endsWith(".pdf"));
    if (rutas.length) {
      const { data } = await supabase.storage.from("comprobantes").createSignedUrls(rutas, 600);
      const m: Record<string, string> = {};
      for (const d of data ?? []) if (d.path && d.signedUrl) m[d.path] = d.signedUrl;
      setMiniaturas(m);
    }
    setConfirmadas((b.data ?? []) as unknown as Fila[]);
    setSinPagar((c.data ?? []) as unknown as SinPagar[]);
  }, []);

  // Actualiza el tiempo que les queda a las reservas sin pagar.
  useEffect(() => {
    const id = window.setInterval(() => setTic((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  async function anular(c: SinPagar) {
    if (confirmar !== c.id) return setConfirmar(c.id);
    setConfirmar("");
    const { error: err } = await supabase.from("citas").update({ estado: "cancelada", hold_hasta: null }).eq("id", c.id).eq("estado", "pendiente_pago");
    if (err) return avisar("No pudimos anular la reserva. Inténtalo de nuevo.", "error");
    avisar("Reserva anulada. La hora quedó libre.");
    void cargar();
  }

  useEffect(() => {
    void cargar();
    supabase
      .from("ajustes")
      .select("direccion,tolerancia_min")
      .maybeSingle()
      .then(({ data }) => {
        const d = data as { direccion: string; tolerancia_min: number } | null;
        if (d) setAj({ direccion: d.direccion, tolerancia: d.tolerancia_min });
      });
    const canal = supabase
      .channel("reservas-dueno")
      .on("postgres_changes", { event: "*", schema: "public", table: "citas" }, () => void cargar())
      .subscribe();
    return () => {
      void supabase.removeChannel(canal);
    };
  }, [cargar]);

  // Confirmadas agrupadas por día.
  const porDia: [string, Fila[]][] = [];
  for (const c of confirmadas) {
    const ultimo = porDia[porDia.length - 1];
    if (ultimo && ultimo[0] === c.fecha) ultimo[1].push(c);
    else porDia.push([c.fecha, [c]]);
  }

  return (
    <>
      <h1 className="titulo">Reservas</h1>
      <p className="suave">Revisa los comprobantes y confirma las horas.</p>

      {error && (
        <p className="aviso error" role="alert">
          {error}
        </p>
      )}

      <h2 className={`rv-cap${porRevisar && porRevisar.length > 0 ? " alerta" : ""}`}>
        Por revisar{porRevisar && porRevisar.length > 0 ? ` · ${porRevisar.length}` : ""}
      </h2>
      {porRevisar === null ? (
        <p className="suave">Cargando…</p>
      ) : porRevisar.length === 0 ? (
        <p className="rv-nada">
          <Icon nombre="check" size={18} /> No hay comprobantes pendientes.
        </p>
      ) : (
        <ul className="rv-lista">
          {porRevisar.map((c) => {
            const mini = c.comprobante_path ? miniaturas[c.comprobante_path] : undefined;
            const pdf = c.comprobante_path?.toLowerCase().endsWith(".pdf");
            return (
              <li key={c.id}>
                <button type="button" className="rv-tarjeta" onClick={() => setSel(c)}>
                  <span className="rv-mini" aria-hidden="true">
                    {mini ? <img src={mini} alt="" loading="lazy" /> : <span>{pdf ? "PDF" : ""}</span>}
                  </span>
                  <span className="rv-cuerpo">
                    <b>{c.cliente_nombre}</b>
                    <small>
                      {etiquetaDia(c.fecha)} {hm(c.inicio_min)} · {c.servicio_nombre} · {primerNombre(nombreBarbero(c.barbero))}
                    </small>
                    <span className="rv-pie">
                      <b className="num">{clp(c.precio)}</b>
                      <small>{hace(c.comprobante_en)}</small>
                    </span>
                  </span>
                  <span className="rv-flecha" aria-hidden="true">
                    <Icon nombre="adelante" size={18} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {sinPagar.length > 0 && (
        <>
          <h2 className="rv-cap">Sin pagar · {sinPagar.length}</h2>
          <p className="suave chico" style={{ margin: "0 0 6px" }}>
            Reservaron y aún no suben el comprobante. La hora se libera sola al terminar el tiempo.
          </p>
          <ul className="rv-filas">
            {sinPagar.map((c) => {
              const min = c.hold_hasta ? Math.max(1, Math.ceil((new Date(c.hold_hasta).getTime() - Date.now()) / 60000)) : 0;
              return (
                <li key={c.id} className="rv-fila">
                  <span className="rv-hora num">{hm(c.inicio_min)}</span>
                  <span className="rv-cuerpo">
                    <b>{c.cliente_nombre}</b>
                    <small>
                      <span className="rv-quedan">Quedan {min} min</span> · {etiquetaDia(c.fecha)} · {c.servicio_nombre}
                    </small>
                  </span>
                  <button
                    className={`btn btn-chico ${confirmar === c.id ? "btn-primario peligro" : "btn-borde"}`}
                    onClick={() => void anular(c)}
                    onBlur={() => setConfirmar("")}
                  >
                    {confirmar === c.id ? "¿Seguro?" : "Anular"}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <h2 className="rv-cap">Confirmadas</h2>
      {porRevisar !== null && confirmadas.length === 0 ? (
        <p className="rv-nada">Aún no hay horas confirmadas.</p>
      ) : (
        porDia.map(([fecha, filas]) => (
          <section key={fecha} className="rv-dia" aria-label={etiquetaDia(fecha)}>
            <h3>{etiquetaDia(fecha)}</h3>
            <ul className="rv-filas">
              {filas.map((c) => (
                <li key={c.id}>
                  <button type="button" className="rv-fila rv-fila-btn" onClick={() => setSel(c)} style={{ "--c": color(c.barbero_id) } as CSSProperties}>
                    <span className="rv-hora num">{hm(c.inicio_min)}</span>
                    <span className="rv-cuerpo">
                      <b>{c.cliente_nombre}</b>
                      <small>
                        {c.servicio_nombre} · <i className="ag-punto" aria-hidden="true" /> {primerNombre(nombreBarbero(c.barbero))}
                      </small>
                    </span>
                    <span className="rv-flecha" aria-hidden="true">
                      <Icon nombre="adelante" size={18} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {sel && (
        <Revision
          cita={sel}
          direccion={aj.direccion}
          tolerancia={aj.tolerancia}
          onCerrar={() => setSel(null)}
          onCambio={() => void cargar()}
          avisar={avisar}
          urlInicial={sel.comprobante_path ? miniaturas[sel.comprobante_path] : undefined}
        />
      )}
    </>
  );
}

type Modo = "ver" | "rechazar" | "aprobada" | "rechazada";

function Revision({
  cita,
  direccion,
  tolerancia,
  onCerrar,
  onCambio,
  avisar,
  urlInicial,
}: {
  cita: Fila;
  direccion: string;
  tolerancia: number;
  onCerrar: () => void;
  onCambio: () => void;
  avisar: (m: string, t?: "ok" | "error") => void;
  urlInicial?: string;
}) {
  const [modo, setModo] = useState<Modo>(cita.estado === "confirmada" ? "aprobada" : "ver");
  const [checks, setChecks] = useState([false, false, false]);
  const [url, setUrl] = useState(urlInicial ?? "");
  const esPdf = Boolean(cita.comprobante_path?.toLowerCase().endsWith(".pdf"));
  const [motivo, setMotivo] = useState("");
  const [trabajando, setTrabajando] = useState(false);

  useEffect(() => {
    if (!cita.comprobante_path || cita.estado !== "por_revisar" || urlInicial) return;
    supabase.storage
      .from("comprobantes")
      .createSignedUrl(cita.comprobante_path, 600)
      .then(({ data }) => setUrl(data?.signedUrl ?? ""));
  }, [cita.comprobante_path, cita.estado, urlInicial]);

  const todo = checks.every(Boolean);
  const lista = [
    `El monto es ${clp(cita.precio)}`,
    "La transferencia aparece en mi cuenta",
    "El nombre y la fecha corresponden",
  ];

  const aprobar = async () => {
    setTrabajando(true);
    const { error } = await supabase.rpc("aprobar_cita", { p_cita: cita.id });
    setTrabajando(false);
    if (error) return avisar(error.message || "No se pudo aprobar.", "error");
    setModo("aprobada");
    onCambio();
  };
  const rechazar = async () => {
    setTrabajando(true);
    const { error } = await supabase.rpc("rechazar_cita", { p_cita: cita.id, p_motivo: motivo });
    setTrabajando(false);
    if (error) return avisar(error.message || "No se pudo rechazar.", "error");
    setModo("rechazada");
    onCambio();
  };

  const base = {
    cliente: primerNombre(cita.cliente_nombre),
    servicio: cita.servicio_nombre,
    fecha: cita.fecha,
    inicioMin: cita.inicio_min,
  };
  const wspConfirmacion = enlaceWhatsapp(
    cita.cliente_telefono,
    mensajeConfirmacion({ ...base, barbero: nombreBarbero(cita.barbero), direccion, toleranciaMin: tolerancia }),
  );
  const wspRechazo = enlaceWhatsapp(cita.cliente_telefono, mensajeRechazo({ ...base, motivo }));

  const datos = (
    <div className="datos">
      <div>
        <span>Cliente</span>
        <b>{cita.cliente_nombre}</b>
      </div>
      <div>
        <span>WhatsApp</span>
        <b className="num">{formatearTelefono(cita.cliente_telefono)}</b>
      </div>
      <div>
        <span>Servicio</span>
        <b>{cita.servicio_nombre}</b>
      </div>
      <div>
        <span>Día y hora</span>
        <b className="capital">
          {fechaLarga(cita.fecha)}, {hm(cita.inicio_min)}
        </b>
      </div>
      <div>
        <span>Barbero</span>
        <b>{nombreBarbero(cita.barbero)}</b>
      </div>
      <div>
        <span>Monto</span>
        <b className="num">{clp(cita.precio)}</b>
      </div>
    </div>
  );

  if (modo === "aprobada" || modo === "rechazada") {
    const ok = modo === "aprobada";
    return (
      <Hoja titulo={ok ? (cita.estado === "confirmada" ? "Hora confirmada" : "Hora aprobada") : "Reserva rechazada"} onCerrar={onCerrar}>
        {datos}
        <div className="acciones">
          <a className="btn btn-primario" target="_blank" rel="noreferrer" href={ok ? wspConfirmacion : wspRechazo}>
            <Icon nombre="whatsapp" size={20} />
            {ok ? "Avisar al cliente por WhatsApp" : "Explicarle al cliente por WhatsApp"}
          </a>
          <button className="btn btn-texto" onClick={onCerrar}>
            Cerrar
          </button>
        </div>
        <p className="suave chico">
          {ok
            ? "El mensaje sale escrito, con el día, la hora y la dirección. Solo presiona enviar."
            : "La hora quedó libre para otros clientes."}
        </p>
      </Hoja>
    );
  }

  const tipo = cita.comprobante_mime
    ? `${cita.comprobante_mime === "application/pdf" ? "PDF" : cita.comprobante_mime.replace("image/", "").toUpperCase()}${
        cita.comprobante_bytes ? ` · ${Math.max(1, Math.round(cita.comprobante_bytes / 1024))} KB` : ""
      }`
    : "";

  return (
    <Hoja titulo="Revisar comprobante" onCerrar={onCerrar}>
      <div className="rv-comp">
        {!url ? (
          <p className="suave">Cargando comprobante…</p>
        ) : esPdf ? (
          <a className="btn btn-borde" href={url} target="_blank" rel="noreferrer">
            <Icon nombre="externo" size={18} /> Abrir comprobante (PDF)
          </a>
        ) : (
          <a href={url} target="_blank" rel="noreferrer" aria-label="Abrir el comprobante en grande">
            <img src={url} alt="Comprobante de transferencia" />
          </a>
        )}
      </div>
      {tipo && (
        <p className="suave chico rv-tipo">
          {tipo} · revisado por el sistema. Igual confirma en tu banco que llegó el dinero.
        </p>
      )}

      <div className="rv-monto">
        <span>Debe llegar</span>
        <b className="num">{clp(cita.precio)}</b>
      </div>

      <dl className="rv-datos">
        <div>
          <dt>Cliente</dt>
          <dd>{cita.cliente_nombre}</dd>
        </div>
        <div>
          <dt>WhatsApp</dt>
          <dd className="num">{formatearTelefono(cita.cliente_telefono)}</dd>
        </div>
        <div>
          <dt>Cuándo</dt>
          <dd>
            {etiquetaDia(cita.fecha)}, {hm(cita.inicio_min)}
          </dd>
        </div>
        <div>
          <dt>Servicio</dt>
          <dd>
            {cita.servicio_nombre} · {primerNombre(nombreBarbero(cita.barbero))}
          </dd>
        </div>
      </dl>

      {modo === "ver" ? (
        <>
          <fieldset className="checks">
            <legend>Antes de aprobar, revisa:</legend>
            {lista.map((t, i) => (
              <label key={t} className="check">
                <input
                  type="checkbox"
                  checked={checks[i]}
                  onChange={(e) => setChecks((c) => c.map((v, j) => (j === i ? e.target.checked : v)))}
                />
                <span>{t}</span>
              </label>
            ))}
          </fieldset>
          <div className="rv-botones">
            <button className="btn btn-borde" disabled={trabajando} onClick={() => setModo("rechazar")}>
              Rechazar
            </button>
            <button className="btn btn-primario" disabled={!todo || trabajando} onClick={aprobar}>
              <Icon nombre="check" size={20} />
              {trabajando ? "Aprobando…" : "Aprobar"}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="motivos">
            {MOTIVOS.map((m) => (
              <button key={m} className={`chip ${motivo === m ? "azul" : ""}`} onClick={() => setMotivo(m)}>
                {m}
              </button>
            ))}
          </div>
          <label className="campo">
            Motivo (se lo puedes mandar al cliente)
            <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} placeholder="Ej: no llegó la transferencia" />
          </label>
          <div className="rv-botones">
            <button className="btn btn-borde" onClick={() => setModo("ver")}>
              Volver
            </button>
            <button className="btn btn-primario peligro" disabled={trabajando} onClick={rechazar}>
              {trabajando ? "Rechazando…" : "Confirmar rechazo"}
            </button>
          </div>
        </>
      )}
    </Hoja>
  );
}

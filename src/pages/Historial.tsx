import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { exigir, qEquipo } from "../lib/consultas";
import Silueta from "../components/Silueta";
import type { CSSProperties } from "react";
import { useColoresBarberos } from "../lib/colores";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { clp } from "../lib/dinero";
import { diaSemana, hm, hoyChile, sumarDias } from "../lib/fecha";
import Icon from "../components/Icon";
import Buscador from "../components/Buscador";
import { Resaltar, coincide } from "../lib/buscar";

type Fila = {
  id: string;
  fecha: string;
  barbero_id: string;
  servicio_nombre: string;
  precio: number;
  inicio_min: number;
  cliente_nombre: string;
  cliente_telefono: string;
  codigo: string;
};
type Periodo = "semana" | "mes";

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const lunesDe = (f: string) => sumarDias(f, -((diaSemana(f) + 6) % 7));
const finDeMes = (f: string) => {
  const [a, m] = f.split("-").map(Number);
  return `${a}-${String(m).padStart(2, "0")}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`;
};
const sumarMes = (f: string, n: number) => {
  const [a, m] = f.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
};

function rango(ancla: string, p: Periodo): [string, string, string] {
  if (p === "semana") {
    const d = lunesDe(ancla);
    const h = sumarDias(d, 6);
    const mes = (f: string) => MESES[Number(f.slice(5, 7)) - 1].slice(0, 3);
    const t = mes(d) === mes(h) ? `${Number(d.slice(8))}–${Number(h.slice(8))} ${mes(h)}` : `${Number(d.slice(8))} ${mes(d)}–${Number(h.slice(8))} ${mes(h)}`;
    return [d, h, t];
  }
  const d = `${ancla.slice(0, 7)}-01`;
  const anio = d.slice(0, 4) === hoyChile().slice(0, 4) ? "" : ` ${d.slice(0, 4)}`;
  return [d, finDeMes(d), `${MESES[Number(d.slice(5, 7)) - 1]}${anio}`];
}

/** Historial: servicios ya completados, agrupados por día. El dueño ve a todos; el barbero, solo los suyos. */
export default function Historial() {
  const { perfil } = useAuth();
  const esDueno = perfil?.rol === "dueno" || perfil?.rol === "recepcion"; // ven a todos (recepción, solo lectura)
  const [periodo, setPeriodo] = useState<Periodo>("semana");
  const [ancla, setAncla] = useState(hoyChile());
  const [filtro, setFiltro] = useState("");
  const [q, setQ] = useState("");
  const [desde, hasta, titulo] = rango(ancla, periodo);
  const color = useColoresBarberos();
  const hoy = hoyChile();

  const equipo = useQuery({ ...qEquipo, enabled: esDueno }).data;
  const barberos = useMemo(
    () => (equipo ?? []).filter((p) => p.atiende).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
    [equipo],
  );
  const deQuien = esDueno ? "" : perfil?.id ?? "";
  const consulta = useQuery({
    queryKey: ["citas", "historial", desde, hasta, deQuien],
    enabled: Boolean(perfil),
    queryFn: async () => {
      let q = supabase
        .from("citas")
        .select("id,fecha,barbero_id,servicio_nombre,precio,inicio_min,cliente_nombre,cliente_telefono,codigo")
        .eq("estado", "atendida")
        .gte("fecha", desde)
        .lte("fecha", hasta)
        .order("fecha", { ascending: false })
        .order("inicio_min");
      if (deQuien) q = q.eq("barbero_id", deQuien);
      return (await exigir<Fila[] | null>(q)) ?? [];
    },
  });
  const filas = consulta.data ?? null;
  const error = consulta.isError ? "No pudimos cargar el historial. Revisa tu conexión." : "";

  const nombreDe = (id: string) => barberos.find((b) => b.id === id)?.nombre.split(" ")[0] ?? "";
  const lista = useMemo(() => (filas ?? []).filter((f) => (!filtro || f.barbero_id === filtro) && coincide(q, f.cliente_nombre, f.cliente_telefono, f.codigo, f.servicio_nombre)), [filas, filtro, q]);
  const total = lista.reduce((s, f) => s + f.precio, 0);
  const dias = useMemo(() => {
    const m = new Map<string, Fila[]>();
    for (const f of lista) m.set(f.fecha, [...(m.get(f.fecha) ?? []), f]);
    return [...m.entries()];
  }, [lista]);

  const mover = (n: number) => setAncla(periodo === "semana" ? sumarDias(ancla, 7 * n) : sumarMes(ancla, n));
  const esActual = ancla >= rango(hoy, periodo)[0] && ancla <= rango(hoy, periodo)[1];

  // Una barra por día del periodo.
  const barras = useMemo(() => {
    const suma = new Map<string, number>();
    for (const f of lista) suma.set(f.fecha, (suma.get(f.fecha) ?? 0) + f.precio);
    const out: { fecha: string; monto: number }[] = [];
    for (let f = desde; f <= hasta; f = sumarDias(f, 1)) out.push({ fecha: f, monto: suma.get(f) ?? 0 });
    return out;
  }, [lista, desde, hasta]);
  const tope = Math.max(1, ...barras.map((b) => b.monto));
  const LETRAS = ["D", "L", "M", "M", "J", "V", "S"];

  return (
    <>
      <h1 className="titulo">Historial</h1>

      <div className="hs-nav">
        <button className="icono-btn" onClick={() => mover(-1)} aria-label={periodo === "semana" ? "Semana anterior" : "Mes anterior"}>
          <Icon nombre="back" size={20} />
        </button>
        <span className="hs-periodo capital">{titulo}</span>
        <button className="icono-btn" onClick={() => mover(1)} aria-label={periodo === "semana" ? "Semana siguiente" : "Mes siguiente"}>
          <Icon nombre="adelante" size={20} />
        </button>
        <div className="ag-vista hs-vista" role="tablist" aria-label="Periodo">
          {(["semana", "mes"] as const).map((p) => (
            <button key={p} role="tab" aria-selected={periodo === p} className={periodo === p ? "on" : ""} onClick={() => setPeriodo(p)}>
              {p === "semana" ? "Semana" : "Mes"}
            </button>
          ))}
        </div>
      </div>
      {!esActual && (
        <button className="selector-hoy hs-volver" onClick={() => setAncla(hoy)}>
          Volver a {periodo === "semana" ? "esta semana" : "este mes"}
        </button>
      )}

      {esDueno && barberos.length > 1 && (
        <div className="filtro-barberos" role="tablist" aria-label="Barbero">
          <button role="tab" aria-selected={filtro === ""} className={filtro === "" ? "on" : ""} onClick={() => setFiltro("")}>
            Todos
          </button>
          {barberos.map((b) => (
            <button
              key={b.id}
              role="tab"
              aria-selected={filtro === b.id}
              className={filtro === b.id ? "on" : ""}
              style={{ "--c": color(b.id) } as CSSProperties}
              onClick={() => setFiltro(b.id)}
            >
              <i className="ag-punto" aria-hidden="true" />
              {b.nombre.split(" ")[0]}
            </button>
          ))}
        </div>
      )}

      <Buscador
        valor={q}
        onCambio={setQ}
        placeholder="Buscar nombre, teléfono, código o servicio"
        cuenta={q.trim() ? `${lista.length} ${lista.length === 1 ? "resultado" : "resultados"} en ${titulo}` : undefined}
      />

      {error && (
        <p className="aviso error" role="alert">
          {error}
        </p>
      )}

      <section className="hs-total" aria-label="Resumen del periodo">
        <div className="hs-total-cab">
          <span>Total vendido</span>
          <span className="num">
            {lista.length} {lista.length === 1 ? "servicio" : "servicios"}
          </span>
        </div>
        <b className="num">{clp(total)}</b>
        <div className={`hs-barras${periodo === "mes" ? " mes" : ""}`} aria-hidden="true">
          {barras.map((b) => (
            <span key={b.fecha} className="hs-col" title={`${b.fecha}: ${clp(b.monto)}`}>
              <i className={b.fecha > hoy ? "futuro" : b.monto === 0 ? "cero" : ""} style={{ height: `${Math.max(4, (b.monto / tope) * 100)}%` }} />
              {(periodo === "semana" || Number(b.fecha.slice(8)) % 7 === 1) && (
                <small className={b.fecha === hoy ? "hoy" : ""}>{periodo === "semana" ? LETRAS[diaSemana(b.fecha)] : Number(b.fecha.slice(8))}</small>
              )}
            </span>
          ))}
        </div>
      </section>

      {filas === null && !error ? (
        <Silueta filas={4} alto={62} />
      ) : dias.length === 0 ? (
        <div className="vacio" style={{ marginTop: 16 }}>No hay servicios completados en este periodo.</div>
      ) : (
        <div className="hs-dias">
          {dias.map(([fecha, items]) => (
            <details key={fecha} className="hs-dia" open={q.trim() ? true : undefined}>
              <summary>
                <span className="hs-dia-nombre">
                  <b className="capital">{fecha === hoy ? "Hoy" : `${DIAS[diaSemana(fecha)]} ${Number(fecha.slice(8))}`}</b>
                  <small>
                    {items.length} {items.length === 1 ? "servicio" : "servicios"}
                  </small>
                </span>
                <b className="num">{clp(items.reduce((s, f) => s + f.precio, 0))}</b>
                <Icon nombre="adelante" size={18} />
              </summary>
              <ul>
                {items.map((f) => (
                  <li key={f.id} style={{ "--c": color(f.barbero_id) } as CSSProperties}>
                    <span className="hs-hora num">{hm(f.inicio_min)}</span>
                    <span className="hs-cuerpo">
                      <b><Resaltar texto={f.cliente_nombre} q={q} /></b>
                      <small>
                        <Resaltar texto={f.servicio_nombre} q={q} />
                        {esDueno && nombreDe(f.barbero_id) && (
                          <>
                            {" · "}
                            <i className="ag-punto" aria-hidden="true" /> {nombreDe(f.barbero_id)}
                          </>
                        )}
                      </small>
                    </span>
                    <span className="num hs-precio">{clp(f.precio)}</span>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      )}
    </>
  );
}

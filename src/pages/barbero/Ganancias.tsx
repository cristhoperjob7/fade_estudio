import { useQuery } from "@tanstack/react-query";
import { exigir } from "../../lib/consultas";
import Silueta from "../../components/Silueta";
import { useAuth } from "../../lib/auth";
import { supabase } from "../../lib/supabase";
import { clp } from "../../lib/dinero";
import { hm, hoyChile } from "../../lib/fecha";
import { fechaPagoTexto, qMisPagos, rangoTexto } from "../../lib/reportes";
import "../../styles/ganancias.css";

type Corte = { id: string; fecha: string; inicio_min: number; servicio_nombre: string; precio: number; cliente_nombre: string };
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Mis ganancias: la comisión del barbero (hoy y este mes) y sus últimos cortes. No muestra los números del local. */
export default function Ganancias() {
  const { perfil } = useAuth();
  const hoy = hoyChile();
  const desde = `${hoy.slice(0, 7)}-01`;
  const pct = perfil?.comision_pct ?? 0;
  const consulta = useQuery({
    queryKey: ["citas", "ganancias", perfil?.id, desde],
    enabled: Boolean(perfil),
    queryFn: async () =>
      (await exigir<Corte[] | null>(
        supabase
          .from("citas")
          .select("id,fecha,inicio_min,servicio_nombre,precio,cliente_nombre")
          .eq("barbero_id", perfil?.id ?? "")
          .eq("estado", "atendida")
          .gte("fecha", desde)
          .order("fecha", { ascending: false })
          .order("inicio_min", { ascending: false }),
      )) ?? [],
  });
  const mis = useQuery({ ...qMisPagos, enabled: Boolean(perfil) });
  const cortes = consulta.data ?? null;
  const gana = (precio: number) => Math.round((precio * pct) / 100);
  const deHoy = (cortes ?? []).filter((c) => c.fecha === hoy);
  const totalHoy = deHoy.reduce((a, c) => a + gana(c.precio), 0);
  const totalMes = (cortes ?? []).reduce((a, c) => a + gana(c.precio), 0);

  return (
    <>
      <h1 className="titulo">Mis ganancias</h1>
      <p className="suave">Tu comisión es {pct}% de cada corte atendido.</p>

      {consulta.isError && (
        <p className="aviso error" role="alert">
          No pudimos cargar tus ganancias. Revisa tu conexión.
        </p>
      )}

      <div className="gn-kpis">
        <div className="gn-kpi">
          <small>Hoy</small>
          <b className="num">{cortes ? clp(totalHoy) : "—"}</b>
          <span>{cortes ? `${deHoy.length} ${deHoy.length === 1 ? "corte" : "cortes"}` : " "}</span>
        </div>
        <div className="gn-kpi">
          <small>Este mes</small>
          <b className="num">{cortes ? clp(totalMes) : "—"}</b>
          <span>{cortes ? `${cortes.length} ${cortes.length === 1 ? "corte" : "cortes"}` : " "}</span>
        </div>
      </div>

      {mis.data && (
        <section className="gn-pago" aria-label="Tu próximo pago">
          <p>
            Te pagan el <b>{fechaPagoTexto(mis.data.paga_el)}</b>: llevas <b className="num">{clp(mis.data.llevas)}</b>
          </p>
          <small>
            {mis.data.cortes} {mis.data.cortes === 1 ? "corte" : "cortes"} · {rangoTexto(mis.data.inicio, mis.data.fin)}
          </small>
          {mis.data.pagos.length > 0 && (
            <ul>
              {mis.data.pagos.map((x) => (
                <li key={x.id}>
                  <span>{rangoTexto(x.inicio, x.fin)}</span>
                  <small>{x.medio === "efectivo" ? "Efectivo" : "Transferencia"}</small>
                  <b className="num">{clp(x.monto)}</b>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <h2 className="seccion">Últimos cortes</h2>
      {!cortes && !consulta.isError ? (
        <Silueta filas={4} alto={62} />
      ) : cortes && cortes.length === 0 ? (
        <div className="vacio">Todavía no tienes cortes atendidos este mes.</div>
      ) : (
        <ul className="gn-lista">
          {(cortes ?? []).slice(0, 12).map((c) => (
            <li key={c.id}>
              <span className="gn-fecha num">
                {Number(c.fecha.slice(8))} {MESES[Number(c.fecha.slice(5, 7)) - 1]}
                <small>{hm(c.inicio_min)}</small>
              </span>
              <span className="gn-cuerpo">
                <b>{c.cliente_nombre}</b>
                <small>{c.servicio_nombre}</small>
              </span>
              <span className="gn-monto">
                <b className="num">{clp(gana(c.precio))}</b>
                <small>de {clp(c.precio)}</small>
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

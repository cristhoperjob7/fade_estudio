import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { qServicios, refrescar } from "../lib/consultas";
import Silueta from "./Silueta";
import { supabase } from "../lib/supabase";
import { clp } from "../lib/dinero";
import { diasTexto } from "../lib/reserva";
import type { Servicio } from "../lib/types";
import FichaDetalle, { ConfirmarEliminar, Dato, Interruptor, Tarjeta } from "./FichaDetalle";
import Icon from "./Icon";
import FilaDeslizable from "./FilaDeslizable";
import { useBorradoConDeshacer } from "../lib/borrar";

const DURACIONES = [30, 60, 90, 120, 150, 180];
const DIAS = [
  { n: 1, t: "Lun" },
  { n: 2, t: "Mar" },
  { n: 3, t: "Mié" },
  { n: 4, t: "Jue" },
  { n: 5, t: "Vie" },
  { n: 6, t: "Sáb" },
  { n: 0, t: "Dom" },
];

/** Tarjeta de Ajustes: servicios, precios y ofertas por día. */
export default function ServiciosEditor() {
  const consulta = useQuery(qServicios);
  const lista = consulta.data ?? null;
  const error = consulta.isError ? "No pudimos cargar los servicios." : "";
  const [editando, setEditando] = useState<Servicio | "nuevo" | null>(null);
  const [ocultos, setOcultos] = useState<string[]>([]);
  const borrar = useBorradoConDeshacer();
  const [pedir, setPedir] = useState<Servicio | null>(null);
  // «Eliminar» un servicio lo oculta de la página de reservas (las citas ya hechas no se tocan). Se puede volver a mostrar desde su ficha.
  const quitar = (s: Servicio) =>
    borrar(`«${s.nombre}» eliminado`, {
      ocultar: () => setOcultos((l) => [...l, s.id]),
      restaurar: () => setOcultos((l) => l.filter((x) => x !== s.id)),
      confirmar: async () => {
        const { error: err } = await supabase.from("servicios").update({ activo: false }).eq("id", s.id);
        if (err) return "No pudimos eliminar el servicio.";
        void refrescar("barberia", "publico");
      },
    });

  return (
    <div className="tarjeta">
      <h2>Servicios y precios</h2>
      {error && (
        <p className="aviso error" role="alert">
          {error}
        </p>
      )}
      {!lista && !error && <Silueta filas={3} alto={56} />}
      <ul className="lista">
        {(lista ?? []).filter((s) => s.activo && !ocultos.includes(s.id) || (!s.activo)).map((s) => (
          <li key={s.id} data-ficha={s.id}>
            <FilaDeslizable activo={s.activo} delicado onDelicado={() => setPedir(s)}>
            <button className="fila fila-btn" onClick={() => setEditando(s)}>
              <span className="fila-cuerpo">
                <b>{s.nombre}</b>
                <small>
                  {s.duracion_min} min · {clp(s.precio)}
                  {s.precio_promo !== null ? ` · oferta ${clp(s.precio_promo)} (${diasTexto(s.dias_promo, true)})` : ""}
                </small>
              </span>
              {!s.activo && <span className="chip">Oculto</span>}
            </button>
            </FilaDeslizable>
          </li>
        ))}
      </ul>
      {lista && lista.length === 0 && <div className="vacio">Aún no tienes servicios. Agrega el primero.</div>}
      <button className="btn btn-borde btn-chico" onClick={() => setEditando("nuevo")}>
        Agregar servicio
      </button>

      {editando && (
        <FormServicio
          key={editando === "nuevo" ? "nuevo" : editando.id}
          servicio={editando === "nuevo" ? null : (lista?.find((x) => x.id === editando.id) ?? editando)}
          orden={(lista ?? []).reduce((m, s) => Math.max(m, s.orden), 0) + 1}
          onCerrar={() => setEditando(null)}
          onEliminar={() => editando !== "nuevo" && setPedir(editando)}
          onListo={() => void refrescar("barberia", "publico")}
        />
      )}
      {pedir && (
        <ConfirmarEliminar
          titulo={`¿Seguro que deseas eliminar el servicio ${pedir.nombre}?`}
          texto="Deja de aparecer en tu página. Las reservas que ya lo tienen se mantienen."
          onNo={() => setPedir(null)}
          onSi={() => {
            quitar(pedir);
            setPedir(null);
            setEditando(null);
          }}
        />
      )}
    </div>
  );
}

function FormServicio({ servicio, orden, onCerrar, onEliminar, onListo }: { servicio: Servicio | null; orden: number; onCerrar: () => void; onEliminar: () => void; onListo: () => void }) {
  const ini = {
    nombre: servicio?.nombre ?? "",
    descripcion: servicio?.descripcion ?? "",
    duracion: servicio?.duracion_min ?? 60,
    precio: servicio ? String(servicio.precio) : "",
    promo: servicio?.precio_promo != null ? String(servicio.precio_promo) : "",
    dias: servicio?.dias_promo?.length ? servicio.dias_promo : [1, 2, 3, 4],
    activo: servicio?.activo ?? true,
  };
  const [f, setF] = useState(ini);
  const pon = (c: Partial<typeof ini>) => setF((x) => ({ ...x, ...c }));
  const cambiado = JSON.stringify(f) !== JSON.stringify(ini);
  const duraciones = DURACIONES.includes(f.duracion) ? DURACIONES : [...DURACIONES, f.duracion].sort((a, b) => a - b);

  const guardar = async () => {
    const p = Math.round(Number(f.precio));
    const pp = f.promo.trim() === "" ? null : Math.round(Number(f.promo));
    if (f.nombre.trim().length < 2) return "Escribe el nombre del servicio.";
    if (f.precio.trim() === "" || !Number.isFinite(p) || p < 0) return "El precio no es válido.";
    if (pp !== null && (!Number.isFinite(pp) || pp < 0 || pp >= p)) return "La oferta debe ser menor al precio normal.";
    if (pp !== null && f.dias.length === 0) return "Elige los días de la oferta.";
    const cuerpo = {
      nombre: f.nombre.trim(),
      descripcion: f.descripcion.trim(),
      duracion_min: f.duracion,
      precio: p,
      precio_promo: pp,
      dias_promo: pp === null ? [] : f.dias,
      activo: f.activo,
    };
    const r = servicio
      ? await supabase.from("servicios").update(cuerpo).eq("id", servicio.id).select("id")
      : await supabase.from("servicios").insert({ ...cuerpo, orden }).select("id");
    if (r.error) return r.error.code === "23505" ? "Ya tienes un servicio con ese nombre." : "No se pudo guardar.";
    if (!r.data || r.data.length === 0) return "No se pudo guardar.";
    onListo();
  };

  return (
    <FichaDetalle
      titulo={servicio ? servicio.nombre : "Nuevo servicio"}
      sub={servicio ? `${clp(servicio.precio)} · ${servicio.duracion_min} min` : undefined}
      avatar={<Icon nombre="scissors" size={22} />}
      fila={servicio?.id}
      menu={servicio?.activo ? [{ texto: "Eliminar servicio", icono: "trash", peligro: true, onClick: onEliminar }] : []}
      onCerrar={onCerrar}
    >
      <Tarjeta
        id="servicio"
        titulo="Servicio"
        nueva={!servicio}
        cambiado={cambiado}
        onGuardar={guardar}
        onCancelar={() => setF(ini)}
        editar={
          <>
            <label className="fc-campo">
              <span>Nombre</span>
              <input value={f.nombre} onChange={(e) => pon({ nombre: e.target.value })} maxLength={60} />
            </label>
            <label className="fc-campo">
              <span>Descripción (opcional)</span>
              <input value={f.descripcion} onChange={(e) => pon({ descripcion: e.target.value })} maxLength={120} />
            </label>
            <label className="fc-campo">
              <span>Precio normal (CLP)</span>
              <input type="number" inputMode="numeric" min={0} value={f.precio} onChange={(e) => pon({ precio: e.target.value })} />
            </label>
            <label className="fc-campo">
              <span>Precio de oferta (opcional)</span>
              <input type="number" inputMode="numeric" min={0} value={f.promo} onChange={(e) => pon({ promo: e.target.value })} placeholder="Déjalo vacío si no hay oferta" />
            </label>
            {f.promo.trim() !== "" && (
              <div className="fc-campo">
                <span>Días de la oferta</span>
                <div className="fc-chips">
                  {DIAS.map((d) => (
                    <button type="button" key={d.n} aria-pressed={f.dias.includes(d.n)} onClick={() => pon({ dias: f.dias.includes(d.n) ? f.dias.filter((n) => n !== d.n) : [...f.dias, d.n] })}>
                      {d.t}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="fc-campo">
              <span>Duración</span>
              <div className="fc-chips">
                {duraciones.map((d) => (
                  <button type="button" key={d} aria-pressed={f.duracion === d} onClick={() => pon({ duracion: d })}>
                    {d} min
                  </button>
                ))}
              </div>
            </div>
            <Interruptor t="Visible en tu página" sub="Si lo apagas, deja de aparecer en la página y en las reservas." valor={f.activo} onCambio={(v) => pon({ activo: v })} />
          </>
        }
      >
        {servicio && (
          <>
            <Dato t="Nombre">{servicio.nombre}</Dato>
            {servicio.descripcion && <Dato t="Descripción">{servicio.descripcion}</Dato>}
            <Dato t="Precio">
              {clp(servicio.precio)}
              {servicio.precio_promo !== null ? ` · oferta ${clp(servicio.precio_promo)} (${diasTexto(servicio.dias_promo, true)})` : ""}
            </Dato>
            <Dato t="Duración">{servicio.duracion_min} min</Dato>
            <Interruptor t="Visible en tu página" valor={servicio.activo} />
          </>
        )}
      </Tarjeta>
    </FichaDetalle>
  );
}

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { consultas, exigir, refrescar } from "../lib/consultas";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { urlPagina } from "../lib/publico";
import { normalizarExtra, SECCIONES } from "../lib/paginaExtra";
import type { DatosExtra } from "../lib/paginaExtra";
import { preparar } from "./MiPagina";
import Silueta from "./Silueta";
import { useToast } from "./Toast";

const CLAVE = ["barberia", "pagina-extra"];

/** Ajustes → Mi página (plan Pro): titular, cifras, barberos con foto y descripción, reseña, redes y secciones visibles. */
export default function MiPaginaExtra() {
  const { barberia } = useAuth();
  const avisar = useToast();
  const [editando, setEditando] = useState(false);
  const [trabajando, setTrabajando] = useState("");
  const entFoto = useRef<HTMLInputElement>(null);
  const [fotoDe, setFotoDe] = useState("");
  const pro = barberia?.plan === "pro";

  const { data } = useQuery({
    queryKey: CLAVE,
    enabled: pro,
    staleTime: 60_000,
    queryFn: async () => normalizarExtra(await exigir<Partial<DatosExtra> | null>(supabase.rpc("mi_pagina_extra"))),
  });
  const [b, setB] = useState<DatosExtra | null>(null);
  useEffect(() => {
    if (data) setB(data);
  }, [data]);

  if (!pro) return null;
  if (!data || !b) return <Silueta filas={2} alto={90} />;

  const { extra } = b;
  const cambiar = (c: Partial<typeof extra>) => setB({ ...b, extra: { ...extra, ...c } });
  const cambiarBarbero = (id: string, c: Partial<DatosExtra["barberos"][number]>) => setB({ ...b, barberos: b.barberos.map((x) => (x.id === id ? { ...x, ...c } : x)) });
  const num = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.floor(Number(v.replace(/\D/g, "")) || 0)));

  async function subirFoto(archivo: File | undefined) {
    if (!archivo || !barberia || !fotoDe || !b) return;
    setTrabajando("foto");
    try {
      const blob = await preparar(archivo, 800, 800);
      const path = `${barberia.id}/barbero-${Date.now()}.jpg`;
      const { error } = await supabase.storage.from("paginas").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
      if (error) throw new Error("No se pudo subir la foto");
      cambiarBarbero(fotoDe, { foto_path: path });
    } catch (e) {
      avisar((e as Error).message, "error");
    } finally {
      setTrabajando("");
    }
  }

  async function guardar() {
    if (!b) return;
    setTrabajando("guardar");
    const { error } = await supabase.rpc("guardar_pagina_extra", {
      p_extra: b.extra,
      p_barberos: b.barberos.map(({ id, especialidad, descripcion, foto_path }) => ({ id, especialidad: especialidad.trim(), descripcion: descripcion.trim(), foto_path })),
    });
    setTrabajando("");
    if (error) return avisar(error.message, "error");
    const quedan = new Set(b.barberos.map((x) => x.foto_path));
    const viejas = (data?.barberos ?? []).map((x) => x.foto_path).filter((p): p is string => !!p && !quedan.has(p));
    if (viejas.length) void supabase.storage.from("paginas").remove(viejas);
    consultas.setQueryData(CLAVE, b);
    void refrescar("publico");
    setEditando(false);
    avisar("Página guardada");
  }

  function cancelar() {
    const previas = new Set((data?.barberos ?? []).map((x) => x.foto_path));
    const nuevas = (b?.barberos ?? []).map((x) => x.foto_path).filter((p): p is string => !!p && !previas.has(p));
    if (nuevas.length) void supabase.storage.from("paginas").remove(nuevas);
    setB(data ?? null);
    setEditando(false);
  }

  if (!editando) {
    const resumen = [extra.titular && "titular", extra.anios || extra.cortes ? "cifras" : "", extra.resena_texto && "reseña", b.barberos.some((x) => x.descripcion || x.foto_path) && "barberos"].filter(Boolean);
    return (
      <>
        <p className="suave" style={{ margin: 0 }}>
          Barberos con foto y «Reservar con…», cifras, reseña y redes. {resumen.length ? `Ya tienes: ${resumen.join(", ")}.` : "Aún no completas estos datos."}
        </p>
        <div className="acciones">
          <button className="btn btn-primario btn-chico" onClick={() => setEditando(true)}>
            Editar barberos, cifras y reseña
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <input ref={entFoto} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { void subirFoto(e.target.files?.[0]); e.target.value = ""; }} />

      <label className="campo">
        <span>Frase principal (bajo el nombre)</span>
        <input maxLength={80} value={extra.titular} onChange={(e) => cambiar({ titular: e.target.value })} placeholder="Ej: Cortes de precisión y barba clásica" />
      </label>

      <div className="campo">
        <span>Cifras (opcional)</span>
        <div className="acciones">
          <input inputMode="numeric" style={{ flex: 1, minWidth: 0 }} value={extra.anios ?? ""} onChange={(e) => cambiar({ anios: num(e.target.value) })} placeholder="Años de experiencia" />
          <input inputMode="numeric" style={{ flex: 1, minWidth: 0 }} value={extra.cortes ?? ""} onChange={(e) => cambiar({ cortes: num(e.target.value) })} placeholder="Cortes hechos" />
        </div>
      </div>

      <div className="campo">
        <span>Barberos en tu página</span>
        {b.barberos.map((p) => {
          const f = urlPagina(p.foto_path);
          return (
            <div key={p.id} className="mpx-barbero">
              <button type="button" className="mpx-foto" disabled={trabajando !== ""} style={f ? { backgroundImage: `url(${f})` } : undefined} onClick={() => { setFotoDe(p.id); entFoto.current?.click(); }}>
                {trabajando === "foto" && fotoDe === p.id ? "…" : f ? "" : "+ Foto"}
              </button>
              <div className="mpx-datos">
                <b>{p.nombre}</b>
                <input maxLength={40} value={p.especialidad} onChange={(e) => cambiarBarbero(p.id, { especialidad: e.target.value })} placeholder="Especialidad (ej: Degradados)" />
                <textarea rows={2} maxLength={160} value={p.descripcion} onChange={(e) => cambiarBarbero(p.id, { descripcion: e.target.value })} placeholder="Descripción corta" />
              </div>
            </div>
          );
        })}
      </div>

      <label className="campo">
        <span>Reseña de un cliente</span>
        <textarea rows={3} maxLength={240} value={extra.resena_texto} onChange={(e) => cambiar({ resena_texto: e.target.value })} placeholder="Lo que dijo tu cliente" />
        <input maxLength={60} value={extra.resena_autor} onChange={(e) => cambiar({ resena_autor: e.target.value })} placeholder="Nombre (ej: Matías R. · Cliente)" />
      </label>

      <div className="campo">
        <span>Redes sociales (@usuario o enlace)</span>
        <input maxLength={120} value={extra.instagram} onChange={(e) => cambiar({ instagram: e.target.value })} placeholder="Instagram" />
        <input maxLength={120} value={extra.tiktok} onChange={(e) => cambiar({ tiktok: e.target.value })} placeholder="TikTok" />
        <input maxLength={120} value={extra.facebook} onChange={(e) => cambiar({ facebook: e.target.value })} placeholder="Facebook" />
      </div>

      <div className="campo">
        <span>Secciones visibles</span>
        {SECCIONES.map((s) => {
          const on = !extra.ocultas.includes(s.clave);
          return (
            <label key={s.clave} className="mpx-sec">
              <input type="checkbox" checked={on} onChange={() => cambiar({ ocultas: on ? [...extra.ocultas, s.clave] : extra.ocultas.filter((x) => x !== s.clave) })} />
              {s.texto}
            </label>
          );
        })}
      </div>

      <div className="acciones">
        <button className="btn btn-primario btn-chico" disabled={trabajando !== ""} onClick={() => void guardar()}>
          {trabajando === "guardar" ? "Guardando…" : "Guardar"}
        </button>
        <button className="btn btn-borde btn-chico" disabled={trabajando !== ""} onClick={cancelar}>
          Cancelar
        </button>
      </div>
    </>
  );
}

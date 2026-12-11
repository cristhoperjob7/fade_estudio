import SelectorComuna from "./SelectorComuna";
import SelectorGenero, { validarGenero } from "./SelectorGenero";
import { soloOchoDigitos, validarCelular, validarNombre, validarObligatorio } from "../lib/validacion";
import type { MiPerfil } from "../lib/perfil";
import "../styles/panel-lateral.css";
import "../styles/datos-perfil.css";

export type ValoresDatos = { nombre: string; apellidos: string; celular: string; genero: string; trato: string; generoTexto: string; aceptaGenero: boolean; region: string; comuna: string };
export type ErroresDatos = Partial<Record<keyof ValoresDatos, string>>;

/** Pasa lo guardado a lo que se escribe en el formulario (celular = solo los 8 números después del +569). */
export function valoresDesde(d: MiPerfil | null): ValoresDatos {
  const tel = (d?.telefono ?? "").replace(/\D/g, "");
  return {
    nombre: d?.nombre ?? "",
    apellidos: d?.apellidos ?? "",
    celular: /^569\d{8}$/.test(tel) ? tel.slice(3) : "",
    genero: d?.genero ?? "",
    trato: d?.sexo ?? (d?.genero === "personalizado" ? "otro" : ""),
    generoTexto: d?.genero_texto ?? "",
    aceptaGenero: Boolean(d?.genero_texto),
    region: d?.region ?? "",
    comuna: d?.comuna ?? "",
  };
}

/** Las mismas reglas del formulario de contratar (sin la restricción de dominios de correo). */
export function validarDatos(v: ValoresDatos): ErroresDatos {
  const e: ErroresDatos = {
    nombre: validarNombre(v.nombre, "tu nombre"),
    apellidos: validarNombre(v.apellidos, "tu apellido"),
    celular: validarCelular(v.celular),
    genero: validarGenero(v),
    region: validarObligatorio(v.region, "Elige tu región."),
    comuna: validarObligatorio(v.comuna, "Elige tu comuna."),
  };
  for (const k of Object.keys(e) as (keyof ValoresDatos)[]) if (!e[k]) delete e[k];
  return e;
}

/** Formulario de datos personales: lo usan «Mi perfil» y la pantalla obligatoria al entrar. */
export default function FormularioDatos({
  v,
  onCambio,
  errores,
  correo,
}: {
  v: ValoresDatos;
  onCambio: (v: ValoresDatos) => void;
  errores: ErroresDatos;
  correo?: string;
}) {
  const poner = (k: keyof ValoresDatos, valor: string) => onCambio({ ...v, [k]: valor });
  const msg = (k: keyof ValoresDatos) => (errores[k] ? <small className="dp-error" role="alert">{errores[k]}</small> : null);
  const mal = (k: keyof ValoresDatos) => (errores[k] ? true : undefined);

  return (
    <div className="dp">
      <div className="dp-par">
        <label className="campo">
          <span>Nombre</span>
          <input value={v.nombre} onChange={(e) => poner("nombre", e.target.value)} maxLength={40} autoComplete="given-name" aria-invalid={mal("nombre")} />
          {msg("nombre")}
        </label>
        <label className="campo">
          <span>Apellido</span>
          <input value={v.apellidos} onChange={(e) => poner("apellidos", e.target.value)} maxLength={40} autoComplete="family-name" aria-invalid={mal("apellidos")} />
          {msg("apellidos")}
        </label>
      </div>
        <label className="campo">
          <span>Celular</span>
          <span className="dp-cel">
            <i>+569</i>
            <input value={v.celular} onChange={(e) => poner("celular", soloOchoDigitos(e.target.value))} inputMode="numeric" placeholder="12345678" autoComplete="tel-national" aria-invalid={mal("celular")} />
          </span>
          {msg("celular")}
        </label>
      <SelectorGenero v={v} onCambio={(g) => onCambio({ ...v, ...g })} error={errores.genero} />
      <SelectorComuna region={v.region} comuna={v.comuna} onCambio={(region, comuna) => onCambio({ ...v, region, comuna })} />
      {(errores.region || errores.comuna) && <small className="dp-error" role="alert">{errores.region || errores.comuna}</small>}
      {correo !== undefined && (
        <label className="campo">
          <span>Correo</span>
          <input value={correo} readOnly disabled />
          <small>Es con el que entras; no se cambia aquí.</small>
        </label>
      )}
    </div>
  );
}

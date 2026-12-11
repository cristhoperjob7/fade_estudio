import { useState } from "react";
import { registrarConsentimiento } from "../lib/privacidad";
import "../styles/cookies.css";

// Elección de cookies del visitante. Se guarda en su propio navegador; al cambiar la versión se vuelve a preguntar.
const CLAVE = "fs-consentimiento";
const VERSION = 1;

function leer(): boolean | null {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE) ?? "null") as { version?: number; mapa?: boolean } | null;
    return g?.version === VERSION && typeof g.mapa === "boolean" ? g.mapa : null;
  } catch {
    return null;
  }
}

function guardar(mapa: boolean) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ version: VERSION, mapa, fecha: new Date().toISOString() }));
  } catch {
    /* sin almacenamiento (modo privado): la elección vale solo mientras la página esté abierta */
  }
}

/** Mapa de Google que no se carga sin permiso, junto con el aviso de cookies al pie de la pantalla. */
export default function MapaConPermiso({ src, titulo }: { src: string; titulo: string }) {
  const [permiso, setPermiso] = useState<boolean | null>(leer);
  const [aviso, setAviso] = useState(() => leer() === null);
  const [configurar, setConfigurar] = useState(false);
  const [marcado, setMarcado] = useState(false);

  const elegir = (mapa: boolean) => {
    guardar(mapa);
    void registrarConsentimiento("cookies", mapa, "cookies");
    setPermiso(mapa);
    setAviso(false);
    setConfigurar(false);
  };
  const abrir = () => {
    setMarcado(permiso === true);
    setConfigurar(true);
    setAviso(true);
  };

  return (
    <>
      {permiso ? (
        <iframe className="pq-mapa" title={titulo} src={src} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
      ) : (
        <div className="ck-sin-mapa">
          <p>El mapa no se muestra porque no ha autorizado las cookies de Google.</p>
          <button type="button" onClick={() => elegir(true)}>
            Autorizar y ver el mapa
          </button>
        </div>
      )}
      <p className="ck-enlace">
        <button type="button" onClick={abrir}>
          Preferencias de cookies
        </button>
      </p>

      {aviso && (
        <div className="ck" role="dialog" aria-labelledby="ck-titulo">
          <div className="ck-caja">
            <h2 id="ck-titulo">{configurar ? "Preferencias de cookies" : "Aviso de cookies"}</h2>
            {configurar ? (
              <>
                <label className="ck-op">
                  <input type="checkbox" checked disabled />
                  <span>
                    <b>Necesarias.</b> Permiten el funcionamiento del sitio. Siempre activas.
                  </span>
                </label>
                <label className="ck-op">
                  <input type="checkbox" checked={marcado} onChange={(e) => setMarcado(e.target.checked)} />
                  <span>
                    <b>Mapa de Google.</b> Muestra la ubicación del local. Google puede guardar cookies en su equipo.
                  </span>
                </label>
                <div className="ck-botones">
                  <button type="button" onClick={() => elegir(marcado)}>
                    Guardar preferencias
                  </button>
                </div>
              </>
            ) : (
              <>
                <p>
                  Este sitio usa el almacenamiento necesario para funcionar. El mapa de Google guarda cookies propias y solo se carga si usted lo autoriza. Más información en la{" "}
                  <a href="/privacidad" target="_blank" rel="noreferrer">
                    Política de Privacidad
                  </a>
                  .
                </p>
                <div className="ck-botones">
                  <button type="button" onClick={() => elegir(true)}>
                    Aceptar todas
                  </button>
                  <button type="button" onClick={() => elegir(false)}>
                    Rechazar
                  </button>
                  <button type="button" onClick={abrir}>
                    Configurar
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

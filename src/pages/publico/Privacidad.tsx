import { useEffect } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { FECHA_POLITICA, VERSION_POLITICA } from "../../lib/privacidad";
import "../../styles/privacidad.css";

const CORREO = "priv.verlabstudio@gmail.com";
const RESPONSABLE = "Cristhoper Vereau Burgos";
const DOMICILIO = "Salitrera Santa Ana, comuna de Puente Alto, Chile";

const SECCIONES = [
  "Identificación del responsable",
  "A quién se aplica y quién responde",
  "Datos personales que se tratan y su origen",
  "Finalidades y base de licitud",
  "Destinatarios y encargados",
  "Transferencias internacionales",
  "Plazos de conservación",
  "Medidas de seguridad",
  "Derechos de las personas",
  "Cómo ejercer sus derechos",
  "Menores de edad",
  "Decisiones automatizadas y publicidad",
  "Cambios a esta política",
];

/** Política de Privacidad. Si cambia de forma relevante, subir VERSION y FECHA. */
export default function Privacidad() {
  useEffect(() => {
    const antes = document.title;
    document.title = "Política de Privacidad · Fade Studio";
    window.scrollTo(0, 0);
    return () => {
      document.title = antes;
    };
  }, []);

  // El navegador permite guardar como PDF desde la ventana de impresión.
  const descargar = (soloAnexo: boolean) => {
    document.body.classList.toggle("priv-solo-anexo", soloAnexo);
    window.print();
    document.body.classList.remove("priv-solo-anexo");
  };

  return (
    <div className="priv">
      <article className="priv-doc">
        <header className="priv-cab">
          <Link state={{ volver: true }} to="/" className="priv-volver">
            Volver al inicio
          </Link>
          <h1>Política de Privacidad</h1>
          <p>
            Fade Studio, plataforma de agenda y reservas para barberías.
            <br />
            Versión {VERSION_POLITICA}, vigente desde el {FECHA_POLITICA}.
          </p>
          <button type="button" className="priv-boton" onClick={() => descargar(false)}>
            Descargar en PDF
          </button>
        </header>

        <p>
          Este documento explica qué datos personales se tratan al usar Fade Studio, para qué se usan, por cuánto tiempo se conservan y qué derechos tiene cada persona. Se rige
          por la Ley N° 19.628 sobre protección de la vida privada y considera las exigencias de la Ley N° 21.719, cuya vigencia comienza el 15 de octubre de 2027.
        </p>

        <nav className="priv-indice" aria-label="Índice">
          <h2>Índice</h2>
          <ol>
            {SECCIONES.map((t, i) => (
              <li key={t}>
                <a href={`#s${i + 1}`}>{t}</a>
              </li>
            ))}
            <li className="priv-sin-numero">
              <a href="#anexo1">Anexo I. Cookies y almacenamiento en el dispositivo</a>
            </li>
            <li className="priv-sin-numero">
              <a href="#anexo2">Anexo II. Modelo de solicitud de derechos</a>
            </li>
          </ol>
        </nav>

        <Seccion n={1}>
          <p>
            El responsable de la plataforma es <b>{RESPONSABLE}</b>, persona natural, cuyo domicilio se indica en la <a href="#s10">sección 10</a>. El contacto para materias de privacidad es{" "}
            <a href={`mailto:${CORREO}`}>{CORREO}</a>.
          </p>
        </Seccion>

        <Seccion n={2}>
          <p>La responsabilidad sobre los datos depende de la relación con la persona:</p>
          <ul>
            <li>
              <b>Clientes que reservan en una barbería.</b> La barbería es la responsable de los datos de sus clientes. Fade Studio los trata por encargo de ella, solo para prestar el
              servicio.
            </li>
            <li>
              <b>Dueños de barbería, personal y quienes solicitan contratar.</b> El responsable es {RESPONSABLE}.
            </li>
          </ul>
        </Seccion>

        <Seccion n={3}>
          <Tabla
            cabecera={["Persona", "Datos"]}
            filas={[
              ["Cliente que reserva", "Nombre, número de WhatsApp, citas, servicios, montos y comprobante de transferencia."],
              ["Cliente en lista de espera", "Nombre, número de WhatsApp, servicio y fecha solicitada."],
              ["Quien solicita contratar", "Nombre, apellido, nombre de la barbería, correo, teléfono, género, región y comuna."],
              ["Dueño y personal", "Nombre, apellidos, correo, teléfono, género, región, comuna, fotografía, agenda y comisiones."],
              ["Quien acepta esta política o elige sobre cookies", "Fecha, versión, elección, origen y un identificador de la cuenta o del navegador."],
              ["Barbería", "Banco, tipo y número de cuenta, RUT, titular y correo, para recibir transferencias."],
              ["Cualquier visitante", "Dirección IP transformada en un código irreversible (hash), usada para prevenir abusos."],
            ]}
          />
          <p>El género sirve solo para saber cómo nombrar a la persona. Escribirlo en la opción «Personalizado» es voluntario; como puede ser un dato sensible, se guarda únicamente con una autorización aparte.</p>
          <p>Los datos los entrega la propia persona. En el caso de las citas ingresadas en el local, los registra la barbería.</p>
        </Seccion>

        <Seccion n={4}>
          <Tabla
            cabecera={["Finalidad", "Base de licitud"]}
            filas={[
              ["Agendar, confirmar y recordar horas", "Ejecución del servicio solicitado por la persona."],
              ["Validar pagos por transferencia y llevar la caja", "Ejecución del servicio y cumplimiento de obligaciones de la barbería."],
              ["Reconocer a un cliente que ya se atendió (WhatsApp y primer nombre)", "Ejecución del servicio, a solicitud de la persona."],
              ["Avisar horas liberadas a quienes están en lista de espera", "Consentimiento, al anotarse en la lista."],
              ["Crear y administrar cuentas y suscripciones", "Ejecución del contrato."],
              ["Proteger la plataforma contra abusos y fraudes", "Interés legítimo en la seguridad del servicio."],
            ]}
          />
        </Seccion>

        <Seccion n={5}>
          <p>Los datos no se venden ni se ceden con fines comerciales. Los reciben, según corresponda:</p>
          <ul>
            <li>La barbería donde se reserva y el personal autorizado por ella.</li>
            <li>Supabase, proveedor de base de datos, autenticación y almacenamiento de archivos.</li>
            <li>Cloudflare, proveedor de alojamiento y distribución del sitio.</li>
            <li>Google, a través del mapa que muestran las páginas de algunas barberías.</li>
            <li>Los servicios de notificaciones de Apple, Google o Mozilla, solo para los avisos al personal que los activa.</li>
            <li>Autoridades competentes, cuando la ley lo exija.</li>
          </ul>
          <p>Los enlaces a WhatsApp, Waze y redes sociales llevan a servicios de terceros, que aplican sus propias políticas.</p>
        </Seccion>

        <Seccion n={6}>
          <p>
            La base de datos y los archivos se alojan en servidores de Supabase ubicados en São Paulo, Brasil. El sitio se distribuye mediante la red mundial de Cloudflare, y Google
            puede tratar datos del mapa fuera de Chile. Por lo tanto, existe transferencia internacional de datos.
          </p>
        </Seccion>

        <Seccion n={7}>
          <Tabla
            cabecera={["Dato", "Plazo"]}
            filas={[
              ["Comprobantes de transferencia", "1 mes."],
              ["Datos personales de clientes sin visitas", "2 años. Después se eliminan o se desvinculan de la persona, conservando el registro de la venta."],
              ["Lista de espera", "30 días después de la fecha solicitada."],
              ["Código de la dirección IP", "30 días en las reservas y 7 días en los registros de control de abusos."],
              ["Cuentas de dueños y personal", "Mientras la cuenta esté vigente."],
              ["Solicitudes de contratación", "Mientras sean necesarias para gestionar la contratación."],
              ["Registro de aceptaciones", "Se conserva como evidencia mientras la ley lo exija."],
            ]}
          />
        </Seccion>

        <Seccion n={8}>
          <ul>
            <li>Conexión cifrada entre el dispositivo y la plataforma.</li>
            <li>Acceso a los datos restringido según la barbería y el rol de cada usuario.</li>
            <li>Comprobantes de pago en almacenamiento privado.</li>
            <li>Límites de intentos para evitar el uso abusivo de formularios y búsquedas.</li>
          </ul>
          <p>Ningún sistema es completamente infalible. Ante un incidente que afecte datos personales, se actuará conforme a la ley.</p>
        </Seccion>

        <Seccion n={9}>
          <p>Toda persona puede solicitar:</p>
          <ul>
            <li>
              <b>Acceso:</b> saber qué datos suyos se tratan, su origen, destinatarios y finalidad.
            </li>
            <li>
              <b>Rectificación:</b> corregir datos inexactos o incompletos.
            </li>
            <li>
              <b>Supresión:</b> eliminar datos cuando no exista una razón legal para conservarlos.
            </li>
            <li>
              <b>Bloqueo:</b> suspender temporalmente su tratamiento.
            </li>
            <li>
              <b>Oposición:</b> oponerse a un tratamiento determinado.
            </li>
            <li>
              <b>Portabilidad:</b> recibir sus datos en un formato de uso común.
            </li>
          </ul>
          <p>
            También puede retirar su consentimiento en cualquier momento. La oposición y la portabilidad, tal como las define la Ley N° 21.719, serán exigibles desde su vigencia. A partir
            de esa fecha, además, se podrá reclamar ante la Agencia de Protección de Datos Personales. Hoy corresponde la acción ante los tribunales que establece la Ley N° 19.628.
          </p>
        </Seccion>

        <Seccion n={10}>
          <p>
            Escriba a <a href={`mailto:${CORREO}`}>{CORREO}</a> indicando el derecho que ejerce y la barbería relacionada. Puede usar el modelo del Anexo II. Para proteger sus datos, se
            verificará su identidad antes de responder. Las solicitudes son gratuitas y se responden dentro de los plazos legales. Si el pedido corresponde a datos de una barbería, se le
            derivará a ella o se atenderá por su encargo. Domicilio del responsable: {DOMICILIO}.
          </p>
        </Seccion>

        <Seccion n={11}>
          <p>La plataforma no pide la edad al reservar. Las reservas para menores de edad debe hacerlas una persona adulta responsable.</p>
        </Seccion>

        <Seccion n={12}>
          <p>No se toman decisiones automatizadas que produzcan efectos sobre las personas, ni se envía publicidad.</p>
        </Seccion>

        <Seccion n={13}>
          <p>Los cambios se publicarán en esta página con una nueva versión y fecha. Cuando sean relevantes, se pedirá aceptarlos nuevamente donde corresponda.</p>
        </Seccion>

        <section id="anexo1" className="priv-seccion">
          <h2>Anexo I. Cookies y almacenamiento en el dispositivo</h2>
          <Tabla
            cabecera={["Nombre", "Proveedor", "Finalidad", "Duración", "Categoría"]}
            filas={[
              ["sb-elqvumcckodpwsqjupji-auth-token", "Supabase", "Mantener la sesión del personal.", "Hasta cerrar sesión.", "Necesaria"],
              ["fs-agenda-vista", "Fade Studio", "Recordar la forma de ver la agenda.", "Hasta borrar los datos del navegador.", "Preferencia"],
              ["Caché de la aplicación", "Fade Studio", "Funcionar como aplicación instalada.", "Hasta la siguiente actualización.", "Necesaria"],
              ["fs-anonimo", "Fade Studio", "Identificar el navegador al dejar constancia de una aceptación.", "Hasta borrar los datos del navegador.", "Necesaria"],
              ["fs-consentimiento", "Fade Studio", "Recordar su elección sobre cookies.", "Hasta borrar los datos del navegador.", "Necesaria"],
              ["Cookies del mapa", "Google", "Mostrar la ubicación de la barbería.", "Definida por Google.", "No esencial"],
            ]}
          />
          <p>Fade Studio no usa herramientas de analítica ni de publicidad. El mapa de Google solo se carga si usted lo autoriza, y puede cambiar su elección en «Preferencias de cookies», bajo el mapa.</p>
        </section>

        <section id="anexo2" className="priv-seccion priv-anexo">
          <h2>Anexo II. Modelo de solicitud de derechos</h2>
          <p>
            Dirigida a: {RESPONSABLE}, {CORREO}.
          </p>
          <ol className="priv-formulario">
            <li>Nombre completo:</li>
            <li>Número de WhatsApp o correo registrado:</li>
            <li>Barbería relacionada:</li>
            <li>Derecho que ejerce (acceso, rectificación, supresión, bloqueo, oposición o portabilidad):</li>
            <li>Detalle de la solicitud:</li>
            <li>Medio para recibir la respuesta:</li>
            <li>Fecha y firma:</li>
          </ol>
          <button type="button" className="priv-boton priv-no-imprimir" onClick={() => descargar(true)}>
            Descargar este modelo
          </button>
        </section>
      </article>
    </div>
  );
}

function Seccion({ n, children }: { n: number; children: ReactNode }) {
  return (
    <section id={`s${n}`} className="priv-seccion">
      <h2>
        {n}. {SECCIONES[n - 1]}
      </h2>
      {children}
    </section>
  );
}

function Tabla({ cabecera, filas }: { cabecera: string[]; filas: string[][] }) {
  return (
    <div className={`priv-tabla${cabecera.length > 2 ? " priv-ancha" : ""}`}>
      <table>
        <thead>
          <tr>
            {cabecera.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f[0]}>
              {f.map((c, i) => (
                <td key={i} data-col={cabecera[i]}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

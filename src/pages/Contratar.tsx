import { BanderaChile } from "../components/CampoWhatsapp";
import { GENEROS, validarGenero } from "../components/SelectorGenero";
import type { ValorGenero } from "../components/SelectorGenero";
import CasillaPrivacidad from "../components/CasillaPrivacidad";
import CartelCancelar from "../components/CartelCancelar";
import Plegable from "../components/Plegable";
import { useCodigoFundador } from "../lib/fundador";
import { VERSION_POLITICA, idAnonimo } from "../lib/privacidad";
import CodigoDescuento from "../components/CodigoDescuento";
import type { CodigoValido } from "../components/CodigoDescuento";
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { flushSync } from "react-dom";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { configurado, supabase } from "../lib/supabase";
import { enlaceWhatsapp } from "../lib/whatsapp";
import { DIAS_PRUEBA, ahorroAnual, mesesGratis, usePlanes } from "../lib/planes";
import type { PlanClave } from "../lib/planes";
import { NOMBRES_REGION, REGIONES } from "../lib/chile";
import { DOMINIOS_CORREO, limpiar, soloOchoDigitos, validarBarberia, validarCelular, validarCorreo, validarNombre, validarObligatorio } from "../lib/validacion";
import { CabeceraPortada, Ic, PiePortada } from "../components/Portada";
import "../styles/landing.css";
import "../styles/contratar.css";

const SOPORTE = ((import.meta.env.VITE_SOPORTE_WHATSAPP as string | undefined) ?? "").replace(/\D/g, "");
type Ciclo = "mensual" | "anual" | "prueba";
type Campo = "nombre" | "apellido" | "celular" | "correo" | "genero" | "barberia" | "region" | "comuna";
/** Una pregunta por pantalla: primero el dueño y después su barbería. Al final, la confirmación. */
const PASOS: { c: Campo; grupo: string; pregunta: string; etiqueta: string }[] = [
  { c: "nombre", grupo: "Sobre ti", pregunta: "¿Cómo te llamas?", etiqueta: "Nombre" },
  { c: "apellido", grupo: "Sobre ti", pregunta: "¿Y tu apellido?", etiqueta: "Apellido" },
  { c: "celular", grupo: "Sobre ti", pregunta: "¿A qué celular te escribimos?", etiqueta: "Celular" },
  { c: "correo", grupo: "Sobre ti", pregunta: "¿Cuál es tu correo?", etiqueta: "Correo" },
  { c: "genero", grupo: "Sobre ti", pregunta: "¿Cuál es tu género?", etiqueta: "Género" },
  { c: "barberia", grupo: "Tu barbería", pregunta: "¿Cómo se llama tu barbería?", etiqueta: "Nombre" },
  { c: "comuna", grupo: "Tu barbería", pregunta: "¿En qué comuna está tu barbería?", etiqueta: "Comuna" },
];
const FIN = PASOS.length;
const sinTildes = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Todas las comunas con su región: se busca la comuna y la región se completa sola. */
const COMUNAS = NOMBRES_REGION.flatMap((region) => (REGIONES[region] ?? []).map((comuna) => ({ comuna, region, clave: sinTildes(comuna) })));
const CLAVES: PlanClave[] = ["basico", "pro", "vip"];
const esPlan = (x: string | null): x is PlanClave => !!x && (CLAVES as string[]).includes(x);
const esCiclo = (x: string | null): x is Ciclo => x === "mensual" || x === "anual" || x === "prueba";
const clp = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");

/** Proceso de contratación: una pregunta a la vez, con flecha para avanzar (o la tecla Enter). */
export default function Contratar() {
  const [q] = useSearchParams();
  const precios = usePlanes();
  const plan: PlanClave = esPlan(q.get("plan")) ? (q.get("plan") as PlanClave) : q.get("ciclo") === "prueba" ? "basico" : "pro";
  const pedido: Ciclo = esCiclo(q.get("ciclo")) ? (q.get("ciclo") as Ciclo) : "mensual";
  const [ciclo, setCiclo] = useState<Ciclo>(pedido === "prueba" ? "mensual" : pedido); // la prueba ahora va incluida en todos

  const [v, setV] = useState({ nombre: "", apellido: "", barberia: "", celular: "", correo: "", region: "", comuna: "" });
  const [gen, setGen] = useState<ValorGenero>({ genero: "", trato: "", generoTexto: "", aceptaGenero: false });
  const [acepta, setAcepta] = useState(false);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const fundador = useCodigoFundador();
  const [desc, setDesc] = useState<CodigoValido | null>(null);
  const [vista, setVista] = useState<{ paso: number; sale: number | null; atras: boolean }>({ paso: 0, sale: null, atras: false });
  const [aviso1, setAviso1] = useState(""); // por qué no se puede avanzar todavía
  const [buscar, setBuscar] = useState("");
  const [caja, setCaja] = useState<{ height: number; top: number } | null>(null); // lo que se ve sobre el teclado
  const editando = useRef(false); // llegó desde el resumen a corregir un dato
  const escena = useRef<HTMLFormElement>(null);
  const reloj = useRef<number | undefined>(undefined);
  const navegar = useNavigate();
  const paso = vista.paso;

  const enfocar = () => {
    const campo = escena.current?.querySelector<HTMLInputElement>(".rg-actual input[data-foco]");
    if (campo) campo.focus({ preventScroll: true });
    else (document.activeElement as HTMLElement | null)?.blur();
  };

  // El cursor parte en el primer campo, y la pantalla sigue a la zona visible cuando aparece el teclado:
  // el iPhone además la desplaza (offsetTop), y sin seguirla queda todo en negro.
  useEffect(() => {
    enfocar();
    const vv = window.visualViewport;
    let espera: number | undefined;
    const alCampo = () => {
      const el = document.activeElement;
      if (el instanceof HTMLInputElement && el.type !== "checkbox" && el.closest(".rg-final")) el.scrollIntoView({ block: "center" });
    };
    const medir = () => setCaja(vv ? { height: vv.height, top: vv.offsetTop } : null);
    const alCambiar = () => {
      medir();
      window.clearTimeout(espera);
      espera = window.setTimeout(alCampo, 80); // en el resumen, el campo que se escribe queda a la vista
    };
    medir();
    vv?.addEventListener("resize", alCambiar);
    vv?.addEventListener("scroll", medir);
    return () => {
      vv?.removeEventListener("resize", alCambiar);
      vv?.removeEventListener("scroll", medir);
      window.clearTimeout(espera);
      window.clearTimeout(reloj.current);
    };
  }, []);

  const ir = (n: number) => {
    window.clearTimeout(reloj.current);
    if (n === FIN) editando.current = false;
    // Se dibuja de inmediato para que el teclado del iPhone no se cierre entre pregunta y pregunta.
    flushSync(() => {
      setVista((x) => ({ paso: n, sale: x.paso, atras: n < x.paso }));
      setAviso1("");
      setBuscar(PASOS[n]?.c === "comuna" ? v.comuna : ""); // al corregir, se ve la que estaba
      setError("");
    });
    enfocar();
    // Al terminar el movimiento el foco queda en el campo de la pregunta nueva (ya se había puesto al empezar, para no cerrar el teclado del iPhone).
    reloj.current = window.setTimeout(() => {
      setVista((x) => ({ ...x, sale: null }));
      enfocar();
    }, 460);
  };

  const p = precios.find((x) => x.clave === plan) ?? precios[0]!;
  const ciclos: { v: Ciclo; t: string }[] = [
    { v: "mensual", t: "Mensual" },
    { v: "anual", t: "Anual" },
  ];

  // ---- precios ----
  const original = ciclo === "prueba" ? 0 : ciclo === "anual" ? p.precio_anual : p.precio_mensual;
  const codigo = ciclo === "mensual" ? desc : null; // los códigos son solo para el plan mensual
  const pct = codigo ? codigo.porcentaje : 0;
  const final = Math.round((original * (100 - pct)) / 100);
  const unidad = ciclo === "anual" ? "año" : "mes";

  // ---- validación ----
  const errores: Record<Campo, string> = {
    nombre: validarNombre(v.nombre, "tu nombre"),
    apellido: validarNombre(v.apellido, "tu apellido"),
    barberia: validarBarberia(v.barberia),
    celular: validarCelular(v.celular),
    genero: validarGenero(gen),
    correo: validarCorreo(v.correo),
    region: validarObligatorio(v.region, "Elige tu región."),
    comuna: validarObligatorio(v.comuna, "Elige tu comuna."),
  };
  const poner = (c: Campo, valor: string) => {
    setV((x) => ({ ...x, [c]: valor }));
    setAviso1("");
  };

  const siguiente = () => (editando.current ? FIN : paso + 1);
  const seguir = () => {
    const actual = PASOS[paso];
    if (!actual) return;
    if (errores[actual.c]) return setAviso1(errores[actual.c]);
    ir(siguiente());
  };
  const volver = () => {
    if (editando.current) return ir(FIN);
    if (paso === 0) return navegar("/fade-studio#planes");
    ir(paso - 1);
  };
  /** Las listas avanzan solas: se marca la opción y enseguida pasa a la pregunta siguiente. */
  const avanzarSolo = (destino: number) => {
    window.clearTimeout(reloj.current);
    reloj.current = window.setTimeout(() => ir(destino), 220);
  };
  const elegirComuna = (x: { comuna: string; region: string }) => {
    setV((d) => ({ ...d, comuna: x.comuna, region: x.region }));
    setBuscar(x.comuna);
    setAviso1("");
    avanzarSolo(siguiente());
  };
  const elegirGenero = (g: string) => {
    setGen((x) => ({ ...x, genero: g }));
    setAviso1("");
    if (g !== "personalizado") avanzarSolo(siguiente());
  };

  const escrito = sinTildes(buscar.trim());
  const comunas =
    v.comuna && buscar === v.comuna
      ? COMUNAS.filter((x) => x.comuna === v.comuna)
      : escrito.length < 2
        ? []
        : COMUNAS.filter((x) => x.clave.includes(escrito))
            .sort((a, b) => a.clave.indexOf(escrito) - b.clave.indexOf(escrito))
            .slice(0, 8);

  const alTeclear = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement) || e.target.type === "checkbox") return;
    e.preventDefault();
    if (PASOS[paso]?.c === "comuna" && comunas[0]) return elegirComuna(comunas[0]);
    seguir();
  };

  const resumen = `Plan ${p.nombre} · ${ciclo === "prueba" ? `prueba de ${DIAS_PRUEBA} días gratis` : ciclo === "anual" ? "pago anual" : "pago mensual"}`;

  const enviar = async () => {
    setError("");
    const falla = PASOS.findIndex((x) => errores[x.c]);
    if (falla >= 0) {
      editando.current = true;
      return ir(falla);
    }
    if (!acepta) return setError("Marca que leíste la Política de Privacidad.");
    setEnviando(true);
    const { error: err } = await supabase.rpc("crear_solicitud_v2", {
      p_nombre: limpiar(v.nombre),
      p_apellido: limpiar(v.apellido),
      p_barberia: limpiar(v.barberia),
      p_celular: v.celular,
      p_genero: gen.genero,
      p_trato: gen.trato,
      p_genero_texto: gen.generoTexto,
      p_acepta_genero: gen.aceptaGenero,
      p_acepta_privacidad: acepta,
      p_version: VERSION_POLITICA,
      p_anon: idAnonimo(),
      p_correo: v.correo.trim().toLowerCase(),
      p_region: v.region,
      p_comuna: v.comuna,
      p_plan: plan,
      p_ciclo: ciclo,
      p_codigo: codigo?.codigo ?? null,
    });
    setEnviando(false);
    if (err) return setError(err.message.length < 140 ? err.message : "No pudimos enviar tu solicitud. Intenta de nuevo.");
    setEnviado(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const detalle =
    ciclo === "prueba"
      ? `Plan ${p.nombre} con prueba gratis de ${DIAS_PRUEBA} días (después ${clp(p.precio_mensual)}/mes).`
      : `Plan ${p.nombre} (${ciclo === "anual" ? "anual" : "mensual"}), con ${DIAS_PRUEBA} días de prueba gratis. Precio original: ${clp(original)}.` +
        (codigo ? ` Código ${codigo.codigo}: −${codigo.porcentaje}%. Precio con descuento: ${clp(final)}.` : ` Sin código de descuento. Precio a pagar: ${clp(final)}.`);
  const aviso = SOPORTE
    ? enlaceWhatsapp(
        SOPORTE,
        `Hola, soy ${limpiar(v.nombre)} ${limpiar(v.apellido)} de ${limpiar(v.barberia)}. Acabo de enviar mi solicitud en Fade Studio.\n${detalle}`,
      )
    : "";

  const gratis = mesesGratis(p);
  const ahorro = ahorroAnual(p);

  const miniPlan = (
    <div className={`fs-mini${codigo ? " oferta" : ""}`}>
      <div className="fs-mini-top">
        <span>Tu plan</span>
        <Link state={{ volver: true }} to="/fade-studio#planes">Cambiar plan</Link>
      </div>
      <b className="fs-mini-plan">{p.nombre}</b>
      <div className={`fs-ciclos fa-sw${ciclo === "anual" ? " fa-anual" : ""}`} role="radiogroup" aria-label="Forma de pago" style={{ gridTemplateColumns: `repeat(${ciclos.length}, 1fr)` }}>
        {ciclo !== "prueba" && <i className="fa-pill" aria-hidden="true" />}
        {ciclos.map((c) => (
          <button key={c.v} type="button" role="radio" aria-checked={ciclo === c.v} className={ciclo === c.v ? "on" : ""} onClick={() => setCiclo(c.v)}>
            {c.t}
            {c.v === "anual" && gratis > 0 && (
              <small>
                {gratis} {gratis === 1 ? "mes" : "meses"} gratis
              </small>
            )}
          </button>
        ))}
      </div>
      <Plegable abierto={!!codigo}>{desc && <span className="fs-oferta-tag">★ PRECIO FUNDADOR −{desc.porcentaje}%</span>}</Plegable>
      <div className="fs-mini-precio" aria-live="polite">
        {ciclo === "prueba" ? (
          <>
            <b>$0</b>
            <small>por {DIAS_PRUEBA} días. Después {clp(p.precio_mensual)}/mes. Cancelas antes y no pagas nada.</small>
          </>
        ) : (
          <>
            <span key={ciclo} className="fa-entra">
              {codigo && <s>{clp(original)}</s>}
              <b>{clp(final)}</b>
              <small>/{unidad}</small>
            </span>
          </>
        )}
      </div>
      {ahorro > 0 && (
        <Plegable abierto={ciclo === "anual"}>
          <div className="fa-ahorro">
            <b>Ahorras {clp(ahorro)} al año</b>
            <p>
              Antes <s>{clp(p.precio_mensual * 12)}</s> · te sale a {clp(Math.round(p.precio_anual / 12))} al mes
            </p>
          </div>
        </Plegable>
      )}
      <Plegable abierto={!!codigo}>
        {desc && (
          <>
            <p className="fs-mini-ahorro">Ahorras {clp(Math.round((p.precio_mensual * desc.porcentaje) / 100))} cada mes</p>
            <p className="fs-lock">
              <Ic n="shield" s={16} />
              <span>
                Código <b>{desc.codigo}</b>: precio especial por {desc.meses} {desc.meses === 1 ? "mes" : "meses"}.
              </span>
            </p>
          </>
        )}
      </Plegable>
    </div>
  );

  const valorDe = (c: Campo) => {
    if (c === "celular") return `+569 ${v.celular}`;
    if (c === "genero") return gen.genero === "personalizado" && gen.generoTexto.trim() ? gen.generoTexto : GENEROS.find(([g]) => g === gen.genero)?.[1] ?? "";
    return c === "comuna" ? `${v.comuna}, ${v.region}` : v[c];
  };

  const texto = (c: "nombre" | "apellido" | "barberia" | "correo", extra: Record<string, unknown>) => (
    <div className="rg-linea">
      <input data-foco value={v[c]} onChange={(e) => poner(c, c === "correo" ? e.target.value.replace(/\s/g, "") : e.target.value)} enterKeyHint="next" aria-label={PASOS.find((x) => x.c === c)?.pregunta} {...extra} />
    </div>
  );
  const opcion = (valor: string, etiqueta: string, marcada: boolean, alTocar: (x: string) => void) => (
    <button key={valor} type="button" className={`rg-op${marcada ? " on" : ""}`} aria-pressed={marcada} onClick={() => alTocar(valor)}>
      {etiqueta}
    </button>
  );

  const entrada = (c: Campo): ReactNode => {
    switch (c) {
      case "nombre":
        return texto(c, { maxLength: 40, autoComplete: "given-name", placeholder: "Tu nombre" });
      case "apellido":
        return texto(c, { maxLength: 40, autoComplete: "family-name", placeholder: "Tu apellido" });
      case "barberia":
        return texto(c, { maxLength: 60, autoComplete: "organization", placeholder: "Nombre del local" });
      case "correo":
        return (
          <>
            {texto(c, { type: "email", inputMode: "email", maxLength: 80, autoComplete: "email", autoCapitalize: "none", placeholder: "nombre@gmail.com" })}
            <p className="rg-pie rg-izq">Aceptamos {DOMINIOS_CORREO.map((d) => "@" + d).join(", ")}</p>
          </>
        );
      case "celular":
        return (
          <div className="rg-linea">
            <i aria-hidden="true"><BanderaChile /> +56 9</i>
            <input data-foco type="tel" inputMode="numeric" value={v.celular} onChange={(e) => poner("celular", soloOchoDigitos(e.target.value))} autoComplete="tel-national" placeholder="1234 5678" aria-label="Celular, 8 números después del +569" enterKeyHint="next" />
          </div>
        );
      case "genero":
        return (
          <>
            <div className="rg-ops">{GENEROS.map(([g, t]) => opcion(g, t, gen.genero === g, elegirGenero))}</div>
            {gen.genero === "personalizado" && (
              <div className="rg-extra">
                <div className="rg-linea">
                  <input value={gen.generoTexto} onChange={(e) => setGen((x) => ({ ...x, generoTexto: e.target.value }))} maxLength={40} autoComplete="off" placeholder="¿Cuál es tu género? (opcional)" aria-label="¿Cuál es tu género? (opcional)" />
                </div>
                {gen.generoTexto.trim() && (
                  <label className="rg-marca">
                    <input type="checkbox" checked={gen.aceptaGenero} onChange={(e) => setGen((x) => ({ ...x, aceptaGenero: e.target.checked }))} />
                    <span>Autorizo que se guarde este dato en mi perfil.</span>
                  </label>
                )}
                <select value={gen.trato} onChange={(e) => setGen((x) => ({ ...x, trato: e.target.value }))} aria-label="Referirse a mí como">
                  <option value="" disabled>
                    Referirse a mí como…
                  </option>
                  <option value="femenino">Femenino</option>
                  <option value="masculino">Masculino</option>
                  <option value="otro">Otro</option>
                </select>
              </div>
            )}
          </>
        );
      case "region":
        return null; // se completa sola al elegir la comuna
      case "comuna":
        return (
          <>
            <div className="rg-linea">
              <input
                data-foco
                value={buscar}
                onChange={(e) => {
                  setBuscar(e.target.value);
                  setV((d) => ({ ...d, comuna: "", region: "" }));
                  setAviso1("");
                }}
                autoComplete="off"
                placeholder="Escribe tu comuna"
                aria-label="¿En qué comuna está tu barbería?"
                enterKeyHint="next"
              />
            </div>
            <div className="rg-ops">
              {comunas.map((x) => (
                <button key={x.comuna} type="button" className={`rg-op rg-comuna${v.comuna === x.comuna ? " on" : ""}`} aria-pressed={v.comuna === x.comuna} onClick={() => elegirComuna(x)}>
                  <b>{x.comuna}</b>
                  <small>{x.region}</small>
                </button>
              ))}
            </div>
            {escrito.length >= 2 && !comunas.length && <p className="rg-pie rg-izq">No encontramos esa comuna.</p>}
          </>
        );
    }
  };

  const confirmacion = (
    <>
      <h1>Revisa antes de enviar</h1>
      {["Sobre ti", "Tu barbería"].map((g) => (
        <section className="rg-res" key={g}>
          <h2>{g}</h2>
          {PASOS.map((x, i) =>
            x.grupo === g ? (
              <button
                key={x.c}
                type="button"
                onClick={() => {
                  editando.current = true;
                  ir(i);
                }}
              >
                <span>{x.etiqueta}</span>
                <b>{valorDe(x.c)}</b>
                <em>Editar</em>
              </button>
            ) : null,
          )}
        </section>
      ))}
      {miniPlan}
      <div className="fa-cambio">
        <Plegable abierto={ciclo === "mensual"}>
          <CodigoDescuento valor={desc} onCambio={setDesc} clase="en-portada" />
        </Plegable>
        <Plegable abierto={ciclo === "anual"}>
          <p className="rg-pie">Los códigos de descuento son solo para el plan mensual: el anual ya trae meses gratis.</p>
        </Plegable>
      </div>
      {!configurado && (
        <p className="fs-error" role="alert">
          Falta conectar Supabase en este sitio.
        </p>
      )}
      {error && (
        <p className="fs-error" role="alert">
          {error}
        </p>
      )}
      <CasillaPrivacidad
        marcada={acepta}
        onCambio={(x) => {
          setAcepta(x);
          setError("");
        }}
      />
      <button className="fs-btn fs-btn-oro" type="button" disabled={enviando || !configurado || !acepta} onClick={() => void enviar()}>
        {enviando ? "Enviando…" : `Contratar plan ${p.nombre}`}
      </button>
      <button className="cx-abrir" type="button" onClick={() => setCancelando(true)}>
        Cancelar
      </button>
      <p className="rg-pie">Tienes {DIAS_PRUEBA} días de prueba gratis. Después empiezas a pagar {clp(final)}/{unidad}.</p>
      {cancelando && (
        <CartelCancelar
          plan={p}
          anual={ciclo === "anual"}
          descuento={desc}
          oferta={fundador}
          onSeguir={() => setCancelando(false)}
          onMensual={(codigo) => {
            setDesc(codigo);
            setCiclo("mensual");
            setCancelando(false);
          }}
          onCancelar={() => navegar("/fade-studio#planes")}
        />
      )}
    </>
  );

  const panel = (i: number, clase: string) => {
    const x = PASOS[i];
    return (
      <div key={i} className={`rg-panel${x ? "" : " rg-final"} ${clase}`} aria-hidden={clase.includes("rg-sale") || undefined}>
        <div className="rg-centro">
          {x ? (
            <>
              {i === 0 && (
                <p className="rg-plan">
                  Plan {p.nombre} · {ciclo === "prueba" ? `${DIAS_PRUEBA} días gratis` : ciclo}
                </p>
              )}
              <h1>{x.pregunta}</h1>
              {entrada(x.c)}
              {i === paso && aviso1 && (
                <p className="rg-aviso" role="alert">
                  {aviso1}
                </p>
              )}
            </>
          ) : (
            confirmacion
          )}
        </div>
      </div>
    );
  };

  if (!enviado) return (
    <div className="fs-landing rg" style={caja ?? undefined}>
      <form className="rg-in" ref={escena} onKeyDown={alTeclear} onSubmit={(e) => e.preventDefault()} noValidate>
        <header className="rg-cab">
          <div className="rg-barra" role="progressbar" aria-valuemin={1} aria-valuemax={FIN + 1} aria-valuenow={paso + 1} aria-label="Avance">
            <i style={{ transform: `scaleX(${(paso + 1) / (FIN + 1)})` }} />
          </div>
          <div className="rg-fila">
            <button type="button" className="rg-atras" onClick={volver} aria-label={paso === 0 ? "Volver a los planes" : "Volver al dato anterior"}>
              ← Atrás
            </button>
            <span>
              Paso {paso + 1} de {FIN + 1}
            </span>
          </div>
        </header>
        <div className={`rg-escena${vista.atras ? " rg-atr" : ""}`}>
          {vista.sale !== null && vista.sale !== paso && panel(vista.sale, "rg-sale")}
          {panel(paso, `rg-actual${vista.sale !== null ? " rg-entra" : ""}`)}
        </div>
        {paso < FIN && (
          <button type="button" className={`rg-flecha${errores[PASOS[paso]!.c] ? " no" : ""}`} onPointerDown={(e) => e.preventDefault()} onClick={seguir}>
            Continuar
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        )}
      </form>
    </div>
  );
  return (
    <div className="fs-landing">
      <CabeceraPortada />
      <main className="fs-con fs-con-form">
        <Link state={{ volver: true }} to="/fade-studio#planes" className="fs-volver">
          <Ic n="back" s={20} /> Volver a los planes
        </Link>

        <ol className="fs-etapas" aria-label="Pasos">
          {["Tu plan", "Tus datos", "Listo"].map((t, i) => {
            return (
              <li key={t} className={i === 2 ? "on" : "hecho"}>
                <span>{i < 2 ? <Ic n="check" s={16} sw={3} /> : i + 1}</span>
                {t}
              </li>
            );
          })}
        </ol>

          <section className="fs-gracias" aria-live="polite">
            <span className="fs-gracias-i">
              <Ic n="check" s={34} sw={2.4} />
            </span>
            <h1>¡Recibimos tu solicitud!</h1>
            <p className="fs-lead">
              {resumen}. Te escribimos por WhatsApp al <b>+569 {v.celular.slice(0, 4)} {v.celular.slice(4)}</b> para dejar todo listo.
            </p>

            {ciclo !== "prueba" && (
              <div className="fs-pagar">
                <span>Desde el día {DIAS_PRUEBA + 1}</span>
                <b>{clp(final)}</b>
                <small>
                  {codigo
                    ? `Plan ${p.nombre} ${clp(original)} · código ${codigo.codigo} −${codigo.porcentaje}%`
                    : `Plan ${p.nombre} · ${ciclo === "anual" ? "pago anual" : "pago mensual"}`}
                </small>
                <small>Los primeros {DIAS_PRUEBA} días son gratis. Después te enviamos los datos de transferencia por WhatsApp.</small>
              </div>
            )}

            <ol className="fs-sigue">
              <li>
                <span>
                  <Ic n="chat" s={22} />
                </span>
                <div>
                  <b>Te escribimos</b>
                  <small>Para confirmar tus datos.</small>
                </div>
              </li>
              <li>
                <span>
                  <Ic n="store" s={22} />
                </span>
                <div>
                  <b>Creamos tu barbería</b>
                  <small>Te damos tu link y tu clave de acceso.</small>
                </div>
              </li>
              <li>
                <span>
                  <Ic n="cash" s={22} />
                </span>
                <div>
                  <b>Pruebas sin pagar</b>
                  <small>{DIAS_PRUEBA} días gratis. Después pagas por transferencia.</small>
                </div>
              </li>
            </ol>
            {aviso && (
              <a className="fs-btn fs-btn-oro" href={aviso} target="_blank" rel="noreferrer">
                <Ic n="chat" s={20} /> Avisar por WhatsApp para ir más rápido
              </a>
            )}
            <Link state={{ volver: true }} className="fs-enlace" to="/">
              Volver al inicio
            </Link>
          </section>
      </main>
      <PiePortada />
    </div>
  );
}

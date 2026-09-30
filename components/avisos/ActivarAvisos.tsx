"use client";

// Activar, probar y desactivar los avisos push en ESTE dispositivo
// BRD: AL-009, PR-010 | SPEC §3.10
//
// Reglas de Apple para el iPhone (iOS 16.4 o superior):
//  - los avisos solo funcionan con la app instalada en la pantalla de inicio, no desde una pestaña de Safari;
//  - el permiso se pide DESDE un toque del usuario, con el registro y la clave ya cargados de antemano.

import { useEffect, useRef, useState } from "react";

type Estado =
  | "cargando"
  | "falta_instalar" // iPhone/iPad con la app abierta desde Safari
  | "no_soportado"
  | "sin_configurar" // el servidor todavía no tiene las claves de avisos
  | "denegado" // el usuario bloqueó las notificaciones
  | "inactivo"
  | "activo";

type Mensaje = { tipo: "ok" | "error"; texto: string };

const JSON_HEADERS = { "Content-Type": "application/json" };

function base64UrlABytes(base64Url: string): Uint8Array {
  const relleno = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + relleno).replace(/-/g, "+").replace(/_/g, "/");
  const binario = atob(base64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return bytes;
}

function esDispositivoApple(): boolean {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function estaInstalada(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function textoDeError(e: unknown): string {
  return e instanceof Error ? e.message : "error desconocido";
}

/** Registra (o actualiza) este dispositivo en el servidor. Es idempotente. */
async function guardarEnServidor(sub: PushSubscription): Promise<void> {
  const res = await fetch("/api/push/suscripcion", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(sub.toJSON()),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json.error ?? "el servidor no pudo guardar el dispositivo");
  }
}

export default function ActivarAvisos() {
  const [estado, setEstado] = useState<Estado>("cargando");
  const [mensaje, setMensaje] = useState<Mensaje | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [endpoint, setEndpoint] = useState<string | null>(null);

  // Se cargan ANTES del toque para que el permiso se pida sin esperas intermedias.
  const registroRef = useRef<ServiceWorkerRegistration | null>(null);
  const claveRef = useRef<Uint8Array | null>(null);

  useEffect(() => {
    let cancelado = false;

    async function iniciar() {
      if (esDispositivoApple() && !estaInstalada()) {
        setEstado("falta_instalar");
        return;
      }
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setEstado("no_soportado");
        return;
      }

      try {
        const registro = await navigator.serviceWorker.register("/sw.js");
        await navigator.serviceWorker.ready;

        const res = await fetch("/api/push/clave");
        if (res.status === 503) {
          if (!cancelado) setEstado("sin_configurar");
          return;
        }
        if (!res.ok) throw new Error("no se pudo leer la configuración de avisos");
        const json = await res.json();

        registroRef.current = registro;
        claveRef.current = base64UrlABytes(json.data.clavePublica);

        if (Notification.permission === "denied") {
          if (!cancelado) setEstado("denegado");
          return;
        }

        const sub = await registro.pushManager.getSubscription();
        if (sub && Notification.permission === "granted") {
          await guardarEnServidor(sub); // mantiene el servidor al día con este dispositivo
          if (!cancelado) {
            setEndpoint(sub.endpoint);
            setEstado("activo");
          }
        } else if (!cancelado) {
          setEstado("inactivo");
        }
      } catch (e) {
        if (!cancelado) {
          setEstado("inactivo");
          setMensaje({ tipo: "error", texto: `No se pudo preparar los avisos: ${textoDeError(e)}` });
        }
      }
    }

    iniciar();
    return () => {
      cancelado = true;
    };
  }, []);

  async function activar() {
    const registro = registroRef.current;
    const clave = claveRef.current;
    if (!registro || !clave) return;

    setOcupado(true);
    setMensaje(null);
    try {
      const permiso = await Notification.requestPermission(); // primer paso, dentro del toque
      if (permiso !== "granted") {
        setEstado(permiso === "denied" ? "denegado" : "inactivo");
        return;
      }
      const sub = await registro.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: clave as BufferSource,
      });
      await guardarEnServidor(sub);
      setEndpoint(sub.endpoint);
      setEstado("activo");
      setMensaje({ tipo: "ok", texto: "Listo: los avisos quedaron activados en este dispositivo." });
    } catch (e) {
      setMensaje({ tipo: "error", texto: `No se pudo activar: ${textoDeError(e)}` });
    } finally {
      setOcupado(false);
    }
  }

  async function probar() {
    if (!endpoint) return;
    setOcupado(true);
    setMensaje(null);
    try {
      const res = await fetch("/api/push/prueba", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ endpoint }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "el servidor no pudo enviar la prueba");
      setMensaje({
        tipo: "ok",
        texto: `Enviado. En unos ${json.data.segundos} segundos te llegará un aviso. Para probar de verdad, cierra la app o bloquea el teléfono ahora.`,
      });
    } catch (e) {
      setMensaje({ tipo: "error", texto: `No se pudo enviar la prueba: ${textoDeError(e)}` });
    } finally {
      setOcupado(false);
    }
  }

  async function desactivar() {
    setOcupado(true);
    setMensaje(null);
    try {
      const sub = await registroRef.current?.pushManager.getSubscription();
      if (sub) {
        const res = await fetch("/api/push/suscripcion", {
          method: "DELETE",
          headers: JSON_HEADERS,
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        if (!res.ok) throw new Error("el servidor no pudo quitar el dispositivo");
        await sub.unsubscribe();
      }
      setEndpoint(null);
      setEstado("inactivo");
      setMensaje({ tipo: "ok", texto: "Avisos desactivados en este dispositivo." });
    } catch (e) {
      setMensaje({ tipo: "error", texto: `No se pudo desactivar: ${textoDeError(e)}` });
    } finally {
      setOcupado(false);
    }
  }

  const botonPrimario =
    "w-full bg-blue-600 text-white text-sm font-medium py-2.5 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors";
  const botonSecundario =
    "w-full border border-gray-300 text-gray-700 text-sm font-medium py-2.5 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-colors";

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
      <h2 className="font-semibold text-gray-800 text-sm">Avisos en este dispositivo</h2>

      {estado === "cargando" && <p className="text-sm text-gray-500">Revisando este dispositivo…</p>}

      {estado === "falta_instalar" && (
        <div className="text-sm text-gray-700 space-y-2">
          <p>
            En iPhone, los avisos solo funcionan con la app <strong>instalada en la pantalla de inicio</strong>. Para
            instalarla:
          </p>
          <ol className="list-decimal pl-5 space-y-1">
            <li>En Safari, toca el botón Compartir (el cuadro con una flecha hacia arriba).</li>
            <li>Elige «Agregar a pantalla de inicio».</li>
            <li>Abre la app desde el ícono nuevo y vuelve a esta pantalla.</li>
          </ol>
          <p className="text-gray-500">Necesitas iOS 16.4 o superior (se ve en Ajustes → General → Información).</p>
        </div>
      )}

      {estado === "no_soportado" && (
        <p className="text-sm text-gray-700">
          Este navegador no permite recibir avisos. En iPhone necesitas iOS 16.4 o superior y la app instalada en la
          pantalla de inicio.
        </p>
      )}

      {estado === "sin_configurar" && (
        <p className="text-sm text-gray-700">
          El servidor todavía no tiene configuradas las claves de los avisos. Cuando se configuren, podrás activarlos
          aquí.
        </p>
      )}

      {estado === "denegado" && (
        <div className="text-sm text-gray-700 space-y-1">
          <p>Los avisos están bloqueados para esta app. Para permitirlos:</p>
          <p className="text-gray-600">
            Ajustes del iPhone → Notificaciones → busca «Arriendos» → activa «Permitir notificaciones». Después vuelve
            aquí.
          </p>
        </div>
      )}

      {estado === "inactivo" && (
        <>
          <p className="text-sm text-gray-600">Los avisos no están activados en este dispositivo.</p>
          <button onClick={activar} disabled={ocupado} className={botonPrimario}>
            {ocupado ? "Activando…" : "Activar avisos"}
          </button>
        </>
      )}

      {estado === "activo" && (
        <>
          <p className="text-sm text-green-700 font-medium">✅ Avisos activados en este dispositivo.</p>
          <button onClick={probar} disabled={ocupado} className={botonSecundario}>
            {ocupado ? "Enviando…" : "Enviar aviso de prueba"}
          </button>
          <button
            onClick={desactivar}
            disabled={ocupado}
            className="w-full border border-red-300 text-red-600 text-sm font-medium py-2.5 rounded-lg hover:bg-red-50 disabled:opacity-50 transition-colors"
          >
            Desactivar avisos
          </button>
        </>
      )}

      {mensaje && (
        <p
          role="status"
          className={`text-sm rounded-lg px-3 py-2 ${
            mensaje.tipo === "ok" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"
          }`}
        >
          {mensaje.texto}
        </p>
      )}
    </div>
  );
}

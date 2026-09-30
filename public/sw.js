// Service worker de "Gestión de Arriendos" — SOLO recibe avisos push y los muestra.
// BRD: AL-009 | SPEC §3.10 / §5.8
//
// A propósito NO intercepta peticiones (no hay handler `fetch`) ni guarda nada en caché:
// una capa de caché escondida ya nos hizo perder tiempo (CLAUDE.md §3). Este archivo no
// cambia cómo carga la app; solo despierta cuando llega un aviso.
//
// Regla de Apple: cada push DEBE mostrarse como notificación al recibirse. Si no, Safari
// retira el permiso. Por eso `showNotification` se llama SIEMPRE, aun con datos incompletos.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let datos = {};
  try {
    datos = event.data ? event.data.json() : {};
  } catch (e) {
    datos = {};
  }

  const titulo = datos.titulo || "Aviso de Arriendos";
  const opciones = {
    body: datos.cuerpo || "Hay un aviso nuevo en la app.",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: datos.tag || undefined, // el mismo tag reemplaza al aviso anterior en vez de duplicarlo
    data: { url: typeof datos.url === "string" && datos.url.startsWith("/") ? datos.url : "/" },
  };

  event.waitUntil(self.registration.showNotification(titulo, opciones));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destino = (event.notification.data && event.notification.data.url) || "/";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
      for (const ventana of ventanas) {
        if ("focus" in ventana) {
          if ("navigate" in ventana) ventana.navigate(destino);
          return ventana.focus();
        }
      }
      return self.clients.openWindow(destino);
    })
  );
});

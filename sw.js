'use strict';
/* Fondo Popular: solo avisos push. Sin fetch, sin caché ni almacenamiento. */
self.addEventListener('push', (event) => {
  let datos = {};
  try {
    datos = event.data ? event.data.json() : {};
  } catch {
    datos = event.data ? { titulo: 'Fondo Popular', cuerpo: event.data.text() } : {};
  }
  if (!datos || typeof datos !== 'object') datos = {};
  const partido = Number.isInteger(datos.partido) && datos.partido > 0 ? datos.partido : null;
  const titulo = typeof datos.titulo === 'string' && datos.titulo.trim() ? datos.titulo.trim().slice(0, 120) : 'Fondo Popular';
  const cuerpo = typeof datos.cuerpo === 'string' ? datos.cuerpo.trim().slice(0, 400) : '';
  const etiqueta = typeof datos.etiqueta === 'string' && /^[a-z0-9:._-]{1,80}$/i.test(datos.etiqueta) ? datos.etiqueta : undefined;
  const opciones = {
    body: cuerpo,
    icon: new URL('./icon-192.png', self.registration.scope).href,
    badge: new URL('./icon-192.png', self.registration.scope).href,
    data: { partido },
  };
  if (etiqueta) opciones.tag = etiqueta;
  event.waitUntil(self.registration.showNotification(titulo, opciones));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const datos = event.notification.data && typeof event.notification.data === 'object' ? event.notification.data : {};
  const partido = Number.isInteger(datos.partido) && datos.partido > 0 ? datos.partido : null;
  const destino = new URL(partido ? './#/partido/' + partido : './#/guardados', self.registration.scope).href;
  event.waitUntil((async () => {
    const clientes = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const cliente of clientes) {
      if (new URL(cliente.url).origin === new URL(destino).origin && 'focus' in cliente) {
        await cliente.focus();
        if ('navigate' in cliente) await cliente.navigate(destino).catch(() => {});
        return;
      }
    }
    await clients.openWindow(destino);
  })());
});

// Service worker: deixa o Overload funcionando sem internet.
// Ao publicar uma versão nova, troque o número abaixo para atualizar o cache dos aparelhos.
const VERSION = 'v176';

const CORE = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/store.js', 'js/units.js', 'js/intent.js', 'js/scenarios.js', 'js/logic.js', 'js/data.js', 'js/shares.js', 'js/loads.js', 'js/duration.js', 'js/plates.js', 'js/measures.js', 'js/metrics.js', 'js/ui.js', 'js/router.js',
  'js/voice.js', 'js/ai.js', 'js/charts.js', 'js/export.js', 'js/config.js', 'js/drive.js', 'js/install.js', 'js/i18n.js', 'js/body.js', 'js/syncbadge.js', 'js/textimport.js', 'js/storycard.js', 'js/cardio.js', 'js/views/cardio.js', 'js/cardioplan.js', 'js/views/cardiorun.js', 'js/views/bodymap.js', 'js/bodypaths.js', 'js/locales/en.js', 'js/locales/es.js',
  'js/views/home.js', 'js/views/workout.js', 'js/views/goals.js', 'js/views/consistency.js', 'js/views/progress.js',
  'js/views/library.js', 'js/views/settings.js', 'js/views/help.js', 'js/views/importtext.js', 'js/views/builder.js', 'js/views/coach.js', 'js/coachmem.js', 'js/aiicons.js', 'js/views/loadgoals.js', 'js/goalchoice.js',
  'sobre.html', 'privacidade.html',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', ev => {
  ev.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Toque na notificação do descanso: volta para o app (ou abre no treino).
self.addEventListener('notificationclick', ev => {
  ev.notification.close();
  const url = new URL(ev.notification.data?.url || './', self.registration.scope).href;
  ev.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const win = list.find(c => c.url.startsWith(self.registration.scope));
    return win ? win.focus() : self.clients.openWindow(url);
  }));
});

// Manifest e ícones: sempre da rede (o cache só vale sem internet). O Android confere o manifest e os ícones
// do app instalado de tempos em tempos; se viessem do cache, um ícone novo nunca chegaria ao celular.
const FRESH = /(?:manifest\.webmanifest|\/icons\/[^/]+)$/;

// Arquivos do próprio app: responde do cache na hora e atualiza em segundo plano.
// Chamadas externas (IA) passam direto pela rede.
self.addEventListener('fetch', ev => {
  const req = ev.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (FRESH.test(url.pathname)) {
    ev.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true })));
    return;
  }
  ev.respondWith(
    caches.open(VERSION).then(async cache => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const fresh = fetch(req).then(res => {
        if (res.ok) cache.put(req, res.clone());
        return res;
      }).catch(() => cached);
      return cached || fresh;
    }),
  );
});

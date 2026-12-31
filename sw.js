'use strict';
// Baby Feed Care service worker: keeps an offline copy of the app files so it opens without
// the server (away from home, server off), and shows the notifications the server pushes.
// User data lives in localStorage and syncs on the next connection; /api/ is never cached.
const APP_CACHE = 'babycare-app-v25';
const PAGE_WAIT_MS = 3500;
const APP_ASSETS = [
  '',
  'index.html',
  'css/fonts.css',
  'css/app.css',
  'css/print.css',
  'manifest.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'js/art.js',
  'js/core.js',
  'js/ui.js',
  'js/screens.js',
  'js/voice.js',
  'js/tracking.js',
  'js/care-plus.js',
  'js/reports.js',
  'js/night-sync.js',
  'js/games.js',
  'js/games-arcade.js',
  'js/settings.js',
];

function scopeUrl(relativePath) {
  return new URL(relativePath, self.registration.scope).href;
}

function cachedFor(request, isNavigation) {
  return caches.open(APP_CACHE).then(function (cache) {
    return cache.match(request).then(function (hit) {
      if (hit) {
        return hit;
      }
      if (isNavigation) {
        return cache.match(self.registration.scope).then(function (rootHit) {
          return rootHit || cache.match(scopeUrl('index.html'));
        });
      }
      return undefined;
    });
  });
}

function keepCopy(request, response, isNavigation) {
  if (response && response.ok && response.type === 'basic') {
    const copy = response.clone();
    const copyRoot = isNavigation ? response.clone() : null;

    caches.open(APP_CACHE).then(function (cache) {
      cache.put(request, copy);
      if (copyRoot) {
        cache.put(self.registration.scope, copyRoot);
      }
    }).catch(function () {});
  }
}

self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(APP_CACHE).then(function (cache) {
    return Promise.all(APP_ASSETS.map(function (asset) {
      const url = scopeUrl(asset);

      return fetch(url, { cache: 'no-cache' }).then(function (response) {
        if (response.ok) {
          return cache.put(url, response);
        }
        return null;
      }).catch(function () {});
    }));
  }).then(function () {
    return self.skipWaiting();
  }));
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) {
      return key !== APP_CACHE;
    }).map(function (key) {
      return caches.delete(key);
    }));
  }).then(function () {
    return self.clients.claim();
  }));
});

// Network-first with timeout fallback to cached copy for the app shell and static assets.
self.addEventListener('fetch', function (event) {
  const request = event.request;

  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);

  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) {
    return;
  }

  const rel = url.pathname.slice(scope.pathname.length);

  if (rel.startsWith('api/') || rel === 'ca.crt' || rel === 'sw.js') {
    return;
  }

  const isNavigation = request.mode === 'navigate' || rel === '' || rel === 'index.html';
  const isAsset = rel.startsWith('css/') || rel.startsWith('js/') || rel.startsWith('icons/') || rel.startsWith('fonts/') || rel === 'manifest.json' || rel === 'manifest.webmanifest' || rel === 'push-icon.png';

  if (!isNavigation && !isAsset) {
    return;
  }

  event.respondWith(new Promise(function (resolve) {
    let answered = false;

    function answer(response) {
      if (!answered && response) {
        answered = true;
        resolve(response);
      }
    }

    const slow = setTimeout(function () {
      cachedFor(request, isNavigation).then(answer);
    }, PAGE_WAIT_MS);

    fetch(request).then(function (response) {
      clearTimeout(slow);
      keepCopy(request, response, isNavigation);
      answer(response);
    }, function () {
      clearTimeout(slow);
      cachedFor(request, isNavigation).then(function (copy) {
        answer(copy || Response.error());
      });
    });
  }));
});

self.addEventListener('push', function (event) {
  let data = {};

  try {
    data = event.data ? event.data.json() : {};
  } catch (error) {
    data = { body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    // The open app shows its own alert with a sound: the notification stays quiet then
    const visible = list.some(function (client) {
      return client.visibilityState === 'visible';
    });
    const options = {
      body: data.body || '',
      tag: data.tag || 'babycare',
      renotify: true,
      silent: Boolean(data.silent) || visible,
      icon: data.icon || 'push-icon.png',
      data: { url: self.registration.scope },
    };

    // A silent notification with a vibration pattern is refused (TypeError)
    if (!options.silent) {
      options.vibrate = [200, 100, 200, 100, 200];
    }
    return self.registration.showNotification(data.title || 'Baby Feed Care', options);
  }));
});

self.addEventListener('notificationclick', function (event) {
  const isLiveFeed = event.notification && event.notification.tag === 'babycare-live-feed';

  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (const client of list) {
      if (client.url.indexOf(self.registration.scope) === 0 && 'focus' in client) {
        return client.focus();
      }
    }
    return self.clients.openWindow(isLiveFeed ? self.registration.scope : self.registration.scope);
  }));
});

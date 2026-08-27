const CACHE_NAME = "av-shell-v2";
const FALLBACK_URL = "/timer";

// Absolute last resort if network fails and nothing usable is cached —
// never let a navigation resolve to Response.error(), since that's what
// makes Chrome show its native "This page couldn't load" dead end instead
// of anything we control. This retries on its own once the network is back.
const OFFLINE_FALLBACK_HTML = `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Active Vegan</title>
    <meta http-equiv="refresh" content="2" />
    <style>
      body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #000; color: #fff; font-family: -apple-system, BlinkMacSystemFont, sans-serif; text-align: center; padding: 24px; }
    </style>
  </head>
  <body>
    <p>Reconnecting…</p>
  </body>
</html>`;

self.addEventListener("install", (event) => {
  // Best-effort pre-cache so a fallback exists from the very first install,
  // instead of only after the user happens to load /timer once online.
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.add(FALLBACK_URL))
      .catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

// Navigations go network-first so a working connection always gets the
// current deploy; the cache only kicks in when the network request itself
// fails — e.g. the OS discarded this tab in the background and the
// automatic reload lands before the phone's radio has reconnected.
async function handleNavigation(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    cache.put(request, response.clone());
    return response;
  } catch {
    // ignoreVary/ignoreSearch: Next's router attaches headers (RSC tree,
    // prefetch state) that vary per navigation flavor, so a strict Vary
    // match can miss a perfectly good cached copy of the same page.
    const matchOptions = { ignoreVary: true, ignoreSearch: true };
    const cached =
      (await cache.match(request, matchOptions)) ||
      (await cache.match(FALLBACK_URL, matchOptions));
    if (cached) return cached;
    return new Response(OFFLINE_FALLBACK_HTML, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
}

// Next's hashed build assets are immutable per filename, so a cache-first
// read is safe and never goes stale — a new build ships new filenames.
async function handleStaticAsset(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request));
    return;
  }

  const url = new URL(request.url);
  if (url.origin === self.location.origin && url.pathname.startsWith("/_next/static/")) {
    event.respondWith(handleStaticAsset(request));
  }
});

import { NextResponse } from "next/server";
import { loadStorefront } from "@/lib/storefront/queries";

export const dynamic = "force-dynamic";

/**
 * Service worker de la boutique.
 *
 * Il rend l'application installable et garde une copie des pages vitrine pour
 * un démarrage hors ligne. Les pages de paiement, panier et compte ne sont
 * jamais mises en cache : une session ou un prix périmé serait pire qu'une
 * page indisponible.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ locale: string; slug: string }> },
) {
  const { slug } = await params;
  const { status, store } = await loadStorefront(slug);

  if (status !== "active" || !store || !store.pwa_enabled) {
    return new NextResponse("// service worker désactivé", {
      status: 404,
      headers: { "content-type": "application/javascript; charset=utf-8" },
    });
  }

  const script = `/* Pashove — service worker boutique ${store.slug} */
const CACHE = "pashove-store-v1";
const PAGES = CACHE + "-pages";
const ASSETS = CACHE + "-assets";
const PRIVATE = /\\/(checkout|cart|account|panier|commande)(\\/|$)/i;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key.startsWith("pashove-store-") && key !== CACHE && key !== PAGES && key !== ASSETS)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (PRIVATE.test(url.pathname)) return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response.ok) {
            const cache = await caches.open(PAGES);
            cache.put(request, response.clone());
          }
          return response;
        } catch {
          const cached = await caches.match(request);
          if (cached) return cached;
          const scope = await caches.match(self.registration.scope);
          if (scope) return scope;
          return new Response("Boutique indisponible hors ligne.", {
            status: 503,
            headers: { "content-type": "text/plain; charset=utf-8" },
          });
        }
      })(),
    );
    return;
  }

  if (/\\/(_next\\/static|pwa|brand)\\//.test(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(ASSETS);
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      })(),
    );
  }
});
`;

  return new NextResponse(script, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Service-Worker-Allowed": "/",
    },
  });
}

"use client";

import { useEffect, useState } from "react";
import { Icon, icons } from "@/components/ui/primitives";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type InstallLabels = {
  title: string;
  text: string;
  button: string;
  iosText: string;
  close: string;
};

const DISMISS_DAYS = 30;

function dismissedKey(slug: string): string {
  return `pashove_app_dismissed_${slug}`;
}

function wasRecentlyDismissed(slug: string): boolean {
  try {
    const value = Number(window.localStorage.getItem(dismissedKey(slug)) ?? 0);
    return Number.isFinite(value) && Date.now() - value < DISMISS_DAYS * 86_400_000;
  } catch {
    return false;
  }
}

function rememberDismiss(slug: string): void {
  try {
    window.localStorage.setItem(dismissedKey(slug), String(Date.now()));
  } catch {
    // Mode privé : le refus ne sera simplement pas mémorisé.
  }
}

function isStandalone(): boolean {
  if (window.matchMedia("(display-mode: standalone)").matches) return true;
  return (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/**
 * Invitation à installer la boutique comme application.
 *
 * Android/Chrome fournit `beforeinstallprompt` ; iOS n'a pas d'API et reçoit
 * une consigne « Partager → Sur l'écran d'accueil ». Le refus est mémorisé
 * 30 jours, et rien ne s'affiche si l'app est déjà lancée en plein écran.
 */
export function StoreInstallPrompt({
  slug,
  locale,
  storeName,
  labels,
}: {
  slug: string;
  locale: string;
  storeName: string;
  labels: InstallLabels;
}) {
  const [mode, setMode] = useState<"hidden" | "prompt" | "ios">("hidden");
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (isStandalone() || wasRecentlyDismissed(slug)) return;

    const inStorePath = window.location.pathname.startsWith(`/${locale}/store/${slug}`);
    const swUrl = inStorePath ? `/${locale}/store/${slug}/sw.js` : "/sw.js";

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register(swUrl).catch(() => {
        // Un échec d'enregistrement ne doit pas empêcher l'achat.
      });
    }

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
      window.setTimeout(() => setMode((current) => (current === "hidden" ? "prompt" : current)), 1400);
    };

    const onInstalled = () => {
      setMode("hidden");
      setDeferred(null);
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    const ua = window.navigator.userAgent;
    const ios = /iphone|ipad|ipod/i.test(ua);
    const safari = /safari/i.test(ua) && !/crios|fxios|chrome|android/i.test(ua);
    const timer = ios && safari
      ? window.setTimeout(() => setMode((current) => (current === "hidden" ? "ios" : current)), 2600)
      : undefined;

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      if (timer) window.clearTimeout(timer);
    };
  }, [locale, slug]);

  if (mode === "hidden") return null;

  const close = () => {
    rememberDismiss(slug);
    setMode("hidden");
  };

  const install = async () => {
    if (!deferred) return;
    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice.outcome === "accepted") {
        setMode("hidden");
      } else {
        rememberDismiss(slug);
        setMode("hidden");
      }
    } catch {
      setMode("hidden");
    }
  };

  return (
    <div
      data-pwa-install
      className="fixed inset-x-3 bottom-3 z-[70] sm:left-auto sm:right-4 sm:w-[380px]"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="flex items-start gap-3 rounded-2xl border border-border bg-surface p-3.5 shadow-[0_18px_50px_-18px_rgb(0_0_0/0.45)]">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-500 text-white">
          <Icon path={icons.download} className="h-5 w-5" strokeWidth={1.9} />
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-[0.8125rem] font-semibold leading-snug text-fg">
            {labels.title.replace("{store}", storeName)}
          </p>
          <p className="mt-0.5 text-[0.75rem] leading-relaxed text-subtle">
            {mode === "ios" ? labels.iosText : labels.text}
          </p>
          {mode === "prompt" ? (
            <button
              type="button"
              onClick={install}
              className="mt-2.5 inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-500 px-4 text-[0.75rem] font-semibold text-white transition-colors hover:bg-brand-600"
            >
              <Icon path={icons.download} className="h-3.5 w-3.5" strokeWidth={2} />
              {labels.button}
            </button>
          ) : null}
        </div>

        <button
          type="button"
          onClick={close}
          aria-label={labels.close}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-subtle transition-colors hover:bg-hairline hover:text-fg"
        >
          <Icon path={icons.close} className="h-4 w-4" strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}

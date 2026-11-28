"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Icon, icons } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";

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
  androidText?: string;
};

export type InstallBannerStyle = "topbar" | "card" | "overlay";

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

function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

/**
 * Invitation à installer la boutique comme application.
 *
 * Trois styles marchands : barre haute, carte basse ou plein écran. Le fond
 * peut être une couleur, une image ou une courte vidéo. Android/Chrome passe
 * par `beforeinstallprompt` ; iOS reçoit la consigne « Partager → Sur l'écran
 * d'accueil ». Le refus est mémorisé 30 jours.
 */
export function StoreInstallPrompt({
  slug,
  locale,
  storeName,
  labels,
  style = "card",
  backgroundColor = null,
  backgroundImage = null,
  backgroundVideo = null,
  brandColor = "#2F5CFF",
  logoUrl = null,
  raised = false,
}: {
  slug: string;
  locale: string;
  storeName: string;
  labels: InstallLabels;
  style?: InstallBannerStyle;
  backgroundColor?: string | null;
  backgroundImage?: string | null;
  backgroundVideo?: string | null;
  brandColor?: string;
  logoUrl?: string | null;
  /** Remonte la carte au-dessus de la barre de navigation mobile. */
  raised?: boolean;
}) {
  const pathname = usePathname();
  const [mode, setMode] = useState<"hidden" | "prompt" | "ios">("hidden");
  const [instructions, setInstructions] = useState<"ios" | "android" | null>(null);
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
      window.setTimeout(
        () => setMode((current) => (current === "hidden" ? "prompt" : current)),
        1400,
      );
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
    const timer =
      ios && safari
        ? window.setTimeout(
            () => setMode((current) => (current === "hidden" ? "ios" : current)),
            2600,
          )
        : undefined;

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      if (timer) window.clearTimeout(timer);
    };
  }, [locale, slug]);

  if (mode === "hidden" || pathname.includes("/checkout")) return null;

  const close = () => {
    rememberDismiss(slug);
    setMode("hidden");
  };

  const install = async () => {
    if (!deferred) {
      setInstructions(isIos() ? "ios" : "android");
      return;
    }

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
      setInstructions(isIos() ? "ios" : "android");
    }
  };

  const hasMedia = Boolean(backgroundVideo || backgroundImage);
  const media = backgroundVideo ? (
    <video
      src={backgroundVideo}
      autoPlay
      muted
      loop
      playsInline
      className="absolute inset-0 h-full w-full object-cover"
    />
  ) : backgroundImage ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={backgroundImage}
      alt=""
      className="absolute inset-0 h-full w-full object-cover"
    />
  ) : null;

  const logo = (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-xl"
      style={{
        width: style === "overlay" ? 56 : 44,
        height: style === "overlay" ? 56 : 44,
        background: hasMedia ? "rgb(255 255 255 / 0.16)" : brandColor,
        color: "#fff",
      }}
    >
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        <Icon path={icons.download} className="h-5 w-5" strokeWidth={1.9} />
      )}
    </span>
  );

  const copy = (
    <div className="min-w-0 flex-1">
      <p className={cn("font-semibold leading-snug", style === "overlay" ? "text-[1.05rem]" : "text-[0.8125rem]")}>
        {labels.title.replace("{store}", storeName)}
      </p>
      <p
        className={cn(
          "mt-0.5 leading-relaxed",
          style === "overlay" ? "text-[0.875rem]" : "text-[0.75rem]",
          hasMedia || style === "overlay" ? "text-white/80" : "text-subtle",
        )}
      >
        {instructions === "ios"
          ? labels.iosText
          : instructions === "android"
            ? labels.androidText ?? "Ouvre le menu de ton navigateur puis « Installer l’application »."
            : mode === "ios"
              ? labels.iosText
              : labels.text}
      </p>
    </div>
  );

  const button = mode === "prompt" ? (
    <button
      type="button"
      onClick={install}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full font-semibold text-white",
        style === "overlay" ? "mt-4 h-11 px-6 text-[0.8125rem]" : "mt-2.5 h-9 px-4 text-[0.75rem]",
      )}
      style={{ background: brandColor }}
    >
      <Icon path={icons.download} className="h-3.5 w-3.5" strokeWidth={2} />
      {labels.button}
    </button>
  ) : null;

  const closeButton = (
    <button
      type="button"
      onClick={close}
      aria-label={labels.close}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full transition-colors",
        hasMedia || style === "overlay"
          ? "h-8 w-8 text-white/80 hover:bg-white/15 hover:text-white"
          : "h-7 w-7 text-subtle hover:bg-hairline hover:text-fg",
      )}
    >
      <Icon path={icons.close} className="h-4 w-4" strokeWidth={2} />
    </button>
  );

  const surface =
    style === "card"
      ? "relative z-10 overflow-hidden rounded-2xl border shadow-[0_18px_50px_-18px_rgb(0_0_0/0.45)]"
      : "relative z-10 overflow-hidden border-b";

  const surfaceStyle = hasMedia
    ? { borderColor: "rgb(255 255 255 / 0.18)", color: "#fff" }
    : { background: "var(--color-surface, #ffffff)", borderColor: "var(--color-border, #e5e7eb)" };

  const content = (
    <div
      className={cn(surface, hasMedia ? "bg-transparent" : "")}
      style={surfaceStyle}
    >
      {media}
      {hasMedia ? (
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/45 to-black/20" aria-hidden />
      ) : null}
      <div className="relative flex items-start gap-3 p-3.5">
        <div className="flex w-full items-center gap-3">
          {logo}
          {copy}
          {closeButton}
        </div>
        {button}
      </div>
    </div>
  );

  const overlayContent = (
    <div className="flex flex-col gap-3 rounded-2xl border border-white/15 bg-black/55 p-5 text-white backdrop-blur-md">
      <div className="flex items-start gap-3">
        {logo}
        {copy}
        {closeButton}
      </div>
      {button}
    </div>
  );

  if (style === "topbar") {
    return (
      <div
        data-pwa-install
        className="fixed inset-x-0 top-0 z-[80]"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="mx-auto w-full max-w-3xl px-2 pt-2">{content}</div>
      </div>
    );
  }

  if (style === "overlay") {
    return (
      <div
        data-pwa-install
        className="fixed inset-0 z-[100] flex items-end"
        style={{
          paddingBottom: "env(safe-area-inset-bottom)",
          paddingLeft: "env(safe-area-inset-left)",
          paddingRight: "env(safe-area-inset-right)",
        }}
      >
        {media}
        <div className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" onClick={close} aria-hidden />
        <div className="relative m-3 w-[calc(100%-1.5rem)] sm:mx-auto sm:max-w-md">{overlayContent}</div>
      </div>
    );
  }

  return (
    <div
      data-pwa-install
      className="fixed inset-x-3 z-[70] sm:left-auto sm:right-4 sm:w-[380px]"
      style={{
        bottom: `calc(${raised ? "5.75rem" : "0.75rem"} + env(safe-area-inset-bottom))`,
        paddingLeft: "env(safe-area-inset-left)",
        paddingRight: "env(safe-area-inset-right)",
      }}
    >
      {content}
    </div>
  );
}

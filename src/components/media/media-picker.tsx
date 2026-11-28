"use client";

import { useEffect, useId, useRef, useState } from "react";
import { buttonClass, Icon, icons, Spinner } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import {
  normalizeImageFile,
  uploadWithPresign,
  UploadError,
} from "@/lib/media/upload-client";
import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES } from "@/lib/r2/media";

type PickerKind = "image" | "video";

type LibraryItem = {
  id: string;
  url: string;
  contentType: string | null;
  width: number | null;
  height: number | null;
};

const CONFIG: Record<
  PickerKind,
  { accept: string; uploadKind: "banner" | "pwa_video"; max: number; maxLabel: string }
> = {
  image: {
    accept: "image/*,image/heic,image/heif",
    uploadKind: "banner",
    max: MAX_IMAGE_BYTES,
    maxLabel: "5 Mo",
  },
  video: {
    accept: "video/mp4,video/webm",
    uploadKind: "pwa_video",
    max: MAX_VIDEO_BYTES,
    maxLabel: "20 Mo",
  },
};

/**
 * Sélecteur de média du constructeur de thèmes.
 *
 * Un clic ouvre la bibliothèque de la boutique et l'envoi direct. Aucune URL
 * n'est demandée au marchand : il choisit un visuel ou en envoie un.
 */
export function MediaPicker({
  value,
  onChange,
  kind = "image",
  label,
  help,
}: {
  value: string;
  onChange: (url: string) => void;
  kind?: PickerKind;
  label: string;
  help?: string;
}) {
  const config = CONFIG[kind];
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/media?type=${kind}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("library");
        const payload = (await response.json()) as { items?: LibraryItem[] };
        setItems(Array.isArray(payload.items) ? payload.items : []);
      } catch (cause) {
        if ((cause as Error).name !== "AbortError") {
          setError("Impossible de charger la bibliothèque.");
        }
      } finally {
        setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [open, kind]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  async function handleFile(raw: File) {
    setError(null);
    let file = raw;

    if (kind === "image") {
      try {
        file = await normalizeImageFile(raw);
      } catch (cause) {
        setError(
          cause instanceof UploadError && cause.code === "heic_unsupported"
            ? "Cette photo HEIC n’a pas pu être convertie. Choisis une photo JPEG ou PNG."
            : "Ce fichier image n’a pas pu être lu.",
        );
        return;
      }
    }

    if (file.size > config.max) {
      setError(`Fichier trop lourd. Maximum ${config.maxLabel}.`);
      return;
    }

    setUploading(true);
    setProgress(0);
    try {
      const saved = await uploadWithPresign(file, config.uploadKind, setProgress);
      if (!saved.url) throw new Error("no_url");
      onChange(saved.url);
      setItems((current) => [
        {
          id: saved.id,
          url: saved.url as string,
          contentType: file.type,
          width: null,
          height: null,
        },
        ...current,
      ]);
      setOpen(false);
    } catch {
      setError("L’envoi a échoué. Vérifie ta connexion et réessaie.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[0.6875rem] font-semibold text-subtle">{label}</p>
        {value ? (
          <button
            type="button"
            onClick={() => onChange("")}
            className="text-[0.65rem] font-medium text-subtle hover:text-fg"
          >
            Retirer
          </button>
        ) : null}
      </div>

      <div className="flex items-start gap-3">
        <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-border bg-bg-soft">
          {value ? (
            kind === "video" ? (
              <video src={value} muted loop playsInline className="h-full w-full object-cover" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={value} alt="" className="h-full w-full object-cover" />
            )
          ) : (
            <span className="flex h-full w-full items-center justify-center text-faint">
              <Icon path={kind === "video" ? icons.play : icons.image} className="h-5 w-5" strokeWidth={1.6} />
            </span>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <button
            type="button"
            className={buttonClass({ variant: "outline", size: "sm" })}
            onClick={() => setOpen(true)}
          >
            {value
              ? kind === "video"
                ? "Changer la vidéo"
                : "Changer l’image"
              : kind === "video"
                ? "Choisir une vidéo"
                : "Choisir une image"}
          </button>
          <p className="text-[0.625rem] leading-relaxed text-faint">
            Bibliothèque ou envoi · {config.maxLabel}
          </p>
        </div>
      </div>

      {help ? <p className="text-[0.65rem] leading-relaxed text-faint">{help}</p> : null}

      {open ? (
        <div
          className="fixed inset-0 z-[120] flex items-end justify-center bg-black/55 p-0 backdrop-blur-sm sm:items-center sm:p-6"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-border bg-surface shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <h2 id={titleId} className="text-[0.875rem] font-semibold text-fg">
                {kind === "video" ? "Choisir une vidéo" : "Choisir une image"}
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fermer"
                className="flex h-8 w-8 items-center justify-center rounded-full text-subtle hover:bg-hairline hover:text-fg"
              >
                <Icon path={icons.close} className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
              <input
                ref={inputRef}
                type="file"
                accept={config.accept}
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleFile(file);
                  event.currentTarget.value = "";
                }}
              />
              <button
                type="button"
                disabled={uploading}
                className={buttonClass({ size: "sm" })}
                onClick={() => inputRef.current?.click()}
              >
                {uploading ? (
                  <>
                    <Spinner /> {progress} %
                  </>
                ) : (
                  kind === "video" ? "Envoyer une vidéo" : "Envoyer une image"
                )}
              </button>
              <p className="text-[0.65rem] text-faint">
                {kind === "video" ? "MP4 ou WebM" : "JPEG, PNG, WebP, AVIF, HEIC"} · {config.maxLabel}
              </p>
            </div>

            {error ? (
              <p role="alert" className="border-b border-border px-4 py-2 text-[0.72rem] text-red-500">
                {error}
              </p>
            ) : null}

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {loading ? (
                <p className="flex items-center gap-2 text-[0.75rem] text-subtle">
                  <Spinner /> Chargement de la bibliothèque…
                </p>
              ) : items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border px-4 py-10 text-center">
                  <p className="text-[0.78rem] font-medium text-fg">Aucun média pour l’instant</p>
                  <p className="mt-1 text-[0.7rem] text-subtle">
                    Envoie {kind === "video" ? "une courte vidéo" : "une image"} pour commencer.
                  </p>
                </div>
              ) : (
                <div className={cn("grid gap-3", kind === "video" ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-3 sm:grid-cols-4")}>
                  {items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onChange(item.url);
                        setOpen(false);
                      }}
                      className={cn(
                        "group relative overflow-hidden rounded-xl border bg-bg-soft",
                        value === item.url ? "border-brand-500 ring-2 ring-brand-500/30" : "border-border hover:border-border-strong",
                      )}
                    >
                      {kind === "video" ? (
                        <video src={item.url} muted playsInline preload="metadata" className="aspect-video w-full object-cover" />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.url} alt="" className="aspect-square w-full object-cover" />
                      )}
                      {kind === "video" ? (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/20 text-white">
                          <Icon path={icons.play} className="h-6 w-6" />
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

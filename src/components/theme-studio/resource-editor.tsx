"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/theme-studio/library-modals";

type ResourceType = "product" | "collection" | "page" | "article";

type ResourceData = {
  id: string;
  type: ResourceType;
  status: string;
  name?: string;
  title?: string;
  description?: string;
  body?: string;
  excerpt?: string;
  price?: string;
  compareAtPrice?: string;
  stock?: string;
  tags?: string;
  productType?: string;
};

const INPUT =
  "h-10 w-full rounded-xl border border-border bg-bg-soft px-3 text-[0.8rem] text-fg outline-none placeholder:text-faint focus:border-brand-500";

const LABEL = "text-[0.7rem] font-semibold text-subtle";

const TITLES: Record<ResourceType, string> = {
  product: "Modifier le produit",
  collection: "Modifier la collection",
  page: "Modifier la page",
  article: "Modifier l’article",
};

export function ResourceEditModal({
  themeId,
  type,
  resourceId,
  onClose,
  onSaved,
}: {
  themeId: string;
  type: ResourceType;
  resourceId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [data, setData] = useState<ResourceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/themes/${themeId}/resources/${type}/${resourceId}`)
      .then(async (response) => {
        const payload = (await response.json()) as { data?: ResourceData };
        if (!response.ok || !payload.data) throw new Error("load_failed");
        return payload.data;
      })
      .then((resource) => {
        if (!cancelled) {
          setData(resource);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("Impossible de charger cette ressource.");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [themeId, type, resourceId]);

  const update = (patch: Partial<ResourceData>) =>
    setData((current) => (current ? { ...current, ...patch } : current));

  const submit = async () => {
    if (!data) return;
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, unknown> =
        type === "product"
          ? {
              name: data.name ?? "",
              description: data.description ?? "",
              price: data.price ?? "",
              compareAtPrice: data.compareAtPrice ?? "",
              status: data.status,
              stock: data.stock ?? "0",
              tags: data.tags ?? "",
            }
          : type === "collection"
            ? {
                name: data.name ?? "",
                description: data.description ?? "",
                status: data.status,
              }
            : type === "page"
              ? {
                  title: data.title ?? "",
                  body: data.body ?? "",
                  status: data.status,
                }
              : {
                  title: data.title ?? "",
                  excerpt: data.excerpt ?? "",
                  body: data.body ?? "",
                  status: data.status,
                };
      const response = await fetch(
        `/api/themes/${themeId}/resources/${type}/${resourceId}`,
        {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const payload = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(payload.message ?? "save_failed");
      onSaved();
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message !== "save_failed"
          ? caught.message
          : "Impossible d’enregistrer les modifications.",
      );
      setSaving(false);
    }
  };

  const statusField = data ? (
    <label className="grid gap-1">
      <span className={LABEL}>Statut</span>
      <select
        className={INPUT}
        value={data.status}
        onChange={(event) => update({ status: event.target.value })}
      >
        <option value="published">Publié</option>
        <option value="draft">Brouillon</option>
      </select>
    </label>
  ) : null;

  return (
    <Modal title={TITLES[type]} onClose={onClose} width="max-w-lg">
      {loading ? (
        <p className="p-6 text-center text-[0.78rem] text-faint">Chargement…</p>
      ) : !data ? (
        <p className="p-6 text-center text-[0.78rem] text-red-400">
          {error ?? "Ressource introuvable."}
        </p>
      ) : (
        <form
          className="grid gap-3 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {type === "product" ? (
            <>
              <label className="grid gap-1">
                <span className={LABEL}>Nom du produit</span>
                <input
                  className={INPUT}
                  value={data.name ?? ""}
                  onChange={(event) => update({ name: event.target.value })}
                />
              </label>
              <label className="grid gap-1">
                <span className={LABEL}>Description</span>
                <textarea
                  className={`${INPUT} h-auto min-h-24 py-2 leading-relaxed`}
                  value={data.description ?? ""}
                  onChange={(event) => update({ description: event.target.value })}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="grid gap-1">
                  <span className={LABEL}>Prix</span>
                  <input
                    className={INPUT}
                    inputMode="decimal"
                    value={data.price ?? ""}
                    onChange={(event) => update({ price: event.target.value })}
                  />
                </label>
                <label className="grid gap-1">
                  <span className={LABEL}>Prix barré (optionnel)</span>
                  <input
                    className={INPUT}
                    inputMode="decimal"
                    value={data.compareAtPrice ?? ""}
                    onChange={(event) => update({ compareAtPrice: event.target.value })}
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {statusField}
                {data.productType === "physical" ? (
                  <label className="grid gap-1">
                    <span className={LABEL}>Stock</span>
                    <input
                      className={INPUT}
                      inputMode="numeric"
                      value={data.stock ?? "0"}
                      onChange={(event) => update({ stock: event.target.value })}
                    />
                  </label>
                ) : (
                  <div className="hidden" />
                )}
              </div>
              <label className="grid gap-1">
                <span className={LABEL}>Étiquettes (séparées par des virgules)</span>
                <input
                  className={INPUT}
                  value={data.tags ?? ""}
                  onChange={(event) => update({ tags: event.target.value })}
                />
              </label>
            </>
          ) : null}

          {type === "collection" ? (
            <>
              <label className="grid gap-1">
                <span className={LABEL}>Nom de la collection</span>
                <input
                  className={INPUT}
                  value={data.name ?? ""}
                  onChange={(event) => update({ name: event.target.value })}
                />
              </label>
              <label className="grid gap-1">
                <span className={LABEL}>Description</span>
                <textarea
                  className={`${INPUT} h-auto min-h-24 py-2 leading-relaxed`}
                  value={data.description ?? ""}
                  onChange={(event) => update({ description: event.target.value })}
                />
              </label>
              {statusField}
            </>
          ) : null}

          {type === "page" || type === "article" ? (
            <>
              <label className="grid gap-1">
                <span className={LABEL}>{type === "page" ? "Titre de la page" : "Titre de l’article"}</span>
                <input
                  className={INPUT}
                  value={data.title ?? ""}
                  onChange={(event) => update({ title: event.target.value })}
                />
              </label>
              {type === "article" ? (
                <label className="grid gap-1">
                  <span className={LABEL}>Extrait</span>
                  <input
                    className={INPUT}
                    value={data.excerpt ?? ""}
                    onChange={(event) => update({ excerpt: event.target.value })}
                  />
                </label>
              ) : null}
              <label className="grid gap-1">
                <span className={LABEL}>Contenu (Markdown)</span>
                <textarea
                  className={`${INPUT} h-auto min-h-40 py-2 font-mono text-[0.74rem] leading-relaxed`}
                  value={data.body ?? ""}
                  onChange={(event) => update({ body: event.target.value })}
                />
              </label>
              {statusField}
            </>
          ) : null}

          {error ? (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[0.72rem] text-red-400">
              {error}
            </p>
          ) : null}

          <p className="text-[0.68rem] leading-relaxed text-faint">
            Les modifications s’appliquent à la vraie ressource de la boutique et apparaissent
            immédiatement dans l’aperçu.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="h-9 rounded-lg border border-border px-3 text-[0.74rem] text-subtle hover:text-fg"
              onClick={onClose}
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 rounded-lg bg-brand-500 px-4 text-[0.74rem] font-semibold text-white hover:bg-brand-600 disabled:opacity-40"
            >
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

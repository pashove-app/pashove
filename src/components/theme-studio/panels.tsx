"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, icons } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { getBlockSchema, getSectionSchema } from "@/lib/theme-editor/schema";
import { templateLabel } from "@/lib/theme-editor/defaults";
import type {
  ThemeAppBlock,
  ThemeAppEmbed,
  ThemeDocument,
  ThemeSectionInstance,
  ThemeTemplate,
} from "@/lib/theme-editor/types";
import { normalizeDocument } from "@/lib/theme-editor/normalize";
import type { AIGeneratedBlock, AIGeneratedSection } from "@/lib/theme-studio/ai";
import {
  runThemeCheck,
  themeCheckSummary,
  type ThemeCheckIssue,
} from "@/lib/theme-studio/theme-check";
import type { SectionLocation } from "@/lib/theme-studio/selection";

const INPUT =
  "h-9 w-full rounded-lg border border-border bg-bg-soft px-2.5 text-[0.76rem] text-fg outline-none placeholder:text-faint focus:border-brand-500";

/* ------------------------------------------------------------------ *
 *  Applications intégrées
 * ------------------------------------------------------------------ */

export function AppsPanel({
  appEmbeds,
  appBlocks,
  currentTemplate,
  onToggleEmbed,
  onAddEmbed,
  onAddAppBlock,
}: {
  appEmbeds: ThemeAppEmbed[];
  appBlocks: ThemeAppBlock[];
  currentTemplate: ThemeTemplate;
  onToggleEmbed: (appId: string, name: string, enabled: boolean) => void;
  onAddEmbed: (appId: string, name: string) => Promise<boolean>;
  onAddAppBlock: (block: ThemeAppBlock) => void;
}) {
  const [appId, setAppId] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async () => {
    const cleanId = appId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-");
    if (!cleanId) return;
    setBusy(true);
    const ok = await onAddEmbed(cleanId, name.trim() || cleanId);
    setBusy(false);
    if (ok) {
      setAppId("");
      setName("");
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-border px-3 py-3">
        <p className="text-[0.62rem] font-medium uppercase tracking-[0.12em] text-faint">
          Extensions
        </p>
        <h2 className="mt-0.5 text-[0.95rem] font-semibold text-fg">Applications intégrées</h2>
        <p className="mt-1 text-[0.68rem] leading-relaxed text-subtle">
          Les app embeds s’activent sur toutes les pages. Les app blocks s’ajoutent dans la page
          courante.
        </p>
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="grid gap-4 p-3">
          <section className="grid gap-2">
            <p className="text-[0.62rem] font-bold uppercase tracking-[0.12em] text-faint">
              App embeds
            </p>
            {appEmbeds.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-3 text-[0.72rem] leading-relaxed text-subtle">
                Aucune application intégrée. Ajoute-en une ci-dessous (chat, bouton WhatsApp, badge
                promotionnel, fidélité…).
              </p>
            ) : (
              appEmbeds.map((embed) => (
                <div
                  key={embed.appId}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border bg-bg-soft/60 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[0.76rem] font-semibold text-fg">{embed.name}</p>
                    <p className="truncate text-[0.64rem] text-faint">{embed.appId}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={embed.enabled}
                    aria-label={`Activer ${embed.name}`}
                    className={cn(
                      "relative h-5 w-9 shrink-0 rounded-full transition-colors",
                      embed.enabled ? "bg-brand-500" : "bg-border",
                    )}
                    onClick={() => onToggleEmbed(embed.appId, embed.name, !embed.enabled)}
                  >
                    <span
                      className={cn(
                        "absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all",
                        embed.enabled ? "left-4" : "left-0.5",
                      )}
                    />
                  </button>
                </div>
              ))
            )}

            <div className="grid gap-2 rounded-xl border border-border p-3">
              <p className="text-[0.7rem] font-semibold text-fg">Ajouter une application</p>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  className={INPUT}
                  placeholder="identifiant (ex. avis)"
                  value={appId}
                  onChange={(event) => setAppId(event.target.value)}
                />
                <input
                  className={INPUT}
                  placeholder="nom affiché"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
              <button
                type="button"
                disabled={busy || !appId.trim()}
                className="h-8 rounded-lg bg-brand-500 text-[0.7rem] font-semibold text-white disabled:opacity-40"
                onClick={() => void add()}
              >
                {busy ? "Ajout…" : "Ajouter l’application"}
              </button>
            </div>
          </section>

          <section className="grid gap-2">
            <p className="text-[0.62rem] font-bold uppercase tracking-[0.12em] text-faint">
              App blocks · {currentTemplate.name}
            </p>
            {appBlocks.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-3 text-[0.72rem] leading-relaxed text-subtle">
                Aucun bloc d’application disponible pour l’instant.
              </p>
            ) : (
              appBlocks.map((block) => (
                <div
                  key={block.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border bg-bg-soft/60 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[0.76rem] font-semibold text-fg">{block.name}</p>
                    <p className="truncate text-[0.64rem] text-faint">{block.blockType}</p>
                  </div>
                  <button
                    type="button"
                    className="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-border px-2 text-[0.66rem] font-semibold text-fg hover:border-brand-500"
                    onClick={() => onAddAppBlock(block)}
                  >
                    <Icon path={icons.plus} className="h-3 w-3" /> Ajouter à la page
                  </button>
                </div>
              ))
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 *  Code (JSON, CSS, contrôle qualité)
 * ------------------------------------------------------------------ */

type AssetRow = {
  id: string;
  filename: string;
  content: string;
  contentType: string;
  size: number;
  createdAt: string;
};

const ASSET_TYPES = [
  { value: "text/css", label: "CSS" },
  { value: "text/javascript", label: "JavaScript" },
  { value: "text/html", label: "HTML" },
  { value: "application/liquid", label: "Liquid" },
  { value: "application/json", label: "JSON" },
  { value: "text/plain", label: "Texte" },
] as const;

export function CodePanel({
  themeId,
  document,
  onApplyDocument,
  onApplyCustomCss,
  onDownload,
  onSelectLocation,
}: {
  themeId: string;
  document: ThemeDocument;
  onApplyDocument: (document: ThemeDocument) => void;
  onApplyCustomCss: (css: string) => void;
  onDownload: () => void;
  onSelectLocation: (location: SectionLocation) => void;
}) {
  const [tab, setTab] = useState<"json" | "css" | "files" | "check">("json");
  const [assets, setAssets] = useState<AssetRow[] | null>(null);
  const [assetId, setAssetId] = useState<string | null>(null);
  const [assetName, setAssetName] = useState("assets/custom.css");
  const [assetType, setAssetType] = useState<string>("text/css");
  const [assetContent, setAssetContent] = useState("");
  const [assetBusy, setAssetBusy] = useState(false);
  const [jsonDraft, setJsonDraft] = useState(() => JSON.stringify(document, null, 2));
  const [cssDraft, setCssDraft] = useState(document.settings.customCss ?? "");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Le JSON est régénéré quand le document change, sauf si le marchand l'a
  // modifié manuellement (on n'écrase jamais sa saisie en cours).
  const currentJson = JSON.stringify(document, null, 2);
  const lastJsonRef = useRef(currentJson);
  useEffect(() => {
    const previous = lastJsonRef.current;
    lastJsonRef.current = currentJson;
    setJsonDraft((draft) => (draft === previous ? currentJson : draft));
  }, [currentJson]);
  const jsonDirty = jsonDraft !== currentJson;

  const issues = useMemo(() => runThemeCheck(document), [document]);
  const summary = themeCheckSummary(issues);

  const applyJson = () => {
    setError(null);
    setNotice(null);
    try {
      const parsed = JSON.parse(jsonDraft) as unknown;
      const normalized = normalizeDocument(parsed);
      if (!normalized) {
        setError("Document invalide : le modèle de page d’accueil est requis et les types doivent être connus.");
        return;
      }
      onApplyDocument(normalized);
      setJsonDraft(JSON.stringify(normalized, null, 2));
      setNotice("JSON appliqué au brouillon.");
    } catch {
      setError("JSON illisible : vérifie les virgules, guillemets et accolades.");
    }
  };

  const applyCss = () => {
    onApplyCustomCss(cssDraft);
    setNotice("CSS personnalisé appliqué.");
    setError(null);
  };

  const loadAssets = async () => {
    setError(null);
    try {
      const response = await fetch(`/api/themes/${themeId}/assets`);
      if (!response.ok) throw new Error("assets_failed");
      const payload = (await response.json()) as { data?: AssetRow[] };
      setAssets(payload.data ?? []);
    } catch {
      setError("Impossible de charger les fichiers du thème.");
      setAssets([]);
    }
  };

  const openAsset = (asset: AssetRow) => {
    setAssetId(asset.id);
    setAssetName(asset.filename);
    setAssetType(asset.contentType);
    setAssetContent(asset.content);
    setNotice(null);
    setError(null);
  };

  const newAsset = () => {
    setAssetId(null);
    setAssetName("assets/custom.css");
    setAssetType("text/css");
    setAssetContent("");
    setNotice(null);
    setError(null);
  };

  const saveAsset = async () => {
    const filename = assetName.trim();
    if (!filename) {
      setError("Donne un nom au fichier (ex. assets/custom.css).");
      return;
    }
    setAssetBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/themes/${themeId}/assets`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ filename, content: assetContent, contentType: assetType }),
      });
      const payload = (await response.json()) as { data?: AssetRow; message?: string };
      if (!response.ok || !payload.data) {
        throw new Error(payload.message ?? "Impossible d’enregistrer le fichier.");
      }
      const saved = payload.data;
      setAssets((list) => {
        const current = list ?? [];
        const exists = current.some((entry) => entry.id === saved.id);
        return exists
          ? current.map((entry) => (entry.id === saved.id ? saved : entry))
          : [...current, saved].sort((a, b) => a.filename.localeCompare(b.filename));
      });
      setAssetId(saved.id);
      setAssetName(saved.filename);
      setNotice("Fichier enregistré.");
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Impossible d’enregistrer le fichier.",
      );
    } finally {
      setAssetBusy(false);
    }
  };

  const deleteAsset = async (id: string) => {
    setAssetBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/themes/${themeId}/assets/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("delete_failed");
      setAssets((list) => (list ?? []).filter((entry) => entry.id !== id));
      if (assetId === id) newAsset();
      setNotice("Fichier supprimé.");
    } catch {
      setError("Impossible de supprimer le fichier.");
    } finally {
      setAssetBusy(false);
    }
  };

  const iconFor = (level: ThemeCheckIssue["level"]) =>
    level === "error" ? "warning" : level === "warning" ? "warning" : "check";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-border px-3 py-3">
        <p className="text-[0.62rem] font-medium uppercase tracking-[0.12em] text-faint">
          Mode développeur
        </p>
        <h2 className="mt-0.5 text-[0.95rem] font-semibold text-fg">Code du thème</h2>
        <p className="mt-1 text-[0.68rem] leading-relaxed text-subtle">
          Le document JSON est la source de vérité du thème. Les modifications sont validées avant
          d’être appliquées au brouillon.
        </p>
      </div>
      <div className="flex shrink-0 gap-1 border-b border-border p-2">
        {(
          [
            ["json", "JSON"],
            ["css", "CSS"],
            ["files", "Fichiers"],
            ["check", `Contrôle${summary.errors + summary.warnings > 0 ? ` (${summary.errors + summary.warnings})` : " ✓"}`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={cn(
              "h-8 flex-1 rounded-lg px-1 text-[0.66rem] font-semibold",
              tab === key ? "bg-hairline text-fg" : "text-subtle hover:text-fg",
            )}
            onClick={() => {
              setTab(key);
              setNotice(null);
              setError(null);
              if (key === "files" && assets === null) void loadAssets();
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {tab === "json" ? (
          <div className="grid gap-2">
            <textarea
              spellCheck={false}
              className="min-h-[340px] w-full resize-y rounded-xl border border-border bg-bg-soft p-3 font-mono text-[0.68rem] leading-relaxed text-fg outline-none focus:border-brand-500"
              value={jsonDraft}
              onChange={(event) => {
                setJsonDraft(event.target.value);
                setNotice(null);
              }}
            />
            {error ? (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[0.7rem] text-red-400">
                {error}
              </p>
            ) : null}
            {notice ? (
              <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[0.7rem] text-emerald-400">
                {notice}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={!jsonDirty}
                className="h-8 rounded-lg bg-brand-500 px-3 text-[0.7rem] font-semibold text-white disabled:opacity-40"
                onClick={applyJson}
              >
                Appliquer le JSON
              </button>
              <button
                type="button"
                className="h-8 rounded-lg border border-border px-3 text-[0.7rem] font-medium text-subtle hover:text-fg"
                onClick={() => {
                  setJsonDraft(JSON.stringify(document, null, 2));
                  setError(null);
                  setNotice(null);
                }}
              >
                Recharger depuis le document
              </button>
              <button
                type="button"
                className="h-8 rounded-lg border border-border px-3 text-[0.7rem] font-medium text-subtle hover:text-fg"
                onClick={() => {
                  void navigator.clipboard?.writeText(jsonDraft);
                  setNotice("JSON copié dans le presse-papiers.");
                }}
              >
                Copier
              </button>
            </div>
          </div>
        ) : null}

        {tab === "css" ? (
          <div className="grid gap-2">
            <p className="text-[0.68rem] leading-relaxed text-subtle">
              CSS global injecté dans toutes les pages de la vitrine (hors paiement). Pour cibler une
              section précise, utilise son champ « CSS personnalisé » dans l’onglet Avancé de la
              section.
            </p>
            <textarea
              spellCheck={false}
              className="min-h-[260px] w-full resize-y rounded-xl border border-border bg-bg-soft p-3 font-mono text-[0.7rem] leading-relaxed text-fg outline-none focus:border-brand-500"
              placeholder={".titre { color: #2F5CFF; }"}
              value={cssDraft}
              onChange={(event) => setCssDraft(event.target.value)}
            />
            <button
              type="button"
              disabled={cssDraft === (document.settings.customCss ?? "")}
              className="h-8 w-fit rounded-lg bg-brand-500 px-3 text-[0.7rem] font-semibold text-white disabled:opacity-40"
              onClick={applyCss}
            >
              Appliquer le CSS
            </button>
          </div>
        ) : null}

        {tab === "files" ? (
          <div className="grid gap-3">
            <p className="text-[0.68rem] leading-relaxed text-subtle">
              Fichiers techniques conservés avec le thème (CSS, JavaScript, HTML, Liquid, JSON).
              Idéal pour les développeurs et les intégrations personnalisées.
            </p>
            {assets === null ? (
              <p className="py-4 text-center text-[0.72rem] text-faint">Chargement…</p>
            ) : (
              <div className="grid gap-1">
                <div className="flex items-center justify-between">
                  <p className="text-[0.62rem] font-bold uppercase tracking-[0.12em] text-faint">
                    Fichiers ({assets.length})
                  </p>
                  <button
                    type="button"
                    className="flex h-7 items-center gap-1 rounded-lg border border-border px-2 text-[0.66rem] font-semibold text-fg hover:border-brand-500"
                    onClick={newAsset}
                  >
                    <Icon path={icons.plus} className="h-3 w-3" /> Nouveau
                  </button>
                </div>
                {assets.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border p-3 text-[0.7rem] text-faint">
                    Aucun fichier. Crée par exemple <code>assets/custom.css</code>.
                  </p>
                ) : (
                  assets.map((asset) => (
                    <div
                      key={asset.id}
                      className={cn(
                        "flex items-center gap-1 rounded-lg border",
                        assetId === asset.id
                          ? "border-brand-500 bg-brand-500/10"
                          : "border-border",
                      )}
                    >
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-1.5 text-left"
                        onClick={() => openAsset(asset)}
                      >
                        <Icon path={icons.file} className="h-3.5 w-3.5 shrink-0 text-faint" />
                        <span className="min-w-0 flex-1 truncate font-mono text-[0.68rem] text-fg">
                          {asset.filename}
                        </span>
                        <span className="shrink-0 text-[0.58rem] text-faint">
                          {asset.size} o
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Supprimer ${asset.filename}`}
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-faint hover:bg-red-500/10 hover:text-red-400"
                        onClick={() => void deleteAsset(asset.id)}
                      >
                        <Icon path={icons.trash} className="h-3 w-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            <div className="grid gap-2 rounded-xl border border-border bg-bg-soft/50 p-3">
              <div className="grid grid-cols-[1fr_auto] gap-1.5">
                <input
                  className="h-8 w-full rounded-lg border border-border bg-bg-soft px-2.5 font-mono text-[0.7rem] text-fg outline-none focus:border-brand-500"
                  placeholder="assets/custom.css"
                  value={assetName}
                  onChange={(event) => {
                    setAssetName(event.target.value);
                    setNotice(null);
                  }}
                />
                <select
                  className="h-8 rounded-lg border border-border bg-bg-soft px-2 text-[0.68rem] text-fg outline-none focus:border-brand-500"
                  value={assetType}
                  onChange={(event) => setAssetType(event.target.value)}
                >
                  {ASSET_TYPES.map((entry) => (
                    <option key={entry.value} value={entry.value}>
                      {entry.label}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                spellCheck={false}
                className="min-h-[180px] w-full resize-y rounded-lg border border-border bg-bg-soft p-2.5 font-mono text-[0.68rem] leading-relaxed text-fg outline-none focus:border-brand-500"
                placeholder="/* Contenu du fichier */"
                value={assetContent}
                onChange={(event) => setAssetContent(event.target.value)}
              />
              {error ? (
                <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[0.7rem] text-red-400">
                  {error}
                </p>
              ) : null}
              {notice ? (
                <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[0.7rem] text-emerald-400">
                  {notice}
                </p>
              ) : null}
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={assetBusy || !assetName.trim()}
                  className="h-8 flex-1 rounded-lg bg-brand-500 text-[0.7rem] font-semibold text-white disabled:opacity-40"
                  onClick={() => void saveAsset()}
                >
                  {assetBusy ? "Enregistrement…" : "Enregistrer le fichier"}
                </button>
                {assetId ? (
                  <button
                    type="button"
                    disabled={assetBusy}
                    className="h-8 rounded-lg border border-red-500/25 px-2.5 text-[0.68rem] font-medium text-red-400 hover:bg-red-500/10 disabled:opacity-40"
                    onClick={() => {
                      const target = assets?.find((entry) => entry.id === assetId);
                      if (target) void deleteAsset(target.id);
                    }}
                  >
                    Supprimer
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {tab === "check" ? (
          <div className="grid gap-3">
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ["Erreurs", summary.errors, "text-red-400"],
                  ["Avertissements", summary.warnings, "text-amber-400"],
                  ["Infos", summary.infos, "text-subtle"],
                ] as const
              ).map(([label, count, tone]) => (
                <div key={label} className="rounded-xl border border-border bg-bg-soft/60 p-2.5 text-center">
                  <p className={cn("text-[1.1rem] font-semibold", tone)}>{count}</p>
                  <p className="text-[0.6rem] text-faint">{label}</p>
                </div>
              ))}
            </div>
            {issues.length === 0 ? (
              <p className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-center text-[0.76rem] font-medium text-emerald-400">
                Tout est en ordre. Aucun problème détecté.
              </p>
            ) : (
              <div className="grid gap-1.5">
                {issues.map((issue, index) => (
                  <button
                    key={`${issue.code}-${index}`}
                    type="button"
                    disabled={!issue.location}
                    className={cn(
                      "flex items-start gap-2 rounded-xl border px-3 py-2 text-left text-[0.72rem]",
                      issue.level === "error"
                        ? "border-red-500/25 bg-red-500/5 text-red-300"
                        : issue.level === "warning"
                          ? "border-amber-500/25 bg-amber-500/5 text-amber-200"
                          : "border-border bg-bg-soft/60 text-subtle",
                      issue.location ? "hover:border-border-strong" : "",
                    )}
                    onClick={() => {
                      if (issue.location) onSelectLocation(issue.location);
                    }}
                  >
                    <Icon path={icons[iconFor(issue.level)]} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span className="min-w-0 flex-1">{issue.message}</span>
                    {issue.location ? (
                      <Icon path={icons.chevronRight} className="mt-0.5 h-3 w-3 shrink-0 text-faint" />
                    ) : null}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              className="flex h-9 w-fit items-center gap-1.5 rounded-lg border border-border px-3 text-[0.7rem] font-medium text-subtle hover:text-fg"
              onClick={onDownload}
            >
              <Icon path={icons.download} className="h-3.5 w-3.5" />
              Télécharger le thème (JSON)
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 *  PASHOVE AI
 * ------------------------------------------------------------------ */

type AiMode = "text" | "block" | "section" | "modify" | "suggest";

const MOBILE_PROMPT =
  "Adapte cette section pour un affichage mobile impeccable : passe les grilles en 1 colonne (columnsMobile = 1), réduis les marges et paddings excessifs, ajuste la taille des titres si nécessaire, sans toucher au contenu ni aux images.";

const EXAMPLES: Record<AiMode, string[]> = {
  text: [
    "Un titre accrocheur pour une collection de chaussures",
    "Une description courte et rassurante pour la livraison",
    "Un sous-titre éditorial pour la page d’accueil",
  ],
  block: [
    "Trois colonnes avantages avec icônes et textes courts",
    "Un témoignage client avec nom et note 5 étoiles",
    "Deux questions fréquentes sur la livraison",
  ],
  section: [
    "Une section témoignages avec 3 avis",
    "Une bannière avec titre, texte et bouton",
    "Une newsletter simple et élégante",
  ],
  modify: [
    "Rends le titre plus accrocheur et le sous-titre plus court",
    "Passe l’alignement du texte au centre et ajoute plus d’espace",
    "Rends la section plus compacte pour mobile",
  ],
  suggest: [
    "Comment améliorer ma page d’accueil ?",
    "Quelle section ajouter pour rassurer les clients ?",
    "Propose une structure de page produit plus claire",
  ],
};

function scalarSettings(settings: Record<string, unknown>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(settings)) {
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      out[key] = typeof value === "string" ? value.slice(0, 600) : value;
    }
  }
  return out;
}

export function AiPanel({
  themeId,
  template,
  targetSection,
  modifySection,
  textTarget,
  onApplyText,
  onApplyBlocks,
  onApplySection,
  onApplySectionModify,
}: {
  themeId: string;
  template: ThemeTemplate;
  targetSection: ThemeSectionInstance | null;
  modifySection: ThemeSectionInstance | null;
  textTarget: { key: string; label: string; current: string } | null;
  onApplyText: (text: string) => void;
  onApplyBlocks: (blocks: AIGeneratedBlock[]) => void;
  onApplySection: (section: AIGeneratedSection) => void;
  onApplySectionModify: (settings: Record<string, string | number | boolean>) => void;
}) {
  const [mode, setMode] = useState<AiMode>("text");
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [textResult, setTextResult] = useState<string | null>(null);
  const [blocksResult, setBlocksResult] = useState<AIGeneratedBlock[] | null>(null);
  const [sectionResult, setSectionResult] = useState<AIGeneratedSection | null>(null);
  const [modifiedSettings, setModifiedSettings] = useState<Record<
    string,
    string | number | boolean
  > | null>(null);
  const [suggestions, setSuggestions] = useState<string[] | null>(null);

  const blockSection = targetSection ?? template.sections.find((section) => {
    const schema = getSectionSchema(section.type);
    return Boolean(schema?.blocks);
  }) ?? null;
  const blockTargetSchema = blockSection ? getSectionSchema(blockSection.type) : null;
  const blockTargetLabel = blockSection
    ? blockSection.name || blockTargetSchema?.label || blockSection.type
    : null;

  const run = async (overridePrompt?: string) => {
    const instruction = (overridePrompt ?? prompt).trim();
    if (!instruction && mode !== "suggest") return;
    setLoading(true);
    setError(null);
    setTextResult(null);
    setBlocksResult(null);
    setSectionResult(null);
    setModifiedSettings(null);
    setSuggestions(null);
    try {
      const payload: Record<string, unknown> = {
        action: mode,
        prompt: instruction,
      };
      if (mode === "text") {
        payload.currentText = textTarget?.current ?? "";
        payload.fieldLabel = textTarget?.label ?? "texte";
      }
      if (mode === "block") {
        if (!blockSection) throw new Error("no_section");
        payload.sectionType = blockSection.type;
      }
      if (mode === "section") payload.templateType = template.type;
      if (mode === "modify") {
        if (!modifySection) throw new Error("no_section");
        payload.sectionType = modifySection.type;
        payload.sectionData = JSON.stringify({
          settings: scalarSettings(modifySection.settings),
          blocks: modifySection.blocks.map((block) => ({
            type: block.type,
            settings: scalarSettings(block.settings),
          })),
        });
      }
      if (mode === "suggest") {
        payload.pageSummary = `${template.name} (${templateLabel(template.type)}) : ${template.sections
          .map((section) => section.name || section.type)
          .join(", ")}`;
      }
      const response = await fetch(`/api/themes/${themeId}/ai`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await response.json()) as {
        data?: {
          text?: string;
          blocks?: AIGeneratedBlock[];
          section?: AIGeneratedSection;
          settings?: Record<string, string | number | boolean>;
          suggestions?: string[];
        };
        message?: string;
      };
      if (!response.ok) throw new Error(body.message ?? "ai_failed");
      if (mode === "text") setTextResult(body.data?.text ?? "");
      if (mode === "block") setBlocksResult(body.data?.blocks ?? []);
      if (mode === "section") setSectionResult(body.data?.section ?? null);
      if (mode === "modify") setModifiedSettings(body.data?.settings ?? null);
      if (mode === "suggest") setSuggestions(body.data?.suggestions ?? []);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "ai_failed";
      setError(message === "ai_failed" || message === "no_section"
        ? "L’assistant IA n’a pas pu répondre. Réessaie dans un instant."
        : message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-border px-3 py-3">
        <p className="flex items-center gap-1.5 text-[0.62rem] font-medium uppercase tracking-[0.12em] text-faint">
          <Icon path={icons.sparkle} className="h-3 w-3 text-brand-400" />
          PASHOVE AI
        </p>
        <h2 className="mt-0.5 text-[0.95rem] font-semibold text-fg">Assistant de création</h2>
        <p className="mt-1 text-[0.68rem] leading-relaxed text-subtle">
          Décris ce que tu veux créer. Rien n’est appliqué sans ta validation.
        </p>
      </div>

      <div className="flex shrink-0 gap-1 border-b border-border p-2">
        {(
          [
            ["text", "Texte"],
            ["block", "Bloc"],
            ["section", "Section"],
            ["modify", "Modifier"],
            ["suggest", "Idées"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={cn(
              "h-8 flex-1 rounded-lg px-1 text-[0.64rem] font-semibold",
              mode === key ? "bg-hairline text-fg" : "text-subtle hover:text-fg",
            )}
            onClick={() => {
              setMode(key);
              setError(null);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="grid gap-3 p-3">
          {mode === "text" ? (
            <div className="rounded-xl border border-border bg-bg-soft/60 px-3 py-2 text-[0.68rem] leading-relaxed text-subtle">
              {textTarget ? (
                <>
                  Champ cible : <strong className="text-fg">{textTarget.label}</strong>
                  <span className="mt-0.5 block truncate text-faint">
                    Actuel : {textTarget.current || "(vide)"}
                  </span>
                </>
              ) : (
                "Aucun champ texte sélectionné : le texte généré pourra être copié."
              )}
            </div>
          ) : null}

          {mode === "block" ? (
            <div className="rounded-xl border border-border bg-bg-soft/60 px-3 py-2 text-[0.68rem] leading-relaxed text-subtle">
              {blockSection ? (
                <>
                  Blocs ajoutés dans : <strong className="text-fg">{blockTargetLabel}</strong>
                </>
              ) : (
                "Sélectionne une section qui accepte des blocs."
              )}
            </div>
          ) : null}

          {mode === "section" ? (
            <div className="rounded-xl border border-border bg-bg-soft/60 px-3 py-2 text-[0.68rem] leading-relaxed text-subtle">
              Section ajoutée à la fin de : <strong className="text-fg">{template.name}</strong>
            </div>
          ) : null}

          {mode === "modify" ? (
            <div className="rounded-xl border border-border bg-bg-soft/60 px-3 py-2 text-[0.68rem] leading-relaxed text-subtle">
              {modifySection ? (
                <>
                  Section à modifier :{" "}
                  <strong className="text-fg">
                    {modifySection.name || getSectionSchema(modifySection.type)?.label}
                  </strong>
                  <span className="mt-0.5 block text-faint">
                    Seuls les réglages de contenu, médias, mise en page et style sont modifiés.
                  </span>
                </>
              ) : (
                "Aucune section à modifier sur cette page."
              )}
            </div>
          ) : null}

          <textarea
            className="min-h-20 w-full resize-y rounded-xl border border-border bg-bg-soft px-3 py-2.5 text-[0.76rem] leading-relaxed text-fg outline-none placeholder:text-faint focus:border-brand-500"
            placeholder={
              mode === "suggest"
                ? "Décris ton objectif ou laisse vide pour des suggestions générales…"
                : "Décris ce que tu veux créer…"
            }
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
          />

          <div className="flex flex-wrap gap-1.5">
            {EXAMPLES[mode].map((example) => (
              <button
                key={example}
                type="button"
                className="rounded-full border border-border px-2.5 py-1 text-left text-[0.64rem] leading-snug text-subtle hover:border-brand-500 hover:text-fg"
                onClick={() => setPrompt(example)}
              >
                {example}
              </button>
            ))}
          </div>

          {mode === "modify" && modifySection ? (
            <button
              type="button"
              disabled={loading}
              className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-brand-500/40 bg-brand-500/5 text-[0.72rem] font-semibold text-brand-300 hover:bg-brand-500/10 disabled:opacity-40"
              onClick={() => void run(MOBILE_PROMPT)}
            >
              <Icon path={icons.phone} className="h-3.5 w-3.5" />
              Adapter cette section pour mobile
            </button>
          ) : null}

          <button
            type="button"
            disabled={loading || (mode !== "suggest" && !prompt.trim())}
            className="flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-500 text-[0.76rem] font-semibold text-white hover:bg-brand-600 disabled:opacity-40"
            onClick={() => void run()}
          >
            <Icon path={icons.sparkle} className="h-3.5 w-3.5" />
            {loading
              ? "Génération…"
              : mode === "text"
                ? "Générer le texte"
                : mode === "block"
                  ? "Générer les blocs"
                  : mode === "section"
                    ? "Générer la section"
                    : mode === "modify"
                      ? "Proposer les modifications"
                      : "Obtenir des idées"}
          </button>

          {error ? (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-[0.72rem] leading-relaxed text-red-300">
              {error}
            </p>
          ) : null}

          {textResult !== null ? (
            <div className="grid gap-2 rounded-xl border border-brand-500/30 bg-brand-500/5 p-3">
              <p className="text-[0.62rem] font-bold uppercase tracking-[0.12em] text-brand-300">
                Proposition
              </p>
              <textarea
                className="min-h-20 w-full resize-y rounded-lg border border-border bg-surface px-2.5 py-2 text-[0.76rem] leading-relaxed text-fg outline-none focus:border-brand-500"
                value={textResult}
                onChange={(event) => setTextResult(event.target.value)}
              />
              <div className="flex gap-1.5">
                {textTarget ? (
                  <button
                    type="button"
                    className="h-8 flex-1 rounded-lg bg-brand-500 text-[0.7rem] font-semibold text-white"
                    onClick={() => {
                      onApplyText(textResult);
                      setTextResult(null);
                    }}
                  >
                    Remplacer le champ
                  </button>
                ) : null}
                <button
                  type="button"
                  className="h-8 flex-1 rounded-lg border border-border text-[0.7rem] font-medium text-subtle hover:text-fg"
                  onClick={() => void navigator.clipboard?.writeText(textResult)}
                >
                  Copier
                </button>
              </div>
            </div>
          ) : null}

          {blocksResult !== null ? (
            <div className="grid gap-2 rounded-xl border border-brand-500/30 bg-brand-500/5 p-3">
              <p className="text-[0.62rem] font-bold uppercase tracking-[0.12em] text-brand-300">
                {blocksResult.length} bloc(s) proposé(s)
              </p>
              {blocksResult.map((block, index) => (
                <div key={index} className="rounded-lg border border-border bg-surface px-2.5 py-2">
                  <p className="text-[0.72rem] font-semibold text-fg">
                    {getBlockSchema(block.type)?.label ?? block.type}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[0.66rem] text-subtle">
                    {Object.entries(block.settings)
                      .slice(0, 3)
                      .map(([key, value]) => `${key} : ${String(value).slice(0, 40)}`)
                      .join(" · ") || "Réglages par défaut"}
                  </p>
                </div>
              ))}
              <button
                type="button"
                disabled={!blockSection}
                className="h-8 rounded-lg bg-brand-500 text-[0.7rem] font-semibold text-white disabled:opacity-40"
                onClick={() => {
                  onApplyBlocks(blocksResult);
                  setBlocksResult(null);
                }}
              >
                Ajouter dans « {blockTargetLabel} »
              </button>
            </div>
          ) : null}

          {sectionResult ? (
            <div className="grid gap-2 rounded-xl border border-brand-500/30 bg-brand-500/5 p-3">
              <p className="text-[0.62rem] font-bold uppercase tracking-[0.12em] text-brand-300">
                Section proposée
              </p>
              <p className="text-[0.78rem] font-semibold text-fg">
                {getSectionSchema(sectionResult.type)?.label ?? sectionResult.type}
              </p>
              <p className="text-[0.68rem] leading-relaxed text-subtle">
                {Object.entries(sectionResult.settings)
                  .slice(0, 4)
                  .map(([key, value]) => `${key} : ${String(value).slice(0, 50)}`)
                  .join(" · ") || "Réglages par défaut"}
              </p>
              {sectionResult.blocks.length > 0 ? (
                <p className="text-[0.66rem] text-faint">
                  {sectionResult.blocks.length} bloc(s) inclus
                </p>
              ) : null}
              <button
                type="button"
                className="h-8 rounded-lg bg-brand-500 text-[0.7rem] font-semibold text-white"
                onClick={() => {
                  onApplySection(sectionResult);
                  setSectionResult(null);
                }}
              >
                Ajouter à « {template.name} »
              </button>
            </div>
          ) : null}

          {modifiedSettings !== null ? (
            <div className="grid gap-2 rounded-xl border border-brand-500/30 bg-brand-500/5 p-3">
              <p className="text-[0.62rem] font-bold uppercase tracking-[0.12em] text-brand-300">
                Modifications proposées
              </p>
              {Object.keys(modifiedSettings).length === 0 ? (
                <p className="text-[0.72rem] text-subtle">Aucune modification applicable.</p>
              ) : (
                Object.entries(modifiedSettings).map(([key, value]) => (
                  <div
                    key={key}
                    className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[0.68rem]"
                  >
                    <span className="font-mono text-brand-300">{key}</span>
                    <span className="mt-0.5 block break-words text-fg line-clamp-3">
                      {String(value)}
                    </span>
                  </div>
                ))
              )}
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={!modifySection || Object.keys(modifiedSettings).length === 0}
                  className="h-8 flex-1 rounded-lg bg-brand-500 text-[0.7rem] font-semibold text-white disabled:opacity-40"
                  onClick={() => {
                    onApplySectionModify(modifiedSettings);
                    setModifiedSettings(null);
                  }}
                >
                  Appliquer les modifications
                </button>
                <button
                  type="button"
                  className="h-8 rounded-lg border border-border px-2.5 text-[0.7rem] font-medium text-subtle hover:text-fg"
                  onClick={() => setModifiedSettings(null)}
                >
                  Réinitialiser
                </button>
              </div>
            </div>
          ) : null}

          {suggestions !== null ? (
            <div className="grid gap-2 rounded-xl border border-brand-500/30 bg-brand-500/5 p-3">
              <p className="text-[0.62rem] font-bold uppercase tracking-[0.12em] text-brand-300">
                Suggestions
              </p>
              {suggestions.map((suggestion, index) => (
                <p
                  key={index}
                  className="rounded-lg border border-border bg-surface px-2.5 py-2 text-[0.72rem] leading-relaxed text-fg"
                >
                  {suggestion}
                </p>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 *  Aide / aperçu partageable
 * ------------------------------------------------------------------ */

export function GuideContent() {
  const steps: [string, string][] = [
    ["Structure", "Ajoute, déplace, duplique et masque les sections et blocs de chaque page."],
    ["Réglages", "Clique une section ou un bloc dans la structure ou dans l’aperçu pour ajuster son contenu, ses couleurs et sa mise en page."],
    ["Paramètres du thème", "Couleurs, typographie, mise en page, animations et CSS s’appliquent à toute la boutique."],
    ["Pages et modèles", "Le sélecteur de page en haut permet de créer des modèles et de les affecter à des produits, collections, pages ou articles."],
    ["Sources dynamiques", "Le bouton « Source » d’un champ texte le connecte aux vraies données (titre du produit, prix, méta-champ…)."],
    ["Enregistrer / Publier", "Enregistrer met à jour le brouillon. Publier rend la boutique visible avec cette version."],
  ];
  return (
    <div className="grid gap-2 p-4">
      {steps.map(([title, body]) => (
        <div key={title} className="rounded-xl border border-border bg-bg-soft/60 px-3 py-2.5">
          <p className="text-[0.76rem] font-semibold text-fg">{title}</p>
          <p className="mt-0.5 text-[0.7rem] leading-relaxed text-subtle">{body}</p>
        </div>
      ))}
      <p className="mt-1 text-[0.68rem] leading-relaxed text-faint">
        Astuce : appuie sur Ctrl / ⌘ + / pour voir tous les raccourcis clavier.
      </p>
    </div>
  );
}

export function PreviewLinkContent({
  url,
  onOpen,
}: {
  url: string;
  onOpen: () => void;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-3 p-4">
      <p className="text-[0.76rem] leading-relaxed text-subtle">
        Ce lien privé affiche le brouillon du thème à toute personne qui le possède, pendant 7
        jours, sans publier la boutique.
      </p>
      <div className="flex gap-2">
        <input
          readOnly
          className="h-10 min-w-0 flex-1 rounded-xl border border-border bg-bg-soft px-3 text-[0.74rem] text-fg outline-none"
          value={url}
          onFocus={(event) => event.target.select()}
        />
        <button
          type="button"
          className="h-10 shrink-0 rounded-xl bg-brand-500 px-3 text-[0.74rem] font-semibold text-white"
          onClick={() => {
            void navigator.clipboard?.writeText(url);
            setCopied(true);
          }}
        >
          {copied ? "Copié ✓" : "Copier"}
        </button>
      </div>
      <button
        type="button"
        className="flex h-9 w-fit items-center gap-1.5 rounded-lg border border-border px-3 text-[0.72rem] font-medium text-fg hover:border-brand-500"
        onClick={onOpen}
      >
        <Icon path={icons.external} className="h-3.5 w-3.5" />
        Ouvrir l’aperçu
      </button>
    </div>
  );
}

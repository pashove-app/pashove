"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon, icons, type IconKey } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { createThemeDocument, makeId, newBlock, newSection } from "@/lib/theme-editor/defaults";
import { getBlockSchema, getSectionSchema } from "@/lib/theme-editor/schema";
import type {
  SettingValue,
  ThemeAppBlock,
  ThemeAppEmbed,
  ThemeAssignment,
  ThemeBlockInstance,
  ThemeDocument,
  ThemePalette,
  ThemeSettings,
  ThemeTemplate,
} from "@/lib/theme-editor/types";
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
  type HistoryStack,
} from "@/lib/theme-studio/history";
import {
  findBlockInTree,
  findSection,
  indexTemplate,
  locateSection,
  selectionLocation,
  type SectionLocation,
  type StudioSelection,
} from "@/lib/theme-studio/selection";
import {
  addPalette,
  addTemplate,
  applyStylePreset,
  clearSectionOverrides,
  cloneBlockCopy,
  cloneSectionCopy,
  duplicateBlock,
  duplicatePalette,
  duplicateSection,
  insertBlock,
  insertSection,
  isBlockCompatible,
  isBlockCompatibleWithParent,
  maxChildrenForBlock,
  moveBlock as moveBlockMutation,
  moveBlockBy,
  moveSection as moveSectionMutation,
  moveSectionBy,
  duplicateTemplate,
  removeBlock as removeBlockMutation,
  removePalette as removePaletteMutation,
  removeSection as removeSectionMutation,
  removeTemplate as removeTemplateMutation,
  renameBlock as renameBlockMutation,
  renameSection as renameSectionMutation,
  renameTemplate as renameTemplateMutation,
  sectionBlockBudget,
  setBlockVisible,
  setSectionVisible,
  updateBlockSettings,
  updatePalette,
  updateSectionSettings,
  updateThemeSettings,
} from "@/lib/theme-studio/mutations";
import { isFieldVisible } from "@/lib/theme-studio/conditions";
import { isMetafieldValue, isSourceValue, dynamicValueFallback } from "@/lib/theme-studio/sources";
import type { AIGeneratedBlock, AIGeneratedSection } from "@/lib/theme-studio/ai";
import { TopBar, type ThemeMenuAction } from "@/components/theme-studio/top-bar";
import { StructurePanel, type StructureActions } from "@/components/theme-studio/structure-panel";
import { ElementSettingsPanel } from "@/components/theme-studio/settings-panel";
import { ThemeSettingsPanel } from "@/components/theme-studio/theme-settings-panel";
import { PreviewPane } from "@/components/theme-studio/preview-pane";
import { buildStudioPreviewContext } from "@/components/theme-studio/preview-context";
import {
  AddBlockModal,
  AddSectionModal,
  AssignTemplateModal,
  ConfirmModal,
  Modal,
  NewTemplateModal,
  RenameModal,
  ShortcutsModal,
  VersionsModal,
} from "@/components/theme-studio/library-modals";
import {
  AiPanel,
  AppsPanel,
  CodePanel,
  GuideContent,
  PreviewLinkContent,
} from "@/components/theme-studio/panels";
import { PageSelector } from "@/components/theme-studio/page-selector";
import { ResourceEditModal } from "@/components/theme-studio/resource-editor";
import type {
  PreviewResource,
  StudioClipboard,
  StudioDevice,
  StudioFieldContext,
  StudioMetafield,
  StudioModal,
  StudioPanel,
  StudioProps,
} from "@/components/theme-studio/types";
import { PREVIEW_MARKETS, type PreviewMarket } from "@/lib/theme-editor/markets";

function marketLabelFor(market: string): string {
  if (market === "all") return "tous les marchés";
  return PREVIEW_MARKETS.find((entry) => entry.id === market)?.label.split(" · ")[0] ?? market;
}

const RAIL_ITEMS: { id: StudioPanel; label: string; icon: IconKey }[] = [
  { id: "structure", label: "Structure", icon: "layers" },
  { id: "theme", label: "Paramètres du thème", icon: "palette" },
  { id: "apps", label: "Applications intégrées", icon: "grid" },
  { id: "code", label: "Code", icon: "code" },
  { id: "ai", label: "PASHOVE AI", icon: "sparkle" },
];

type MobileMenuAction =
  | "inspect"
  | "undo"
  | "redo"
  | "theme"
  | "apps"
  | "code"
  | "ai"
  | "preview"
  | "share"
  | "versions"
  | "shortcuts"
  | "help"
  | "rename"
  | "download"
  | "duplicate"
  | "reset";

const MOBILE_MENU_ITEMS: { id: MobileMenuAction; label: string }[] = [
  { id: "inspect", label: "Inspecteur" },
  { id: "undo", label: "Annuler" },
  { id: "redo", label: "Rétablir" },
  { id: "theme", label: "Paramètres du thème" },
  { id: "apps", label: "Applications" },
  { id: "code", label: "Code" },
  { id: "ai", label: "PASHOVE AI" },
  { id: "preview", label: "Aperçu" },
  { id: "share", label: "Partager l’aperçu" },
  { id: "versions", label: "Historique" },
  { id: "shortcuts", label: "Raccourcis" },
  { id: "help", label: "Guide" },
  { id: "rename", label: "Renommer le thème" },
  { id: "download", label: "Télécharger le JSON" },
  { id: "duplicate", label: "Dupliquer le thème" },
  { id: "reset", label: "Réinitialiser" },
];

export function ThemeStudio(props: StudioProps) {
  const {
    themeId,
    locale,
    store,
    renderContext,
    products,
    collections,
    productPreviews,
    pages,
    posts,
  } = props;
  const router = useRouter();

  const [history, setHistory] = useState<HistoryStack<ThemeDocument>>(() =>
    createHistory(props.initialDocument),
  );
  const document = history.present;
  const documentRef = useRef(document);

  const [selection, setSelection] = useState<StudioSelection>(null);
  const [templateId, setTemplateId] = useState(
    () => indexTemplate(props.initialDocument)?.id ?? props.initialDocument.templates[0]?.id ?? "",
  );
  const [panel, setPanel] = useState<StudioPanel>("structure");
  const [themeFocus, setThemeFocus] = useState<string | null>(null);
  const [device, setDevice] = useState<StudioDevice>("desktop");
  const [inspect, setInspect] = useState(true);
  const [market, setMarket] = useState<PreviewMarket>("all");
  const [previewResource, setPreviewResource] = useState<PreviewResource>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [clipboard, setClipboard] = useState<StudioClipboard>(null);
  const [modal, setModal] = useState<StudioModal | null>(null);
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const savingRef = useRef(false);
  const [status, setStatus] = useState({
    status: props.themeStatus,
    active: props.themeActive,
  });
  const [themeName, setThemeName] = useState(props.themeName);
  const [toast, setToast] = useState<string | null>(null);
  const [appList, setAppList] = useState<ThemeAppEmbed[]>(props.appEmbeds);
  const [appBlockList] = useState<ThemeAppBlock[]>(props.appBlocks);
  const [metafieldList, setMetafieldList] = useState<StudioMetafield[]>(props.metafields);
  const [assignmentList, setAssignmentList] = useState<ThemeAssignment[]>(props.assignments);
  const [isMobile, setIsMobile] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [mobilePageOpen, setMobilePageOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [resourceEdit, setResourceEdit] = useState<{
    type: "product" | "collection" | "page" | "article";
    id: string;
  } | null>(null);

  const toastTimer = useRef<number | null>(null);
  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  useEffect(() => {
    documentRef.current = document;
  }, [document]);

  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 1023px)");
    const apply = () => {
      const mobile = query.matches;
      setIsMobile(mobile);
      if (mobile) setDevice("mobile");
    };
    const initial = window.setTimeout(apply, 0);
    query.addEventListener("change", apply);
    return () => {
      window.clearTimeout(initial);
      query.removeEventListener("change", apply);
    };
  }, []);

  // Modèle courant toujours valide.
  const currentTemplate = useMemo<ThemeTemplate>(() => {
    return (
      document.templates.find((template) => template.id === templateId) ??
      indexTemplate(document) ??
      document.templates[0]
    );
  }, [document, templateId]);


  // Sélection valide vis-à-vis du document courant.
  const activeSelection = useMemo<StudioSelection>(() => {
    if (!selection) return null;
    if (selection.kind === "template") {
      return document.templates.some((template) => template.id === selection.templateId)
        ? selection
        : null;
    }
    const loc = selectionLocation(selection);
    if (!loc) return null;
    const section = findSection(document, loc);
    if (!section) return null;
    if (selection.kind === "block" && !section.blocks.some((block) => block.id === selection.blockId)) {
      return null;
    }
    return selection;
  }, [document, selection]);

  const selectedLocation = selectionLocation(activeSelection);
  const selectedSection =
    activeSelection && activeSelection.kind !== "template" && selectedLocation
      ? findSection(document, selectedLocation)
      : null;
  const selectedBlock =
    activeSelection?.kind === "block" && selectedSection
      ? findBlockInTree(selectedSection.blocks, activeSelection.blockId)?.block ?? null
      : null;

  /* ------------------------------------------------------------------ *
   *  Mutation + historique
   * ------------------------------------------------------------------ */

  const updateDoc = useCallback(
    (next: ThemeDocument, options?: { key?: string }) => {
      const current = documentRef.current;
      if (next === current) return false;
      documentRef.current = next;
      setHistory((stack) => pushHistory(stack, next, { key: options?.key }));
      setDirty(true);
      setSaveState("idle");
      return true;
    },
    [],
  );

  const commitDoc = useCallback(
    (updater: (doc: ThemeDocument) => ThemeDocument, options?: { key?: string }) => {
      const next = updater(documentRef.current);
      return updateDoc(next, options);
    },
    [updateDoc],
  );

  /* ------------------------------------------------------------------ *
   *  Enregistrement, publication, aperçu
   * ------------------------------------------------------------------ */

  const save = useCallback(
    async (makeVersion = true, announce = false): Promise<boolean> => {
      if (savingRef.current) return false;
      savingRef.current = true;
      setSaveState("saving");
      try {
        const response = await fetch(`/api/themes/${themeId}`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ document: documentRef.current, makeVersion }),
        });
        if (!response.ok) throw new Error("save_failed");
        setDirty(false);
        setSaveState("saved");
        if (announce) notify(makeVersion ? "Version enregistrée." : "Brouillon enregistré.");
        return true;
      } catch {
        setSaveState("error");
        if (announce) notify("Impossible d’enregistrer le thème.");
        return false;
      } finally {
        savingRef.current = false;
      }
    },
    [themeId, notify],
  );

  const undo = useCallback(() => {
    setHistory((stack) => (canUndo(stack) ? undoHistory(stack) : stack));
    setDirty(true);
    setSaveState("idle");
  }, []);

  const redo = useCallback(() => {
    setHistory((stack) => (canRedo(stack) ? redoHistory(stack) : stack));
    setDirty(true);
    setSaveState("idle");
  }, []);

  // Sauvegarde automatique toutes les 30 secondes.
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (dirtyRef.current) void saveRef.current(false, false);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  const doPublish = useCallback(async () => {
    const saved = dirtyRef.current ? await save(true, false) : true;
    if (!saved) {
      notify("Enregistre le thème avant de le publier.");
      return;
    }
    setSaveState("saving");
    try {
      const response = await fetch(`/api/themes/${themeId}/publish`, { method: "POST" });
      if (!response.ok) throw new Error("publish_failed");
      setStatus({ status: "published", active: true });
      setSaveState("saved");
      notify("Thème publié : la boutique affiche cette version.");
      router.refresh();
    } catch {
      setSaveState("error");
      notify("Impossible de publier le thème.");
    }
  }, [save, themeId, notify, router]);

  const requestPublish = useCallback(() => {
    setModal({
      kind: "confirm",
      title: "Publier ce thème ?",
      body: "La boutique publique affichera immédiatement cette version. Tu pourras revenir à une version antérieure depuis l’historique.",
      confirmLabel: "Publier",
      onConfirm: () => void doPublish(),
    });
  }, [doPublish]);

  const createPreviewLink = useCallback(
    async (share: boolean) => {
      const saved = dirtyRef.current ? await save(true, false) : true;
      if (!saved) {
        notify("Impossible d’enregistrer le thème avant l’aperçu.");
        return;
      }
      try {
        const response = await fetch(`/api/themes/${themeId}/preview`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ locale }),
        });
        if (!response.ok) throw new Error("preview_failed");
        const payload = (await response.json()) as { data?: { url?: string } };
        if (!payload.data?.url) throw new Error("preview_failed");
        if (share) {
          setModal({ kind: "preview-link", url: payload.data.url });
        } else {
          window.open(payload.data.url, "_blank", "noopener");
        }
      } catch {
        notify("Impossible de générer l’aperçu.");
      }
    },
    [save, themeId, locale, notify],
  );

  const duplicateTheme = useCallback(async () => {
    const saved = dirtyRef.current ? await save(true, false) : true;
    if (!saved) return;
    try {
      const response = await fetch(`/api/themes/${themeId}/duplicate`, { method: "POST" });
      if (!response.ok) throw new Error("duplicate_failed");
      const payload = (await response.json()) as { data?: { id?: string } };
      if (!payload.data?.id) throw new Error("duplicate_failed");
      router.push(`/${locale}/app/themes/${payload.data.id}/studio`);
    } catch {
      notify("Impossible de dupliquer le thème.");
    }
  }, [save, themeId, locale, router, notify]);

  const downloadTheme = useCallback(() => {
    const blob = new Blob([JSON.stringify(documentRef.current, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = window.document.createElement("a");
    anchor.href = url;
    anchor.download = `${themeName.replace(/[^a-z0-9-_]+/gi, "-").toLowerCase() || "theme"}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }, [themeName]);

  const resetTheme = useCallback(() => {
    setModal({
      kind: "confirm",
      title: "Réinitialiser le thème ?",
      body: "Le brouillon revient au modèle Pashove Horizon. Tes modifications non publiées seront perdues (annulables avec Ctrl / ⌘ + Z tant que tu n’enregistres pas).",
      confirmLabel: "Réinitialiser",
      danger: true,
      onConfirm: () => {
        const fresh = createThemeDocument("horizon");
        updateDoc(fresh, { key: makeId("reset") });
        const index = indexTemplate(fresh);
        if (index) setTemplateId(index.id);
        setSelection(null);
        setPanel("structure");
        notify("Thème réinitialisé. Enregistre pour conserver.");
      },
    });
  }, [updateDoc, notify]);

  /* ------------------------------------------------------------------ *
   *  Sélection
   * ------------------------------------------------------------------ */

  const selectSection = useCallback(
    (loc: SectionLocation) => {
      setSelection({ kind: "section", ...loc });
      setExpanded((prev) => (prev[loc.sectionId] ? prev : { ...prev, [loc.sectionId]: true }));
      if (loc.area === "template" && loc.templateId && loc.templateId !== currentTemplate.id) {
        setTemplateId(loc.templateId);
      }
      setPanel("settings");
      if (isMobile) setMobilePanelOpen(true);
    },
    [currentTemplate.id, isMobile],
  );

  const selectBlock = useCallback(
    (loc: SectionLocation, blockId: string) => {
      setSelection({ kind: "block", ...loc, blockId });
      setExpanded((prev) => (prev[loc.sectionId] ? prev : { ...prev, [loc.sectionId]: true }));
      if (loc.area === "template" && loc.templateId && loc.templateId !== currentTemplate.id) {
        setTemplateId(loc.templateId);
      }
      setPanel("settings");
      if (isMobile) setMobilePanelOpen(true);
    },
    [currentTemplate.id, isMobile],
  );

  const handlePreviewSelectSection = useCallback(
    (sectionId: string) => {
      const loc = locateSection(documentRef.current, sectionId);
      if (loc) selectSection(loc);
    },
    [selectSection],
  );

  const handlePreviewSelectBlock = useCallback(
    (sectionId: string, blockId: string) => {
      const loc = locateSection(documentRef.current, sectionId);
      if (loc) selectBlock(loc, blockId);
    },
    [selectBlock],
  );

  /* ------------------------------------------------------------------ *
   *  Structure : actions
   * ------------------------------------------------------------------ */

  const actions: StructureActions = useMemo(() => {
    const currentDoc = () => documentRef.current;

    const openSectionModal = (
      area: "header" | "footer" | "template",
      targetTemplateId: string | undefined,
      afterId?: string | null,
    ) => {
      const sections =
        area === "header"
          ? currentDoc().header
          : area === "footer"
            ? currentDoc().footer
            : currentDoc().templates.find((template) => template.id === targetTemplateId)?.sections ?? [];
      const limit = area === "template" ? 25 : 8;
      if (sections.length >= limit) {
        notify(
          area === "template"
            ? "Limite de 25 sections par modèle atteinte."
            : `Limite de ${limit} sections atteinte pour ce groupe.`,
        );
        return;
      }
      setModal({
        kind: "add-section",
        area,
        templateId: targetTemplateId,
        afterId: afterId ?? null,
        market: market !== "all" ? market : null,
      });
    };

    return {
      toggleExpand: (sectionId) =>
        setExpanded((prev) => ({ ...prev, [sectionId]: !prev[sectionId] })),
      selectSection,
      selectBlock,
      addSection: (area, targetTemplateId, afterId) =>
        openSectionModal(area, targetTemplateId, afterId),
      addBlock: (loc, afterBlockId, parentBlockId) => {
        const section = findSection(currentDoc(), loc);
        if (!section) return;
        if (parentBlockId) {
          const parentHit = findBlockInTree(section.blocks, parentBlockId);
          const parentSchema = parentHit ? getBlockSchema(parentHit.block.type) : undefined;
          if (!parentHit || !parentSchema?.children) {
            notify("Ce bloc n’accepte pas de contenus imbriqués.");
            return;
          }
          const count = parentHit.block.children?.length ?? 0;
          if (count >= parentSchema.children.limit) {
            notify(`Limite de ${parentSchema.children.limit} contenus atteinte pour ce groupe.`);
            return;
          }
        } else {
          const schema = getSectionSchema(section.type);
          if (!schema?.blocks) {
            notify("Cette section n’accepte pas de blocs.");
            return;
          }
          if (section.blocks.length >= schema.blocks.limit) {
            notify(`Limite de ${schema.blocks.limit} blocs atteinte pour cette section.`);
            return;
          }
        }
        if (sectionBlockBudget(section) <= 0) {
          notify("Limite de 40 blocs atteinte pour cette section.");
          return;
        }
        setModal({
          kind: "add-block",
          ...loc,
          afterBlockId: afterBlockId ?? null,
          parentBlockId: parentBlockId ?? null,
        });
      },
      moveSection: (loc, toIndex) => {
        commitDoc((doc) => moveSectionMutation(doc, loc, toIndex), {
          key: makeId(`move-section-${loc.sectionId}`),
        });
      },
      moveSectionBy: (loc, delta) => {
        commitDoc((doc) => moveSectionBy(doc, loc, delta), {
          key: makeId(`move-section-${loc.sectionId}`),
        });
      },
      duplicateSection: (loc) => {
        const result = duplicateSection(currentDoc(), loc);
        if (!result.section) {
          notify("Limite de 25 sections par modèle atteinte.");
          return;
        }
        updateDoc(result.document, { key: makeId(`dup-section-${loc.sectionId}`) });
        selectSection({ ...loc, sectionId: result.section.id });
        notify("Section dupliquée.");
      },
      removeSection: (loc) => {
        const next = removeSectionMutation(currentDoc(), loc);
        if (next === currentDoc()) return;
        updateDoc(next, { key: makeId(`remove-section-${loc.sectionId}`) });
        if (activeSelection && activeSelection.kind !== "template" && activeSelection.sectionId === loc.sectionId) {
          setSelection(null);
          setPanel("structure");
          if (isMobile) setMobilePanelOpen(false);
        }
        notify("Section supprimée. Ctrl / ⌘ + Z pour annuler.");
      },
      toggleSection: (loc) => {
        const section = findSection(currentDoc(), loc);
        if (!section) return;
        commitDoc((doc) => setSectionVisible(doc, loc, !section.visible), {
          key: makeId(`visible-section-${loc.sectionId}`),
        });
      },
      copySection: (loc) => {
        const section = findSection(currentDoc(), loc);
        if (!section) return;
        setClipboard({ kind: "section", section: structuredClone(section) });
        notify("Section copiée.");
      },
      pasteSectionAfter: (loc) => {
        if (clipboard?.kind !== "section") return;
        const copy = cloneSectionCopy(clipboard.section);
        const { document: next, inserted } = insertSection(
          currentDoc(),
          { area: loc.area, templateId: loc.templateId, afterId: loc.sectionId },
          copy,
        );
        if (!inserted) {
          notify("Limite de sections atteinte.");
          return;
        }
        updateDoc(next, { key: makeId(`paste-section-${loc.sectionId}`) });
        selectSection({ ...loc, sectionId: copy.id });
        notify("Section collée.");
      },
      openRenameSection: (loc) => {
        const section = findSection(currentDoc(), loc);
        if (section) {
          setModal({ kind: "rename-section", location: loc, current: section.name });
        }
      },
      resetSection: (loc) => {
        const next = clearSectionOverrides(currentDoc(), loc);
        if (updateDoc(next, { key: makeId(`reset-section-${loc.sectionId}`) })) {
          notify("Réglages de la section réinitialisés.");
        }
      },
      moveBlock: (loc, blockId, toLoc, index, toParentBlockId) => {
        commitDoc(
          (doc) =>
            moveBlockMutation(
              doc,
              { location: loc, blockId },
              { location: toLoc, index, parentBlockId: toParentBlockId ?? null },
            ),
          { key: makeId(`move-block-${blockId}`) },
        );
      },
      moveBlockBy: (loc, blockId, delta) => {
        commitDoc((doc) => moveBlockBy(doc, loc, blockId, delta), {
          key: makeId(`move-block-${blockId}`),
        });
      },
      duplicateBlock: (loc, blockId) => {
        const result = duplicateBlock(currentDoc(), loc, blockId);
        if (!result.block) {
          notify("Limite de blocs atteinte pour cet emplacement.");
          return;
        }
        updateDoc(result.document, { key: makeId(`dup-block-${blockId}`) });
        selectBlock(loc, result.block.id);
      },
      removeBlock: (loc, blockId) => {
        const section = findSection(currentDoc(), loc);
        const hit = section ? findBlockInTree(section.blocks, blockId) : null;
        const next = removeBlockMutation(currentDoc(), loc, blockId);
        if (next === currentDoc()) return;
        updateDoc(next, { key: makeId(`remove-block-${blockId}`) });
        if (activeSelection?.kind === "block" && activeSelection.blockId === blockId) {
          if (hit?.parentId) {
            setSelection({ kind: "block", ...loc, blockId: hit.parentId });
          } else {
            setSelection({ kind: "section", ...loc });
          }
        }
      },
      toggleBlock: (loc, blockId) => {
        const section = findSection(currentDoc(), loc);
        const block = section ? findBlockInTree(section.blocks, blockId)?.block : null;
        if (!block) return;
        commitDoc((doc) => setBlockVisible(doc, loc, blockId, !block.visible), {
          key: makeId(`visible-block-${blockId}`),
        });
      },
      copyBlock: (loc, blockId) => {
        const section = findSection(currentDoc(), loc);
        const block = section ? findBlockInTree(section.blocks, blockId)?.block : null;
        if (!block) return;
        setClipboard({ kind: "block", block: structuredClone(block) });
        notify("Bloc copié.");
      },
      pasteBlockAfter: (loc, blockId) => {
        if (clipboard?.kind !== "block") return;
        const copy = cloneBlockCopy(clipboard.block);
        const target = findSection(currentDoc(), loc);
        if (!target) return;
        const hit = findBlockInTree(target.blocks, blockId);
        const parentId = hit?.parentId ?? null;
        let compatible = false;
        if (parentId) {
          const parentBlock = findBlockInTree(target.blocks, parentId)?.block;
          compatible = Boolean(
            parentBlock && isBlockCompatibleWithParent(parentBlock.type, copy.type),
          );
        } else {
          compatible = isBlockCompatible(target.type, copy.type);
        }
        if (!compatible) {
          notify("Ce bloc n’est pas compatible avec cet emplacement.");
          return;
        }
        const { document: next, inserted } = insertBlock(currentDoc(), loc, copy, {
          afterBlockId: blockId,
          parentBlockId: parentId,
        });
        if (!inserted) {
          notify("Limite de blocs atteinte pour cet emplacement.");
          return;
        }
        updateDoc(next, { key: makeId(`paste-block-${blockId}`) });
        if (parentId) setExpanded((prev) => ({ ...prev, [parentId]: true }));
        selectBlock(loc, copy.id);
      },
      openRenameBlock: (loc, blockId) => {
        const section = findSection(currentDoc(), loc);
        const block = section ? findBlockInTree(section.blocks, blockId)?.block : null;
        if (!block) return;
        const schema = getBlockSchema(block.type);
        setModal({
          kind: "rename-block",
          location: loc,
          blockId,
          current: block.name ?? schema?.label ?? block.type,
        });
      },
    };
  }, [
    activeSelection,
    clipboard,
    commitDoc,
    isMobile,
    market,
    notify,
    selectBlock,
    selectSection,
    updateDoc,
  ]);

  /* ------------------------------------------------------------------ *
   *  Réglages
   * ------------------------------------------------------------------ */

  const fieldContext: StudioFieldContext = useMemo(
    () => ({
      storeId: store.id,
      storeSlug: store.slug,
      products,
      collections,
      pages,
      posts,
      metafields: metafieldList,
      settings: document.settings,
      onCreateMetafield: async (input) => {
        try {
          const response = await fetch("/api/metafields", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              ownerType: input.ownerType,
              ownerId: input.ownerId,
              key: input.key,
              namespace: "custom",
              value: input.value,
              type: "text",
            }),
          });
          if (!response.ok) throw new Error("metafield_failed");
          const payload = (await response.json()) as {
            data?: {
              id: string;
              owner_type: StudioMetafield["owner"];
              owner_id: string;
              namespace: string;
              key: string;
              value: unknown;
            };
          };
          if (!payload.data) throw new Error("metafield_failed");
          const option: StudioMetafield = {
            id: payload.data.id,
            owner: payload.data.owner_type,
            ownerId: payload.data.owner_id,
            namespace: payload.data.namespace,
            key: payload.data.key,
            label: input.value || payload.data.key,
            value: payload.data.value,
          };
          setMetafieldList((list) => [
            ...list.filter(
              (entry) =>
                !(
                  entry.owner === option.owner &&
                  entry.ownerId === option.ownerId &&
                  entry.namespace === option.namespace &&
                  entry.key === option.key
                ),
            ),
            option,
          ]);
          return option;
        } catch {
          notify("Impossible de créer le méta-champ.");
          return null;
        }
      },
    }),
    [store.id, store.slug, products, collections, pages, posts, metafieldList, document.settings, notify],
  );

  const changeSectionSetting = useCallback(
    (key: string, value: SettingValue) => {
      if (!selectedLocation) return;
      commitDoc((doc) => updateSectionSettings(doc, selectedLocation, { [key]: value }), {
        key: `${selectedLocation.sectionId}:${key}`,
      });
    },
    [commitDoc, selectedLocation],
  );

  const changeBlockSetting = useCallback(
    (key: string, value: SettingValue) => {
      if (!selectedLocation || !selectedBlock) return;
      commitDoc(
        (doc) => updateBlockSettings(doc, selectedLocation, selectedBlock.id, { [key]: value }),
        { key: `${selectedLocation.sectionId}:${selectedBlock.id}:${key}` },
      );
    },
    [commitDoc, selectedLocation, selectedBlock],
  );

  const changeThemeSettings = useCallback(
    (patch: Partial<ThemeSettings>, key?: string) => {
      commitDoc((doc) => updateThemeSettings(doc, patch), {
        key: key ? `theme:${key}` : undefined,
      });
    },
    [commitDoc],
  );

  /* ------------------------------------------------------------------ *
   *  Modèles, ressources, page selector
   * ------------------------------------------------------------------ */

  const selectTemplate = useCallback(
    (id: string) => {
      setTemplateId(id);
      setSelection(null);
      if (panel === "settings") setPanel("structure");
      setMobilePanelOpen(false);
      setMobilePageOpen(false);
    },
    [panel],
  );

  const previewResourceWith = useCallback(
    (type: "product" | "collection" | "page" | "article", id: string) => {
      const resourceType = type;
      const assigned = assignmentList.find(
        (entry) => entry.resourceType === resourceType && entry.resourceId === id,
      );
      const assignedTemplate = assigned
        ? documentRef.current.templates.find((template) => template.id === assigned.templateKey)
        : undefined;
      const fallback =
        documentRef.current.templates.find((template) => template.type === type) ??
        documentRef.current.templates[0];
      const chosen = assignedTemplate ?? fallback;
      setPreviewResource((current) =>
        type === "product"
          ? { ...current, productId: id }
          : type === "collection"
            ? { ...current, collectionId: id }
            : type === "page"
              ? { ...current, pageId: id }
              : { ...current, articleId: id },
      );
      if (chosen) {
        setTemplateId(chosen.id);
        setSelection(null);
        if (panel === "settings") setPanel("structure");
      }
      setMobilePageOpen(false);
      setMobilePanelOpen(false);
    },
    [assignmentList, panel],
  );

  const openAssign = useCallback((id: string) => {
    setModal({ kind: "assign-template", templateId: id });
  }, []);

  const assignTemplate = useCallback(
    async (templateKey: string, resourceType: ThemeAssignment["resourceType"], resourceId: string) => {
      try {
        const response = await fetch(`/api/themes/${themeId}/assign`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ templateKey, resourceType, resourceId }),
        });
        if (!response.ok) throw new Error("assign_failed");
        setAssignmentList((list) => [
          ...list.filter(
            (entry) => !(entry.resourceType === resourceType && entry.resourceId === resourceId),
          ),
          { resourceType, resourceId, templateKey },
        ]);
        notify("Modèle affecté.");
      } catch {
        notify("Impossible d’affecter ce modèle.");
      }
    },
    [themeId, notify],
  );

  const unassignTemplate = useCallback(
    async (resourceType: ThemeAssignment["resourceType"], resourceId: string) => {
      try {
        const response = await fetch(`/api/themes/${themeId}/assign`, {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ resourceType, resourceId }),
        });
        if (!response.ok) throw new Error("unassign_failed");
        setAssignmentList((list) =>
          list.filter(
            (entry) => !(entry.resourceType === resourceType && entry.resourceId === resourceId),
          ),
        );
      } catch {
        notify("Impossible de retirer l’affectation.");
      }
    },
    [themeId, notify],
  );

  const duplicateTemplateById = useCallback(
    (id: string) => {
      const result = duplicateTemplate(documentRef.current, id);
      if (!result.template) {
        notify("Limite de 24 modèles atteinte.");
        return;
      }
      updateDoc(result.document, { key: makeId(`dup-template-${id}`) });
      setModal(null);
      notify("Modèle dupliqué.");
    },
    [updateDoc, notify],
  );

  const deleteTemplate = useCallback(
    (id: string) => {
      const template = documentRef.current.templates.find((entry) => entry.id === id);
      if (!template) return;
      const next = removeTemplateMutation(documentRef.current, id);
      if (next === documentRef.current) {
        notify("Au moins un modèle doit rester pour ce type de page.");
        return;
      }
      updateDoc(next, { key: makeId(`delete-template-${id}`) });
      if (templateId === id) {
        const replacement =
          next.templates.find((entry) => entry.type === template.type) ??
          indexTemplate(next) ??
          next.templates[0];
        if (replacement) setTemplateId(replacement.id);
        setSelection(null);
      }
      setModal(null);
      notify("Modèle supprimé.");
    },
    [templateId, updateDoc, notify],
  );

  /* ------------------------------------------------------------------ *
   *  Applications
   * ------------------------------------------------------------------ */

  const toggleEmbed = useCallback(
    async (appId: string, name: string, enabled: boolean) => {
      setAppList((list) =>
        list.map((entry) => (entry.appId === appId ? { ...entry, enabled } : entry)),
      );
      try {
        const response = await fetch(`/api/themes/${themeId}/apps`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ appId, name, enabled }),
        });
        if (!response.ok) throw new Error("app_failed");
      } catch {
        setAppList((list) =>
          list.map((entry) => (entry.appId === appId ? { ...entry, enabled: !enabled } : entry)),
        );
        notify("Impossible de modifier l’application.");
      }
    },
    [themeId, notify],
  );

  const addEmbed = useCallback(
    async (appId: string, name: string): Promise<boolean> => {
      try {
        const response = await fetch(`/api/themes/${themeId}/apps`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ appId, name, enabled: true }),
        });
        if (!response.ok) throw new Error("app_failed");
        setAppList((list) => [
          ...list.filter((entry) => entry.appId !== appId),
          { id: makeId("app"), appId, name, enabled: true, settings: {} },
        ]);
        notify("Application ajoutée.");
        return true;
      } catch {
        notify("Impossible d’ajouter l’application.");
        return false;
      }
    },
    [themeId, notify],
  );

  const insertAppBlockSection = useCallback(
    (
      block: ThemeAppBlock,
      target?: {
        area: "header" | "footer" | "template";
        templateId?: string;
        afterId?: string | null;
        market?: string | null;
      },
    ) => {
      const area = target?.area ?? "template";
      const tid = target?.templateId ?? currentTemplate.id;
      const section = newSection("app-block", {
        name: block.name || "Bloc d’application",
        settings: {
          heading: block.name,
          appId: block.appId,
          blockType: block.blockType,
          ...(target?.market && target.market !== "all" ? { market: target.market } : {}),
        },
      });
      const { document: next, inserted } = insertSection(
        documentRef.current,
        { area, templateId: area === "template" ? tid : undefined, afterId: target?.afterId ?? null },
        section,
      );
      if (!inserted) {
        notify("Limite de sections atteinte.");
        return;
      }
      updateDoc(next, { key: makeId("add-app-block") });
      setModal(null);
      selectSection({
        area,
        templateId: area === "template" ? tid : undefined,
        sectionId: section.id,
      });
      notify("Bloc d’application ajouté.");
    },
    [currentTemplate.id, notify, selectSection, updateDoc],
  );

  /* ------------------------------------------------------------------ *
   *  IA
   * ------------------------------------------------------------------ */

  const aiBlockSection = useMemo(() => {
    if (selectedSection && getSectionSchema(selectedSection.type)?.blocks) return selectedSection;
    return (
      currentTemplate.sections.find((section) => Boolean(getSectionSchema(section.type)?.blocks)) ??
      null
    );
  }, [selectedSection, currentTemplate.sections]);

  const aiTextTarget = useMemo(() => {
    if (!selectedSection) return null;
    const schema = selectedBlock
      ? getBlockSchema(selectedBlock.type)
      : getSectionSchema(selectedSection.type);
    const settings = selectedBlock ? selectedBlock.settings : selectedSection.settings;
    const fields = (schema?.fields ?? []).filter(
      (field) =>
        ["text", "textarea", "richtext", "inline_richtext"].includes(field.type) &&
        isFieldVisible(field, settings),
    );
    const field =
      fields.find((entry) => entry.key === "heading") ??
      fields.find((entry) => ["text", "title", "subheading", "subtitle"].includes(entry.key)) ??
      fields[0];
    if (!field) return null;
    const raw = settings[field.key];
    const current =
      typeof raw === "string"
        ? raw
        : typeof raw === "number"
          ? String(raw)
          : isSourceValue(raw) || isMetafieldValue(raw)
            ? dynamicValueFallback(raw)
            : "";
    return { key: field.key, label: field.label, current };
  }, [selectedSection, selectedBlock]);

  const applyAiText = useCallback(
    (text: string) => {
      if (!selectedSection || !selectedLocation || !aiTextTarget) return;
      if (selectedBlock) {
        commitDoc(
          (doc) =>
            updateBlockSettings(doc, selectedLocation, selectedBlock.id, {
              [aiTextTarget.key]: text,
            }),
          { key: makeId("ai-text") },
        );
      } else {
        commitDoc((doc) => updateSectionSettings(doc, selectedLocation, { [aiTextTarget.key]: text }), {
          key: makeId("ai-text"),
        });
      }
      notify("Texte appliqué.");
    },
    [selectedSection, selectedLocation, selectedBlock, aiTextTarget, commitDoc, notify],
  );

  const applyAiSectionModify = useCallback(
    (settings: Record<string, string | number | boolean>) => {
      if (!selectedSection || !selectedLocation) return;
      commitDoc(
        (doc) =>
          updateSectionSettings(doc, selectedLocation, settings as Record<string, SettingValue>),
        { key: makeId("ai-modify") },
      );
      notify("Modifications appliquées.");
    },
    [selectedSection, selectedLocation, commitDoc, notify],
  );

  const applyAiBlocks = useCallback(
    (generated: AIGeneratedBlock[]) => {
      if (!aiBlockSection) return;
      const loc = locateSection(documentRef.current, aiBlockSection.id);
      if (!loc) return;
      let next = documentRef.current;
      let added = 0;
      let lastId: string | null = null;
      for (const entry of generated) {
        const block: ThemeBlockInstance = newBlock(entry.type, {
          settings: entry.settings as Record<string, SettingValue>,
        });
        const result = insertBlock(next, loc, block);
        if (result.inserted) {
          next = result.document;
          added += 1;
          lastId = block.id;
        }
      }
      if (added === 0) {
        notify("Limite de blocs atteinte pour cette section.");
        return;
      }
      updateDoc(next, { key: makeId("ai-blocks") });
      setExpanded((prev) => ({ ...prev, [aiBlockSection.id]: true }));
      if (lastId) selectBlock(loc, lastId);
      else selectSection(loc);
      notify(`${added} bloc(s) ajouté(s).`);
    },
    [aiBlockSection, notify, selectBlock, selectSection, updateDoc],
  );

  const applyAiSection = useCallback(
    (generated: AIGeneratedSection) => {
      const section = newSection(generated.type, {
        settings: generated.settings as Record<string, SettingValue>,
        blocks: generated.blocks.map((entry) =>
          newBlock(entry.type, { settings: entry.settings as Record<string, SettingValue> }),
        ),
      });
      const { document: next, inserted } = insertSection(
        documentRef.current,
        { area: "template", templateId: currentTemplate.id },
        section,
      );
      if (!inserted) {
        notify("Limite de 25 sections atteinte pour ce modèle.");
        return;
      }
      updateDoc(next, { key: makeId("ai-section") });
      setTemplateId(currentTemplate.id);
      selectSection({ area: "template", templateId: currentTemplate.id, sectionId: section.id });
      notify("Section ajoutée.");
    },
    [currentTemplate.id, notify, selectSection, updateDoc],
  );

  /* ------------------------------------------------------------------ *
   *  Thème : menu et actions
   * ------------------------------------------------------------------ */

  const handleThemeAction = useCallback(
    (action: ThemeMenuAction) => {
      switch (action) {
        case "rename":
          setModal({ kind: "rename-theme", current: themeName });
          break;
        case "code":
          setPanel("code");
          break;
        case "translations":
          setPanel("theme");
          setThemeFocus("translations");
          break;
        case "preview":
          void createPreviewLink(false);
          break;
        case "share-preview":
          void createPreviewLink(true);
          break;
        case "versions":
          setModal({ kind: "versions" });
          break;
        case "shortcuts":
          setModal({ kind: "shortcuts" });
          break;
        case "guide":
          setModal({ kind: "help" });
          break;
        case "download":
          downloadTheme();
          break;
        case "duplicate":
          void duplicateTheme();
          break;
        case "reset":
          resetTheme();
          break;
      }
    },
    [themeName, createPreviewLink, downloadTheme, duplicateTheme, resetTheme],
  );

  /* ------------------------------------------------------------------ *
   *  Raccourcis clavier
   * ------------------------------------------------------------------ */

  const handlersRef = useRef({
    undo,
    redo,
    save,
    selectSection,
  });
  useEffect(() => {
    handlersRef.current = { undo, redo, save, selectSection };
  }, [undo, redo, save, selectSection]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const meta = event.metaKey || event.ctrlKey;
      const target = event.target as HTMLElement | null;
      const typing = Boolean(
        target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable),
      );

      if (meta && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void handlersRef.current.save(true, true);
        return;
      }
      if (meta && event.key.toLowerCase() === "z" && !event.shiftKey) {
        if (typing) return;
        event.preventDefault();
        handlersRef.current.undo();
        return;
      }
      if (meta && (event.key.toLowerCase() === "y" || (event.key.toLowerCase() === "z" && event.shiftKey))) {
        if (typing) return;
        event.preventDefault();
        handlersRef.current.redo();
        return;
      }
      if (meta && event.key === "/") {
        event.preventDefault();
        setModal((current) => (current?.kind === "shortcuts" ? null : { kind: "shortcuts" }));
        return;
      }
      if (meta && event.shiftKey && event.key.toLowerCase() === "i") {
        event.preventDefault();
        setInspect((value) => !value);
        return;
      }
      if (meta && event.key === ".") {
        event.preventDefault();
        setPanel((current) => (current === "ai" ? "structure" : "ai"));
        return;
      }
      const digit =
        event.code === "Digit1"
          ? "1"
          : event.code === "Digit2"
            ? "2"
            : event.code === "Digit3"
              ? "3"
              : event.key;
      if (meta && (event.shiftKey || event.ctrlKey) && ["1", "2", "3"].includes(digit)) {
        event.preventDefault();
        setPanel(digit === "1" ? "structure" : digit === "2" ? "theme" : "apps");
        return;
      }
      if (event.key === "Escape") {
        if (mobilePanelOpen) setMobilePanelOpen(false);
        if (mobilePageOpen) setMobilePageOpen(false);
        if (mobileMenuOpen) setMobileMenuOpen(false);
        return;
      }
      if (event.shiftKey && ["ArrowUp", "ArrowDown"].includes(event.key) && !typing) {
        const dir = event.key === "ArrowDown" ? 1 : -1;
        const current = documentRef.current;
        if (activeSelection && activeSelection.kind === "section") {
          const loc = selectionLocation(activeSelection);
          if (!loc) return;
          event.preventDefault();
          const next = moveSectionBy(current, loc, dir);
          if (next !== current) {
            documentRef.current = next;
            setHistory((stack) => pushHistory(stack, next, { key: makeId("shift-section") }));
            setDirty(true);
          }
        } else if (activeSelection && activeSelection.kind === "block") {
          const loc = selectionLocation(activeSelection);
          if (!loc) return;
          event.preventDefault();
          const next = moveBlockBy(current, loc, activeSelection.blockId, dir);
          if (next !== current) {
            documentRef.current = next;
            setHistory((stack) => pushHistory(stack, next, { key: makeId("shift-block") }));
            setDirty(true);
          }
        }
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [activeSelection, mobilePanelOpen, mobilePageOpen, mobileMenuOpen]);

  /* ------------------------------------------------------------------ *
   *  Contexte d'aperçu
   * ------------------------------------------------------------------ */

  const previewContext = useMemo(
    () =>
      buildStudioPreviewContext({
        base: renderContext,
        templateType: currentTemplate.type,
        market,
        resource: previewResource,
        productPreviews,
        collections,
        pages,
        posts,
        metafields: metafieldList,
        appEmbeds: appList
          .filter((embed) => embed.enabled)
          .map((embed) => ({ appId: embed.appId, name: embed.name, settings: embed.settings })),
      }),
    [
      renderContext,
      currentTemplate.type,
      market,
      previewResource,
      productPreviews,
      collections,
      pages,
      posts,
      metafieldList,
      appList,
    ],
  );

  /* ------------------------------------------------------------------ *
   *  Panneaux
   * ------------------------------------------------------------------ */

  const renderPanel = () => {
    switch (panel) {
      case "structure":
        return (
          <StructurePanel
            document={document}
            template={currentTemplate}
            selection={activeSelection}
            expanded={expanded}
            clipboard={clipboard}
            market={market}
            actions={actions}
          />
        );
      case "settings":
        if (selectedSection && selectedLocation) {
          return (
            <ElementSettingsPanel
              key={`${selectedSection.id}:${selectedBlock?.id ?? "section"}`}
              kind={selectedBlock ? "block" : "section"}
              section={selectedSection}
              block={selectedBlock ?? undefined}
              templateName={currentTemplate.name}
              context={fieldContext}
              onBack={() => setPanel("structure")}
              onSelectSection={() => selectSection(selectedLocation)}
              onSelectBlock={(blockId) => selectBlock(selectedLocation, blockId)}
              onChangeSectionSetting={changeSectionSetting}
              onChangeBlockSetting={changeBlockSetting}
              onRename={(name) => {
                if (selectedBlock) {
                  commitDoc(
                    (doc) => renameBlockMutation(doc, selectedLocation, selectedBlock.id, name),
                    { key: makeId(`rename-block-${selectedBlock.id}`) },
                  );
                } else {
                  commitDoc(
                    (doc) => renameSectionMutation(doc, selectedLocation, name),
                    { key: makeId(`rename-section-${selectedSection.id}`) },
                  );
                }
              }}
              onDuplicate={() => {
                if (selectedBlock) {
                  actions.duplicateBlock(selectedLocation, selectedBlock.id);
                } else {
                  actions.duplicateSection(selectedLocation);
                }
              }}
              onToggleHidden={() => {
                if (selectedBlock) {
                  actions.toggleBlock(selectedLocation, selectedBlock.id);
                } else {
                  actions.toggleSection(selectedLocation);
                }
              }}
              onDelete={() => {
                if (selectedBlock) {
                  actions.removeBlock(selectedLocation, selectedBlock.id);
                  selectSection(selectedLocation);
                } else {
                  actions.removeSection(selectedLocation);
                }
              }}
              onResetSection={() => actions.resetSection(selectedLocation)}
              onAddBlock={() =>
                actions.addBlock(
                  selectedLocation,
                  selectedSection.blocks[selectedSection.blocks.length - 1]?.id ?? null,
                )
              }
              canAddBlock={(() => {
                const schema = getSectionSchema(selectedSection.type);
                if (!schema?.blocks) return false;
                return (
                  selectedSection.blocks.length < schema.blocks.limit &&
                  sectionBlockBudget(selectedSection) > 0
                );
              })()}
              onAddChildBlock={() =>
                actions.addBlock(selectedLocation, null, selectedBlock?.id ?? null)
              }
              canAddChildBlock={Boolean(
                selectedBlock &&
                  getBlockSchema(selectedBlock.type)?.children &&
                  (selectedBlock.children?.length ?? 0) <
                    maxChildrenForBlock(selectedBlock) &&
                  sectionBlockBudget(selectedSection) > 0,
              )}
            />
          );
        }
        return (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500/10 text-brand-400">
              <Icon path={icons.sliders} className="h-4 w-4" />
            </span>
            <p className="text-[0.8rem] font-semibold text-fg">Aucune section sélectionnée</p>
            <p className="text-[0.72rem] leading-relaxed text-subtle">
              Sélectionne une section ou un bloc dans la structure ou directement dans l’aperçu pour
              modifier ses réglages.
            </p>
            <button
              type="button"
              className="h-9 rounded-lg border border-border px-3 text-[0.72rem] font-medium text-fg hover:border-brand-500"
              onClick={() => setPanel("structure")}
            >
              Ouvrir la structure
            </button>
          </div>
        );
      case "theme":
        return (
          <ThemeSettingsPanel
            settings={document.settings}
            context={fieldContext}
            focusCategory={themeFocus}
            onChange={changeThemeSettings}
            onAddPalette={() => {
              const result = addPalette(documentRef.current);
              updateDoc(result.document, { key: makeId("add-palette") });
              notify("Schéma de couleurs ajouté.");
            }}
            onUpdatePalette={(paletteId: string, patch: Partial<ThemePalette>) => {
              commitDoc((doc) => updatePalette(doc, paletteId, patch), {
                key: `palette:${paletteId}:${Object.keys(patch).join(",")}`,
              });
            }}
            onDuplicatePalette={(paletteId) => {
              const result = duplicatePalette(documentRef.current, paletteId);
              if (!result.palette) {
                notify("Limite de 21 schémas de couleurs atteinte.");
                return;
              }
              updateDoc(result.document, { key: makeId("dup-palette") });
              notify("Schéma de couleurs dupliqué.");
            }}
            onRemovePalette={(paletteId) => {
              const next = removePaletteMutation(documentRef.current, paletteId);
              if (next === documentRef.current) {
                notify("Au moins un schéma de couleurs doit rester.");
                return;
              }
              updateDoc(next, { key: makeId("remove-palette") });
              notify("Schéma de couleurs supprimé.");
            }}
            onApplyPreset={(presetId) => {
              setModal({
                kind: "confirm",
                title: "Appliquer ce style ?",
                body: "Les réglages de couleurs et de typographie du thème seront remplacés par ce style.",
                confirmLabel: "Appliquer",
                onConfirm: () => {
                  commitDoc((doc) => applyStylePreset(doc, presetId), { key: makeId("style") });
                  notify("Style appliqué.");
                },
              });
            }}
          />
        );
      case "apps":
        return (
          <AppsPanel
            appEmbeds={appList}
            appBlocks={appBlockList}
            currentTemplate={currentTemplate}
            onToggleEmbed={(appId, name, enabled) => void toggleEmbed(appId, name, enabled)}
            onAddEmbed={addEmbed}
            onAddAppBlock={(block) => insertAppBlockSection(block)}
          />
        );
      case "code":
        return (
          <CodePanel
            themeId={themeId}
            document={document}
            onApplyDocument={(next) => {
              updateDoc(next, { key: makeId("json-code") });
              notify("Document JSON appliqué.");
            }}
            onApplyCustomCss={(css) => {
              changeThemeSettings({ customCss: css }, "customCss");
              notify("CSS personnalisé appliqué.");
            }}
            onDownload={downloadTheme}
            onSelectLocation={(loc) => selectSection(loc)}
          />
        );
      case "ai":
        return (
          <AiPanel
            themeId={themeId}
            template={currentTemplate}
            targetSection={aiBlockSection}
            modifySection={selectedSection ?? currentTemplate.sections[0] ?? null}
            textTarget={aiTextTarget}
            onApplyText={applyAiText}
            onApplyBlocks={applyAiBlocks}
            onApplySection={applyAiSection}
            onApplySectionModify={applyAiSectionModify}
          />
        );
    }
  };

  const panelTitle =
    panel === "structure"
      ? "Structure"
      : panel === "settings"
        ? "Réglages"
        : panel === "theme"
          ? "Paramètres du thème"
          : panel === "apps"
            ? "Applications intégrées"
            : panel === "code"
              ? "Code"
              : "PASHOVE AI";

  const sidebarWidth =
    panel === "structure" ? "w-[290px]" : panel === "settings" ? "w-[340px]" : "w-[350px]";

  /* ------------------------------------------------------------------ *
   *  Rendu
   * ------------------------------------------------------------------ */

  const selectedForPreview =
    activeSelection && activeSelection.kind !== "template" ? activeSelection : null;
  const assignModalTemplate =
    modal?.kind === "assign-template"
      ? document.templates.find((entry) => entry.id === modal.templateId) ?? null
      : null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-bg text-fg">
      <TopBar
        themeName={themeName}
        themeStatus={status.status}
        themeActive={status.active}
        dirty={dirty}
        saveState={saveState}
        canUndo={canUndo(history)}
        canRedo={canRedo(history)}
        device={device}
        inspect={inspect}
        isMobile={isMobile}
        templates={document.templates}
        currentTemplate={currentTemplate}
        assignments={assignmentList}
        products={products}
        collections={collections}
        pages={pages}
        posts={posts}
        resource={previewResource}
        market={market}
        onDevice={setDevice}
        onToggleInspect={() => setInspect((value) => !value)}
        onMarket={setMarket}
        onBack={() => {
          if (dirtyRef.current) void save(true, false);
          router.push(`/${locale}/app/themes`);
        }}
        onSelectTemplate={selectTemplate}
        onPreviewResource={previewResourceWith}
        onCreateTemplate={(type) => setModal({ kind: "new-template", type })}
        onOpenAssign={openAssign}
        onRenameTemplate={(id) => {
          const template = document.templates.find((entry) => entry.id === id);
          if (template) setModal({ kind: "rename-template", templateId: id, current: template.name });
        }}
        onDuplicateTemplate={duplicateTemplateById}
        onDeleteTemplate={deleteTemplate}
        onEditResource={(type, id) => setResourceEdit({ type, id })}
        onUndo={undo}
        onRedo={redo}
        onSave={() => void save(true, true)}
        onPublish={requestPublish}
        onThemeAction={handleThemeAction}
        onOpenAI={() => setPanel((current) => (current === "ai" ? "structure" : "ai"))}
        onToggleMobileMenu={() => setMobileMenuOpen(true)}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Rail latéral */}
        <nav
          aria-label="Navigation de l’éditeur"
          className="hidden w-12 shrink-0 flex-col items-center gap-1 border-r border-border bg-surface py-2 lg:flex"
        >
          {RAIL_ITEMS.map((item) => {
            const active =
              panel === item.id ||
              (item.id === "structure" && panel === "settings");
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                aria-label={item.label}
                aria-pressed={active}
                className={cn(
                  "grid h-9 w-9 place-items-center rounded-lg transition-colors",
                  active
                    ? "bg-brand-500/15 text-brand-300"
                    : "text-subtle hover:bg-hairline hover:text-fg",
                )}
                onClick={() => {
                  setPanel(item.id);
                  if (item.id === "theme") setThemeFocus(null);
                }}
              >
                <Icon path={icons[item.icon]} className="h-4 w-4" />
              </button>
            );
          })}
          <button
            type="button"
            title={sidebarOpen ? "Réduire le panneau" : "Agrandir le panneau"}
            aria-label={sidebarOpen ? "Réduire le panneau" : "Agrandir le panneau"}
            className="mt-auto grid h-9 w-9 place-items-center rounded-lg text-subtle hover:bg-hairline hover:text-fg"
            onClick={() => setSidebarOpen((value) => !value)}
          >
            <Icon
              path={sidebarOpen ? icons.chevronLeft : icons.chevronRight}
              className="h-4 w-4"
            />
          </button>
        </nav>

        {/* Panneau latéral (bureau) */}
        {sidebarOpen ? (
          <aside
            className={cn(
              "hidden min-h-0 shrink-0 border-r border-border bg-surface lg:flex lg:flex-col",
              sidebarWidth,
            )}
          >
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{renderPanel()}</div>
          </aside>
        ) : null}

        {/* Aperçu */}
        <PreviewPane
          document={document}
          context={previewContext}
          templateId={currentTemplate.id}
          device={device}
          inspect={inspect}
          selectedSectionId={selectedForPreview?.sectionId ?? null}
          selectedBlockId={selectedForPreview?.kind === "block" ? selectedForPreview.blockId : null}
          market={market}
          onSelectSection={handlePreviewSelectSection}
          onSelectBlock={handlePreviewSelectBlock}
          onAddSection={(afterSectionId) =>
            setModal({
              kind: "add-section",
              area: "template",
              templateId: currentTemplate.id,
              afterId: afterSectionId,
              market: market !== "all" ? market : null,
            })
          }
        />
      </div>

      {/* Barre flottante mobile */}
      {isMobile && !mobilePanelOpen && !mobilePageOpen && !mobileMenuOpen ? (
        <nav className="fixed inset-x-3 bottom-3 z-40 flex items-center gap-1 rounded-2xl border border-border bg-surface/95 p-1.5 shadow-2xl backdrop-blur">
          <button
            type="button"
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl text-[0.76rem] font-semibold text-fg hover:bg-hairline"
            onClick={() => {
              setInspect(true);
              if (!selectedSection) setPanel("structure");
              setMobilePanelOpen(true);
            }}
          >
            <Icon path={icons.sliders} className="h-4 w-4" />
            Modifier
          </button>
          <button
            type="button"
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl text-[0.76rem] font-semibold text-fg hover:bg-hairline"
            onClick={() => setMobilePageOpen(true)}
          >
            <Icon path={icons.home} className="h-4 w-4" />
            <span className="truncate">{currentTemplate.name}</span>
          </button>
          <button
            type="button"
            className="h-11 flex-1 rounded-xl text-[0.76rem] font-semibold text-brand-400 hover:bg-hairline"
            onClick={() => {
              setMobilePanelOpen(false);
              setInspect(false);
            }}
          >
            Terminé
          </button>
        </nav>
      ) : null}

      {/* Tiroir mobile : panneaux */}
      {isMobile && mobilePanelOpen ? (
        <div className="fixed inset-0 z-[95] flex flex-col justify-end bg-black/45">
          <button
            type="button"
            aria-label="Fermer le panneau"
            className="absolute inset-0 cursor-default"
            onClick={() => setMobilePanelOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={panelTitle}
            className="relative flex max-h-[84vh] min-h-[45vh] flex-col overflow-hidden rounded-t-2xl border border-border bg-surface shadow-2xl"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-border px-3 py-2">
              <div className="flex items-center gap-1">
                {RAIL_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={item.label}
                    className={cn(
                      "grid h-8 w-8 place-items-center rounded-lg",
                      panel === item.id ||
                        (item.id === "structure" && panel === "settings")
                        ? "bg-brand-500/15 text-brand-300"
                        : "text-subtle",
                    )}
                    onClick={() => setPanel(item.id)}
                  >
                    <Icon path={icons[item.icon]} className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>
              <span className="truncate text-[0.76rem] font-semibold text-fg">{panelTitle}</span>
              <button
                type="button"
                aria-label="Fermer"
                className="grid h-8 w-8 place-items-center rounded-lg text-subtle"
                onClick={() => setMobilePanelOpen(false)}
              >
                <Icon path={icons.close} className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">{renderPanel()}</div>
          </div>
        </div>
      ) : null}

      {/* Tiroir mobile : sélecteur de pages */}
      {isMobile && mobilePageOpen ? (
        <div className="fixed inset-0 z-[95] flex flex-col justify-end bg-black/45">
          <button
            type="button"
            aria-label="Fermer le sélecteur de page"
            className="absolute inset-0 cursor-default"
            onClick={() => setMobilePageOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Page d’accueil"
            className="relative flex max-h-[84vh] flex-col overflow-hidden rounded-t-2xl border border-border bg-surface shadow-2xl"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-border px-3 py-2.5">
              <span className="text-[0.8rem] font-semibold text-fg">Pages et modèles</span>
              <button
                type="button"
                aria-label="Fermer"
                className="grid h-8 w-8 place-items-center rounded-lg text-subtle"
                onClick={() => setMobilePageOpen(false)}
              >
                <Icon path={icons.close} className="h-4 w-4" />
              </button>
            </div>
            <PageSelector
              templates={document.templates}
              currentTemplateId={currentTemplate.id}
              assignments={assignmentList}
              products={products}
              collections={collections}
              pages={pages}
              posts={posts}
              resource={previewResource}
              onSelectTemplate={selectTemplate}
              onPreviewResource={previewResourceWith}
              onCreateTemplate={(type) => {
                setMobilePageOpen(false);
                setModal({ kind: "new-template", type });
              }}
              onOpenAssign={(id) => {
                setMobilePageOpen(false);
                openAssign(id);
              }}
              onRenameTemplate={(id) => {
                const template = document.templates.find((entry) => entry.id === id);
                if (template) {
                  setMobilePageOpen(false);
                  setModal({ kind: "rename-template", templateId: id, current: template.name });
                }
              }}
              onDuplicateTemplate={duplicateTemplateById}
              onDeleteTemplate={deleteTemplate}
              onEditResource={(type, id) => {
                setMobilePageOpen(false);
                setResourceEdit({ type, id });
              }}
              onClose={() => setMobilePageOpen(false)}
            />
          </div>
        </div>
      ) : null}

      {/* Tiroir mobile : menu */}
      {isMobile && mobileMenuOpen ? (
        <div className="fixed inset-0 z-[95] flex flex-col justify-end bg-black/45">
          <button
            type="button"
            aria-label="Fermer le menu"
            className="absolute inset-0 cursor-default"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="relative flex max-h-[84vh] flex-col overflow-hidden rounded-t-2xl border border-border bg-surface shadow-2xl"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-border px-3 py-2.5">
              <span className="text-[0.8rem] font-semibold text-fg">Menu</span>
              <button
                type="button"
                aria-label="Fermer"
                className="grid h-8 w-8 place-items-center rounded-lg text-subtle"
                onClick={() => setMobileMenuOpen(false)}
              >
                <Icon path={icons.close} className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              <div className="grid grid-cols-2 gap-1.5">
                {MOBILE_MENU_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="h-10 rounded-xl border border-border text-[0.74rem] font-medium text-fg hover:border-brand-500"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      if (item.id === "inspect") setInspect((value) => !value);
                      else if (item.id === "undo") undo();
                      else if (item.id === "redo") redo();
                      else if (item.id === "preview") void createPreviewLink(false);
                      else if (item.id === "share") void createPreviewLink(true);
                      else if (item.id === "versions") setModal({ kind: "versions" });
                      else if (item.id === "shortcuts") setModal({ kind: "shortcuts" });
                      else if (item.id === "help") setModal({ kind: "help" });
                      else if (item.id === "rename")
                        setModal({ kind: "rename-theme", current: themeName });
                      else if (item.id === "download") downloadTheme();
                      else if (item.id === "duplicate") void duplicateTheme();
                      else if (item.id === "reset") resetTheme();
                      else {
                        setPanel(item.id);
                        setMobilePanelOpen(true);
                      }
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  className="h-10 rounded-xl border border-border text-[0.74rem] font-semibold text-fg"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void save(true, true);
                  }}
                >
                  Enregistrer
                </button>
                <button
                  type="button"
                  className="h-10 rounded-xl bg-brand-500 text-[0.74rem] font-semibold text-white"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    requestPublish();
                  }}
                >
                  Publier
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Modales */}
      {modal?.kind === "add-section" ? (
        <AddSectionModal
          area={modal.area}
          market={modal.market ?? null}
          marketLabel={
            modal.market && modal.market !== "all"
              ? marketLabelFor(modal.market)
              : undefined
          }
          template={
            modal.area === "template"
              ? document.templates.find((template) => template.id === (modal.templateId ?? currentTemplate.id)) ??
                currentTemplate
              : undefined
          }
          appBlocks={appBlockList}
          onPick={(type) => {
            const section = newSection(type);
            if (modal.market && modal.market !== "all") {
              section.settings = { ...section.settings, market: modal.market };
            }
            const targetTemplateId =
              modal.area === "template" ? modal.templateId ?? currentTemplate.id : undefined;
            const { document: next, inserted } = insertSection(
              documentRef.current,
              { area: modal.area, templateId: targetTemplateId, afterId: modal.afterId ?? null },
              section,
            );
            if (!inserted) {
              notify("Limite de sections atteinte.");
              setModal(null);
              return;
            }
            updateDoc(next, { key: makeId("add-section") });
            setModal(null);
            selectSection({ area: modal.area, templateId: targetTemplateId, sectionId: section.id });
            notify("Section ajoutée.");
          }}
          onPickAppBlock={(block) =>
            insertAppBlockSection(block, {
              area: modal.area,
              templateId:
                modal.area === "template" ? modal.templateId ?? currentTemplate.id : undefined,
              afterId: modal.afterId ?? null,
              market: modal.market ?? null,
            })
          }
          onClose={() => setModal(null)}
        />
      ) : null}

      {modal?.kind === "add-block" ? (
        <AddBlockModal
          sectionType={
            findSection(document, {
              area: modal.area,
              templateId: modal.templateId,
              sectionId: modal.sectionId,
            })?.type ?? ""
          }
          sectionName={
            findSection(document, {
              area: modal.area,
              templateId: modal.templateId,
              sectionId: modal.sectionId,
            })?.name ?? "Section"
          }
          onPick={(type) => {
            const loc: SectionLocation = {
              area: modal.area,
              templateId: modal.templateId,
              sectionId: modal.sectionId,
            };
            const block = newBlock(type);
            const { document: next, inserted } = insertBlock(documentRef.current, loc, block, {
              afterBlockId: modal.afterBlockId ?? null,
              parentBlockId: modal.parentBlockId ?? null,
            });
            if (!inserted) {
              notify("Limite de blocs atteinte pour cet emplacement.");
              setModal(null);
              return;
            }
            updateDoc(next, { key: makeId("add-block") });
            if (modal.parentBlockId) {
              setExpanded((prev) => ({ ...prev, [modal.parentBlockId!]: true }));
            }
            setModal(null);
            selectBlock(loc, block.id);
            notify("Bloc ajouté.");
          }}
          onClose={() => setModal(null)}
        />
      ) : null}

      {modal?.kind === "new-template" ? (
        <NewTemplateModal
          initialType={modal.type}
          templates={document.templates}
          onClose={() => setModal(null)}
          onCreate={({ type, name, baseId }) => {
            const { document: next, template } = addTemplate(documentRef.current, {
              type,
              name,
              baseId,
            });
            if (!template) {
              notify("Limite de 24 modèles atteinte.");
              setModal(null);
              return;
            }
            updateDoc(next, { key: makeId("new-template") });
            setModal(null);
            setTemplateId(template.id);
            setSelection(null);
            setPanel("structure");
            notify(`Modèle « ${template.name} » créé.`);
          }}
        />
      ) : null}

      {modal?.kind === "assign-template" && assignModalTemplate ? (
        <AssignTemplateModal
          template={assignModalTemplate}
          assignments={assignmentList}
          products={products.map((entry) => ({ id: entry.id, name: entry.name }))}
          collections={collections.map((entry) => ({ id: entry.id, name: entry.name }))}
          pages={pages}
          posts={posts}
          onClose={() => setModal(null)}
          onAssign={(resourceType, resourceId) => {
            void assignTemplate(assignModalTemplate.id, resourceType, resourceId);
          }}
          onUnassign={(resourceType, resourceId) => {
            void unassignTemplate(resourceType, resourceId);
          }}
        />
      ) : null}

      {modal?.kind === "rename-section" ? (
        <RenameModal
          title="Renommer la section"
          label="Nom affiché dans la structure"
          current={modal.current}
          onClose={() => setModal(null)}
          onSave={(value) => {
            commitDoc((doc) => renameSectionMutation(doc, modal.location, value), {
              key: makeId("rename-section"),
            });
            setModal(null);
          }}
        />
      ) : null}

      {modal?.kind === "rename-block" ? (
        <RenameModal
          title="Renommer le bloc"
          label="Nom affiché dans la structure"
          current={modal.current}
          onClose={() => setModal(null)}
          onSave={(value) => {
            commitDoc(
              (doc) => renameBlockMutation(doc, modal.location, modal.blockId, value),
              { key: makeId("rename-block") },
            );
            setModal(null);
          }}
        />
      ) : null}

      {modal?.kind === "rename-template" ? (
        <RenameModal
          title="Renommer le modèle"
          label="Nom du modèle"
          current={modal.current}
          onClose={() => setModal(null)}
          onSave={(value) => {
            commitDoc((doc) => renameTemplateMutation(doc, modal.templateId, value), {
              key: makeId("rename-template"),
            });
            setModal(null);
          }}
        />
      ) : null}

      {modal?.kind === "rename-theme" ? (
        <RenameModal
          title="Renommer le thème"
          label="Nom du thème"
          current={modal.current}
          onClose={() => setModal(null)}
          onSave={(value) => {
            setThemeName(value);
            setModal(null);
            void fetch(`/api/themes/${themeId}`, {
              method: "PUT",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ name: value }),
            })
              .then((response) => {
                if (!response.ok) throw new Error("rename_failed");
                notify("Thème renommé.");
              })
              .catch(() => notify("Impossible de renommer le thème."));
          }}
        />
      ) : null}

      {modal?.kind === "versions" ? (
        <VersionsModal
          themeId={themeId}
          onClose={() => setModal(null)}
          onRestored={(restored) => {
            documentRef.current = restored;
            setHistory((stack) => pushHistory(stack, restored, { key: makeId("restore-version") }));
            const restoredIndex = indexTemplate(restored);
            if (restoredIndex) setTemplateId(restoredIndex.id);
            setDirty(true);
            setModal(null);
            setSelection(null);
            setPanel("structure");
            notify("Version restaurée dans le brouillon.");
          }}
        />
      ) : null}

      {modal?.kind === "shortcuts" ? <ShortcutsModal onClose={() => setModal(null)} /> : null}

      {modal?.kind === "help" ? (
        <Modal
          title="Guide de l’éditeur"
          subtitle="PASHOVE Studio — constructeur de boutique"
          onClose={() => setModal(null)}
          width="max-w-lg"
        >
          <GuideContent />
        </Modal>
      ) : null}

      {modal?.kind === "preview-link" ? (
        <Modal
          title="Aperçu partageable"
          subtitle="Lien privé, valable 7 jours"
          onClose={() => setModal(null)}
          width="max-w-lg"
        >
          <PreviewLinkContent
            url={modal.url}
            onOpen={() => window.open(modal.url, "_blank", "noopener")}
          />
        </Modal>
      ) : null}

      {modal?.kind === "confirm" ? (
        <ConfirmModal
          title={modal.title}
          body={modal.body}
          confirmLabel={modal.confirmLabel}
          danger={modal.danger}
          onClose={() => setModal(null)}
          onConfirm={modal.onConfirm}
        />
      ) : null}

      {resourceEdit ? (
        <ResourceEditModal
          themeId={themeId}
          type={resourceEdit.type}
          resourceId={resourceEdit.id}
          onClose={() => setResourceEdit(null)}
          onSaved={() => {
            setResourceEdit(null);
            notify("Ressource mise à jour.");
            router.refresh();
          }}
        />
      ) : null}

      {/* Toast */}
      {toast ? (
        <div
          role="status"
          className="pointer-events-none fixed bottom-24 left-1/2 z-[120] -translate-x-1/2 rounded-full bg-ink-950 px-4 py-2.5 text-[0.76rem] font-medium text-white shadow-2xl lg:bottom-6"
        >
          {toast}
        </div>
      ) : null}
    </div>
  );
}

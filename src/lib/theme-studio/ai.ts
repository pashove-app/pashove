import { getBlockSchema, getSectionSchema } from "@/lib/theme-editor/schema";

export type AIScalar = string | number | boolean;

export type AIGeneratedBlock = {
  type: string;
  settings: Record<string, AIScalar>;
};

export type AIGeneratedSection = {
  type: string;
  settings: Record<string, AIScalar>;
  blocks: AIGeneratedBlock[];
};

/** Extrait le premier objet JSON d'une réponse modèle (tolère les fences). */
export function parseAiJson(content: string): Record<string, unknown> | null {
  const trimmed = content.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(trimmed.slice(start, end + 1)) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function sanitizeSettings(
  raw: unknown,
  fieldKeys: Set<string>,
): Record<string, AIScalar> {
  const out: Record<string, AIScalar> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!fieldKeys.has(key)) continue;
    if (typeof value === "string") out[key] = value.slice(0, 600);
    else if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    else if (typeof value === "boolean") out[key] = value;
  }
  return out;
}

function fieldKeysFor(owner: "section" | "block", type: string): Set<string> {
  const schema = owner === "section" ? getSectionSchema(type) : getBlockSchema(type);
  return new Set((schema?.fields ?? []).map((field) => field.key));
}

export function sanitizeBlock(
  raw: unknown,
  allowedTypes: string[],
): AIGeneratedBlock | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  const type = typeof input.type === "string" ? input.type : "";
  if (!allowedTypes.includes(type) || !getBlockSchema(type)) return null;
  return {
    type,
    settings: sanitizeSettings(input.settings, fieldKeysFor("block", type)),
  };
}

export function sanitizeSection(
  raw: unknown,
  allowedTypes: string[],
): AIGeneratedSection | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  const type = typeof input.type === "string" ? input.type : "";
  const schema = getSectionSchema(type);
  if (!allowedTypes.includes(type) || !schema) return null;

  const allowedBlocks = schema.blocks?.allowed ?? [];
  const limit = Math.min(schema.blocks?.limit ?? 0, 8);
  const blocks: AIGeneratedBlock[] = [];
  if (Array.isArray(input.blocks)) {
    for (const entry of input.blocks.slice(0, limit)) {
      const block = sanitizeBlock(entry, allowedBlocks);
      if (block) blocks.push(block);
    }
  }

  return {
    type,
    settings: sanitizeSettings(input.settings, fieldKeysFor("section", type)),
    blocks,
  };
}

export function sanitizeBlocks(raw: unknown, allowedTypes: string[]): AIGeneratedBlock[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { blocks?: unknown }).blocks)
      ? ((raw as { blocks: unknown[] }).blocks)
      : [];
  const out: AIGeneratedBlock[] = [];
  for (const entry of list.slice(0, 8)) {
    const block = sanitizeBlock(entry, allowedTypes);
    if (block) out.push(block);
  }
  return out;
}


/**
 * Valide les réglages renvoyés par l'IA pour une section existante.
 * Seuls les champs connus du schéma sont conservés, avec un type cohérent ;
 * les champs avancés et de visibilité ne sont jamais modifiés par l'IA.
 */
export function sanitizeSectionSettings(
  raw: unknown,
  sectionType: string,
): Record<string, AIScalar> {
  const schema = getSectionSchema(sectionType);
  if (!schema || !raw || typeof raw !== "object" || Array.isArray(raw)) return {};

  const fields = new Map(schema.fields.map((field) => [field.key, field]));
  const out: Record<string, AIScalar> = {};

  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const field = fields.get(key);
    if (!field) continue;
    if (field.tab === "advanced" || field.tab === "visibility") continue;
    if (
      field.type === "css" ||
      field.type === "html" ||
      field.type === "liquid" ||
      field.type === "image" ||
      field.type === "image_picker" ||
      field.type === "video" ||
      field.type === "palette" ||
      field.type === "color_scheme" ||
      field.type === "color_palette" ||
      field.type === "heading" ||
      field.type === "info" ||
      field.type === "paragraph"
    ) {
      continue;
    }

    if (typeof value === "string") {
      const trimmed = value.slice(0, 600);
      if (field.options && field.options.length > 0) {
        if (!field.options.some((option) => option.value === trimmed)) continue;
      } else if (
        field.type === "toggle" ||
        field.type === "checkbox" ||
        field.type === "number" ||
        field.type === "range"
      ) {
        continue;
      }
      out[key] = trimmed;
    } else if (typeof value === "number" && Number.isFinite(value)) {
      if (field.type === "number" || field.type === "range") {
        const min = field.min ?? -1_000_000;
        const max = field.max ?? 1_000_000;
        out[key] = Math.min(max, Math.max(min, value));
      } else if (field.options?.some((option) => Number(option.value) === value)) {
        out[key] = value;
      }
    } else if (typeof value === "boolean") {
      if (field.type === "toggle" || field.type === "checkbox") out[key] = value;
    }
  }

  return out;
}

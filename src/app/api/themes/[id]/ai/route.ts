import { NextResponse } from "next/server";
import { z } from "zod";
import { editorContext, readJson } from "@/lib/theme-editor/api";
import { BLOCK_SCHEMAS, SECTION_SCHEMAS, getSectionSchema } from "@/lib/theme-editor/schema";
import {
  blockTypesForSection,
  sectionsForTemplateType,
} from "@/lib/theme-editor/defaults";
import type { ThemeTemplateType } from "@/lib/theme-editor/types";
import { TEMPLATE_TYPES } from "@/lib/theme-editor/types";
import {
  deepSeekChat,
  DeepSeekError,
  isDeepSeekConfigured,
} from "@/lib/studio/deepseek";
import {
  parseAiJson,
  sanitizeBlocks,
  sanitizeSection,
  sanitizeSectionSettings,
} from "@/lib/theme-studio/ai";

export const dynamic = "force-dynamic";

const requestSchema = z.object({
  action: z.enum(["text", "block", "section", "modify", "suggest"]),
  prompt: z.string().trim().max(1200).default(""),
  currentText: z.string().max(2000).optional(),
  fieldLabel: z.string().max(120).optional(),
  sectionType: z.string().max(60).optional(),
  sectionData: z.string().max(12000).optional(),
  templateType: z.string().max(40).optional(),
  pageSummary: z.string().max(2000).optional(),
});

const SYSTEM = `Tu es PASHOVE AI, l'assistant de création de boutiques e-commerce de PASHOVE.
Tu écris en français, de façon claire, professionnelle et concise.
Tu réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, sans commentaire.
Tu n'inventes jamais d'URL externe, de prix ou de promesse commerciale trompeuse.`;

const NOT_CONFIGURED =
  "L’assistant IA n’est pas encore configuré. La clé DEEPSEEK_API_KEY manque côté serveur.";

function allowedBlocksDescription(sectionType: string): string {
  return blockTypesForSection(sectionType)
    .map((type) => {
      const schema = BLOCK_SCHEMAS[type];
      const fields = schema?.fields
        .filter((field) => field.type !== "heading" && field.type !== "info")
        .map((field) => `${field.key} (${field.type})`)
        .join(", ");
      return `- ${type} : ${schema?.label ?? type} — champs : ${fields}`;
    })
    .join("\n");
}

function allowedSectionsDescription(templateType: ThemeTemplateType): string {
  return sectionsForTemplateType(templateType)
    .map((type) => {
      const schema = SECTION_SCHEMAS.find((entry) => entry.type === type);
      if (!schema) return null;
      const fields = schema.fields
        .filter((field) => field.type !== "heading" && field.type !== "info")
        .map((field) => `${field.key} (${field.type})`)
        .join(", ");
      const blocks = schema.blocks
        ? ` | blocs autorisés : ${schema.blocks.allowed.join(", ")} (max ${schema.blocks.limit})`
        : "";
      return `- ${type} : ${schema.label} — champs : ${fields}${blocks}`;
    })
    .filter(Boolean)
    .join("\n");
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await editorContext();
  if (!context) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  await params; // l'identifiant est vérifié par la session de la boutique

  const parsed = requestSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request" }, { status: 422 });
  }
  const body = parsed.data;

  if (!isDeepSeekConfigured()) {
    return NextResponse.json(
      { error: "ai_not_configured", message: NOT_CONFIGURED },
      { status: 503 },
    );
  }

  try {
    if (body.action === "text") {
      if (!body.prompt) {
        return NextResponse.json({ error: "empty_prompt" }, { status: 422 });
      }
      const result = await deepSeekChat(
        [
          { role: "system", content: SYSTEM },
          {
            role: "user",
            content: `Écris un texte court pour le champ « ${body.fieldLabel ?? "texte"} » d’une boutique.
Consigne du marchand : ${body.prompt}
Texte actuel (à améliorer ou remplacer) : ${body.currentText ?? "(vide)"}
Réponds en JSON : {"text":"..."} (une à deux phrases maximum).`,
          },
        ],
        { maxTokens: 400, temperature: 0.7 },
      );
      const json = parseAiJson(result.content);
      const text = typeof json?.text === "string" ? json.text.trim() : result.content.trim();
      return NextResponse.json({ data: { text } });
    }

    if (body.action === "block") {
      const sectionType = body.sectionType ?? "";
      const schema = getSectionSchema(sectionType);
      if (!schema?.blocks) {
        return NextResponse.json({ error: "section_without_blocks" }, { status: 422 });
      }
      if (!body.prompt) {
        return NextResponse.json({ error: "empty_prompt" }, { status: 422 });
      }
      const result = await deepSeekChat(
        [
          { role: "system", content: SYSTEM },
          {
            role: "user",
            content: `Crée un ou plusieurs blocs pour la section « ${schema.label} » (${sectionType}).
Types de blocs autorisés :
${allowedBlocksDescription(sectionType)}

Demande du marchand : ${body.prompt}
Réponds en JSON : {"blocks":[{"type":"<type autorisé>","settings":{...}}]}. Maximum 4 blocs, uniquement des types autorisés et des champs listés.`,
          },
        ],
        { maxTokens: 900, temperature: 0.7 },
      );
      const json = parseAiJson(result.content);
      const blocks = sanitizeBlocks(json, schema.blocks.allowed);
      if (blocks.length === 0) {
        return NextResponse.json({ error: "ai_invalid_response" }, { status: 502 });
      }
      return NextResponse.json({ data: { blocks } });
    }

    if (body.action === "modify") {
      const sectionType = body.sectionType ?? "";
      const schema = getSectionSchema(sectionType);
      if (!schema) {
        return NextResponse.json({ error: "invalid_section" }, { status: 422 });
      }
      if (!body.prompt) {
        return NextResponse.json({ error: "empty_prompt" }, { status: 422 });
      }
      const editableFields = schema.fields
        .filter(
          (field) =>
            field.tab !== "advanced" &&
            field.tab !== "visibility" &&
            !["css", "html", "liquid", "image", "image_picker", "video", "palette", "color_scheme", "color_palette", "heading", "info", "paragraph"].includes(
              field.type,
            ),
        )
        .map((field) => {
          const options = field.options?.length
            ? ` — valeurs : ${field.options.map((option) => option.value).join(", ")}`
            : "";
          const type =
            field.type === "toggle" || field.type === "checkbox"
              ? "boolean"
              : field.type === "number" || field.type === "range"
                ? "number"
                : "string";
          return `- ${field.key} (${type}) : ${field.label}${options}`;
        })
        .join("\n");

      const result = await deepSeekChat(
        [
          { role: "system", content: SYSTEM },
          {
            role: "user",
            content: `Modifie la section « ${schema.label} » (${sectionType}) selon la demande du marchand.
Champs modifiables (n'utilise QUE ces clés, avec le bon type) :
${editableFields}

Réglages actuels (JSON) :
${body.sectionData ?? "{}"}

Demande du marchand : ${body.prompt}
Réponds en JSON : {"settings":{...}} avec uniquement les clés à modifier (les autres restent inchangées).`,
          },
        ],
        { maxTokens: 900, temperature: 0.5 },
      );
      const json = parseAiJson(result.content);
      const settings = sanitizeSectionSettings(json?.settings ?? json, sectionType);
      if (Object.keys(settings).length === 0) {
        return NextResponse.json({ error: "ai_invalid_response" }, { status: 502 });
      }
      return NextResponse.json({ data: { settings } });
    }

    if (body.action === "section") {
      const templateType = (
        TEMPLATE_TYPES.includes(body.templateType as ThemeTemplateType)
          ? body.templateType
          : "index"
      ) as ThemeTemplateType;
      if (!body.prompt) {
        return NextResponse.json({ error: "empty_prompt" }, { status: 422 });
      }
      const allowed = sectionsForTemplateType(templateType);
      const result = await deepSeekChat(
        [
          { role: "system", content: SYSTEM },
          {
            role: "user",
            content: `Crée une section complète pour un modèle de page « ${templateType} ».
Types de sections autorisés :
${allowedSectionsDescription(templateType)}

Demande du marchand : ${body.prompt}
Réponds en JSON : {"section":{"type":"<type autorisé>","settings":{...},"blocks":[...]}}. Utilise uniquement des champs listés.`,
          },
        ],
        { maxTokens: 1200, temperature: 0.7 },
      );
      const json = parseAiJson(result.content);
      const section = sanitizeSection(json?.section ?? json, allowed);
      if (!section) {
        return NextResponse.json({ error: "ai_invalid_response" }, { status: 502 });
      }
      return NextResponse.json({ data: { section } });
    }

    // suggest
    const result = await deepSeekChat(
      [
        { role: "system", content: SYSTEM },
        {
          role: "user",
          content: `Analyse cette page de boutique et propose 3 à 4 améliorations concrètes et actionnables (mise en page, sections à ajouter, textes).
Page : ${body.pageSummary ?? "Page d’accueil"}
Demande du marchand : ${body.prompt || "Donne-moi des suggestions de design."}
Réponds en JSON : {"suggestions":["...","..."]}.`,
        },
      ],
      { maxTokens: 600, temperature: 0.7 },
    );
    const json = parseAiJson(result.content);
    const suggestions = Array.isArray(json?.suggestions)
      ? json.suggestions
          .filter((entry): entry is string => typeof entry === "string")
          .slice(0, 5)
      : [];
    if (suggestions.length === 0) {
      return NextResponse.json({ error: "ai_invalid_response" }, { status: 502 });
    }
    return NextResponse.json({ data: { suggestions } });
  } catch (error) {
    if (error instanceof DeepSeekError) {
      const status = error.code === "not_configured" ? 503 : 502;
      return NextResponse.json(
        {
          error: error.code === "not_configured" ? "ai_not_configured" : "ai_failed",
          message:
            error.code === "timeout"
              ? "L’assistant IA met trop de temps à répondre. Réessaie."
              : error.code === "not_configured"
                ? NOT_CONFIGURED
                : "L’assistant IA n’a pas pu répondre. Réessaie dans un instant.",
        },
        { status },
      );
    }
    console.error("[theme-ai] failed", error);
    return NextResponse.json({ error: "ai_failed" }, { status: 500 });
  }
}

export type { ThemeTemplateType };

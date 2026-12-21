import { inflateRawSync } from "node:zlib";
import { createThemeDocument, newBlock, newSection } from "@/lib/theme-editor/defaults";
import { getBlockSchema, getSectionSchema } from "@/lib/theme-editor/schema";
import { normalizeDocument } from "@/lib/theme-editor/normalize";
import type { SettingValue, ThemeDocument, ThemeSectionInstance, ThemeTemplateType } from "@/lib/theme-editor/types";

const MAX_ARCHIVE_BYTES = 25 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED = 80 * 1024 * 1024;
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_ENTRIES = 5000;
const ALLOWED_ROOTS = new Set(["config", "templates", "sections", "assets", "locales", "snippets", "layout"]);

type ZipEntry = { name: string; data: Buffer };
type JsonRecord = Record<string, unknown>;

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function safeZipPath(raw: string): string {
  const name = raw.replace(/\\/g, "/");
  if (!name || name.startsWith("/") || /^[a-zA-Z]:/.test(name) || name.includes("\0")) {
    throw new Error("Archive contains an unsafe path.");
  }
  const parts = name.split("/").filter(Boolean);
  if (parts.some((part) => part === "." || part === "..")) throw new Error("Archive contains an unsafe path.");
  if (parts.length && !ALLOWED_ROOTS.has(parts[0])) return "";
  return parts.join("/");
}

/** Minimal ZIP reader: stored/deflate entries only, with strict size and path limits. */
function readZip(buffer: Buffer): ZipEntry[] {
  if (buffer.length < 22 || buffer.length > MAX_ARCHIVE_BYTES) throw new Error("Archive ZIP invalide ou trop volumineuse (25 Mo maximum).");
  let eocd = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("Structure ZIP introuvable.");
  if (buffer.readUInt16LE(eocd + 4) !== 0 || buffer.readUInt16LE(eocd + 6) !== 0) throw new Error("Les archives ZIP multi-disques ne sont pas prises en charge.");
  const count = buffer.readUInt16LE(eocd + 10);
  const centralSize = buffer.readUInt32LE(eocd + 12);
  const centralOffset = buffer.readUInt32LE(eocd + 16);
  if (count > MAX_ENTRIES || centralOffset + centralSize > eocd) throw new Error("Archive ZIP invalide.");

  const entries: ZipEntry[] = [];
  const seen = new Set<string>();
  let cursor = centralOffset;
  let total = 0;
  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > buffer.length || buffer.readUInt32LE(cursor) !== 0x02014b50) throw new Error("Répertoire ZIP invalide.");
    const flags = buffer.readUInt16LE(cursor + 8);
    const method = buffer.readUInt16LE(cursor + 10);
    const expectedCrc = buffer.readUInt32LE(cursor + 16);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const externalAttributes = buffer.readUInt32LE(cursor + 38);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const end = cursor + 46 + nameLength + extraLength + commentLength;
    if (end > buffer.length) throw new Error("Entrée ZIP tronquée.");
    const rawName = buffer.toString("utf8", cursor + 46, cursor + 46 + nameLength);
    cursor = end;
    const name = safeZipPath(rawName);
    if (!name || name.endsWith("/")) continue;
    if (seen.has(name)) throw new Error("Archive contenant des chemins dupliqués.");
    seen.add(name);
    if ((flags & 1) !== 0 || (flags & 0x40) !== 0) throw new Error("Archive chiffrée non prise en charge.");
    const unixMode = externalAttributes >>> 16;
    if ((unixMode & 0xf000) === 0xa000) throw new Error("Les liens symboliques sont interdits.");
    if (method !== 0 && method !== 8) throw new Error("Méthode de compression ZIP non prise en charge.");
    if (uncompressedSize > MAX_FILE_BYTES) throw new Error("Un fichier de l’archive dépasse 8 Mo.");
    total += uncompressedSize;
    if (total > MAX_TOTAL_UNCOMPRESSED) throw new Error("Archive décompressée trop volumineuse.");
    if (compressedSize === 0 ? uncompressedSize > 0 : uncompressedSize / compressedSize > 100) throw new Error("Taux de compression ZIP anormal.");
    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== 0x04034b50) throw new Error("En-tête de fichier ZIP invalide.");
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buffer.length) throw new Error("Données ZIP tronquées.");
    const compressed = buffer.subarray(dataStart, dataEnd);
    const data = method === 0 ? Buffer.from(compressed) : inflateRawSync(compressed, { maxOutputLength: MAX_FILE_BYTES });
    if (data.length !== uncompressedSize || crc32(data) !== expectedCrc) throw new Error("Archive ZIP corrompue.");
    entries.push({ name, data });
  }
  return entries;
}

function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseJson(entries: Map<string, Buffer>, path: string): JsonRecord | null {
  const data = entries.get(path);
  if (!data) return null;
  try {
    const parsed: unknown = JSON.parse(data.toString("utf8"));
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function liquidSchema(source: string): JsonRecord | null {
  const match = source.match(/{%[-\\s]*schema[-\\s]*%}([\\s\\S]*?){%[-\\s]*endschema[-\\s]*%}/i);
  if (!match) return null;
  try {
    const value: unknown = JSON.parse(match[1].trim());
    return isRecord(value) ? value : null;
  } catch {
    return null;
  }
}

function scalarSettings(raw: unknown, allowed: Set<string>): Record<string, SettingValue> {
  if (!isRecord(raw)) return {};
  const result: Record<string, SettingValue> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!allowed.has(key)) continue;
    if (value === null || typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value))) {
      result[key] = value as SettingValue;
    }
  }
  return result;
}

const SECTION_ALIASES: Record<string, string> = {
  hero: "image-banner",
  "main-banner": "image-banner",
  "rich-text": "rich-text",
  "featured-products": "featured-collection",
  "main-collection-product-grid": "collection-grid",
  "main-product": "product-info",
  "main-cart-items": "cart-items",
  "main-page": "page-content",
  "main-search": "search-results",
};

function sectionTypeFor(shopifyType: string): string | null {
  const candidate = SECTION_ALIASES[shopifyType] ?? shopifyType;
  return getSectionSchema(candidate) ? candidate : null;
}

function blockTypeFor(shopifyType: string, sectionType: string): string | null {
  const section = getSectionSchema(sectionType);
  if (!section?.blocks) return null;
  const candidate = shopifyType;
  return section.blocks.allowed.includes(candidate) && getBlockSchema(candidate) ? candidate : null;
}

function templateTypeFor(path: string): ThemeTemplateType | null {
  const file = path.split("/").pop()?.replace(/\\.json$/i, "") ?? "";
  const type = file.split(".")[0];
  const allowed: ThemeTemplateType[] = ["index", "product", "collection", "list-collections", "page", "blog", "article", "search", "cart", "404", "password"];
  return allowed.includes(type as ThemeTemplateType) ? type as ThemeTemplateType : null;
}

function importedSections(
  rawSections: unknown,
  entries: Map<string, Buffer>,
  stats: { imported: number; skipped: number },
  warnings: Set<string>,
): ThemeSectionInstance[] {
  if (!isRecord(rawSections)) return [];
  const output: ThemeSectionInstance[] = [];
  for (const config of Object.values(rawSections)) {
    if (!isRecord(config) || typeof config.type !== "string") { stats.skipped += 1; continue; }
    const type = sectionTypeFor(config.type);
    if (!type) {
      stats.skipped += 1;
      if (config.type.includes("app") || config.type.includes("custom-liquid")) warnings.add("Les blocs d’applications Shopify et le Liquid personnalisé nécessitent une reconstruction manuelle.");
      continue;
    }
    const schema = getSectionSchema(type);
    const source = entries.get(`sections/${config.type}.liquid`)?.toString("utf8") ?? "";
    const liquid = liquidSchema(source);
    const settingKeys = new Set((schema?.fields ?? []).map((field) => field.key));
    const section = newSection(type, { settings: scalarSettings(config.settings, settingKeys) });
    if (typeof config.disabled === "boolean") section.visible = !config.disabled;

    const rawBlocks = isRecord(config.blocks) ? config.blocks : {};
    const order = Array.isArray(config.block_order) ? config.block_order.filter((id): id is string => typeof id === "string") : Object.keys(rawBlocks);
    for (const id of order) {
      const rawBlock = rawBlocks[id];
      if (!isRecord(rawBlock) || typeof rawBlock.type !== "string") continue;
      const blockType = blockTypeFor(rawBlock.type, type);
      if (!blockType) continue;
      const blockSchema = getBlockSchema(blockType);
      const block = newBlock(blockType, { settings: scalarSettings(rawBlock.settings, new Set((blockSchema?.fields ?? []).map((field) => field.key))) });
      if (typeof rawBlock.disabled === "boolean") block.visible = !rawBlock.disabled;
      section.blocks.push(block);
    }
    if (liquid && Array.isArray(liquid.blocks) && liquid.blocks.length > 0 && section.blocks.length === 0) {
      warnings.add("Certains blocs définis dans les fichiers Liquid ne correspondent pas aux blocs natifs Pashove.");
    }
    output.push(section);
    stats.imported += 1;
  }
  return output;
}

export type ShopifyImportResult = {
  document: ThemeDocument;
  report: { archiveFiles: number; templatesImported: number; sectionsImported: number; sectionsSkipped: number; warnings: string[] };
};

export function convertShopifyThemeArchive(buffer: Buffer): ShopifyImportResult {
  const entries = readZip(buffer);
  const byPath = new Map(entries.map((entry) => [entry.name, entry.data]));
  if (!byPath.has("config/settings_schema.json") || !byPath.has("config/settings_data.json")) {
    throw new Error("Ce ZIP ne ressemble pas à un thème Shopify : config/settings_schema.json et config/settings_data.json sont requis.");
  }

  const document = createThemeDocument("horizon");
  const warnings = new Set<string>();
  const stats = { imported: 0, skipped: 0 };
  const settingsData = parseJson(byPath, "config/settings_data.json");
  const current = isRecord(settingsData?.current) ? settingsData.current : {};
  const global = isRecord(current.settings) ? current.settings : current;
  if (typeof global.logo === "string") document.settings.logoUrl = global.logo.slice(0, 1000);
  else if (isRecord(global.logo) && typeof global.logo.src === "string") document.settings.logoUrl = global.logo.src.slice(0, 1000);
  if (typeof global.favicon === "string") document.settings.faviconUrl = global.favicon.slice(0, 1000);
  else if (isRecord(global.favicon) && typeof global.favicon.src === "string") document.settings.faviconUrl = global.favicon.src.slice(0, 1000);

  let templatesImported = 0;
  for (const path of byPath.keys()) {
    if (!path.startsWith("templates/") || !path.endsWith(".json")) continue;
    const type = templateTypeFor(path);
    if (!type) continue;
    const templateJson = parseJson(byPath, path);
    if (!templateJson) { warnings.add(`Le modèle ${path} n’a pas pu être lu.`); continue; }
    const sections = importedSections(templateJson.sections, byPath, stats, warnings);
    if (sections.length === 0) continue;
    const template = document.templates.find((entry) => entry.type === type);
    if (template) template.sections = sections;
    else if (document.templates.length < 24) {
      document.templates.push({ id: path.split("/").pop()!.replace(/\\.json$/i, "").replace(/[^a-z0-9-]/gi, "-").slice(0, 80), type, name: `${type} · Import Shopify`, sections });
    }
    templatesImported += 1;
  }

  const header: ThemeSectionInstance[] = [];
  const footer: ThemeSectionInstance[] = [];
  for (const path of byPath.keys()) {
    if (!path.startsWith("sections/") || !path.endsWith(".liquid")) continue;
    const source = byPath.get(path)?.toString("utf8") ?? "";
    const schema = liquidSchema(source);
    const preset = Array.isArray(schema?.presets) ? schema?.presets[0] : null;
    if (!isRecord(preset) || typeof preset.name !== "string") continue;
    const type = sectionTypeFor(path.split("/").pop()!.replace(/\\.liquid$/i, ""));
    if (!type) continue;
    const sectionSchema = getSectionSchema(type);
    const section = newSection(type);
    if (sectionSchema?.chrome === "header") header.push(section);
    else if (sectionSchema?.chrome === "footer") footer.push(section);
  }
  if (header.length) document.header = header.slice(0, 12);
  if (footer.length) document.footer = footer.slice(0, 12);

  if (stats.skipped > 0) warnings.add(`${stats.skipped} section(s) Shopify n’ont pas d’équivalent natif et ont été ignorées.`);
  if (byPath.has("layout/theme.liquid")) warnings.add("Le fichier Liquid principal n’est pas exécuté : le rendu est reconstruit avec les composants sécurisés Pashove.");
  if ([...byPath.keys()].some((path) => path.startsWith("assets/"))) warnings.add("Les fichiers d’assets sont détectés mais ne sont pas copiés automatiquement dans la médiathèque.");
  const normalized = normalizeDocument(document);
  if (!normalized) throw new Error("Le thème converti n’a pas pu être validé.");
  return {
    document: normalized,
    report: {
      archiveFiles: entries.length,
      templatesImported,
      sectionsImported: stats.imported,
      sectionsSkipped: stats.skipped,
      warnings: [...warnings].slice(0, 20),
    },
  };
}

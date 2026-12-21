import {
  DYNAMIC_ATTRIBUTES,
  DYNAMIC_OWNER_LABELS,
  attributeLabel,
} from "@/lib/theme-editor/dynamic-sources";
import type {
  DynamicOwner,
  DynamicSourceRef,
  MetafieldRef,
  SettingValue,
} from "@/lib/theme-editor/types";

export type MetafieldLike = {
  owner: DynamicOwner;
  namespace: string;
  key: string;
  label: string;
};

export type DynamicSourceOption = {
  owner: DynamicOwner;
  /** Attribut intégré (`title`, `price`…) ou `metafield:namespace.key`. */
  attribute: string;
  label: string;
  kind: "attribute" | "metafield";
};

export type DynamicSourceGroup = {
  owner: DynamicOwner;
  label: string;
  options: DynamicSourceOption[];
};

export function buildSourceGroups(metafields: MetafieldLike[]): DynamicSourceGroup[] {
  const owners: DynamicOwner[] = ["product", "collection", "page", "article", "shop"];
  return owners.map((owner) => {
    const attributes: DynamicSourceOption[] = DYNAMIC_ATTRIBUTES[owner].map((entry) => ({
      owner,
      attribute: entry.value,
      label: entry.label,
      kind: "attribute",
    }));
    const metas: DynamicSourceOption[] = metafields
      .filter((entry) => entry.owner === owner)
      .map((entry) => ({
        owner,
        attribute: `metafield:${entry.namespace}.${entry.key}`,
        label: `Méta-champ · ${entry.namespace}.${entry.key}`,
        kind: "metafield",
      }));
    const seen = new Set<string>();
    return {
      owner,
      label: DYNAMIC_OWNER_LABELS[owner],
      options: [...attributes, ...metas].filter((option) => {
        const key = `${option.owner}:${option.attribute}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }),
    };
  });
}

export function isMetafieldValue(value: SettingValue | undefined): value is MetafieldRef {
  return Boolean(value && typeof value === "object" && "$metafield" in value);
}

export function isSourceValue(value: SettingValue | undefined): value is DynamicSourceRef {
  return Boolean(value && typeof value === "object" && "$source" in value);
}

export function isDynamicValue(
  value: SettingValue | undefined,
): value is MetafieldRef | DynamicSourceRef {
  return isMetafieldValue(value) || isSourceValue(value);
}

export function dynamicValueLabel(value: MetafieldRef | DynamicSourceRef): string {
  if ("$metafield" in value) {
    const ref = value.$metafield;
    return `${DYNAMIC_OWNER_LABELS[ref.owner]} · méta-champ ${ref.namespace}.${ref.key}`;
  }
  const ref = value.$source;
  return `${DYNAMIC_OWNER_LABELS[ref.owner]} · ${attributeLabel(ref.owner, ref.attribute)}`;
}

export function dynamicValueFallback(value: SettingValue | undefined): string {
  if (isMetafieldValue(value)) return value.$metafield.fallback;
  if (isSourceValue(value)) return value.$source.fallback;
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

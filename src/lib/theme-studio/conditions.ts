import type { FieldCondition, FieldSchema, SettingValue } from "@/lib/theme-editor/types";

/**
 * Évalue une condition `visibleIf` sur un ensemble de réglages.
 * Une clé absente est considérée comme vide.
 */
export function evaluateCondition(
  condition: FieldCondition,
  settings: Record<string, SettingValue | unknown>,
): boolean {
  const value = settings[condition.key];

  if (condition.equals !== undefined) {
    if (value !== condition.equals) return false;
  }
  if (condition.notEquals !== undefined) {
    if (value === condition.notEquals) return false;
  }
  if (condition.in !== undefined) {
    if (!condition.in.includes(value as string | number | boolean)) return false;
  }
  if (condition.empty === true) {
    if (value !== undefined && value !== null && value !== "") return false;
  }
  if (condition.notEmpty === true) {
    if (value === undefined || value === null || value === "") return false;
  }

  return true;
}

export function isFieldVisible(
  field: FieldSchema,
  settings: Record<string, SettingValue | unknown>,
): boolean {
  if (!field.visibleIf) return true;
  return evaluateCondition(field.visibleIf, settings);
}

export function visibleFields(
  fields: FieldSchema[],
  settings: Record<string, SettingValue | unknown>,
): FieldSchema[] {
  return fields.filter((field) => isFieldVisible(field, settings));
}

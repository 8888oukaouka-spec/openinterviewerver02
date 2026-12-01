// Choice profile fields: researcher-defined options a participant picks from
// a card instead of typing. The recorded value is always the option text
// exactly as the researcher wrote it, so answers group reliably.

import type { ProfileField } from '@/types';

/** Recorded prefix for a free-text "Other" answer, whatever the interview language. */
export const OTHER_ANSWER_PREFIX = 'Other';

/** Separator between selected options of a multiple-answer field. */
export const MULTIPLE_ANSWER_SEPARATOR = '; ';

export function isChoiceField(field: ProfileField): boolean {
  return Array.isArray(field.options) && field.options.length > 0;
}

/**
 * The stored value for a choice answer: selected options in the researcher's
 * order, then "Other: <text>" when given. Null when nothing was chosen.
 */
export function encodeChoiceAnswer(field: ProfileField, selected: readonly string[], otherText?: string): string | null {
  const options = field.options ?? [];
  const chosen = options.filter(option => selected.includes(option));
  const other = field.allowOther ? otherText?.trim() : undefined;
  const parts = other ? [...chosen, `${OTHER_ANSWER_PREFIX}: ${other}`] : chosen;
  if (parts.length === 0) return null;
  return field.allowMultiple ? parts.join(MULTIPLE_ANSWER_SEPARATOR) : parts[0];
}

/**
 * Draft clean-up before save: trim and de-duplicate options and drop empty
 * ones. A field left without options becomes a free-text field again, so the
 * choice settings never outlive their choices.
 */
export function normalizeProfileField(field: ProfileField): ProfileField {
  const { options, allowMultiple, allowOther, allowPreferNotToSay, ...base } = field;
  const cleaned = [...new Set((options ?? []).map(option => option.trim()).filter(Boolean))];
  if (cleaned.length === 0) return base;
  return {
    ...base,
    // The participant never sees the AI hint of a choice field; keep the saved
    // study valid when the researcher leaves it blank.
    extractionHint: base.extractionHint.trim() || base.label.trim(),
    options: cleaned,
    ...(allowMultiple ? { allowMultiple: true } : {}),
    ...(allowOther ? { allowOther: true } : {}),
    ...(allowPreferNotToSay ? { allowPreferNotToSay: true } : {}),
  };
}

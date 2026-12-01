// Choice profile fields: researcher-defined options a participant picks from
// a card instead of typing. The recorded value is always the option text
// exactly as the researcher wrote it, so answers group reliably.

import type { InterviewMessage, ParticipantProfile, ProfileField } from '@/types';

/**
 * Id prefix of the one system event recorded when the participant finishes
 * the choice cards. The participant never sees it; the interviewer reads it
 * as the cue to continue, and exports omit system messages.
 */
export const CHOICE_ANSWERS_EVENT_ID_PREFIX = 'msg-choice-answers-';

export function isChoiceAnswersEvent(message: Pick<InterviewMessage, 'id' | 'role'>): boolean {
  return message.role === 'system' && message.id.startsWith(CHOICE_ANSWERS_EVENT_ID_PREFIX);
}

/** The system event text: each choice question with the recorded answer. */
export function choiceAnswersEventText(schema: readonly ProfileField[], profile: ParticipantProfile): string {
  const answers = schema.filter(isChoiceField).map(field => {
    const answer = profile.fields.find(f => f.fieldId === field.id);
    const shown = answer?.status === 'extracted' && answer.value ? answer.value : 'declined to answer';
    return `${field.label}: ${shown}`;
  });
  return `The participant answered the background questions on form cards (${answers.join('; ')}). Continue the interview with your next question; do not ask these again.`;
}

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

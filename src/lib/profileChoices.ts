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

/**
 * Id prefix of a system event recorded when the participant changes a card
 * answer after the interviewer has already continued. Hidden like the
 * answers event, but never a cue for the interviewer to speak.
 */
export const CHOICE_CHANGE_EVENT_ID_PREFIX = 'msg-choice-change-';

export function choiceChangeEventText(field: ProfileField, previous: string | null, next: string | null): string {
  const shown = (value: string | null) => value ?? 'declined to answer';
  return `The participant changed a background answer on a form card (${field.label}: ${shown(next)}; previously ${shown(previous)}). Use the new answer; do not ask about it.`;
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
 * Setup problems for one choice field, as researcher-facing sentences.
 * `blocking` problems fail study validation; the others are advice.
 */
export function choiceFieldWarnings(field: ProfileField): { blocking: string[]; advice: string[] } {
  const options = (field.options ?? []).map(option => option.trim()).filter(Boolean);
  const blocking: string[] = [];
  const advice: string[] = [];
  if (field.allowMultiple && options.some(option => option.includes(';'))) {
    blocking.push('Choices cannot contain ";" when multiple answers are allowed (it separates answers in the data).');
  }
  if (field.allowOther && options.some(option => /^other\b/i.test(option))) {
    advice.push('A choice already starts with "Other" and "Add Other" is ticked: participants will see two "Other" options.');
  }
  if (field.allowPreferNotToSay && options.some(option => /^prefer not to say$/i.test(option))) {
    advice.push('A choice is "Prefer not to say" and "Add Prefer not to say" is ticked: participants will see it twice.');
  }
  if (field.required && !field.allowOther && !field.allowPreferNotToSay) {
    advice.push('This question cannot be skipped and has no "Other" or "Prefer not to say": participants whose answer is not listed must pick one that does not fit.');
  }
  return { blocking, advice };
}

/** The selection a stored choice answer came from, for editing it again. */
export function decodeChoiceAnswer(field: ProfileField, value: string | null, status: string | undefined): {
  selected: string[];
  otherText: string;
  preferNot: boolean;
} {
  if (status === 'refused') return { selected: [], otherText: '', preferNot: field.allowPreferNotToSay === true };
  if (status !== 'extracted' || !value) return { selected: [], otherText: '', preferNot: false };
  const parts = field.allowMultiple ? value.split(MULTIPLE_ANSWER_SEPARATOR) : [value];
  const otherPrefix = `${OTHER_ANSWER_PREFIX}: `;
  const otherPart = field.allowOther ? parts.find(part => part.startsWith(otherPrefix)) : undefined;
  return {
    selected: (field.options ?? []).filter(option => parts.includes(option)),
    otherText: otherPart ? otherPart.slice(otherPrefix.length) : '',
    preferNot: false,
  };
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

// Interview length estimate shown on the consent page.
//
// minutes = exchanges × MINUTES_PER_EXCHANGE + choice cards × MINUTES_PER_CHOICE_CARD
// exchanges = free-text profile fields + core questions × (1 + follow-ups) + closing exchanges
//
// The constants were calibrated against a 9-question Standard study whose
// participants mostly finished within 15 minutes. Tune them here; the
// researcher can also override the range per study (StudyConfig.estimatedMinutes).

import type { AIBehavior, StoredInterview, StudyConfig } from '@/types';
import { isChoiceField } from './profileChoices';

/** One interviewer question plus one participant answer. */
export const MINUTES_PER_EXCHANGE = 0.75;
/** Reading and tapping one choice card. */
export const MINUTES_PER_CHOICE_CARD = 0.25;
/** Exploration ("anything else?") and feedback. */
export const CLOSING_EXCHANGES = 2;
/** Expected follow-ups per core question, low and high, by behavior mode. */
export const FOLLOW_UPS: Record<AIBehavior, readonly [number, number]> = {
  structured: [0, 0.5],
  standard: [0.5, 1],
  exploratory: [1.5, 3],
};
/** Completed interviews needed before the real median is shown. */
export const MEDIAN_MIN_INTERVIEWS = 5;
/** Upper bound for a researcher-entered estimate, in minutes. */
export const MAX_ESTIMATED_MINUTES = 600;

export interface MinutesRange {
  min: number;
  max: number;
}

const roundToFive = (minutes: number) => Math.max(5, Math.round(minutes / 5) * 5);

/** The calculated range, each end rounded to 5 minutes (at least 5). */
export function calculateEstimatedMinutes(
  config: Pick<StudyConfig, 'coreQuestions' | 'profileSchema' | 'aiBehavior'>
): MinutesRange {
  const cards = config.profileSchema.filter(isChoiceField).length;
  const textFields = config.profileSchema.length - cards;
  const core = config.coreQuestions.filter(question => question.trim()).length;
  const [lowFollowUps, highFollowUps] = FOLLOW_UPS[config.aiBehavior] ?? FOLLOW_UPS.standard;
  const minutesFor = (followUps: number) =>
    (textFields + core * (1 + followUps) + CLOSING_EXCHANGES) * MINUTES_PER_EXCHANGE
    + cards * MINUTES_PER_CHOICE_CARD;
  const min = roundToFive(minutesFor(lowFollowUps));
  return { min, max: Math.max(min, roundToFive(minutesFor(highFollowUps))) };
}

export function isValidMinutesRange(value: unknown): value is MinutesRange {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  if (keys.length !== 2 || !keys.includes('min') || !keys.includes('max')) return false;
  const { min, max } = value as Record<string, unknown>;
  return Number.isInteger(min) && Number.isInteger(max)
    && (min as number) >= 1 && (max as number) <= MAX_ESTIMATED_MINUTES && (min as number) <= (max as number);
}

/** What participants see: the researcher's range when set, else the calculated one. */
export function shownEstimatedMinutes(config: StudyConfig): MinutesRange {
  return config.estimatedMinutes && isValidMinutesRange(config.estimatedMinutes)
    ? config.estimatedMinutes
    : calculateEstimatedMinutes(config);
}

/**
 * Median length in whole minutes of completed interviews, from consent
 * (createdAt) to save (completedAt). Null below MEDIAN_MIN_INTERVIEWS.
 */
export function medianInterviewMinutes(
  interviews: ReadonlyArray<Pick<StoredInterview, 'status' | 'createdAt' | 'completedAt'>>
): { minutes: number; count: number } | null {
  const durations = interviews
    .filter(interview => interview.status === 'completed')
    .map(interview => (interview.completedAt - interview.createdAt) / 60_000)
    .filter(minutes => Number.isFinite(minutes) && minutes > 0 && minutes < 24 * 60)
    .sort((a, b) => a - b);
  if (durations.length < MEDIAN_MIN_INTERVIEWS) return null;
  const middle = Math.floor(durations.length / 2);
  const median = durations.length % 2 ? durations[middle] : (durations[middle - 1] + durations[middle]) / 2;
  return { minutes: Math.max(1, Math.round(median)), count: durations.length };
}

// "15-20 minutes", "15 to 20 mins", "約15〜20分", "10~15분", "15 à 20 minutes".
const DURATION_PATTERN = /(\d{1,3})\s*(?:(?:-|–|—|~|〜|～|to|à|a)\s*(\d{1,3})\s*)?(?:minutes?|mins?\b|minutos?|分|분)/gi;

/**
 * Durations a consent text states that the shown range does not cover, e.g.
 * "15-20 minutes" when participants are shown about 10–15. Empty when the
 * text states none or they agree.
 */
export function consentDurationMismatches(texts: readonly string[], shown: MinutesRange): string[] {
  const mismatches: string[] = [];
  for (const text of texts) {
    for (const match of text.matchAll(DURATION_PATTERN)) {
      const numbers = [match[1], match[2]].filter(Boolean).map(Number);
      if (numbers.some(minutes => minutes < shown.min || minutes > shown.max)) mismatches.push(match[0].trim());
    }
  }
  return [...new Set(mismatches)];
}

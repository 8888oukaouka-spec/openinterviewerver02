import { describe, expect, it } from 'vitest';
import { interviewProgressPercent, type InterviewProgressInput } from '@/lib/interviewProgress';

// The calibration study: 3 choice cards, 1 free-text profile field, 9 core
// questions → 14 steps.
const base: InterviewProgressInput = {
  started: true,
  isComplete: false,
  phase: 'background',
  choiceCards: 3,
  choiceCardsAnswered: 0,
  hasTextProfileFields: true,
  coreQuestions: 9,
  coreQuestionsAddressed: 0,
};

describe('interviewProgressPercent', () => {
  it('moves from the very beginning: a head start, then each card', () => {
    expect(interviewProgressPercent({ ...base, started: false })).toBe(0);
    expect(interviewProgressPercent(base)).toBe(3);
    expect(interviewProgressPercent({ ...base, choiceCardsAnswered: 1 })).toBe(7);
    expect(interviewProgressPercent({ ...base, choiceCardsAnswered: 3 })).toBe(21);
  });

  it('adds the background step, then each addressed core question, and ignores follow-ups', () => {
    const core = { ...base, choiceCardsAnswered: 3, phase: 'core-questions' as const };
    expect(interviewProgressPercent(core)).toBe(29);
    expect(interviewProgressPercent({ ...core, coreQuestionsAddressed: 1 })).toBe(36);
    // The AI reports more than exist: capped at the core total.
    expect(interviewProgressPercent({ ...core, coreQuestionsAddressed: 20 })).toBe(93);
  });

  it('fills the closing in two halves and is full when complete', () => {
    const done = { ...base, choiceCardsAnswered: 3, coreQuestionsAddressed: 5 };
    expect(interviewProgressPercent({ ...done, phase: 'exploration' })).toBe(93);
    expect(interviewProgressPercent({ ...done, phase: 'feedback' })).toBe(96);
    expect(interviewProgressPercent({ ...done, phase: 'wrap-up' })).toBe(100);
    expect(interviewProgressPercent({ ...base, isComplete: true })).toBe(100);
  });

  it('has no background step without free-text profile fields', () => {
    const noText = { ...base, hasTextProfileFields: false, choiceCardsAnswered: 3, phase: 'core-questions' as const };
    expect(interviewProgressPercent(noText)).toBe(23);
  });
});

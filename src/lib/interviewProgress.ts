// Participant progress bar: one bar over the whole interview, in percent.
//
// Steps: each choice card, the free-text "getting to know you" exchange (when
// the study has free-text profile fields), each core question the interviewer
// marks addressed, and the closing (half at feedback, full at the end).
// Follow-ups never move it. Cards are quick, so the bar moves fast early and
// slower later, the fast-then-slow shape that lowers survey breakoff.

import type { InterviewPhase } from '@/types';

/** A visible sliver as soon as the interview has started. */
export const PROGRESS_HEAD_START_PERCENT = 3;

export interface InterviewProgressInput {
  started: boolean;
  isComplete: boolean;
  phase: InterviewPhase;
  choiceCards: number;
  choiceCardsAnswered: number;
  hasTextProfileFields: boolean;
  coreQuestions: number;
  coreQuestionsAddressed: number;
}

export function interviewProgressPercent(input: InterviewProgressInput): number {
  if (input.isComplete) return 100;
  const backgroundSteps = input.hasTextProfileFields ? 1 : 0;
  const total = input.choiceCards + backgroundSteps + input.coreQuestions + 1;

  const pastBackground = input.phase !== 'background';
  const pastCore = input.phase === 'exploration' || input.phase === 'feedback' || input.phase === 'wrap-up';
  const done = Math.min(input.choiceCardsAnswered, input.choiceCards)
    + (pastBackground ? backgroundSteps : 0)
    + (pastCore ? input.coreQuestions : Math.min(input.coreQuestionsAddressed, input.coreQuestions))
    + (input.phase === 'wrap-up' ? 1 : input.phase === 'feedback' ? 0.5 : 0);

  const percent = Math.round((done / total) * 100);
  return Math.min(100, input.started ? Math.max(PROGRESS_HEAD_START_PERCENT, percent) : percent);
}

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { makeStudyConfig } from '../fixtures/models';
import {
  calculateEstimatedMinutes,
  consentDurationMismatches,
  isValidMinutesRange,
  medianInterviewMinutes,
  shownEstimatedMinutes,
} from '@/lib/estimatedTime';
import { validateStudyConfig, validateStudyConfigUpdate } from '@/lib/studyConfigValidation';
import { copyStudyConfiguration } from '@/lib/researcherStudyDraft';
import { EstimatedTimeSection } from '@/components/studySetup/EstimatedTimeSection';
import { en } from '@/lib/i18n/messages/en';
import { ja } from '@/lib/i18n/messages/ja';
import type { ProfileField } from '@/types';

const questions = (n: number) => Array.from({ length: n }, (_, i) => `Question ${i + 1}?`);
const card: ProfileField = { id: 'loc', label: 'Where?', extractionHint: 'Where', required: true, options: ['A', 'B'] };
const text: ProfileField = { id: 'role', label: 'Role', extractionHint: 'Role', required: true };

describe('calculateEstimatedMinutes', () => {
  it('matches the calibration study: 9 Standard questions, 3 cards, 1 free-text field → about 10–15 minutes', () => {
    const config = { coreQuestions: questions(9), aiBehavior: 'standard' as const, profileSchema: [card, { ...card, id: 'b' }, { ...card, id: 'c' }, text] };
    expect(calculateEstimatedMinutes(config)).toEqual({ min: 15, max: 15 });
  });

  it('scales with questions and behavior mode, rounding each end to 5 with a minimum of 5', () => {
    expect(calculateEstimatedMinutes({ coreQuestions: questions(4), aiBehavior: 'structured', profileSchema: [] })).toEqual({ min: 5, max: 5 });
    expect(calculateEstimatedMinutes({ coreQuestions: questions(6), aiBehavior: 'exploratory', profileSchema: [text] })).toEqual({ min: 15, max: 20 });
    expect(calculateEstimatedMinutes({ coreQuestions: questions(20), aiBehavior: 'standard', profileSchema: [] })).toEqual({ min: 25, max: 30 });
  });

  it('ignores blank draft questions', () => {
    expect(calculateEstimatedMinutes({ coreQuestions: [...questions(9), '', '  '], aiBehavior: 'standard', profileSchema: [] }))
      .toEqual(calculateEstimatedMinutes({ coreQuestions: questions(9), aiBehavior: 'standard', profileSchema: [] }));
  });

  it('shows the researcher range when set, else the calculated one', () => {
    const config = makeStudyConfig({ coreQuestions: questions(4), aiBehavior: 'structured', profileSchema: [] });
    expect(shownEstimatedMinutes(config)).toEqual({ min: 5, max: 5 });
    expect(shownEstimatedMinutes({ ...config, estimatedMinutes: { min: 20, max: 30 } })).toEqual({ min: 20, max: 30 });
  });
});

describe('estimated time validation', () => {
  it('accepts whole-minute ranges and rejects anything else', () => {
    expect(isValidMinutesRange({ min: 10, max: 15 })).toBe(true);
    expect(isValidMinutesRange({ min: 10, max: 10 })).toBe(true);
    for (const bad of [{ min: 15, max: 10 }, { min: 0, max: 5 }, { min: 1.5, max: 5 }, { min: 5, max: 601 }, { min: 5 }, { min: 5, max: 6, extra: 1 }, [5, 6], null]) {
      expect(isValidMinutesRange(bad)).toBe(false);
    }
    expect(validateStudyConfig(makeStudyConfig({ estimatedMinutes: { min: 10, max: 15 } })).ok).toBe(true);
    expect(validateStudyConfig(makeStudyConfig({ estimatedMinutes: { min: 15, max: 10 } })).ok).toBe(false);
  });

  it('null in an update clears a saved override; omitting it keeps it', () => {
    const current = makeStudyConfig({ estimatedMinutes: { min: 20, max: 30 } });
    const cleared = validateStudyConfigUpdate(current, { estimatedMinutes: null }, undefined);
    expect(cleared.ok && cleared.config.estimatedMinutes).toBe(undefined);
    const kept = validateStudyConfigUpdate(current, { name: 'Renamed' }, undefined);
    expect(kept.ok && kept.config.estimatedMinutes).toEqual({ min: 20, max: 30 });
  });

  it('is carried by a duplicated study draft', () => {
    expect(copyStudyConfiguration(makeStudyConfig({ estimatedMinutes: { min: 20, max: 30 } })).estimatedMinutes).toEqual({ min: 20, max: 30 });
    expect(copyStudyConfiguration({ estimatedMinutes: { min: 30, max: 20 } }).estimatedMinutes).toBeUndefined();
  });
});

describe('medianInterviewMinutes', () => {
  const interview = (minutes: number, status: 'completed' | 'in_progress' = 'completed') => ({ status, createdAt: 0, completedAt: minutes * 60_000 });

  it('needs five completed interviews, then reports the median in whole minutes', () => {
    expect(medianInterviewMinutes([10, 12, 14, 16].map(m => interview(m)))).toBeNull();
    expect(medianInterviewMinutes([10, 12, 14, 16, 40].map(m => interview(m)))).toEqual({ minutes: 14, count: 5 });
    expect(medianInterviewMinutes([10, 12, 13, 14, 16, 40].map(m => interview(m)))).toEqual({ minutes: 14, count: 6 });
  });

  it('skips unfinished and implausible records', () => {
    const records = [...[10, 12, 14, 16].map(m => interview(m)), interview(11, 'in_progress'), interview(-1), interview(2000)];
    expect(medianInterviewMinutes(records)).toBeNull();
  });
});

describe('consent text durations', () => {
  it('finds durations the shown range does not cover, in several languages', () => {
    const shown = { min: 10, max: 15 };
    expect(consentDurationMismatches(['The interview takes approximately 15-20 minutes.'], shown)).toEqual(['15-20 minutes']);
    expect(consentDurationMismatches(['所要時間は約30分です。'], shown)).toEqual(['30分']);
    expect(consentDurationMismatches(['It takes 10 to 15 mins.'], shown)).toEqual([]);
    expect(consentDurationMismatches(['No duration here.'], shown)).toEqual([]);
  });
});

describe('participant wording', () => {
  it('formats a range or a single value', () => {
    expect(en.consent.estimatedTime(10, 15)).toBe('Estimated time: about 10–15 minutes');
    expect(en.consent.estimatedTime(5, 5)).toBe('Estimated time: about 5 minutes');
    expect(ja.consent.estimatedTime(10, 15)).toBe('所要時間の目安：約10〜15分');
  });
});

describe('EstimatedTimeSection', () => {
  const draft = (overrides: Record<string, unknown> = {}) => ({
    coreQuestions: questions(9), aiBehavior: 'standard', profileSchema: [card, text],
    consentText: 'Takes 30 minutes.', consentTranslations: {}, estimatedMinutes: undefined,
    setEstimatedMinutes: vi.fn(), ...overrides,
  });

  it('explains the calculation, warns about a mismatching consent text, and turns on an own estimate', () => {
    const value = draft();
    render(<EstimatedTimeSection draft={value as never} editing onEdit={vi.fn()} />);
    expect(screen.getByText('Calculated from your study: about 15 minutes')).toBeInTheDocument();
    expect(screen.getByText(/9 core questions, Standard mode, 1 choice card, 1 free-text profile question/)).toBeInTheDocument();
    expect(screen.getByText(/your consent text says “30 minutes”/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'Set my own estimate' }));
    expect(value.setEstimatedMinutes).toHaveBeenCalledWith({ min: 15, max: 15 });
  });

  it('edits the own range and flags an invalid one', () => {
    const value = draft({ estimatedMinutes: { min: 25, max: 20 } });
    render(<EstimatedTimeSection draft={value as never} editing onEdit={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent(/first no larger than the second/);
    fireEvent.change(screen.getByLabelText('Estimated time to (minutes)'), { target: { value: '30' } });
    expect(value.setEstimatedMinutes).toHaveBeenCalledWith({ min: 25, max: 30 });
    fireEvent.click(screen.getByRole('switch', { name: 'Set my own estimate' }));
    expect(value.setEstimatedMinutes).toHaveBeenLastCalledWith(undefined);
  });
});

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { makeStudyConfig } from '../fixtures/models';
import { useStore } from '@/store';
import { validateStudyConfig } from '@/lib/studyConfigValidation';
import { encodeChoiceAnswer, isChoiceField, normalizeProfileField } from '@/lib/profileChoices';
import { formatProfileFields } from '@/lib/prompts/interview';
import { buildGreetingPrompt } from '@/lib/prompts/greeting';
import { ProfileChoiceCard } from '@/components/ProfileChoiceCard';
import { en } from '@/lib/i18n/messages/en';
import type { ProfileField } from '@/types';

const interviewApiMock = vi.hoisted(() => ({
  getInterviewGreeting: vi.fn(),
  generateInterviewResponse: vi.fn(),
}));
vi.mock('@/services/interviewApi', () => interviewApiMock);
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

import InterviewChat from '@/components/InterviewChat';

const location: ProfileField = {
  id: 'location',
  label: 'Where are you based?',
  extractionHint: 'Prefecture',
  required: true,
  options: ['Hokkaido', 'Tokyo', 'Osaka'],
};
const role: ProfileField = { id: 'role', label: 'Current Role', extractionHint: 'Job title', required: true };

describe('choice answer encoding', () => {
  it('records the option text exactly, in the researcher order', () => {
    expect(encodeChoiceAnswer(location, ['Hokkaido'])).toBe('Hokkaido');
    const multiple = { ...location, allowMultiple: true, allowOther: true };
    expect(encodeChoiceAnswer(multiple, ['Osaka', 'Hokkaido'], ' Sapporo suburbs ')).toBe('Hokkaido; Osaka; Other: Sapporo suburbs');
  });

  it('ignores Other text unless the field allows Other, and returns null for no answer', () => {
    expect(encodeChoiceAnswer(location, [], 'Nagoya')).toBeNull();
    expect(encodeChoiceAnswer({ ...location, allowOther: true }, [], 'Nagoya')).toBe('Other: Nagoya');
    expect(encodeChoiceAnswer(location, ['Not an option'])).toBeNull();
  });

  it('normalizes a draft field: trims and de-duplicates choices, and drops choice settings with no choices', () => {
    expect(normalizeProfileField({ ...location, extractionHint: ' ', options: [' Tokyo ', '', 'Tokyo', 'Osaka'], allowOther: true, allowMultiple: false }))
      .toEqual({ id: 'location', label: 'Where are you based?', extractionHint: 'Where are you based?', required: true, options: ['Tokyo', 'Osaka'], allowOther: true });
    const free = normalizeProfileField({ ...role, options: ['  '], allowPreferNotToSay: true });
    expect(free).toEqual(role);
    expect(isChoiceField(free)).toBe(false);
  });
});

describe('study validation of choice settings', () => {
  it('accepts choice settings on a field with choices', () => {
    const config = makeStudyConfig({ profileSchema: [{ ...location, allowMultiple: true, allowOther: true, allowPreferNotToSay: true }] });
    expect(validateStudyConfig(config).ok).toBe(true);
  });

  it('rejects choice settings without choices, and non-boolean settings', () => {
    expect(validateStudyConfig(makeStudyConfig({ profileSchema: [{ ...role, allowOther: true }] })).ok).toBe(false);
    expect(validateStudyConfig(makeStudyConfig({
      profileSchema: [{ ...location, allowMultiple: 'yes' as unknown as boolean }],
    })).ok).toBe(false);
  });
});

describe('prompts', () => {
  it('tells the AI a choice field was answered on a card and leaves free-text fields alone', () => {
    const text = formatProfileFields([location, role], null);
    expect(text).toMatch(/- location .*ANSWERED ON A FORM CARD/);
    expect(text).not.toMatch(/- role .*ANSWERED ON A FORM CARD/);
  });

  it('does not ask the greeting to gather a choice field', () => {
    const prompt = buildGreetingPrompt(makeStudyConfig({ profileSchema: [location, role] }));
    expect(prompt).toContain('Profile info to gather first: current role');
    expect(prompt).not.toContain('where are you based');
  });
});

describe('ProfileChoiceCard', () => {
  it('submits a single choice exactly as written', () => {
    const onAnswer = vi.fn();
    render(<ProfileChoiceCard field={location} messages={en.interview.choice} onAnswer={onAnswer} />);
    const continueButton = screen.getByRole('button', { name: 'Continue' });
    expect(continueButton).toBeDisabled();
    fireEvent.click(screen.getByLabelText('Hokkaido'));
    fireEvent.click(continueButton);
    expect(onAnswer).toHaveBeenCalledWith('Hokkaido', 'extracted');
  });

  it('requires text for Other, supports several answers, and records Prefer not to say as refused', () => {
    const onAnswer = vi.fn();
    const field = { ...location, allowMultiple: true, allowOther: true, allowPreferNotToSay: true };
    const { unmount } = render(<ProfileChoiceCard field={field} messages={en.interview.choice} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByLabelText('Tokyo'));
    fireEvent.click(screen.getByLabelText('Other'));
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Your answer for Other'), { target: { value: 'Nagoya' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onAnswer).toHaveBeenLastCalledWith('Tokyo; Other: Nagoya', 'extracted');
    unmount();

    render(<ProfileChoiceCard field={field} messages={en.interview.choice} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByLabelText('Osaka'));
    fireEvent.click(screen.getByLabelText('Prefer not to say'));
    expect(screen.getByLabelText('Osaka')).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onAnswer).toHaveBeenLastCalledWith(null, 'refused');
  });

  it('offers Skip only for optional fields', () => {
    const { rerender } = render(<ProfileChoiceCard field={location} messages={en.interview.choice} onAnswer={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Skip this question' })).not.toBeInTheDocument();
    rerender(<ProfileChoiceCard field={{ ...location, required: false }} messages={en.interview.choice} onAnswer={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Skip this question' })).toBeInTheDocument();
  });
});

describe('InterviewChat with choice fields', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    interviewApiMock.getInterviewGreeting.mockResolvedValue('Welcome. What is your current role?');
    useStore.setState(useStore.getInitialState(), true);
    useStore.setState({
      studyConfig: makeStudyConfig({ id: 'study-choice', profileSchema: [location, role] }),
      participantProfile: {
        id: 'p-1',
        fields: [
          { fieldId: 'location', value: null, status: 'pending' },
          { fieldId: 'role', value: null, status: 'pending' },
        ],
        rawContext: '',
        timestamp: 1,
      },
      questionProgress: { questionsAsked: [], total: 1, currentPhase: 'background', isComplete: false },
      interviewHistory: [],
      contextEntries: [],
      isAiThinking: false,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the card before the greeting, saves the exact choice, then starts the AI greeting', async () => {
    render(<InterviewChat />);

    expect(screen.getByText('Before we start, a few quick questions about you.')).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Take as much space as you need.')).not.toBeInTheDocument();
    expect(interviewApiMock.getInterviewGreeting).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText('Hokkaido'));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() => expect(interviewApiMock.getInterviewGreeting).toHaveBeenCalledTimes(1));
    expect(useStore.getState().participantProfile?.fields.find(f => f.fieldId === 'location'))
      .toMatchObject({ value: 'Hokkaido', status: 'extracted' });
    expect(await screen.findByText('Welcome. What is your current role?')).toBeInTheDocument();
    // The card answer stays visible but never enters the transcript.
    expect(screen.getByText('Hokkaido')).toBeInTheDocument();
    expect(useStore.getState().interviewHistory.map(message => message.content)).toEqual(['Welcome. What is your current role?']);
  });

  it('never lets an AI profile update overwrite a card answer', async () => {
    useStore.setState((state) => ({
      participantProfile: {
        ...state.participantProfile!,
        fields: [
          { fieldId: 'location', value: 'Hokkaido', status: 'extracted' },
          { fieldId: 'role', value: null, status: 'pending' },
        ],
      },
      interviewHistory: [{ id: 'm-1', role: 'ai', content: 'Welcome. What is your current role?', timestamp: 1 }],
    }));
    interviewApiMock.generateInterviewResponse.mockResolvedValue({
      message: 'Thank you. Where do you work?',
      profileUpdates: [
        { fieldId: 'location', value: 'Sapporo', status: 'extracted' },
        { fieldId: 'role', value: 'Designer', status: 'extracted' },
      ],
      questionAddressed: null,
      phaseTransition: null,
      shouldConclude: false,
    });
    render(<InterviewChat />);

    fireEvent.change(screen.getByPlaceholderText('Take as much space as you need.'), { target: { value: 'I am a designer in Sapporo.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    await screen.findByText('Thank you. Where do you work?');
    const fields = useStore.getState().participantProfile!.fields;
    expect(fields.find(f => f.fieldId === 'location')).toMatchObject({ value: 'Hokkaido', status: 'extracted' });
    expect(fields.find(f => f.fieldId === 'role')).toMatchObject({ value: 'Designer', status: 'extracted' });
  });
});

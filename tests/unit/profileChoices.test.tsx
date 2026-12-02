import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { makeStudyConfig } from '../fixtures/models';
import { useStore } from '@/store';
import { validateStudyConfig } from '@/lib/studyConfigValidation';
import { choiceAnswersEventText, choiceFieldWarnings, decodeChoiceAnswer, encodeChoiceAnswer, isChoiceAnswersEvent, isChoiceField, normalizeProfileField } from '@/lib/profileChoices';
import { buildSynthesisPrompt } from '@/lib/prompts/synthesis';
import { formatProfileFields } from '@/lib/prompts/interview';
import { buildGreetingPrompt, GREETING_FOLLOWUPS } from '@/lib/prompts/greeting';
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

  it('makes the greeting lead into the cards without asking a question', () => {
    const prompt = buildGreetingPrompt(makeStudyConfig({ profileSchema: [location, role] }));
    expect(prompt).toContain('start with a few quick questions about them');
    expect(prompt).toContain('Do not ask any question yourself');
    expect(prompt).not.toContain('Profile info to gather first');
  });

  it('keeps the original greeting for a study without choice fields', () => {
    const prompt = buildGreetingPrompt(makeStudyConfig({ profileSchema: [role] }));
    expect(prompt).toContain('Profile info to gather first: current role');
    expect(prompt).toContain('Ask one open question.');
  });

  it('records card answers in the system event text', () => {
    const text = choiceAnswersEventText([location, role, { ...location, id: 'gender', label: 'Gender', allowPreferNotToSay: true }], {
      id: 'p', rawContext: '', timestamp: 1,
      fields: [
        { fieldId: 'location', value: 'Hokkaido', status: 'extracted' },
        { fieldId: 'gender', value: null, status: 'refused' },
      ],
    });
    expect(text).toContain('Where are you based?: Hokkaido; Gender: declined to answer');
    expect(text).not.toContain('Current Role');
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
    interviewApiMock.getInterviewGreeting.mockResolvedValue('Thank you for joining. Let us start with a few quick questions about you.');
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

  const aiTurn = (message: string, profileUpdates: { fieldId: string; value: string; status: 'extracted' }[] = []) => ({
    message,
    profileUpdates,
    questionAddressed: null,
    phaseTransition: null,
    shouldConclude: false,
  });

  it('greets first, then shows the card in the conversation, then the AI continues on its own', async () => {
    interviewApiMock.generateInterviewResponse.mockResolvedValue(aiTurn('Thanks. What is your current role?'));
    render(<InterviewChat />);

    expect(await screen.findByText('Thank you for joining. Let us start with a few quick questions about you.')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Where are you based?' })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Take as much space as you need.')).not.toBeInTheDocument();
    expect(interviewApiMock.generateInterviewResponse).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText('Hokkaido'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm answers' }));

    expect(await screen.findByText('Thanks. What is your current role?')).toBeInTheDocument();
    expect(interviewApiMock.generateInterviewResponse).toHaveBeenCalledTimes(1);
    const [sentHistory] = interviewApiMock.generateInterviewResponse.mock.calls[0];
    expect(sentHistory.map((message: { role: string }) => message.role)).toEqual(['ai', 'system']);
    expect(sentHistory[1].content).toContain('Where are you based?: Hokkaido');

    // The exact choice is in the profile; the event stays hidden; the answer stays visible.
    expect(useStore.getState().participantProfile?.fields.find(f => f.fieldId === 'location'))
      .toMatchObject({ value: 'Hokkaido', status: 'extracted' });
    expect(screen.queryByText(/answered the background questions/)).not.toBeInTheDocument();
    expect(screen.getByText('Hokkaido')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Take as much space as you need.')).toBeInTheDocument();
  });

  it('offers Try again when the AI cannot continue after the cards, and resends without a second event', async () => {
    interviewApiMock.generateInterviewResponse
      .mockRejectedValueOnce(new Error('provider down'))
      .mockResolvedValueOnce(aiTurn('Thanks. What is your current role?'));
    render(<InterviewChat />);
    await screen.findByText('Thank you for joining. Let us start with a few quick questions about you.');

    fireEvent.click(screen.getByLabelText('Tokyo'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm answers' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Thanks. What is your current role?')).toBeInTheDocument();
    expect(interviewApiMock.generateInterviewResponse).toHaveBeenCalledTimes(2);
    expect(useStore.getState().interviewHistory.filter(isChoiceAnswersEvent)).toHaveLength(1);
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
      interviewHistory: [
        { id: 'm-1', role: 'ai', content: 'Welcome.', timestamp: 1 },
        { id: 'msg-choice-answers-1', role: 'system', content: 'answered', timestamp: 2 },
        { id: 'm-2', role: 'ai', content: 'What is your current role?', timestamp: 3 },
      ],
    }));
    interviewApiMock.generateInterviewResponse.mockResolvedValue(aiTurn('Thank you. Where do you work?', [
      { fieldId: 'location', value: 'Sapporo', status: 'extracted' },
      { fieldId: 'role', value: 'Designer', status: 'extracted' },
    ]));
    render(<InterviewChat />);

    fireEvent.change(screen.getByPlaceholderText('Take as much space as you need.'), { target: { value: 'I am a designer in Sapporo.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    await screen.findByText('Thank you. Where do you work?');
    const fields = useStore.getState().participantProfile!.fields;
    expect(fields.find(f => f.fieldId === 'location')).toMatchObject({ value: 'Hokkaido', status: 'extracted' });
    expect(fields.find(f => f.fieldId === 'role')).toMatchObject({ value: 'Designer', status: 'extracted' });
  });
});

describe('setup warnings and answer decoding', () => {
  it('blocks ";" in multiple-answer choices, on the server too', () => {
    const field = { ...location, options: ['Tokyo; Osaka', 'Kyoto'], allowMultiple: true };
    expect(choiceFieldWarnings(field).blocking).toHaveLength(1);
    expect(validateStudyConfig(makeStudyConfig({ profileSchema: [field] })).ok).toBe(false);
    // A single-answer question may use ";" freely.
    expect(choiceFieldWarnings({ ...field, allowMultiple: false }).blocking).toHaveLength(0);
    expect(validateStudyConfig(makeStudyConfig({ profileSchema: [{ ...field, allowMultiple: false }] })).ok).toBe(true);
  });

  it('advises on duplicate Other / Prefer not to say and on required questions with no way out', () => {
    expect(choiceFieldWarnings({ ...location, options: ['Tokyo', 'Other (please say)'], allowOther: true }).advice.join(' ')).toMatch(/two "Other"/);
    expect(choiceFieldWarnings({ ...location, options: ['Tokyo', 'Prefer not to say'], allowPreferNotToSay: true }).advice.join(' ')).toMatch(/see it twice/);
    expect(choiceFieldWarnings(location).advice.join(' ')).toMatch(/cannot be skipped and has no "Other"/);
    expect(choiceFieldWarnings({ ...location, allowOther: true }).advice).toHaveLength(0);
    expect(choiceFieldWarnings({ ...location, required: false }).advice).toHaveLength(0);
  });

  it('decodes a stored answer back into the selection', () => {
    const multiple = { ...location, allowMultiple: true, allowOther: true, allowPreferNotToSay: true };
    expect(decodeChoiceAnswer(multiple, 'Hokkaido; Other: Nagoya', 'extracted')).toEqual({ selected: ['Hokkaido'], otherText: 'Nagoya', preferNot: false });
    expect(decodeChoiceAnswer(multiple, null, 'refused')).toEqual({ selected: [], otherText: '', preferNot: true });
    expect(decodeChoiceAnswer(location, 'Tokyo', 'extracted')).toEqual({ selected: ['Tokyo'], otherText: '', preferNot: false });
  });

  it('labels system events in the analysis prompt and the transcript download', () => {
    const history = [
      { id: 'a', role: 'ai' as const, content: 'Welcome.', timestamp: 1 },
      { id: 'msg-choice-answers-1', role: 'system' as const, content: 'answered cards', timestamp: 2 },
    ];
    const prompt = buildSynthesisPrompt(history, makeStudyConfig(), { timePerQuestion: [], editsPerQuestion: [], backtrackingEvents: [], totalDuration: 0 } as never, null);
    expect(prompt).toContain('TURN 2 · SYSTEM EVENT: answered cards');
  });
});

describe('changing a card answer', () => {
  const twoCards: ProfileField[] = [location, { ...location, id: 'gender', label: 'Gender', options: ['Female', 'Male'], allowPreferNotToSay: true }];

  beforeEach(() => {
    vi.clearAllMocks();
    interviewApiMock.getInterviewGreeting.mockResolvedValue('Hello and thank you.');
    interviewApiMock.generateInterviewResponse.mockResolvedValue({
      message: 'Thanks. What is your current role?', profileUpdates: [], questionAddressed: null, phaseTransition: null, shouldConclude: false,
    });
    useStore.setState(useStore.getInitialState(), true);
    useStore.setState({
      studyConfig: makeStudyConfig({ id: 'study-change', profileSchema: twoCards }),
      participantProfile: {
        id: 'p-2', rawContext: '', timestamp: 1,
        fields: [{ fieldId: 'location', value: null, status: 'pending' }, { fieldId: 'gender', value: null, status: 'pending' }],
      },
      questionProgress: { questionsAsked: [], total: 1, currentPhase: 'background', isComplete: false },
      interviewHistory: [],
      contextEntries: [],
      isAiThinking: false,
    });
  });

  it('reopens an earlier card with its answer selected while later cards are still open, and Cancel keeps it', async () => {
    render(<InterviewChat />);
    await screen.findByText('Hello and thank you.');
    fireEvent.click(screen.getByLabelText('Hokkaido'));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('group', { name: 'Gender' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Change: Where are you based?' }));
    expect(screen.getByLabelText('Hokkaido')).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('group', { name: 'Gender' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Change: Where are you based?' }));
    fireEvent.click(screen.getByLabelText('Osaka'));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(useStore.getState().participantProfile!.fields.find(f => f.fieldId === 'location')!.value).toBe('Osaka');
    // Back to the card that was still waiting; the AI has not been asked yet.
    expect(screen.getByRole('group', { name: 'Gender' })).toBeInTheDocument();
    expect(interviewApiMock.generateInterviewResponse).not.toHaveBeenCalled();
  });

  it('says on the last card that answers lock, then locks them once the interview continues', async () => {
    render(<InterviewChat />);
    await screen.findByText('Hello and thank you.');
    // Not the last card: no lock notice yet.
    expect(screen.queryByText("Answers can't be changed after this.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Hokkaido'));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    // The last card carries the notice above a renamed button, tied to it.
    const notice = screen.getByText("Answers can't be changed after this.");
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm answers' })).toHaveAttribute('aria-describedby', notice.id);
    fireEvent.click(screen.getByLabelText('Prefer not to say'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm answers' }));
    await screen.findByText('Thanks. What is your current role?');

    // Locked: no Change links, a lock explained to screen readers and on hover.
    expect(screen.queryByRole('button', { name: /^Change:/ })).not.toBeInTheDocument();
    const locks = screen.getAllByText('Locked once the interview started');
    expect(locks).toHaveLength(2);
    expect(locks[0].parentElement).toHaveAttribute('title', 'Locked once the interview started');
    // Exactly one hidden event, carrying the final answers.
    const events = useStore.getState().interviewHistory.filter(message => message.role === 'system');
    expect(events).toHaveLength(1);
    expect(events[0].content).toContain('Gender: declined to answer');
  });
});

describe('Required toggle in setup', () => {
  it('one Required switch beside each question sets whether it can be skipped', async () => {
    const { ProfileFieldsSection } = await import('@/components/studySetup/ProfileFieldsSection');
    const updateProfileField = vi.fn();
    const draft = { profileSchema: [location], updateProfileField, addProfileField: vi.fn(), removeProfileField: vi.fn(), toggleFieldRequired: vi.fn() };
    render(<ProfileFieldsSection draft={draft as never} editing onEdit={vi.fn()} />);
    const toggle = screen.getByRole('switch', { name: 'Required: Where are you based?' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(toggle).toHaveAttribute('title', 'Participants must answer this card.');
    expect(screen.queryByRole('radio', { name: /Optional/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /skip/i })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(updateProfileField).toHaveBeenCalledWith('location', { required: false });
  });
});

describe('greeting mentions follow-up questions', () => {
  it('tells participants there may be follow-ups beyond the main questions, with or without cards', () => {
    for (const profileSchema of [[location, role], [role]]) {
      const prompt = buildGreetingPrompt(makeStudyConfig({ profileSchema }));
      expect(prompt).toContain(GREETING_FOLLOWUPS);
      expect(prompt.indexOf(GREETING_FOLLOWUPS)).toBeGreaterThan(prompt.indexOf('main questions to explore'));
    }
  });
});

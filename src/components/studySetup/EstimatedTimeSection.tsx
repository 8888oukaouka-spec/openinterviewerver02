import { Switch } from '@/components/ui';
import {
  calculateEstimatedMinutes,
  consentDurationMismatches,
  isValidMinutesRange,
  MAX_ESTIMATED_MINUTES,
  type MinutesRange,
} from '@/lib/estimatedTime';
import { isChoiceField } from '@/lib/profileChoices';
import { Section } from './Section';
import type { StudyDraft } from './useStudyDraft';

const MODE_NAMES = { structured: 'Structured', standard: 'Standard', exploratory: 'Exploratory' } as const;

export const formatMinutesRange = ({ min, max }: MinutesRange) =>
  min === max ? `about ${min} minutes` : `about ${min}–${max} minutes`;

export interface EstimatedTimeSectionProps {
  draft: StudyDraft;
  editing: boolean;
  onEdit: () => void;
}

export function EstimatedTimeSection({ draft, editing, onEdit }: EstimatedTimeSectionProps) {
  const calculated = calculateEstimatedMinutes(draft);
  const override = draft.estimatedMinutes;
  const overrideValid = override === undefined || isValidMinutesRange(override);
  const shown = override && overrideValid ? override : calculated;

  const coreCount = draft.coreQuestions.filter(question => question.trim()).length;
  const cardCount = draft.profileSchema.filter(isChoiceField).length;
  const textCount = draft.profileSchema.length - cardCount;
  const basis = [
    `${coreCount} core question${coreCount === 1 ? '' : 's'}`,
    `${MODE_NAMES[draft.aiBehavior] ?? 'Standard'} mode`,
    cardCount ? `${cardCount} choice card${cardCount === 1 ? '' : 's'}` : null,
    textCount ? `${textCount} free-text profile question${textCount === 1 ? '' : 's'}` : null,
  ].filter(Boolean).join(', ');

  const consentTexts = [draft.consentText, ...Object.values(draft.consentTranslations)].filter((text): text is string => Boolean(text));
  const mismatches = consentDurationMismatches(consentTexts, shown);
  const mismatchNote = mismatches.length > 0 ? (
    <p className="font-sans text-[13px] leading-[20px] text-ink-700">
      Note: your consent text says {mismatches.map(text => `“${text}”`).join(', ')}, but participants are shown {formatMinutesRange(shown)}. Consider aligning them.
    </p>
  ) : null;

  const setBound = (key: keyof MinutesRange, raw: string) => {
    const value = raw === '' ? Number.NaN : Number(raw);
    draft.setEstimatedMinutes({ ...(override ?? calculated), [key]: value });
  };

  return (
    <Section
      id="estimated-time"
      label="Estimated Time"
      editing={editing}
      onEdit={onEdit}
      description="Shown to participants on the consent page."
      read={
        <div className="space-y-1">
          <div className="font-sans text-[15px] text-ink-900">
            {formatMinutesRange(shown)}{' '}
            <span className="text-[13px] text-ink-500">{override && overrideValid ? '(set by you)' : '(calculated)'}</span>
          </div>
          {mismatchNote}
        </div>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1">
          <p className="font-sans text-[15px] text-ink-900">Calculated from your study: {formatMinutesRange(calculated)}</p>
          <p className="font-sans text-[13px] leading-[20px] text-ink-500">
            Based on {basis}, at about 45 seconds per question and answer, plus follow-ups and the closing questions.
          </p>
        </div>

        <Switch
          checked={override !== undefined}
          onCheckedChange={(on) => draft.setEstimatedMinutes(on ? { ...calculated } : undefined)}
        >
          Set my own estimate
        </Switch>

        {override !== undefined && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 font-sans text-[15px] text-ink-900">
              <span>About</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_ESTIMATED_MINUTES}
                step={1}
                value={Number.isNaN(override.min) ? '' : override.min}
                onChange={(e) => setBound('min', e.target.value)}
                aria-label="Estimated time from (minutes)"
                className="w-20 rounded-sm border border-ink-300 bg-paper-2 px-3 py-2 text-ink-900"
              />
              <span>to</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_ESTIMATED_MINUTES}
                step={1}
                value={Number.isNaN(override.max) ? '' : override.max}
                onChange={(e) => setBound('max', e.target.value)}
                aria-label="Estimated time to (minutes)"
                className="w-20 rounded-sm border border-ink-300 bg-paper-2 px-3 py-2 text-ink-900"
              />
              <span>minutes</span>
            </div>
            {!overrideValid && (
              <p role="alert" className="font-sans text-[13px] text-error">
                Use whole minutes between 1 and {MAX_ESTIMATED_MINUTES}, with the first no larger than the second. For a single value, enter it twice.
              </p>
            )}
          </div>
        )}

        {mismatchNote}
      </div>
    </Section>
  );
}

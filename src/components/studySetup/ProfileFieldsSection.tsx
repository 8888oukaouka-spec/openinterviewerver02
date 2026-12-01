import { Button, Coordinate, Icon } from '@/components/ui';
import { cn } from '@/lib/cn';
import { choiceFieldWarnings, isChoiceField } from '@/lib/profileChoices';
import { ProfileField } from '@/types';
import { Section } from './Section';
import type { StudyDraft } from './useStudyDraft';

/** Same bound as the server-side study validation. */
const MAX_CHOICES = 20;

const CHOICE_SETTINGS: { key: 'allowMultiple' | 'allowOther' | 'allowPreferNotToSay'; label: string }[] = [
  { key: 'allowMultiple', label: 'Allow multiple answers' },
  { key: 'allowOther', label: 'Add "Other" (participant types their own answer)' },
  { key: 'allowPreferNotToSay', label: 'Add "Prefer not to say"' },
];

function choiceSummary(field: ProfileField): string {
  const extras = [
    field.allowOther ? 'Other' : null,
    field.allowPreferNotToSay ? 'Prefer not to say' : null,
  ].filter(Boolean);
  return [...(field.options ?? []), ...extras].join(' · ');
}

function ChoiceEditor({ field, draft }: { field: ProfileField; draft: StudyDraft }) {
  const options = field.options ?? [];
  const setOptions = (next: string[]) => draft.updateProfileField(field.id, { options: next });
  const warnings = choiceFieldWarnings(field);

  return (
    <div className="space-y-3 border-l-2 border-ink-300 pl-3">
      <div className="space-y-2">
        {options.map((option, index) => (
          <div key={index} className="flex items-center gap-2">
            <input
              type="text"
              value={option}
              onChange={(e) => setOptions(options.map((o, i) => (i === index ? e.target.value : o)))}
              placeholder={`Choice ${index + 1} (e.g., ${index === 0 ? 'Hokkaido' : 'Tokyo'})`}
              aria-label={`Choice ${index + 1} for ${field.label || 'profile field'}`}
              className="w-full bg-paper-2 border border-ink-300 rounded-sm px-3 py-2 text-ink-900 font-sans text-[13px]"
            />
            <button
              type="button"
              onClick={() => setOptions(options.filter((_, i) => i !== index))}
              disabled={options.length <= 1}
              className="min-h-11 min-w-11 inline-flex items-center justify-center text-ink-500 hover:text-error disabled:opacity-30"
              aria-label={`Remove choice ${index + 1}`}
            >
              <Icon name="close" />
            </button>
          </div>
        ))}
        {options.length < MAX_CHOICES && (
          <Button variant="quiet" onClick={() => setOptions([...options, ''])} className="px-3 py-1 text-[13px]">
            + Add choice
          </Button>
        )}
      </div>
      <div>
        {CHOICE_SETTINGS.map(({ key, label }) => (
          <label key={key} className="flex min-h-11 items-center gap-2 font-sans text-[13px] text-ink-900">
            <input
              type="checkbox"
              checked={field[key] === true}
              onChange={(e) => draft.updateProfileField(field.id, { [key]: e.target.checked })}
            />
            {label}
          </label>
        ))}
        {/* Same setting as the REQ/OPT badge, worded as the participant sees it. */}
        <label className="flex min-h-11 items-center gap-2 font-sans text-[13px] text-ink-900">
          <input
            type="checkbox"
            checked={!field.required}
            onChange={(e) => draft.updateProfileField(field.id, { required: !e.target.checked })}
          />
          Participants can skip this question (shows a Skip link)
        </label>
      </div>
      {(warnings.blocking.length > 0 || warnings.advice.length > 0) && (
        <ul className="space-y-1 font-sans text-[13px] leading-[20px]">
          {warnings.blocking.map(message => (
            <li key={message} role="alert" className="text-error">{message}</li>
          ))}
          {warnings.advice.map(message => (
            <li key={message} className="text-ink-700">Note: {message}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Common profile field presets
export const PROFILE_PRESETS: ProfileField[] = [
  { id: 'role', label: 'Current Role', extractionHint: 'Their job title or position', required: true },
  { id: 'industry', label: 'Industry', extractionHint: 'The industry they work in', required: false },
  { id: 'experience', label: 'Years of Experience', extractionHint: 'How many years in their field', required: false },
  { id: 'team_size', label: 'Team Size', extractionHint: 'Size of team they work with', required: false },
  { id: 'location', label: 'Location', extractionHint: 'Where they are based (city/region)', required: false }
];

export interface ProfileFieldsSectionProps {
  draft: StudyDraft;
  editing: boolean;
  onEdit: () => void;
}

export function ProfileFieldsSection({ draft, editing, onEdit }: ProfileFieldsSectionProps) {
  const availablePresets = PROFILE_PRESETS.filter(
    preset => !draft.profileSchema.some(f => f.id === preset.id)
  );

  return (
    <Section
      id="profile-fields"
      label="Profile Fields"
      editing={editing}
      onEdit={onEdit}
      action={
        <Button variant="quiet" onClick={() => draft.addProfileField()} className="text-[13px]">
          Add Custom
        </Button>
      }
      description="Information to gather about participants during the interview"
      read={
        draft.profileSchema.length === 0 ? (
          <p className="text-[13px] text-ink-500">No profile fields.</p>
        ) : (
          <div>
            {draft.profileSchema.map((field) => (
              <div key={field.id} className="border-b border-ink-300 py-3">
                <div className="font-sans text-[15px] text-ink-900">{field.label}</div>
                {isChoiceField(field) ? (
                  <div className="font-sans text-[13px] text-ink-500">
                    {field.allowMultiple ? 'Choices, multiple answers: ' : 'Choices: '}
                    {choiceSummary(field)}
                    {field.required ? '' : ' · can be skipped'}
                  </div>
                ) : field.extractionHint ? (
                  <div className="font-sans text-[13px] text-ink-500">{field.extractionHint}</div>
                ) : null}
                <Coordinate
                  className={cn(
                    'mt-1 inline-block rounded-sm border border-ink-300 px-2 py-1',
                    field.required ? 'border-ink-500 text-ink-900' : 'text-ink-500'
                  )}
                >
                  {field.required ? 'REQ' : 'OPT'}
                </Coordinate>
              </div>
            ))}
          </div>
        )
      }
    >
      {availablePresets.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Coordinate>Quick add:</Coordinate>
          {availablePresets.map(preset => (
            <Button
              key={preset.id}
              variant="quiet"
              onClick={() => draft.addProfileField(preset)}
              className="px-3 py-1 text-[13px]"
            >
              + {preset.label}
            </Button>
          ))}
        </div>
      )}

      <div>
        {draft.profileSchema.map((field) => (
          <div key={field.id} className="border-b border-ink-200 py-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <div className="flex-1 space-y-2">
                <input
                  type="text"
                  value={field.label}
                  onChange={(e) => draft.updateProfileField(field.id, { label: e.target.value })}
                  placeholder={isChoiceField(field) ? 'Question shown to participants (e.g., Where are you based?)' : 'Field label (e.g., Current Role)'}
                  className="w-full bg-paper-2 border border-ink-300 rounded-sm px-3 py-2 text-ink-900 font-sans text-[13px]"
                />
                <div role="radiogroup" aria-label={`Answer type for ${field.label || 'profile field'}`} className="flex flex-wrap gap-2">
                  {([
                    ['text', 'Free text (AI asks)'],
                    ['choice', 'Choices (participant picks)'],
                  ] as const).map(([kind, label]) => {
                    const selected = (kind === 'choice') === isChoiceField(field);
                    return (
                      <button
                        key={kind}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => {
                          if (selected) return;
                          draft.updateProfileField(field.id, kind === 'choice'
                            ? { options: [''] }
                            : { options: undefined, allowMultiple: undefined, allowOther: undefined, allowPreferNotToSay: undefined });
                        }}
                        className={cn(
                          'min-h-11 rounded-sm border px-3 py-1 font-sans text-[13px]',
                          selected ? 'border-ink-900 text-ink-900' : 'border-ink-300 text-ink-500 hover:text-ink-900'
                        )}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                {isChoiceField(field) ? (
                  <ChoiceEditor field={field} draft={draft} />
                ) : (
                  <input
                    type="text"
                    value={field.extractionHint}
                    onChange={(e) => draft.updateProfileField(field.id, { extractionHint: e.target.value })}
                    placeholder="Hint for AI (e.g., Their job title or position)"
                    className="w-full bg-paper-2 border border-ink-300 rounded-sm px-3 py-2 text-ink-900 font-sans text-[13px]"
                  />
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => draft.toggleFieldRequired(field.id)}
                  title={field.required ? 'Required field' : 'Optional field'}
                >
                  <Coordinate
                    className={cn(
                      'rounded-sm border border-ink-300 px-2 py-1',
                      field.required ? 'border-ink-500 text-ink-900' : 'text-ink-500'
                    )}
                  >
                    {field.required ? 'REQ' : 'OPT'}
                  </Coordinate>
                </button>
                <button
                  type="button"
                  onClick={() => draft.removeProfileField(field.id)}
                  className="min-h-11 min-w-11 inline-flex items-center justify-center text-ink-500 hover:text-error"
                  aria-label={`Remove ${field.label || 'profile field'}`}
                >
                  <Icon name="close" />
                </button>
              </div>
            </div>
          </div>
        ))}

        {draft.profileSchema.length === 0 && (
          <p className="py-4 text-[13px] text-ink-500">
            No profile fields yet. Add some above to gather participant information.
          </p>
        )}
      </div>
    </Section>
  );
}

'use client';

import { useState } from 'react';
import { Button, Icon } from '@/components/ui';
import { encodeChoiceAnswer } from '@/lib/profileChoices';
import type { Messages } from '@/lib/i18n/messages/en';
import type { ProfileField, ProfileFieldStatus } from '@/types';

export interface ProfileChoiceCardProps {
  field: ProfileField;
  messages: Messages['interview']['choice'];
  disabled?: boolean;
  /** A previous answer to start from when the participant changes it. */
  initial?: { selected: string[]; otherText: string; preferNot: boolean };
  /** Shown as Cancel while changing an earlier answer. */
  onCancel?: () => void;
  /** The final card: say quietly that answers lock once it is submitted. */
  locksAnswers?: boolean;
  onAnswer: (value: string | null, status: Extract<ProfileFieldStatus, 'extracted' | 'refused'>) => void;
}

/**
 * One researcher-defined choice question. The answer is recorded as the
 * option text exactly as written (see encodeChoiceAnswer), never reworded.
 */
export function ProfileChoiceCard({ field, messages, disabled = false, initial, onCancel, locksAnswers = false, onAnswer }: ProfileChoiceCardProps) {
  const [selected, setSelected] = useState<string[]>(initial?.selected ?? []);
  const [otherSelected, setOtherSelected] = useState(Boolean(initial?.otherText));
  const [otherText, setOtherText] = useState(initial?.otherText ?? '');
  const [preferNot, setPreferNot] = useState(initial?.preferNot ?? false);

  const multiple = field.allowMultiple === true;
  const inputType = multiple ? 'checkbox' : 'radio';
  const groupName = `profile-choice-${field.id}`;

  const toggleOption = (option: string) => {
    setPreferNot(false);
    if (multiple) {
      setSelected(current => current.includes(option) ? current.filter(o => o !== option) : [...current, option]);
    } else {
      setSelected([option]);
      setOtherSelected(false);
    }
  };

  const toggleOther = () => {
    setPreferNot(false);
    if (multiple) {
      setOtherSelected(current => !current);
    } else {
      setSelected([]);
      setOtherSelected(true);
    }
  };

  // "Prefer not to say" excludes every other answer.
  const choosePreferNot = () => {
    setSelected([]);
    setOtherSelected(false);
    setPreferNot(current => (multiple ? !current : true));
  };

  const value = encodeChoiceAnswer(field, selected, otherSelected ? otherText : undefined);
  const otherIncomplete = otherSelected && !otherText.trim();
  const canContinue = !disabled && (preferNot || (value !== null && !otherIncomplete));

  const submit = () => {
    if (!canContinue) return;
    if (preferNot) onAnswer(null, 'refused');
    else onAnswer(value, 'extracted');
  };

  const optionClass = 'flex min-h-11 cursor-pointer items-center gap-3 font-sans text-[16px] leading-[24px] text-ink-900';

  return (
    <form
      className="space-y-4 rounded-sm border border-ink-300 bg-paper-1 px-4 py-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <fieldset disabled={disabled} className="space-y-1">
        <legend className="mb-1 font-sans text-[16px] leading-[26px] font-semibold text-ink-900">{field.label}</legend>
        <p className="mb-2 text-[13px] text-ink-500">{multiple ? messages.pickMany : messages.pickOne}</p>
        {(field.options ?? []).map(option => (
          <label key={option} className={optionClass}>
            <input
              type={inputType}
              name={groupName}
              checked={selected.includes(option)}
              onChange={() => toggleOption(option)}
              className="size-4 accent-action"
            />
            {option}
          </label>
        ))}
        {field.allowOther && (
          <>
            <label className={optionClass}>
              <input
                type={inputType}
                name={groupName}
                checked={otherSelected}
                onChange={toggleOther}
                className="size-4 accent-action"
              />
              {messages.other}
            </label>
            {otherSelected && (
              <input
                type="text"
                value={otherText}
                onChange={(event) => setOtherText(event.target.value)}
                aria-label={messages.otherLabel}
                maxLength={200}
                autoFocus
                className="ml-7 w-[calc(100%-1.75rem)] rounded-sm border border-ink-300 bg-paper-2 px-3 py-2 font-sans text-[16px] text-ink-900"
              />
            )}
          </>
        )}
        {field.allowPreferNotToSay && (
          <label className={optionClass}>
            <input
              type={inputType}
              name={groupName}
              checked={preferNot}
              onChange={choosePreferNot}
              className="size-4 accent-action"
            />
            {messages.preferNotToSay}
          </label>
        )}
      </fieldset>
      {locksAnswers && (
        <p
          id={`${groupName}-lock`}
          className="flex items-center gap-2 border-t border-ink-200 pt-3 font-sans text-[15px] leading-[24px] text-ink-700"
        >
          <Icon name="lock" />
          {messages.lockNotice}
        </p>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-x-4">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={disabled}
              className="min-h-11 text-left text-[13px] text-ink-500 underline-offset-2 hover:text-ink-700 hover:underline disabled:opacity-50"
            >
              {messages.cancel}
            </button>
          )}
          {!field.required && (
            <button
              type="button"
              onClick={() => onAnswer(null, 'refused')}
              disabled={disabled}
              className="min-h-11 text-left text-[13px] text-ink-500 underline-offset-2 hover:text-ink-700 hover:underline disabled:opacity-50"
            >
              {messages.skip}
            </button>
          )}
        </div>
        <Button
          type="submit"
          variant="primary"
          disabled={!canContinue}
          aria-describedby={locksAnswers ? `${groupName}-lock` : undefined}
          className="min-h-11 w-full sm:w-auto"
        >
          {locksAnswers ? messages.confirm : messages.continue}
        </Button>
      </div>
    </form>
  );
}

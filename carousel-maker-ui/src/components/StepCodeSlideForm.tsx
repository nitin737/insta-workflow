import { useState } from 'react';
import type { StepCodeSlideBlock } from '../types/carousel';
import {
  STEP_CODE_MAX_INSTRUCTION_CHARS,
  STEP_CODE_MAX_STEP,
  STEP_CODE_MIN_STEP,
} from '../utils/slideBlockAdapter';

export interface StepCodeSlideFormProps {
  idPrefix: string;
  block: StepCodeSlideBlock;
  onChange: (next: StepCodeSlideBlock) => void;
}

const LANGUAGE_OPTIONS = ['go', 'bash', 'python', 'typescript', 'javascript', 'rust', 'java', 'sql', 'yaml'] as const;

export default function StepCodeSlideForm({
  idPrefix,
  block,
  onChange,
}: StepCodeSlideFormProps) {
  const fieldId = (name: string) => `${idPrefix}-step-code-${name}`;
  const propStep =
    typeof block.stepNumber === 'number' && Number.isInteger(block.stepNumber)
      ? Math.min(STEP_CODE_MAX_STEP, Math.max(STEP_CODE_MIN_STEP, block.stepNumber))
      : 1;
  const [stepDraft, setStepDraft] = useState<string>(String(propStep));
  const [isEditingStep, setIsEditingStep] = useState(false);
  const displayedStep = isEditingStep ? stepDraft : String(propStep);
  const instructionLen = typeof block.instruction === 'string' ? block.instruction.length : 0;

  return (
    <div className="form-fields-stack">
      <div className="form-row-2">
        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('stepNumber')}>
            Step Number ({STEP_CODE_MIN_STEP}–{STEP_CODE_MAX_STEP})
          </label>
          <input
            id={fieldId('stepNumber')}
            type="number"
            min={STEP_CODE_MIN_STEP}
            max={STEP_CODE_MAX_STEP}
            step={1}
            className="channel-handle-input form-input-compact"
            value={displayedStep}
            onFocus={() => {
              setStepDraft(String(propStep));
              setIsEditingStep(true);
            }}
            onChange={(e) => {
              const rawStr = e.target.value;
              setStepDraft(rawStr);
              if (rawStr.trim() === '') return;
              const parsed = Number(rawStr);
              if (
                Number.isInteger(parsed) &&
                parsed >= STEP_CODE_MIN_STEP &&
                parsed <= STEP_CODE_MAX_STEP
              ) {
                onChange({ ...block, stepNumber: parsed });
              }
            }}
            onBlur={() => {
              setIsEditingStep(false);
              const parsed = Number(stepDraft);
              const clamped = Number.isFinite(parsed) && stepDraft.trim() !== ''
                ? Math.min(STEP_CODE_MAX_STEP, Math.max(STEP_CODE_MIN_STEP, Math.round(parsed)))
                : STEP_CODE_MIN_STEP;
              setStepDraft(String(clamped));
              if (clamped !== block.stepNumber) {
                onChange({ ...block, stepNumber: clamped });
              }
            }}
          />
        </div>
        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('language')}>
            Language
          </label>
          <select
            id={fieldId('language')}
            className="channel-handle-input channel-handle-input--select form-input-compact"
            value={block.language ?? 'go'}
            onChange={(e) => onChange({ ...block, language: e.target.value })}
          >
            {LANGUAGE_OPTIONS.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="form-field">
        <label className="caption-field-label" htmlFor={fieldId('headline')}>
          Headline
        </label>
        <input
          id={fieldId('headline')}
          type="text"
          className="channel-handle-input form-input-compact"
          value={block.headline ?? ''}
          onChange={(e) => onChange({ ...block, headline: e.target.value })}
          placeholder="Configure HTTP Client Timeout"
          autoComplete="off"
        />
      </div>

      <div className="form-field">
        <div className="panel-label-row">
          <label className="caption-field-label" htmlFor={fieldId('instruction')}>
            Instruction
          </label>
          <span className="caption-field-hint">
            {instructionLen}/{STEP_CODE_MAX_INSTRUCTION_CHARS}
          </span>
        </div>
        <textarea
          id={fieldId('instruction')}
          rows={2}
          maxLength={STEP_CODE_MAX_INSTRUCTION_CHARS}
          className="channel-handle-input form-textarea-compact"
          value={block.instruction ?? ''}
          onChange={(e) => onChange({ ...block, instruction: e.target.value })}
          placeholder="Explain what this step accomplishes in 1–2 lines…"
        />
      </div>

      <div className="form-field">
        <label className="caption-field-label" htmlFor={fieldId('code')}>
          Code Snippet (recommended ≤ 14 lines)
        </label>
        <textarea
          id={fieldId('code')}
          rows={6}
          spellCheck={false}
          className="channel-handle-input form-code-textarea"
          value={block.code ?? ''}
          onChange={(e) => onChange({ ...block, code: e.target.value })}
          placeholder="client := &http.Client{Timeout: 5 * time.Second}"
        />
      </div>

      <div className="form-field">
        <label className="caption-field-label" htmlFor={fieldId('note')}>
          Tip / Note (optional)
        </label>
        <input
          id={fieldId('note')}
          type="text"
          className="channel-handle-input form-input-compact"
          value={block.note ?? ''}
          onChange={(e) => onChange({ ...block, note: e.target.value })}
          placeholder="Short gotcha or production tip…"
          autoComplete="off"
        />
      </div>

      <div className="form-field">
        <label className="caption-field-label" htmlFor={fieldId('bg')}>
          Background Image Path
        </label>
        <input
          id={fieldId('bg')}
          type="text"
          className="channel-handle-input form-input-compact"
          value={block.backgroundImage ?? ''}
          onChange={(e) => onChange({ ...block, backgroundImage: e.target.value })}
          placeholder="/background.png"
          autoComplete="off"
        />
      </div>
    </div>
  );
}

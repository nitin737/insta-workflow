import { NumberInput, Select, SimpleGrid, Stack, Text, Textarea, TextInput } from '@mantine/core';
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
  const instructionLen = typeof block.instruction === 'string' ? block.instruction.length : 0;

  return (
    <Stack gap="sm">
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
        <NumberInput
          id={fieldId('stepNumber')}
          label={`Step Number (${STEP_CODE_MIN_STEP}–${STEP_CODE_MAX_STEP})`}
          size="xs"
          min={STEP_CODE_MIN_STEP}
          max={STEP_CODE_MAX_STEP}
          step={1}
          allowDecimal={false}
          clampBehavior="blur"
          value={propStep}
          onChange={(val) => {
            if (typeof val === 'number' && Number.isInteger(val)) {
              const clamped = Math.min(STEP_CODE_MAX_STEP, Math.max(STEP_CODE_MIN_STEP, val));
              onChange({ ...block, stepNumber: clamped });
            }
          }}
        />
        <Select
          id={fieldId('language')}
          label="Language"
          size="xs"
          allowDeselect={false}
          value={block.language ?? 'go'}
          data={[...LANGUAGE_OPTIONS]}
          onChange={(val) => {
            if (val) onChange({ ...block, language: val });
          }}
        />
      </SimpleGrid>

      <TextInput
        id={fieldId('headline')}
        label="Headline"
        size="xs"
        value={block.headline ?? ''}
        onChange={(e) => onChange({ ...block, headline: e.currentTarget.value })}
        placeholder="Configure HTTP Client Timeout"
        autoComplete="off"
      />

      <div>
        <div className="panel-label-row">
          <Text component="label" size="xs" fw={600} htmlFor={fieldId('instruction')}>
            Instruction
          </Text>
          <span className="caption-field-hint">
            {instructionLen}/{STEP_CODE_MAX_INSTRUCTION_CHARS}
          </span>
        </div>
        <Textarea
          id={fieldId('instruction')}
          size="xs"
          autosize
          minRows={2}
          maxLength={STEP_CODE_MAX_INSTRUCTION_CHARS}
          value={block.instruction ?? ''}
          onChange={(e) => onChange({ ...block, instruction: e.currentTarget.value })}
          placeholder="Explain what this step accomplishes in 1–2 lines…"
        />
      </div>

      <Textarea
        id={fieldId('code')}
        label="Code Snippet (recommended ≤ 14 lines)"
        size="xs"
        autosize
        minRows={6}
        spellCheck={false}
        styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }}
        value={block.code ?? ''}
        onChange={(e) => onChange({ ...block, code: e.currentTarget.value })}
        placeholder="client := &http.Client{Timeout: 5 * time.Second}"
      />

      <TextInput
        id={fieldId('note')}
        label="Tip / Note (optional)"
        size="xs"
        value={block.note ?? ''}
        onChange={(e) => onChange({ ...block, note: e.currentTarget.value })}
        placeholder="Short gotcha or production tip…"
        autoComplete="off"
      />

      <TextInput
        id={fieldId('bg')}
        label="Background Image Path"
        size="xs"
        value={block.backgroundImage ?? ''}
        onChange={(e) => onChange({ ...block, backgroundImage: e.currentTarget.value })}
        placeholder="/background.png"
        autoComplete="off"
      />
    </Stack>
  );
}

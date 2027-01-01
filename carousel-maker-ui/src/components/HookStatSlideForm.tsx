import { Select, SimpleGrid, Stack, Text, Textarea, TextInput } from '@mantine/core';
import type { HookStatSlideBlock, HookStatVariant } from '../types/carousel';
import { HOOK_STAT_MAX_VALUE_CHARS } from '../utils/slideBlockAdapter';

export interface HookStatSlideFormProps {
  idPrefix: string;
  block: HookStatSlideBlock;
  onChange: (next: HookStatSlideBlock) => void;
}

export default function HookStatSlideForm({
  idPrefix,
  block,
  onChange,
}: HookStatSlideFormProps) {
  const fieldId = (name: string) => `${idPrefix}-hook-stat-${name}`;
  const variant: HookStatVariant =
    typeof block.variant === 'string' && block.variant.trim().toLowerCase() === 'quote'
      ? 'quote'
      : 'stat';
  const valueLen = typeof block.value === 'string' ? block.value.length : 0;

  return (
    <Stack gap="sm">
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
        <Select
          id={fieldId('variant')}
          label="Variant"
          size="xs"
          allowDeselect={false}
          value={variant}
          data={[
            { value: 'stat', label: 'Stat Callout' },
            { value: 'quote', label: 'Quote Callout' },
          ]}
          onChange={(val) =>
            onChange({
              ...block,
              variant: val === 'quote' ? 'quote' : 'stat',
            })
          }
        />
        <TextInput
          id={fieldId('kicker')}
          label="Kicker (optional)"
          size="xs"
          value={block.kicker ?? ''}
          onChange={(e) => onChange({ ...block, kicker: e.currentTarget.value })}
          placeholder="BENCHMARK"
          autoComplete="off"
        />
      </SimpleGrid>

      <div>
        <div className="panel-label-row">
          <Text component="label" size="xs" fw={600} htmlFor={fieldId('value')}>
            {variant === 'quote' ? 'Quote' : 'Metric / Value'}
          </Text>
          <span className="caption-field-hint">
            {valueLen}/{HOOK_STAT_MAX_VALUE_CHARS}
          </span>
        </div>
        <Textarea
          id={fieldId('value')}
          size="xs"
          autosize
          minRows={variant === 'quote' ? 3 : 2}
          maxLength={HOOK_STAT_MAX_VALUE_CHARS}
          value={block.value ?? ''}
          onChange={(e) => onChange({ ...block, value: e.currentTarget.value })}
          placeholder={variant === 'quote' ? 'Make the zero value useful.' : '10×'}
        />
      </div>

      <TextInput
        id={fieldId('headline')}
        label="Supporting Headline"
        size="xs"
        value={block.headline ?? ''}
        onChange={(e) => onChange({ ...block, headline: e.currentTarget.value })}
        placeholder="Faster payload serialization with binary framing."
        autoComplete="off"
      />

      <TextInput
        id={fieldId('attribution')}
        label="Attribution (optional)"
        size="xs"
        value={block.attribution ?? ''}
        onChange={(e) => onChange({ ...block, attribution: e.currentTarget.value })}
        placeholder="Go Proverbs"
        autoComplete="off"
      />

      <TextInput
        id={fieldId('bg')}
        label="Background Image Path"
        size="xs"
        value={block.backgroundImage ?? ''}
        onChange={(e) => onChange({ ...block, backgroundImage: e.currentTarget.value })}
        placeholder="/slide1-bg.jpg"
        autoComplete="off"
      />
    </Stack>
  );
}

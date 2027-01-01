import {
  ActionIcon,
  Button,
  Checkbox,
  Group,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { Plus, Trash2 } from 'lucide-react';
import type { BentoCell, BentoCellKind, BentoGridSlideBlock } from '../types/carousel';

export interface BentoGridSlideFormProps {
  idPrefix: string;
  block: BentoGridSlideBlock;
  onChange: (next: BentoGridSlideBlock) => void;
}

const CELL_KINDS: ReadonlyArray<{ value: BentoCellKind; label: string }> = [
  { value: 'stat', label: 'Stat' },
  { value: 'checklist', label: 'Checklist' },
  { value: 'snippet', label: 'Snippet (≤10 lines)' },
];

export default function BentoGridSlideForm({ idPrefix, block, onChange }: BentoGridSlideFormProps) {
  const cells: BentoCell[] = Array.isArray(block.cells) ? block.cells : [];
  const fieldId = (name: string) => `${idPrefix}-bento-${name}`;

  const updateCell = (index: number, patch: Partial<BentoCell>) => {
    const nextCells = cells.map((cell, i) => (i === index ? { ...cell, ...patch } : cell));
    onChange({ ...block, cells: nextCells });
  };

  return (
    <Stack gap="sm">
      <TextInput
        id={fieldId('headline')}
        label="Headline"
        size="xs"
        value={block.headline ?? ''}
        onChange={(e) => onChange({ ...block, headline: e.currentTarget.value })}
        placeholder="Production Cheat Sheet"
        autoComplete="off"
      />

      <Stack gap="xs">
        <Group justify="space-between" align="center">
          <Text size="xs" fw={600}>
            Bento Cells (2–3 asymmetric)
          </Text>
          <Button
            size="xs"
            variant="light"
            leftSection={<Plus size={12} aria-hidden="true" />}
            disabled={cells.length >= 3}
            onClick={() =>
              onChange({
                ...block,
                cells: [
                  ...cells,
                  {
                    kind: 'checklist',
                    label: 'KEY NOTES',
                    title: 'Checklist',
                    items: ['First item'],
                  },
                ],
              })
            }
          >
            Add Cell
          </Button>
        </Group>

        <Stack gap="xs">
          {cells.map((cell, idx) => (
            <div key={idx} className="diagram-row-card">
              <Group justify="space-between" align="center" mb={6}>
                <Text size="xs" fw={600} c="dimmed">
                  Cell {idx + 1}
                  {idx === 0 && cells.length >= 3 ? ' (Hero Span)' : ''}
                </Text>
                <ActionIcon
                  size="xs"
                  variant="subtle"
                  color="red"
                  disabled={cells.length <= 2}
                  aria-label={`Remove bento cell ${idx + 1}`}
                  onClick={() =>
                    onChange({
                      ...block,
                      cells: cells.filter((_, i) => i !== idx),
                    })
                  }
                >
                  <Trash2 size={12} aria-hidden="true" />
                </ActionIcon>
              </Group>

              <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
                <Select
                  size="xs"
                  aria-label={`Cell ${idx + 1} kind`}
                  allowDeselect={false}
                  value={cell.kind}
                  data={CELL_KINDS}
                  onChange={(val) => {
                    if (val) updateCell(idx, { kind: val as BentoCellKind });
                  }}
                />
                <TextInput
                  size="xs"
                  aria-label={`Cell ${idx + 1} label`}
                  value={cell.label ?? ''}
                  onChange={(e) => updateCell(idx, { label: e.currentTarget.value })}
                  placeholder="MICRO-LABEL"
                />
              </SimpleGrid>

              <TextInput
                size="xs"
                mt="xs"
                aria-label={`Cell ${idx + 1} title`}
                value={cell.title ?? ''}
                onChange={(e) => updateCell(idx, { title: e.currentTarget.value })}
                placeholder="Cell title"
              />

              {cell.kind === 'stat' && (
                <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" mt="xs">
                  <TextInput
                    size="xs"
                    aria-label={`Cell ${idx + 1} stat value`}
                    value={cell.value ?? ''}
                    onChange={(e) => updateCell(idx, { value: e.currentTarget.value })}
                    placeholder="3.4×"
                  />
                  <TextInput
                    size="xs"
                    aria-label={`Cell ${idx + 1} stat detail`}
                    value={cell.detail ?? ''}
                    onChange={(e) => updateCell(idx, { detail: e.currentTarget.value })}
                    placeholder="Short benchmark context"
                  />
                </SimpleGrid>
              )}

              {cell.kind === 'checklist' && (
                <Textarea
                  size="xs"
                  mt="xs"
                  autosize
                  minRows={3}
                  aria-label={`Cell ${idx + 1} checklist items`}
                  value={(cell.items ?? []).join('\n')}
                  onChange={(e) =>
                    updateCell(idx, {
                      items: e.currentTarget.value.split('\n').slice(0, 4),
                    })
                  }
                  placeholder="One item per line (max 4)"
                />
              )}

              {cell.kind === 'snippet' && (
                <Stack gap="xs" mt="xs">
                  <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
                    <TextInput
                      size="xs"
                      aria-label={`Cell ${idx + 1} language`}
                      value={cell.language ?? 'go'}
                      onChange={(e) => updateCell(idx, { language: e.currentTarget.value })}
                      placeholder="go"
                    />
                    <TextInput
                      size="xs"
                      aria-label={`Cell ${idx + 1} filename`}
                      value={cell.fileName ?? ''}
                      onChange={(e) => updateCell(idx, { fileName: e.currentTarget.value })}
                      placeholder="client.go"
                    />
                  </SimpleGrid>
                  <Textarea
                    size="xs"
                    autosize
                    minRows={4}
                    spellCheck={false}
                    styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }}
                    aria-label={`Cell ${idx + 1} code`}
                    value={cell.code ?? ''}
                    onChange={(e) => updateCell(idx, { code: e.currentTarget.value })}
                    placeholder="Up to 10 lines; supports // [!code focus], ++, --"
                  />
                  <Checkbox
                    size="xs"
                    label="Show line numbers"
                    checked={Boolean(cell.showLineNumbers)}
                    onChange={(e) => updateCell(idx, { showLineNumbers: e.currentTarget.checked })}
                  />
                </Stack>
              )}
            </div>
          ))}
        </Stack>
      </Stack>

      <TextInput
        id={fieldId('caption')}
        label="Caption"
        size="xs"
        value={block.caption ?? ''}
        onChange={(e) => onChange({ ...block, caption: e.currentTarget.value })}
        placeholder="Save this slide as a reference."
        autoComplete="off"
      />
    </Stack>
  );
}

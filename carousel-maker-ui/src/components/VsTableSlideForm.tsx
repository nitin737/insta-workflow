import { ActionIcon, Button, Group, Select, SimpleGrid, Stack, Text, TextInput } from '@mantine/core';
import { Plus, Trash2 } from 'lucide-react';
import type { ComparisonRow, ComparisonWinner, VsTableSlideBlock } from '../types/carousel';
import { VS_TABLE_MAX_ROWS, VS_TABLE_MIN_ROWS } from '../utils/slideBlockAdapter';

export interface VsTableSlideFormProps {
  idPrefix: string;
  block: VsTableSlideBlock;
  onChange: (next: VsTableSlideBlock) => void;
}

export default function VsTableSlideForm({
  idPrefix,
  block,
  onChange,
}: VsTableSlideFormProps) {
  const fieldId = (name: string) => `${idPrefix}-vs-table-${name}`;
  const rows: ComparisonRow[] = Array.isArray(block.rows) ? block.rows : [];
  const canAdd = rows.length < VS_TABLE_MAX_ROWS;
  const canRemove = rows.length > VS_TABLE_MIN_ROWS;

  const updateRow = (idx: number, patch: Partial<ComparisonRow>) => {
    const nextRows = rows.map((row, i) => (i === idx ? { ...row, ...patch } : row));
    onChange({ ...block, rows: nextRows });
  };

  return (
    <Stack gap="sm">
      <TextInput
        id={fieldId('headline')}
        label="Headline"
        size="xs"
        value={block.headline ?? ''}
        onChange={(e) => onChange({ ...block, headline: e.currentTarget.value })}
        placeholder="REST vs gRPC"
        autoComplete="off"
      />

      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
        <TextInput
          id={fieldId('optionALabel')}
          label="Option A Label"
          size="xs"
          value={block.optionALabel ?? ''}
          onChange={(e) => onChange({ ...block, optionALabel: e.currentTarget.value })}
          placeholder="REST"
          autoComplete="off"
        />
        <TextInput
          id={fieldId('optionBLabel')}
          label="Option B Label"
          size="xs"
          value={block.optionBLabel ?? ''}
          onChange={(e) => onChange({ ...block, optionBLabel: e.currentTarget.value })}
          placeholder="gRPC"
          autoComplete="off"
        />
      </SimpleGrid>

      <Stack gap="xs">
        <Group justify="space-between" align="center">
          <Text size="xs" fw={600}>
            Comparison Rows ({rows.length}/{VS_TABLE_MAX_ROWS})
          </Text>
          <Button
            size="xs"
            variant="light"
            leftSection={<Plus size={12} aria-hidden="true" />}
            disabled={!canAdd}
            title={canAdd ? 'Add comparison row' : `Maximum ${VS_TABLE_MAX_ROWS} rows allowed`}
            onClick={() =>
              onChange({
                ...block,
                rows: [...rows, { criterion: '', optionA: '', optionB: '', winner: null }],
              })
            }
          >
            Add Row
          </Button>
        </Group>

        <Stack gap="xs">
          {rows.map((row, idx) => (
            <div key={idx} className="diagram-row-card">
              <Group justify="space-between" align="center" mb={6}>
                <Text size="xs" fw={600} c="dimmed">
                  Row {idx + 1}
                </Text>
                <ActionIcon
                  size="xs"
                  variant="subtle"
                  color="red"
                  disabled={!canRemove}
                  title={canRemove ? `Remove row ${idx + 1}` : 'At least 1 row is required'}
                  aria-label={`Remove comparison row ${idx + 1}`}
                  onClick={() =>
                    onChange({ ...block, rows: rows.filter((_, i) => i !== idx) })
                  }
                >
                  <Trash2 size={12} aria-hidden="true" />
                </ActionIcon>
              </Group>
              <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
                <TextInput
                  size="xs"
                  aria-label={`Row ${idx + 1} criterion`}
                  value={row.criterion ?? ''}
                  onChange={(e) => updateRow(idx, { criterion: e.currentTarget.value })}
                  placeholder="Criterion"
                />
                <Select
                  size="xs"
                  aria-label={`Row ${idx + 1} winner`}
                  allowDeselect={false}
                  value={row.winner ?? ''}
                  data={[
                    { value: '', label: 'No winner' },
                    { value: 'A', label: 'Winner: A' },
                    { value: 'B', label: 'Winner: B' },
                    { value: 'TIE', label: 'Tie' },
                  ]}
                  onChange={(val) => {
                    const winner: ComparisonWinner =
                      val === 'A' || val === 'B' || val === 'TIE' ? val : null;
                    updateRow(idx, { winner });
                  }}
                />
              </SimpleGrid>
              <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" mt="xs">
                <TextInput
                  size="xs"
                  aria-label={`Row ${idx + 1} option A`}
                  value={row.optionA ?? ''}
                  onChange={(e) => updateRow(idx, { optionA: e.currentTarget.value })}
                  placeholder="Option A value"
                />
                <TextInput
                  size="xs"
                  aria-label={`Row ${idx + 1} option B`}
                  value={row.optionB ?? ''}
                  onChange={(e) => updateRow(idx, { optionB: e.currentTarget.value })}
                  placeholder="Option B value"
                />
              </SimpleGrid>
            </div>
          ))}
        </Stack>
      </Stack>

      <TextInput
        id={fieldId('verdict')}
        label="Verdict (optional)"
        size="xs"
        value={block.verdict ?? ''}
        onChange={(e) => onChange({ ...block, verdict: e.currentTarget.value })}
        placeholder="Use gRPC internally and REST at the edge."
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

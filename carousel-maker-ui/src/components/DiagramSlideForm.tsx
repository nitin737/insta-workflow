import {
  ActionIcon,
  Button,
  Group,
  NumberInput,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { Plus, Trash2 } from 'lucide-react';
import type { DiagramDirection, DiagramEdge, DiagramNode, DiagramRole, DiagramSlideBlock } from '../types/carousel';
import { updateDiagramEdgeList, updateDiagramNodeList } from '../utils/slideBlockAdapter';

export interface DiagramSlideFormProps {
  idPrefix: string;
  block: DiagramSlideBlock;
  onChange: (next: DiagramSlideBlock) => void;
}

const NODE_KIND_OPTIONS = ['client', 'service', 'queue', 'db'] as const;
const NODE_ROLE_OPTIONS: ReadonlyArray<{ value: '' | DiagramRole; label: string }> = [
  { value: '', label: 'Auto icon' },
  { value: 'db', label: 'Database (db)' },
  { value: 'cache', label: 'Cache' },
  { value: 'queue', label: 'Queue' },
  { value: 'api', label: 'API' },
  { value: 'client', label: 'Client' },
];

export default function DiagramSlideForm({ idPrefix, block, onChange }: DiagramSlideFormProps) {
  const nodes: DiagramNode[] = Array.isArray(block.nodes) ? block.nodes : [];
  const edges: DiagramEdge[] = Array.isArray(block.edges) ? block.edges : [];
  const fieldId = (name: string) => `${idPrefix}-diagram-${name}`;

  return (
    <Stack gap="sm">
      <TextInput
        id={fieldId('headline')}
        label="Headline"
        size="xs"
        value={block.headline ?? ''}
        onChange={(e) => onChange({ ...block, headline: e.currentTarget.value })}
        placeholder="End-to-End Job Pipeline"
        autoComplete="off"
      />

      <Textarea
        id={fieldId('caption')}
        label="Caption"
        size="xs"
        autosize
        minRows={2}
        value={block.caption ?? ''}
        onChange={(e) => onChange({ ...block, caption: e.currentTarget.value })}
        placeholder="Explain how data flows across the nodes…"
      />

      <Select
        id={fieldId('direction')}
        label="Lane Direction"
        size="xs"
        allowDeselect={false}
        value={block.direction ?? 'LR'}
        data={[
          { value: 'LR', label: 'Left → Right (LR)' },
          { value: 'TB', label: 'Top → Bottom (TB)' },
        ]}
        onChange={(val) => {
          if (val) onChange({ ...block, direction: val as DiagramDirection });
        }}
      />

      <Stack gap="xs">
        <Group justify="space-between" align="center">
          <Text size="xs" fw={600}>
            Diagram Nodes
          </Text>
          <Button
            size="xs"
            variant="light"
            leftSection={<Plus size={12} aria-hidden="true" />}
            onClick={() =>
              onChange(
                updateDiagramNodeList(block, (prev) => [
                  ...prev,
                  {
                    id: `node${prev.length + 1}`,
                    label: `Node ${prev.length + 1}`,
                    sublabel: 'component',
                    kind: 'service',
                  },
                ]),
              )
            }
          >
            Add Node
          </Button>
        </Group>

        {nodes.length === 0 ? (
          <Text size="xs" c="dimmed">
            No nodes yet.
          </Text>
        ) : (
          <Stack gap="xs">
            {nodes.map((node, idx) => (
              <div key={idx} className="diagram-row-card">
                <Group justify="space-between" align="center" mb={6}>
                  <Text size="xs" fw={600} c="dimmed">
                    Node {idx + 1}
                  </Text>
                  <ActionIcon
                    size="xs"
                    variant="subtle"
                    color="red"
                    aria-label={`Remove node ${idx + 1}`}
                    onClick={() =>
                      onChange(
                        updateDiagramNodeList(block, (prev) => prev.filter((_, i) => i !== idx)),
                      )
                    }
                  >
                    <Trash2 size={12} aria-hidden="true" />
                  </ActionIcon>
                </Group>
                <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
                  <TextInput
                    size="xs"
                    aria-label={`Node ${idx + 1} id`}
                    value={node.id}
                    onChange={(e) => {
                      const val = e.currentTarget.value;
                      onChange(
                        updateDiagramNodeList(block, (prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, id: val } : item)),
                        ),
                      );
                    }}
                    placeholder="id"
                  />
                  <Select
                    size="xs"
                    aria-label={`Node ${idx + 1} kind`}
                    allowDeselect={false}
                    value={node.kind ?? 'service'}
                    data={[...NODE_KIND_OPTIONS]}
                    onChange={(val) => {
                      if (!val) return;
                      onChange(
                        updateDiagramNodeList(block, (prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, kind: val } : item)),
                        ),
                      );
                    }}
                  />
                </SimpleGrid>
                <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" mt="xs">
                  <TextInput
                    size="xs"
                    aria-label={`Node ${idx + 1} label`}
                    value={node.label}
                    onChange={(e) => {
                      const val = e.currentTarget.value;
                      onChange(
                        updateDiagramNodeList(block, (prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, label: val } : item)),
                        ),
                      );
                    }}
                    placeholder="Label"
                  />
                  <TextInput
                    size="xs"
                    aria-label={`Node ${idx + 1} sublabel`}
                    value={node.sublabel ?? ''}
                    onChange={(e) => {
                      const val = e.currentTarget.value;
                      onChange(
                        updateDiagramNodeList(block, (prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, sublabel: val } : item)),
                        ),
                      );
                    }}
                    placeholder="Sublabel"
                  />
                </SimpleGrid>
                <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" mt="xs">
                  <Select
                    size="xs"
                    aria-label={`Node ${idx + 1} role icon`}
                    allowDeselect={false}
                    value={node.role ?? ''}
                    data={NODE_ROLE_OPTIONS}
                    onChange={(val) =>
                      onChange(
                        updateDiagramNodeList(block, (prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, role: ((val || undefined) as DiagramRole | undefined) }
                              : item,
                          ),
                        ),
                      )
                    }
                  />
                  <NumberInput
                    size="xs"
                    min={0}
                    max={3}
                    allowDecimal={false}
                    aria-label={`Node ${idx + 1} layer`}
                    value={node.layer ?? ''}
                    onChange={(val) =>
                      onChange(
                        updateDiagramNodeList(block, (prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, layer: typeof val === 'number' ? val : undefined }
                              : item,
                          ),
                        ),
                      )
                    }
                    placeholder="Lane (auto 0–3)"
                  />
                </SimpleGrid>
              </div>
            ))}
          </Stack>
        )}
      </Stack>

      <Stack gap="xs">
        <Group justify="space-between" align="center">
          <Text size="xs" fw={600}>
            Diagram Edges
          </Text>
          <Button
            size="xs"
            variant="light"
            leftSection={<Plus size={12} aria-hidden="true" />}
            onClick={() =>
              onChange(
                updateDiagramEdgeList(block, (prev) => [
                  ...prev,
                  {
                    from: nodes[0]?.id ?? 'a',
                    to: nodes[1]?.id ?? nodes[0]?.id ?? 'b',
                    label: '',
                  },
                ]),
              )
            }
          >
            Add Edge
          </Button>
        </Group>

        {edges.length === 0 ? (
          <Text size="xs" c="dimmed">
            No edges yet.
          </Text>
        ) : (
          <Stack gap="xs">
            {edges.map((edge, idx) => (
              <div key={idx} className="diagram-row-card">
                <Group justify="space-between" align="center" mb={6}>
                  <Text size="xs" fw={600} c="dimmed">
                    Edge {idx + 1}
                  </Text>
                  <ActionIcon
                    size="xs"
                    variant="subtle"
                    color="red"
                    aria-label={`Remove edge ${idx + 1}`}
                    onClick={() =>
                      onChange(
                        updateDiagramEdgeList(block, (prev) => prev.filter((_, i) => i !== idx)),
                      )
                    }
                  >
                    <Trash2 size={12} aria-hidden="true" />
                  </ActionIcon>
                </Group>
                <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
                  <TextInput
                    size="xs"
                    aria-label={`Edge ${idx + 1} from`}
                    value={edge.from}
                    onChange={(e) => {
                      const val = e.currentTarget.value;
                      onChange(
                        updateDiagramEdgeList(block, (prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, from: val } : item)),
                        ),
                      );
                    }}
                    placeholder="from node id"
                  />
                  <TextInput
                    size="xs"
                    aria-label={`Edge ${idx + 1} to`}
                    value={edge.to}
                    onChange={(e) => {
                      const val = e.currentTarget.value;
                      onChange(
                        updateDiagramEdgeList(block, (prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, to: val } : item)),
                        ),
                      );
                    }}
                    placeholder="to node id"
                  />
                </SimpleGrid>
                <TextInput
                  size="xs"
                  mt="xs"
                  aria-label={`Edge ${idx + 1} label`}
                  value={edge.label ?? ''}
                  onChange={(e) => {
                    const val = e.currentTarget.value;
                    onChange(
                      updateDiagramEdgeList(block, (prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, label: val } : item)),
                      ),
                    );
                  }}
                  placeholder="Edge label (optional)"
                />
              </div>
            ))}
          </Stack>
        )}
      </Stack>

      <TextInput
        id={fieldId('bg')}
        label="Background Image"
        size="xs"
        value={block.backgroundImage ?? ''}
        onChange={(e) => onChange({ ...block, backgroundImage: e.currentTarget.value })}
        placeholder="/background.png"
        autoComplete="off"
      />
    </Stack>
  );
}

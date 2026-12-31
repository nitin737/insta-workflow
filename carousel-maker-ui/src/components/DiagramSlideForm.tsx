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
    <div className="form-fields-stack">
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
          placeholder="End-to-End Job Pipeline"
          autoComplete="off"
        />
      </div>

      <div className="form-field">
        <label className="caption-field-label" htmlFor={fieldId('caption')}>
          Caption
        </label>
        <textarea
          id={fieldId('caption')}
          className="channel-handle-input form-input-compact"
          rows={2}
          value={block.caption ?? ''}
          onChange={(e) => onChange({ ...block, caption: e.target.value })}
          placeholder="Explain how data flows across the nodes…"
        />
      </div>

      <div className="form-field">
        <label className="caption-field-label" htmlFor={fieldId('direction')}>
          Lane Direction
        </label>
        <select
          id={fieldId('direction')}
          className="channel-handle-input channel-handle-input--select form-input-compact"
          value={block.direction ?? 'LR'}
          onChange={(e) => onChange({ ...block, direction: e.target.value as DiagramDirection })}
        >
          <option value="LR">Left → Right (LR)</option>
          <option value="TB">Top → Bottom (TB)</option>
        </select>
      </div>

      <div className="form-list-section">
        <div className="panel-label-row">
          <span className="caption-field-label">Diagram Nodes</span>
          <button
            type="button"
            className="btn btn-sm form-add-btn"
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
            <Plus size={12} aria-hidden="true" />
            Add Node
          </button>
        </div>

        {nodes.length === 0 ? (
          <p className="form-empty-list">No nodes yet.</p>
        ) : (
          <div className="form-list-rows">
            {nodes.map((node, idx) => (
              <div key={idx} className="diagram-row-card">
                <div className="diagram-row-header">
                  <span>Node {idx + 1}</span>
                  <button
                    type="button"
                    className="btn btn-sm form-remove-btn"
                    aria-label={`Remove node ${idx + 1}`}
                    onClick={() =>
                      onChange(
                        updateDiagramNodeList(block, (prev) => prev.filter((_, i) => i !== idx)),
                      )
                    }
                  >
                    <Trash2 size={12} aria-hidden="true" />
                  </button>
                </div>
                <div className="form-row-2">
                  <input
                    type="text"
                    aria-label={`Node ${idx + 1} id`}
                    className="channel-handle-input form-input-compact"
                    value={node.id}
                    onChange={(e) =>
                      onChange(
                        updateDiagramNodeList(block, (prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, id: e.target.value } : item)),
                        ),
                      )
                    }
                    placeholder="id"
                  />
                  <select
                    aria-label={`Node ${idx + 1} kind`}
                    className="channel-handle-input channel-handle-input--select form-input-compact"
                    value={node.kind ?? 'service'}
                    onChange={(e) =>
                      onChange(
                        updateDiagramNodeList(block, (prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, kind: e.target.value } : item,
                          ),
                        ),
                      )
                    }
                  >
                    {NODE_KIND_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-row-2">
                  <input
                    type="text"
                    aria-label={`Node ${idx + 1} label`}
                    className="channel-handle-input form-input-compact"
                    value={node.label}
                    onChange={(e) =>
                      onChange(
                        updateDiagramNodeList(block, (prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, label: e.target.value } : item,
                          ),
                        ),
                      )
                    }
                    placeholder="Label"
                  />
                  <input
                    type="text"
                    aria-label={`Node ${idx + 1} sublabel`}
                    className="channel-handle-input form-input-compact"
                    value={node.sublabel ?? ''}
                    onChange={(e) =>
                      onChange(
                        updateDiagramNodeList(block, (prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, sublabel: e.target.value } : item,
                          ),
                        ),
                      )
                    }
                    placeholder="Sublabel"
                  />
                </div>
                <div className="form-row-2">
                  <select
                    aria-label={`Node ${idx + 1} role icon`}
                    className="channel-handle-input channel-handle-input--select form-input-compact"
                    value={node.role ?? ''}
                    onChange={(e) =>
                      onChange(
                        updateDiagramNodeList(block, (prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, role: (e.target.value || undefined) as DiagramRole | undefined }
                              : item,
                          ),
                        ),
                      )
                    }
                  >
                    {NODE_ROLE_OPTIONS.map((opt) => (
                      <option key={opt.label} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    max={3}
                    aria-label={`Node ${idx + 1} layer`}
                    className="channel-handle-input form-input-compact"
                    value={node.layer ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      onChange(
                        updateDiagramNodeList(block, (prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, layer: raw === '' ? undefined : Number(raw) }
                              : item,
                          ),
                        ),
                      );
                    }}
                    placeholder="Lane (auto 0–3)"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="form-field">
        <label className="caption-field-label" htmlFor={fieldId('direction')}>
          Lane Direction
        </label>
        <select
          id={fieldId('direction')}
          className="channel-handle-input channel-handle-input--select form-input-compact"
          value={block.direction ?? 'LR'}
          onChange={(e) => onChange({ ...block, direction: e.target.value as DiagramDirection })}
        >
          <option value="LR">Left → Right (LR)</option>
          <option value="TB">Top → Bottom (TB)</option>
        </select>
      </div>

      <div className="form-list-section">
        <div className="panel-label-row">
          <span className="caption-field-label">Diagram Edges</span>
          <button
            type="button"
            className="btn btn-sm form-add-btn"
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
            <Plus size={12} aria-hidden="true" />
            Add Edge
          </button>
        </div>

        {edges.length === 0 ? (
          <p className="form-empty-list">No edges yet.</p>
        ) : (
          <div className="form-list-rows">
            {edges.map((edge, idx) => (
              <div key={idx} className="diagram-row-card">
                <div className="diagram-row-header">
                  <span>Edge {idx + 1}</span>
                  <button
                    type="button"
                    className="btn btn-sm form-remove-btn"
                    aria-label={`Remove edge ${idx + 1}`}
                    onClick={() =>
                      onChange(
                        updateDiagramEdgeList(block, (prev) => prev.filter((_, i) => i !== idx)),
                      )
                    }
                  >
                    <Trash2 size={12} aria-hidden="true" />
                  </button>
                </div>
                <div className="form-row-2">
                  <input
                    type="text"
                    aria-label={`Edge ${idx + 1} from`}
                    className="channel-handle-input form-input-compact"
                    value={edge.from}
                    onChange={(e) =>
                      onChange(
                        updateDiagramEdgeList(block, (prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, from: e.target.value } : item,
                          ),
                        ),
                      )
                    }
                    placeholder="from node id"
                  />
                  <input
                    type="text"
                    aria-label={`Edge ${idx + 1} to`}
                    className="channel-handle-input form-input-compact"
                    value={edge.to}
                    onChange={(e) =>
                      onChange(
                        updateDiagramEdgeList(block, (prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, to: e.target.value } : item)),
                        ),
                      )
                    }
                    placeholder="to node id"
                  />
                </div>
                <input
                  type="text"
                  aria-label={`Edge ${idx + 1} label`}
                  className="channel-handle-input form-input-compact"
                  value={edge.label ?? ''}
                  onChange={(e) =>
                    onChange(
                      updateDiagramEdgeList(block, (prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, label: e.target.value } : item,
                        ),
                      ),
                    )
                  }
                  placeholder="Edge label (optional)"
                />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="form-field">
        <label className="caption-field-label" htmlFor={fieldId('bg')}>
          Background Image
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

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
          placeholder="Production Cheat Sheet"
          autoComplete="off"
        />
      </div>

      <div className="form-list-section">
        <div className="panel-label-row">
          <span className="caption-field-label">Bento Cells (2–3 asymmetric)</span>
          <button
            type="button"
            className="btn btn-sm form-add-btn"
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
            <Plus size={12} aria-hidden="true" />
            Add Cell
          </button>
        </div>

        <div className="form-list-rows">
          {cells.map((cell, idx) => (
            <div key={idx} className="diagram-row-card">
              <div className="diagram-row-header">
                <span>Cell {idx + 1}{idx === 0 && cells.length >= 3 ? ' (Hero Span)' : ''}</span>
                <button
                  type="button"
                  className="btn btn-sm form-remove-btn"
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
                </button>
              </div>

              <div className="form-row-2">
                <select
                  aria-label={`Cell ${idx + 1} kind`}
                  className="channel-handle-input channel-handle-input--select form-input-compact"
                  value={cell.kind}
                  onChange={(e) => updateCell(idx, { kind: e.target.value as BentoCellKind })}
                >
                  {CELL_KINDS.map((k) => (
                    <option key={k.value} value={k.value}>
                      {k.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  aria-label={`Cell ${idx + 1} label`}
                  className="channel-handle-input form-input-compact"
                  value={cell.label ?? ''}
                  onChange={(e) => updateCell(idx, { label: e.target.value })}
                  placeholder="MICRO-LABEL"
                />
              </div>

              <input
                type="text"
                aria-label={`Cell ${idx + 1} title`}
                className="channel-handle-input form-input-compact"
                value={cell.title ?? ''}
                onChange={(e) => updateCell(idx, { title: e.target.value })}
                placeholder="Cell title"
              />

              {cell.kind === 'stat' && (
                <div className="form-row-2">
                  <input
                    type="text"
                    aria-label={`Cell ${idx + 1} stat value`}
                    className="channel-handle-input form-input-compact"
                    value={cell.value ?? ''}
                    onChange={(e) => updateCell(idx, { value: e.target.value })}
                    placeholder="3.4×"
                  />
                  <input
                    type="text"
                    aria-label={`Cell ${idx + 1} stat detail`}
                    className="channel-handle-input form-input-compact"
                    value={cell.detail ?? ''}
                    onChange={(e) => updateCell(idx, { detail: e.target.value })}
                    placeholder="Short benchmark context"
                  />
                </div>
              )}

              {cell.kind === 'checklist' && (
                <textarea
                  aria-label={`Cell ${idx + 1} checklist items`}
                  className="channel-handle-input form-input-compact"
                  rows={3}
                  value={(cell.items ?? []).join('\n')}
                  onChange={(e) =>
                    updateCell(idx, {
                      items: e.target.value.split('\n').slice(0, 4),
                    })
                  }
                  placeholder={'One item per line (max 4)'}
                />
              )}

              {cell.kind === 'snippet' && (
                <>
                  <div className="form-row-2">
                    <input
                      type="text"
                      aria-label={`Cell ${idx + 1} language`}
                      className="channel-handle-input form-input-compact"
                      value={cell.language ?? 'go'}
                      onChange={(e) => updateCell(idx, { language: e.target.value })}
                      placeholder="go"
                    />
                    <input
                      type="text"
                      aria-label={`Cell ${idx + 1} filename`}
                      className="channel-handle-input form-input-compact"
                      value={cell.fileName ?? ''}
                      onChange={(e) => updateCell(idx, { fileName: e.target.value })}
                      placeholder="client.go"
                    />
                  </div>
                  <textarea
                    aria-label={`Cell ${idx + 1} code`}
                    className="channel-handle-input form-input-compact"
                    rows={4}
                    value={cell.code ?? ''}
                    onChange={(e) => updateCell(idx, { code: e.target.value })}
                    placeholder={'Up to 10 lines; supports // [!code focus], ++, --'}
                  />
                  <label className="publish-checkbox-row">
                    <input
                      type="checkbox"
                      checked={Boolean(cell.showLineNumbers)}
                      onChange={(e) => updateCell(idx, { showLineNumbers: e.target.checked })}
                    />
                    <span>Show line numbers</span>
                  </label>
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="form-field">
        <label className="caption-field-label" htmlFor={fieldId('caption')}>
          Caption
        </label>
        <input
          id={fieldId('caption')}
          type="text"
          className="channel-handle-input form-input-compact"
          value={block.caption ?? ''}
          onChange={(e) => onChange({ ...block, caption: e.target.value })}
          placeholder="Save this slide as a reference."
          autoComplete="off"
        />
      </div>
    </div>
  );
}

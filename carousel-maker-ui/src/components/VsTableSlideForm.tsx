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
          placeholder="REST vs gRPC"
          autoComplete="off"
        />
      </div>

      <div className="form-row-2">
        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('optionALabel')}>
            Option A Label
          </label>
          <input
            id={fieldId('optionALabel')}
            type="text"
            className="channel-handle-input form-input-compact"
            value={block.optionALabel ?? ''}
            onChange={(e) => onChange({ ...block, optionALabel: e.target.value })}
            placeholder="REST"
            autoComplete="off"
          />
        </div>
        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('optionBLabel')}>
            Option B Label
          </label>
          <input
            id={fieldId('optionBLabel')}
            type="text"
            className="channel-handle-input form-input-compact"
            value={block.optionBLabel ?? ''}
            onChange={(e) => onChange({ ...block, optionBLabel: e.target.value })}
            placeholder="gRPC"
            autoComplete="off"
          />
        </div>
      </div>

      <div className="form-list-section">
        <div className="panel-label-row">
          <span className="caption-field-label">
            Comparison Rows ({rows.length}/{VS_TABLE_MAX_ROWS})
          </span>
          <button
            type="button"
            className="btn btn-sm form-add-btn"
            disabled={!canAdd}
            title={canAdd ? 'Add comparison row' : `Maximum ${VS_TABLE_MAX_ROWS} rows allowed`}
            onClick={() =>
              onChange({
                ...block,
                rows: [...rows, { criterion: '', optionA: '', optionB: '', winner: null }],
              })
            }
          >
            <Plus size={12} aria-hidden="true" />
            Add Row
          </button>
        </div>

        <div className="form-list-rows">
          {rows.map((row, idx) => (
            <div key={idx} className="diagram-row-card">
              <div className="diagram-row-header">
                <span>Row {idx + 1}</span>
                <button
                  type="button"
                  className="btn btn-sm form-remove-btn"
                  disabled={!canRemove}
                  title={canRemove ? `Remove row ${idx + 1}` : 'At least 1 row is required'}
                  aria-label={`Remove comparison row ${idx + 1}`}
                  onClick={() =>
                    onChange({ ...block, rows: rows.filter((_, i) => i !== idx) })
                  }
                >
                  <Trash2 size={12} aria-hidden="true" />
                </button>
              </div>
              <div className="form-row-2">
                <input
                  type="text"
                  aria-label={`Row ${idx + 1} criterion`}
                  className="channel-handle-input form-input-compact"
                  value={row.criterion ?? ''}
                  onChange={(e) => updateRow(idx, { criterion: e.target.value })}
                  placeholder="Criterion"
                />
                <select
                  aria-label={`Row ${idx + 1} winner`}
                  className="channel-handle-input channel-handle-input--select form-input-compact"
                  value={row.winner ?? ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    const winner: ComparisonWinner =
                      val === 'A' || val === 'B' || val === 'TIE' ? val : null;
                    updateRow(idx, { winner });
                  }}
                >
                  <option value="">No winner</option>
                  <option value="A">Winner: A</option>
                  <option value="B">Winner: B</option>
                  <option value="TIE">Tie</option>
                </select>
              </div>
              <div className="form-row-2">
                <input
                  type="text"
                  aria-label={`Row ${idx + 1} option A`}
                  className="channel-handle-input form-input-compact"
                  value={row.optionA ?? ''}
                  onChange={(e) => updateRow(idx, { optionA: e.target.value })}
                  placeholder="Option A value"
                />
                <input
                  type="text"
                  aria-label={`Row ${idx + 1} option B`}
                  className="channel-handle-input form-input-compact"
                  value={row.optionB ?? ''}
                  onChange={(e) => updateRow(idx, { optionB: e.target.value })}
                  placeholder="Option B value"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="form-field">
        <label className="caption-field-label" htmlFor={fieldId('verdict')}>
          Verdict (optional)
        </label>
        <input
          id={fieldId('verdict')}
          type="text"
          className="channel-handle-input form-input-compact"
          value={block.verdict ?? ''}
          onChange={(e) => onChange({ ...block, verdict: e.target.value })}
          placeholder="Use gRPC internally and REST at the edge."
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

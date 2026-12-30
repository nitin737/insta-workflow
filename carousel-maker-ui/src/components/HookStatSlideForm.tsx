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
    <div className="form-fields-stack">
      <div className="form-row-2">
        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('variant')}>
            Variant
          </label>
          <select
            id={fieldId('variant')}
            className="channel-handle-input channel-handle-input--select form-input-compact"
            value={variant}
            onChange={(e) =>
              onChange({
                ...block,
                variant: e.target.value === 'quote' ? 'quote' : 'stat',
              })
            }
          >
            <option value="stat">Stat Callout</option>
            <option value="quote">Quote Callout</option>
          </select>
        </div>
        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('kicker')}>
            Kicker (optional)
          </label>
          <input
            id={fieldId('kicker')}
            type="text"
            className="channel-handle-input form-input-compact"
            value={block.kicker ?? ''}
            onChange={(e) => onChange({ ...block, kicker: e.target.value })}
            placeholder="BENCHMARK"
            autoComplete="off"
          />
        </div>
      </div>

      <div className="form-field">
        <div className="panel-label-row">
          <label className="caption-field-label" htmlFor={fieldId('value')}>
            {variant === 'quote' ? 'Quote' : 'Metric / Value'}
          </label>
          <span className="caption-field-hint">
            {valueLen}/{HOOK_STAT_MAX_VALUE_CHARS}
          </span>
        </div>
        <textarea
          id={fieldId('value')}
          rows={variant === 'quote' ? 3 : 2}
          maxLength={HOOK_STAT_MAX_VALUE_CHARS}
          className="channel-handle-input form-textarea-compact"
          value={block.value ?? ''}
          onChange={(e) => onChange({ ...block, value: e.target.value })}
          placeholder={
            variant === 'quote' ? 'Make the zero value useful.' : '10×'
          }
        />
      </div>

      <div className="form-field">
        <label className="caption-field-label" htmlFor={fieldId('headline')}>
          Supporting Headline
        </label>
        <input
          id={fieldId('headline')}
          type="text"
          className="channel-handle-input form-input-compact"
          value={block.headline ?? ''}
          onChange={(e) => onChange({ ...block, headline: e.target.value })}
          placeholder="Faster payload serialization with binary framing."
          autoComplete="off"
        />
      </div>

      <div className="form-field">
        <label className="caption-field-label" htmlFor={fieldId('attribution')}>
          Attribution (optional)
        </label>
        <input
          id={fieldId('attribution')}
          type="text"
          className="channel-handle-input form-input-compact"
          value={block.attribution ?? ''}
          onChange={(e) => onChange({ ...block, attribution: e.target.value })}
          placeholder="Go Proverbs"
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
          placeholder="/slide1-bg.jpg"
          autoComplete="off"
        />
      </div>
    </div>
  );
}

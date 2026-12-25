import { ASPECT_RATIO_OPTIONS, type AspectRatio } from '../utils/slideHelpers';

interface AspectRatioToggleProps {
  value: AspectRatio;
  onChange: (ratio: AspectRatio) => void;
  disabled?: boolean;
}

export default function AspectRatioToggle({
  value,
  onChange,
  disabled = false,
}: AspectRatioToggleProps) {
  return (
    <div
      className="view-mode-selector aspect-ratio-selector"
      role="group"
      aria-label="Slide aspect ratio"
    >
      {ASPECT_RATIO_OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`btn-toggle ${value === option.value ? 'active' : ''}`}
          aria-pressed={value === option.value}
          disabled={disabled}
          onClick={() => onChange(option.value)}
          title={`${option.label} (${option.dimensionsLabel})`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

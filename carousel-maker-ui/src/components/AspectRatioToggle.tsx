import { ASPECT_RATIO_OPTIONS, type AspectRatio } from '../utils/slideHelpers';

interface AspectRatioToggleProps {
  value: AspectRatio;
  onChange: (ratio: AspectRatio) => void;
  disabled?: boolean;
  allowedRatios?: ReadonlyArray<AspectRatio>;
  lockedRatio?: AspectRatio | null;
}

export default function AspectRatioToggle({
  value,
  onChange,
  disabled = false,
  allowedRatios,
  lockedRatio = null,
}: AspectRatioToggleProps) {
  const options = allowedRatios
    ? ASPECT_RATIO_OPTIONS.filter((opt) => allowedRatios.includes(opt.value))
    : ASPECT_RATIO_OPTIONS;

  return (
    <div
      className="view-mode-selector aspect-ratio-selector"
      role="group"
      aria-label="Slide aspect ratio"
    >
      {options.map((option) => {
        const isLockedOther = lockedRatio !== null && option.value !== lockedRatio;
        const isActive = lockedRatio !== null ? option.value === lockedRatio : value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            className={`btn-toggle ${isActive ? 'active' : ''}`}
            aria-pressed={isActive}
            disabled={disabled || isLockedOther || lockedRatio === option.value}
            onClick={() => onChange(option.value)}
            title={
              lockedRatio === option.value
                ? `${option.label} (${option.dimensionsLabel}) — locked for Story`
                : `${option.label} (${option.dimensionsLabel})`
            }
            data-testid={`aspect-ratio-${option.value}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

import { SegmentedControl } from '@mantine/core';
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
    <SegmentedControl
      size="xs"
      value={lockedRatio ?? value}
      disabled={disabled || lockedRatio !== null}
      aria-label="Slide aspect ratio"
      className="aspect-ratio-selector"
      onChange={(next) => onChange(next as AspectRatio)}
      data={options.map((option) => ({
        value: option.value,
        disabled: disabled || (lockedRatio !== null && option.value !== lockedRatio),
        label: (
          <span
            data-testid={`aspect-ratio-${option.value}`}
            title={
              lockedRatio === option.value
                ? `${option.label} (${option.dimensionsLabel}) — locked for Story`
                : `${option.label} (${option.dimensionsLabel})`
            }
          >
            {option.label}
          </span>
        ),
      }))}
    />
  );
}

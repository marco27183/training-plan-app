interface ProgressBarProps {
  proportion: number; // 0-1
  label?: string;
}

export function ProgressBar({ proportion, label }: ProgressBarProps) {
  const clampedProportion = Math.max(0, Math.min(1, proportion));
  const percentage = Math.round(clampedProportion * 100);

  return (
    <div className="progress-bar">
      {label && <span className="progress-bar__label">{label}</span>}
      <div
        className="progress-bar__track"
        role="progressbar"
        aria-valuenow={percentage}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label || 'Progress'}
      >
        <div
          className="progress-bar__fill"
          style={{ width: `${clampedProportion * 100}%` }}
        />
      </div>
    </div>
  );
}

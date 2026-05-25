import type { MetricKey } from '../services/statsCalculator';

export interface MetricSelectorProps {
  selected: MetricKey;
  onChange: (metric: MetricKey) => void;
}

const METRIC_OPTIONS: { key: MetricKey; label: string; unit: string }[] = [
  { key: 'pace', label: 'Pace', unit: 'min/km' },
  { key: 'duration', label: 'Duration', unit: 'min' },
  { key: 'heartRate', label: 'Heart Rate', unit: 'bpm' },
  { key: 'temperature', label: 'Temperature', unit: '°C' },
  { key: 'distance', label: 'Distance', unit: 'km' },
];

export function MetricSelector({ selected, onChange }: MetricSelectorProps) {
  return (
    <fieldset className="metric-selector" aria-label="Select metric">
      <legend className="metric-selector__legend">Metric</legend>
      <div className="metric-selector__options" role="radiogroup" aria-label="Metric">
        {METRIC_OPTIONS.map((option) => (
          <label
            key={option.key}
            className={`metric-selector__option${selected === option.key ? ' metric-selector__option--selected' : ''}`}
          >
            <input
              type="radio"
              name="metric"
              value={option.key}
              checked={selected === option.key}
              onChange={() => onChange(option.key)}
              className="metric-selector__radio"
            />
            <span className="metric-selector__label">{option.label}</span>
            <span className="metric-selector__unit">({option.unit})</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

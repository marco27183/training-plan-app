import type { SessionType } from '../types/index';

export interface RunTypeFilterProps {
  selected: Set<SessionType | 'all'>;
  onChange: (types: Set<SessionType | 'all'>) => void;
}

export const RUN_TYPE_OPTIONS: { value: SessionType | 'all'; label: string; color: string }[] = [
  { value: 'all', label: 'All', color: '#4a90d9' },
  { value: 'easy_run', label: 'Easy Run', color: '#2563eb' },
  { value: 'long_run', label: 'Long Run', color: '#16a34a' },
  { value: 'interval', label: 'Interval', color: '#7c3aed' },
  { value: 'tempo', label: 'Tempo', color: '#0891b2' },
  { value: 'threshold', label: 'Threshold', color: '#0d9488' },
  { value: 'recovery_run', label: 'Recovery', color: '#4f46e5' },
];

export function getRunTypeColor(type: SessionType | 'all'): string {
  return RUN_TYPE_OPTIONS.find((o) => o.value === type)?.color || '#4a90d9';
}

export function RunTypeFilter({ selected, onChange }: RunTypeFilterProps) {
  function handleToggle(value: SessionType | 'all') {
    if (value === 'all') {
      // Toggle "all" — if already selected, deselect; otherwise select only "all"
      if (selected.has('all')) {
        onChange(new Set());
      } else {
        onChange(new Set(['all']));
      }
      return;
    }

    const next = new Set(selected);
    // Remove "all" when selecting specific types
    next.delete('all');

    if (next.has(value)) {
      next.delete(value);
      // If nothing selected, default back to "all"
      if (next.size === 0) {
        onChange(new Set(['all']));
        return;
      }
    } else {
      next.add(value);
    }
    onChange(next);
  }

  return (
    <div className="run-type-filter" role="group" aria-label="Filter by run type">
      {RUN_TYPE_OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          role="checkbox"
          aria-checked={selected.has(option.value)}
          className={`run-type-filter__option${selected.has(option.value) ? ' run-type-filter__option--active' : ''}`}
          onClick={() => handleToggle(option.value)}
          style={selected.has(option.value) && option.value !== 'all' ? { borderColor: option.color, color: option.color } : undefined}
        >
          {option.value !== 'all' && selected.has(option.value) && (
            <span className="run-type-filter__dot" style={{ backgroundColor: option.color }} />
          )}
          {option.label}
        </button>
      ))}
    </div>
  );
}

import { useCallback } from 'react';
import { createStorageService } from '../services/storageFactory';

export interface ViewToggleProps {
  currentView: 'month' | 'week';
  onToggle: (view: 'month' | 'week') => void;
}

export function ViewToggle({ currentView, onToggle }: ViewToggleProps) {
  const handleToggle = useCallback(
    (view: 'month' | 'week') => {
      if (view === currentView) return;
      onToggle(view);

      // Persist preference asynchronously (fire-and-forget)
      createStorageService().then(({ storage }) => {
        storage.setViewPreference(view);
      });
    },
    [currentView, onToggle]
  );

  return (
    <div className="view-toggle" role="group" aria-label="View mode">
      <button
        className={`view-toggle__option${currentView === 'week' ? ' view-toggle__option--active' : ''}`}
        aria-pressed={currentView === 'week'}
        onClick={() => handleToggle('week')}
        type="button"
      >
        Week
      </button>
      <button
        className={`view-toggle__option${currentView === 'month' ? ' view-toggle__option--active' : ''}`}
        aria-pressed={currentView === 'month'}
        onClick={() => handleToggle('month')}
        type="button"
      >
        Month
      </button>
    </div>
  );
}

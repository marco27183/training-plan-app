import { useState, useMemo } from 'react';
import { usePlan } from '../context/PlanContext';
import { setLimitedPeriod } from '../services/scheduleAdjuster';

interface LimitedPeriodPickerProps {
  open: boolean;
  onClose: () => void;
}

function getToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function LimitedPeriodPicker({ open, onClose }: LimitedPeriodPickerProps) {
  const { state, dispatch } = usePlan();
  const [startDate, setStartDate] = useState(getToday());
  const [endDate, setEndDate] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  // Check for race week overlap warning using the scheduleAdjuster service
  const raceWeekWarning = useMemo(() => {
    if (!startDate || !endDate || startDate >= endDate) return null;
    const activePlan = state.plan;
    if (!activePlan) return null;

    const { warning } = setLimitedPeriod(activePlan, { startDate, endDate });
    return warning ?? null;
  }, [startDate, endDate, state.plan]);

  if (!open) return null;

  function handleSetLimitedPeriod(e: React.FormEvent) {
    e.preventDefault();
    setValidationError(null);

    if (!startDate || !endDate) {
      setValidationError('Both start and end dates are required.');
      return;
    }

    if (startDate >= endDate) {
      setValidationError('Start date must be before end date.');
      return;
    }

    dispatch({ type: 'SET_LIMITED_PERIOD', startDate, endDate });
    onClose();
  }

  function handleRemoveLimitedPeriod() {
    if (!startDate || !endDate) {
      setValidationError('Both start and end dates are required to remove a limited period.');
      return;
    }

    dispatch({ type: 'REMOVE_LIMITED_PERIOD', startDate, endDate });
    onClose();
  }

  return (
    <div className="activity-entry" role="dialog" aria-label="Set limited training period">
      <div className="activity-entry__overlay" onClick={onClose} />
      <div className="activity-entry__modal">
        <div className="activity-entry__header">
          <h3>Limited Training Period</h3>
          <button onClick={onClose} className="activity-entry__close" aria-label="Close">
            ✕
          </button>
        </div>

        <p style={{ margin: '0 0 1rem', color: 'var(--text-secondary, #666)' }}>
          Mark a date range where training is limited (e.g., travel or holiday).
          Only easy and recovery runs will be scheduled during this period.
        </p>

        <form onSubmit={handleSetLimitedPeriod} className="activity-entry__form">
          <div className="activity-entry__row activity-entry__row--split">
            <label className="activity-entry__label">
              Start Date
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setValidationError(null);
                }}
                className="activity-entry__input"
                required
                aria-required="true"
              />
            </label>

            <label className="activity-entry__label">
              End Date
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setValidationError(null);
                }}
                className="activity-entry__input"
                required
                aria-required="true"
              />
            </label>
          </div>

          {validationError && (
            <p role="alert" style={{ color: 'var(--color-error, #dc2626)', margin: '0.5rem 0' }}>
              {validationError}
            </p>
          )}

          {raceWeekWarning && (
            <p role="alert" style={{ color: 'var(--color-warning, #d97706)', margin: '0.5rem 0' }}>
              ⚠️ {raceWeekWarning}
            </p>
          )}

          <div className="activity-entry__actions">
            <button
              type="button"
              onClick={handleRemoveLimitedPeriod}
              className="activity-entry__btn activity-entry__btn--cancel"
            >
              Remove Period
            </button>
            <button type="submit" className="activity-entry__btn activity-entry__btn--save">
              Set Limited Period
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

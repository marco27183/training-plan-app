import { useState } from 'react';
import { usePlan } from '../context/PlanContext';
import { skipWeek } from '../services/scheduleAdjuster';
import type { AdjustmentReason } from '../types/index';

interface SkipWeekDialogProps {
  open: boolean;
  onClose: () => void;
  weekNumbers: number[];
}

export function SkipWeekDialog({ open, onClose, weekNumbers }: SkipWeekDialogProps) {
  const { state, dispatch } = usePlan();
  const [selectedWeek, setSelectedWeek] = useState<number>(weekNumbers[0] ?? 1);
  const [reason, setReason] = useState<string>('holiday');
  const [shiftRemaining, setShiftRemaining] = useState<boolean>(false);
  const [warning, setWarning] = useState<string | null>(null);

  if (!open) return null;

  function handleConfirm() {
    const activePlan = state.plan;
    if (!activePlan) return;

    // Dispatch the SKIP_WEEK action
    dispatch({
      type: 'SKIP_WEEK',
      weekNumber: selectedWeek,
      reason: reason as AdjustmentReason,
      shiftRemaining,
    });

    // Check for warnings via scheduleAdjuster
    const result = skipWeek(activePlan, {
      weekNumber: selectedWeek,
      reason: reason as AdjustmentReason,
      shiftRemaining,
    });

    if (result.warning) {
      setWarning(result.warning);
    } else {
      setWarning(null);
      onClose();
    }
  }

  function handleDismissWarning() {
    setWarning(null);
    onClose();
  }

  return (
    <div className="activity-entry" role="dialog" aria-label="Skip training week" aria-modal="true">
      <div className="activity-entry__overlay" onClick={onClose} />
      <div className="activity-entry__modal">
        <div className="activity-entry__header">
          <h3>Skip Week</h3>
          <button onClick={onClose} className="activity-entry__close" aria-label="Close">
            ✕
          </button>
        </div>

        <div className="activity-entry__form">
          <div className="activity-entry__row">
            <label className="activity-entry__label" htmlFor="skip-week-select">
              Week to skip
              <select
                id="skip-week-select"
                value={selectedWeek}
                onChange={(e) => setSelectedWeek(Number(e.target.value))}
                className="activity-entry__input"
              >
                {weekNumbers.map((wn) => (
                  <option key={wn} value={wn}>
                    Week {wn}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="activity-entry__row">
            <label className="activity-entry__label" htmlFor="skip-week-reason">
              Reason
              <input
                id="skip-week-reason"
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="activity-entry__input"
                placeholder="e.g., holiday, illness"
              />
            </label>
          </div>

          <div className="activity-entry__row">
            <label className="activity-entry__label skip-week__checkbox-label">
              <input
                type="checkbox"
                checked={shiftRemaining}
                onChange={(e) => setShiftRemaining(e.target.checked)}
              />
              Shift remaining weeks
            </label>
          </div>

          {warning && (
            <div className="skip-week__warning" role="alert">
              <span className="skip-week__warning-icon" aria-hidden="true">⚠️</span>
              <span>{warning}</span>
            </div>
          )}

          <div className="activity-entry__actions">
            <button
              type="button"
              onClick={onClose}
              className="activity-entry__btn activity-entry__btn--cancel"
            >
              Cancel
            </button>
            {warning ? (
              <button
                type="button"
                onClick={handleDismissWarning}
                className="activity-entry__btn activity-entry__btn--save"
              >
                OK
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConfirm}
                className="activity-entry__btn activity-entry__btn--save"
              >
                Skip Week
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

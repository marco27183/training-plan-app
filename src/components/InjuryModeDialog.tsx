import { useState } from 'react';
import { usePlan } from '../context/PlanContext';

interface InjuryModeDialogProps {
  open: boolean;
  onClose: () => void;
}

function getToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function InjuryModeDialog({ open, onClose }: InjuryModeDialogProps) {
  const { state, dispatch } = usePlan();
  const [expectedReturnDate, setExpectedReturnDate] = useState('');
  const [actualReturnDate, setActualReturnDate] = useState('');

  if (!open) return null;

  const { injuryMode } = state;

  function handleActivate(e: React.FormEvent) {
    e.preventDefault();
    if (!expectedReturnDate) return;

    dispatch({
      type: 'ACTIVATE_INJURY_MODE',
      pauseDate: getToday(),
      expectedReturnDate,
    });
    setExpectedReturnDate('');
    onClose();
  }

  function handleDeactivate() {
    const returnDate = actualReturnDate || getToday();
    dispatch({
      type: 'DEACTIVATE_INJURY_MODE',
      actualReturnDate: returnDate,
    });
    setActualReturnDate('');
    onClose();
  }

  return (
    <div className="activity-entry" role="dialog" aria-label="Injury mode" aria-modal="true">
      <div className="activity-entry__overlay" onClick={onClose} />
      <div className="activity-entry__modal">
        <div className="activity-entry__header">
          <h3>{injuryMode.isActive ? 'Injury Mode Active' : 'Activate Injury Mode'}</h3>
          <button onClick={onClose} className="activity-entry__close" aria-label="Close">
            ✕
          </button>
        </div>

        {injuryMode.isActive ? (
          <div className="activity-entry__form">
            <div className="injury-mode__status" role="status" aria-live="polite">
              <p className="injury-mode__paused-indicator">
                ⚠️ Training is paused
              </p>
              {injuryMode.pauseDate && (
                <p>Paused since: <strong>{injuryMode.pauseDate}</strong></p>
              )}
              {injuryMode.expectedReturnDate && (
                <p>Expected return: <strong>{injuryMode.expectedReturnDate}</strong></p>
              )}
            </div>

            <div className="activity-entry__row">
              <label className="activity-entry__label">
                Actual return date (optional)
                <input
                  type="date"
                  value={actualReturnDate}
                  onChange={(e) => setActualReturnDate(e.target.value)}
                  className="activity-entry__input"
                  min={injuryMode.pauseDate}
                />
              </label>
            </div>

            <div className="activity-entry__actions">
              <button
                type="button"
                onClick={onClose}
                className="activity-entry__btn activity-entry__btn--cancel"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeactivate}
                className="activity-entry__btn activity-entry__btn--save"
              >
                End Injury Mode
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleActivate} className="activity-entry__form">
            <p className="injury-mode__description">
              Activating injury mode will pause your training plan and shift remaining sessions forward.
              A ramp-back protocol will be generated when you return.
            </p>

            <div className="activity-entry__row">
              <label className="activity-entry__label">
                Expected return date
                <input
                  type="date"
                  value={expectedReturnDate}
                  onChange={(e) => setExpectedReturnDate(e.target.value)}
                  className="activity-entry__input"
                  min={getToday()}
                  required
                  aria-required="true"
                />
              </label>
            </div>

            <div className="activity-entry__actions">
              <button
                type="button"
                onClick={onClose}
                className="activity-entry__btn activity-entry__btn--cancel"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="activity-entry__btn activity-entry__btn--save"
                disabled={!expectedReturnDate}
              >
                Activate
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

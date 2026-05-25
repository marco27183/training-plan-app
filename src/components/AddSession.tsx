import { useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { usePlan } from '../context/PlanContext';
import type { SessionType, Session } from '../types/index';

interface AddSessionProps {
  defaultDate?: string;
  onClose: () => void;
}

const SESSION_OPTIONS: { type: SessionType; label: string; icon: string }[] = [
  { type: 'swim', label: 'Swim', icon: '🏊' },
  { type: 'strength', label: 'Strength', icon: '🏋️' },
  { type: 'easy_run', label: 'Easy Run', icon: '🏃' },
  { type: 'long_run', label: 'Long Run', icon: '🏃‍♂️' },
  { type: 'interval', label: 'Intervals', icon: '⚡' },
  { type: 'tempo', label: 'Tempo', icon: '💨' },
  { type: 'threshold', label: 'Threshold', icon: '🔥' },
];

function getToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function AddSession({ defaultDate, onClose }: AddSessionProps) {
  const { state, dispatch } = usePlan();
  const [sessionType, setSessionType] = useState<SessionType>('swim');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(defaultDate || getToday());
  const [duration, setDuration] = useState('45');
  const [distance, setDistance] = useState('');
  const [notes, setNotes] = useState('');

  // Find the cross-training plan, or fall back to the active plan
  const targetPlan = (state.plans || []).find((p) => p.category === 'cross_training')?.plan
    || state.plan;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (!targetPlan) return;

    const session: Session = {
      id: uuidv4(),
      type: sessionType,
      title: title || `${SESSION_OPTIONS.find((o) => o.type === sessionType)?.label || 'Session'}`,
      description: notes || undefined,
      durationMinutes: parseInt(duration) || 45,
      estimatedDistanceKm: distance ? parseFloat(distance) : undefined,
      isCompleted: false,
      originalDate: date,
      scheduledDate: date,
      weekNumber: 1,
      trainingBlock: 'base',
    };

    dispatch({ type: 'ADD_SESSION', session, planId: targetPlan.id });
    onClose();
  }

  return (
    <div className="activity-entry" role="dialog" aria-label="Add session">
      <div className="activity-entry__overlay" onClick={onClose} />
      <div className="activity-entry__modal">
        <div className="activity-entry__header">
          <h3>Add Session</h3>
          <button onClick={onClose} className="activity-entry__close" aria-label="Close">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="activity-entry__form">
          <div className="activity-entry__row">
            <label className="activity-entry__label">
              Type
              <div className="add-session__type-grid">
                {SESSION_OPTIONS.map((opt) => (
                  <button
                    key={opt.type}
                    type="button"
                    className={`add-session__type-btn${sessionType === opt.type ? ' add-session__type-btn--selected' : ''}`}
                    onClick={() => setSessionType(opt.type)}
                  >
                    <span>{opt.icon}</span>
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </label>
          </div>

          <div className="activity-entry__row">
            <label className="activity-entry__label">
              Title
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="activity-entry__input"
                placeholder={`e.g., Morning ${SESSION_OPTIONS.find((o) => o.type === sessionType)?.label}`}
              />
            </label>
          </div>

          <div className="activity-entry__row activity-entry__row--split">
            <label className="activity-entry__label">
              Date
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="activity-entry__input"
              />
            </label>

            <label className="activity-entry__label">
              Duration (min)
              <input
                type="number"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="activity-entry__input"
                min="1"
              />
            </label>
          </div>

          <div className="activity-entry__row">
            <label className="activity-entry__label">
              Distance (km, optional)
              <input
                type="number"
                step="0.1"
                value={distance}
                onChange={(e) => setDistance(e.target.value)}
                className="activity-entry__input"
                placeholder="e.g., 2.0"
              />
            </label>
          </div>

          <div className="activity-entry__row">
            <label className="activity-entry__label">
              Notes
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="activity-entry__textarea"
                placeholder="Session details..."
                rows={2}
              />
            </label>
          </div>

          <div className="activity-entry__actions">
            <button type="button" onClick={onClose} className="activity-entry__btn activity-entry__btn--cancel">
              Cancel
            </button>
            <button type="submit" className="activity-entry__btn activity-entry__btn--save">
              Add Session
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

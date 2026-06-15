import { useState, useEffect } from 'react';
import { usePlan } from '../context/PlanContext';
import type { WeeklyNote } from '../types/index';
import './WeeklyNotesPanel.css';

interface WeeklyNotesPanelProps {
  weekNumber: number;
  planId: string;
}

const RATING_LABELS: Record<string, string[]> = {
  overallFeeling: ['Terrible', 'Poor', 'OK', 'Good', 'Great'],
  sleepQuality: ['Very Poor', 'Poor', 'Fair', 'Good', 'Excellent'],
  stressLevel: ['Very Low', 'Low', 'Moderate', 'High', 'Very High'],
};

export function WeeklyNotesPanel({ weekNumber, planId }: WeeklyNotesPanelProps) {
  const { state, dispatch } = usePlan();

  const existingNote = (state.weeklyNotes || []).find(
    (n) => n.weekNumber === weekNumber && n.planId === planId
  );

  const [notes, setNotes] = useState('');
  const [overallFeeling, setOverallFeeling] = useState(3);
  const [sleepQuality, setSleepQuality] = useState(3);
  const [stressLevel, setStressLevel] = useState(3);
  const [isEditing, setIsEditing] = useState(false);

  // Pre-fill form when an existing note is found
  useEffect(() => {
    if (existingNote) {
      setNotes(existingNote.notes);
      setOverallFeeling(existingNote.overallFeeling);
      setSleepQuality(existingNote.sleepQuality);
      setStressLevel(existingNote.stressLevel);
    }
  }, [existingNote]);

  const showForm = !existingNote || isEditing;

  function handleSave(e: React.FormEvent) {
    e.preventDefault();

    const note: WeeklyNote = {
      id: existingNote?.id || crypto.randomUUID(),
      weekNumber,
      planId,
      date: new Date().toISOString().split('T')[0],
      overallFeeling,
      sleepQuality,
      stressLevel,
      notes,
    };

    dispatch({ type: 'SAVE_WEEKLY_NOTE', note });
    setIsEditing(false);
  }

  function handleCancel() {
    if (existingNote) {
      setNotes(existingNote.notes);
      setOverallFeeling(existingNote.overallFeeling);
      setSleepQuality(existingNote.sleepQuality);
      setStressLevel(existingNote.stressLevel);
    }
    setIsEditing(false);
  }

  return (
    <section className="weekly-notes-panel" aria-labelledby="weekly-notes-heading">
      <div className="weekly-notes-panel__header">
        <h3 id="weekly-notes-heading" className="weekly-notes-panel__title">
          Week {weekNumber} Notes
          {existingNote && (
            <span
              className="weekly-notes-panel__indicator"
              aria-label="Note exists for this week"
              title="Note saved"
              style={{ display: 'inline-flex' }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
            </span>
          )}
        </h3>
        {existingNote && !isEditing && (
          <button
            type="button"
            className="weekly-notes-panel__edit-btn"
            onClick={() => setIsEditing(true)}
            aria-label="Edit weekly note"
          >
            Edit
          </button>
        )}
      </div>

      {showForm ? (
        <form onSubmit={handleSave} className="weekly-notes-panel__form">
          <div className="weekly-notes-panel__field">
            <label htmlFor={`notes-${weekNumber}`} className="weekly-notes-panel__label">
              Notes
            </label>
            <textarea
              id={`notes-${weekNumber}`}
              className="weekly-notes-panel__textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="How was your training this week?"
              rows={4}
            />
          </div>

          <RatingSelector
            id={`feeling-${weekNumber}`}
            label="Overall Feeling"
            value={overallFeeling}
            onChange={setOverallFeeling}
            labels={RATING_LABELS.overallFeeling}
          />

          <RatingSelector
            id={`sleep-${weekNumber}`}
            label="Sleep Quality"
            value={sleepQuality}
            onChange={setSleepQuality}
            labels={RATING_LABELS.sleepQuality}
          />

          <RatingSelector
            id={`stress-${weekNumber}`}
            label="Stress Level"
            value={stressLevel}
            onChange={setStressLevel}
            labels={RATING_LABELS.stressLevel}
          />

          <div className="weekly-notes-panel__actions">
            {isEditing && (
              <button
                type="button"
                className="weekly-notes-panel__btn weekly-notes-panel__btn--cancel"
                onClick={handleCancel}
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              className="weekly-notes-panel__btn weekly-notes-panel__btn--save"
            >
              {existingNote ? 'Update Note' : 'Save Note'}
            </button>
          </div>
        </form>
      ) : (
        <div className="weekly-notes-panel__display">
          {existingNote.notes && (
            <p className="weekly-notes-panel__note-text">{existingNote.notes}</p>
          )}
          <div className="weekly-notes-panel__ratings">
            <RatingDisplay label="Feeling" value={existingNote.overallFeeling} labels={RATING_LABELS.overallFeeling} />
            <RatingDisplay label="Sleep" value={existingNote.sleepQuality} labels={RATING_LABELS.sleepQuality} />
            <RatingDisplay label="Stress" value={existingNote.stressLevel} labels={RATING_LABELS.stressLevel} />
          </div>
        </div>
      )}
    </section>
  );
}

// === Rating Selector Sub-Component ===

interface RatingSelectorProps {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  labels: string[];
}

function RatingSelector({ id, label, value, onChange, labels }: RatingSelectorProps) {
  return (
    <fieldset className="weekly-notes-panel__field weekly-notes-panel__rating-field">
      <legend className="weekly-notes-panel__label">{label}</legend>
      <div className="weekly-notes-panel__rating-group" role="radiogroup" aria-labelledby={`${id}-legend`}>
        {[1, 2, 3, 4, 5].map((rating) => (
          <label
            key={rating}
            className={`weekly-notes-panel__rating-option${value === rating ? ' weekly-notes-panel__rating-option--selected' : ''}`}
          >
            <input
              type="radio"
              name={id}
              value={rating}
              checked={value === rating}
              onChange={() => onChange(rating)}
              className="weekly-notes-panel__rating-input"
              aria-label={`${label}: ${rating} - ${labels[rating - 1]}`}
            />
            <span className="weekly-notes-panel__rating-value">{rating}</span>
            <span className="weekly-notes-panel__rating-label">{labels[rating - 1]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// === Rating Display Sub-Component ===

interface RatingDisplayProps {
  label: string;
  value: number;
  labels: string[];
}

function RatingDisplay({ label, value, labels }: RatingDisplayProps) {
  return (
    <div className="weekly-notes-panel__rating-display">
      <span className="weekly-notes-panel__rating-display-label">{label}:</span>
      <span className="weekly-notes-panel__rating-display-value">
        {value}/5 ({labels[value - 1]})
      </span>
    </div>
  );
}

import { useRef, useState } from 'react';
import { usePlan } from '../context/PlanContext';
import { parseTrainingPlanCsv } from '../services/csvParser';
import type { PlanCategory, Session, ActivityData } from '../types/index';

const CATEGORY_OPTIONS: { value: PlanCategory; label: string }[] = [
  { value: 'running', label: 'Running' },
  { value: 'cross_training', label: 'Cross-training (swim, strength, etc.)' },
  { value: 'custom', label: 'Custom' },
];

export function CsvImport() {
  const { state, dispatch } = usePlan();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [category, setCategory] = useState<PlanCategory>('running');

  /**
   * After importing a plan, link existing activities to the new sessions by matching on date.
   * If an activity exists for a date that has a session in the new plan, update the activity's
   * sessionId to point to the new session. This ensures Volume Consistency and other stats
   * work correctly after re-importing a plan.
   */
  function relinkActivitiesToNewPlan(newSessions: Session[]) {
    const existingActivities = state.activities || [];
    if (existingActivities.length === 0) return;

    // Build a map of new sessions by scheduled date
    const sessionsByDate = new Map<string, Session>();
    for (const session of newSessions) {
      if (session.type === 'rest') continue;
      // If multiple sessions on same date, prefer the one matching the activity type
      if (!sessionsByDate.has(session.scheduledDate)) {
        sessionsByDate.set(session.scheduledDate, session);
      }
    }

    // For each existing activity, check if there's a matching new session by date
    for (const activity of existingActivities) {
      const matchingSession = sessionsByDate.get(activity.recordedDate);
      if (matchingSession && activity.sessionId !== matchingSession.id) {
        // Re-link the activity to the new session
        const updatedActivity: ActivityData = {
          ...activity,
          sessionId: matchingSession.id,
        };
        dispatch({ type: 'SAVE_ACTIVITY', activity: updatedActivity });

        // Mark the session as completed since we have recorded data
        dispatch({ type: 'TOGGLE_COMPLETION', sessionId: matchingSession.id });
      }
    }
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setSuccess(false);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const csvText = event.target?.result as string;
        const plan = parseTrainingPlanCsv(csvText);
        const label = file.name.replace(/\.csv$/i, '').substring(0, 40);
        dispatch({ type: 'IMPORT_PLAN', plan, category, label });

        // After importing, re-link existing activities to the new plan's sessions
        const allNewSessions = plan.weeks.flatMap((w) => w.sessions);
        relinkActivitiesToNewPlan(allNewSessions);

        setSuccess(true);
        setTimeout(() => setSuccess(false), 3000);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to parse CSV file');
      }
    };
    reader.onerror = () => {
      setError('Failed to read file');
    };
    reader.readAsText(file);

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  return (
    <div className="csv-import">
      <div className="csv-import__category">
        <label className="csv-import__category-label" htmlFor="csv-import-category">
          Plan type:
        </label>
        <select
          id="csv-import-category"
          className="csv-import__category-select"
          value={category}
          onChange={(e) => setCategory(e.target.value as PlanCategory)}
        >
          {CATEGORY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv"
        onChange={handleFileSelect}
        className="csv-import__input"
        id="csv-import-input"
        aria-label="Import training plan CSV"
      />
      <label htmlFor="csv-import-input" className="csv-import__button">
        <span className="csv-import__icon">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
        </span>
        Import Plan (.csv)
      </label>
      {error && (
        <p className="csv-import__error" role="alert">
          {error}
        </p>
      )}
      {success && (
        <p className="csv-import__success" role="status">
          Plan imported successfully!
        </p>
      )}
    </div>
  );
}

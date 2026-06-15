import { useRef, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { usePlan } from '../context/PlanContext';
import { parseGarminCsv } from '../services/garminCsvParser';
import { applyOverwriteGuard } from '../services/overwriteGuard';
import type { SessionSurvey } from '../types/index';

export function GarminImport() {
  const { state, dispatch } = usePlan();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setResult(null);

    if (!state.plan) {
      setError('No training plan loaded. Import a plan first.');
      return;
    }

    // Only match Garmin activities to the active plan's sessions.
    // This ensures activities are linked to the currently active running plan,
    // not to old/duplicate plan imports.
    const activePlanEntry = (state.plans || []).find((p) => p.isActive);
    const sessions = activePlanEntry
      ? activePlanEntry.plan.weeks.flatMap((w) => w.sessions)
      : state.plan.weeks.flatMap((w) => w.sessions);

    const existingActivities = state.activities || [];

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const csvText = event.target?.result as string;
        const activities = parseGarminCsv(csvText, sessions, existingActivities);

        if (activities.length === 0) {
          setError('No running activities found in the Garmin CSV file.');
          return;
        }

        // Apply overwrite guard to protect manual-only activities
        const { activitiesToSave, skippedCount } = applyOverwriteGuard(activities, existingActivities);

        // Save each activity that passed the overwrite guard and mark sessions as completed
        for (const activity of activitiesToSave) {
          // If this activity has an unmatched session ID, create a session in the active plan
          // ONLY if no session already exists on that date
          if (activity.sessionId.startsWith('garmin-unmatched-') && state.plan) {
            // Check if a session already exists on that date in the active plan
            const dateHasSession = sessions.some(
              (s) => s.scheduledDate === activity.recordedDate
            );
            if (!dateHasSession) {
              const newSession = {
                id: activity.sessionId,
                type: 'easy_run' as const,
                title: activity.notes || `Run - ${activity.recordedDate}`,
                description: 'Imported from Garmin (no matching planned session)',
                durationMinutes: Math.round(activity.actualDurationMinutes),
                estimatedDistanceKm: activity.actualDistanceKm,
                isCompleted: true,
                originalDate: activity.recordedDate,
                scheduledDate: activity.recordedDate,
                weekNumber: 0,
                trainingBlock: 'base' as const,
              };
              dispatch({ type: 'ADD_SESSION', session: newSession, planId: state.plan.id });
            }
          }

          dispatch({ type: 'SAVE_ACTIVITY', activity });

          // Mark the matched session as completed
          const matchedSession = sessions.find((s) => s.id === activity.sessionId);
          if (matchedSession && !matchedSession.isCompleted) {
            dispatch({ type: 'TOGGLE_COMPLETION', sessionId: activity.sessionId });
          }

          // Create a default survey if one doesn't already exist for this session
          // Also check by date to handle plan re-imports that change session IDs
          const existingSurvey = (state.surveys || []).find(
            (s) => s.sessionId === activity.sessionId || s.recordedDate === activity.recordedDate
          );
          if (!existingSurvey) {
            const defaultSurvey: SessionSurvey = {
              id: uuidv4(),
              sessionId: activity.sessionId,
              recordedDate: activity.recordedDate,
              feeling: 3,
              painLevel: 0,
              perceivedIntensity: 3,
            };
            dispatch({ type: 'SAVE_SURVEY', survey: defaultSurvey });
          }
        }

        const newCount = activitiesToSave.filter(
          (a) => !existingActivities.some((e) => e.id === a.id)
        ).length;
        const updatedCount = activitiesToSave.length - newCount;

        let message = `Imported ${activitiesToSave.length} activities`;
        if (updatedCount > 0) {
          message += ` (${newCount} new, ${updatedCount} updated)`;
        }
        if (skippedCount > 0) {
          message += `, ${skippedCount} skipped (manual-only protected)`;
        }

        setResult(message);
        setTimeout(() => setResult(null), 5000);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to parse Garmin CSV');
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
    <div className="garmin-import">
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv"
        onChange={handleFileSelect}
        className="garmin-import__input"
        id="garmin-import-input"
        aria-label="Import Garmin activities CSV"
      />
      <label htmlFor="garmin-import-input" className="garmin-import__button">
        <span className="garmin-import__icon">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        </span>
        Import Garmin Data
      </label>
      {error && (
        <p className="garmin-import__error" role="alert">{error}</p>
      )}
      {result && (
        <p className="garmin-import__success" role="status">{result}</p>
      )}
    </div>
  );
}

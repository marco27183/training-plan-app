import { useRef, useState } from 'react';
import { usePlan } from '../context/PlanContext';
import { parseTrainingPlanCsv } from '../services/csvParser';
import type { PlanEntry } from '../types/index';

const CATEGORY_ICONS: Record<string, string> = {
  running: '',
  cross_training: '',
  custom: '',
};

const CATEGORY_LABELS: Record<string, string> = {
  running: 'Running',
  cross_training: 'Cross Training',
  custom: 'Custom',
};

function getToday(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function PlanSwitcher() {
  const { state, dispatch } = usePlan();
  const { plans } = state;
  const containerRef = useRef<HTMLElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [updateTargetPlanId, setUpdateTargetPlanId] = useState<string | null>(null);
  const [updateResult, setUpdateResult] = useState<string | null>(null);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editingGoalPlanId, setEditingGoalPlanId] = useState<string | null>(null);
  const [goalPaceMin, setGoalPaceMin] = useState('');
  const [goalPaceSec, setGoalPaceSec] = useState('');
  const [goalTimeText, setGoalTimeText] = useState('');

  if (!plans || plans.length <= 1) return null;

  function handleToggleVisibility(planId: string) {
    dispatch({ type: 'TOGGLE_PLAN_VISIBILITY', planId });
  }

  function handleSetActive(planId: string) {
    const el = containerRef.current;
    const rect = el?.getBoundingClientRect();
    const offsetBefore = rect?.top ?? 0;

    dispatch({ type: 'SET_ACTIVE_PLAN', planId });

    requestAnimationFrame(() => {
      if (el) {
        const rectAfter = el.getBoundingClientRect();
        const drift = rectAfter.top - offsetBefore;
        if (Math.abs(drift) > 1) {
          window.scrollBy({ top: drift, behavior: 'instant' });
        }
      }
    });
  }

  function handleDelete(entry: PlanEntry) {
    if (confirm(`Delete "${entry.label}"? This cannot be undone.`)) {
      dispatch({ type: 'DELETE_PLAN', planId: entry.plan.id });
    }
  }

  function handleStartRename(entry: PlanEntry) {
    setEditingPlanId(entry.plan.id);
    setEditLabel(entry.label);
  }

  function handleSaveRename(planId: string) {
    const trimmed = editLabel.trim();
    if (trimmed) {
      dispatch({ type: 'RENAME_PLAN', planId, label: trimmed });
    }
    setEditingPlanId(null);
  }

  function handleCancelRename() {
    setEditingPlanId(null);
  }

  function handleEditGoal(entry: PlanEntry) {
    setEditingGoalPlanId(entry.plan.id);
    const pace = entry.plan.goalPaceSecondsPerKm || 0;
    setGoalPaceMin(pace > 0 ? Math.floor(pace / 60).toString() : '');
    setGoalPaceSec(pace > 0 ? (pace % 60).toString() : '');
    setGoalTimeText(entry.plan.goalPace || '');
  }

  function handleSaveGoal(planId: string) {
    const paceSeconds = (parseInt(goalPaceMin) || 0) * 60 + (parseInt(goalPaceSec) || 0);
    if (paceSeconds > 0) {
      dispatch({
        type: 'SET_GOAL_PACE',
        planId,
        goalPace: goalTimeText.trim() || `${goalPaceMin}:${goalPaceSec.padStart(2, '0')}/km`,
        goalPaceSecondsPerKm: paceSeconds,
      });
    }
    setEditingGoalPlanId(null);
  }

  function handleCancelGoal() {
    setEditingGoalPlanId(null);
  }

  function handleUpdateClick(planId: string) {
    setUpdateTargetPlanId(planId);
    // Trigger file picker
    setTimeout(() => fileInputRef.current?.click(), 0);
  }

  function handleUpdateFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !updateTargetPlanId) return;

    const targetEntry = plans.find((p) => p.plan.id === updateTargetPlanId);
    if (!targetEntry) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const csvText = event.target?.result as string;
        const newPlan = parseTrainingPlanCsv(csvText);
        const today = getToday();
        const existingPlan = targetEntry.plan;
        const existingActivities = state.activities || [];

        // Collect session IDs that have activities or are completed and are in the past
        const preservedSessionIds = new Set<string>();
        for (const week of existingPlan.weeks) {
          for (const session of week.sessions) {
            if (session.scheduledDate <= today) {
              if (session.isCompleted || existingActivities.some((a) => a.sessionId === session.id)) {
                preservedSessionIds.add(session.id);
              }
            }
          }
        }

        // Build merged weeks: keep past preserved sessions, replace future with new plan
        const mergedWeeks = newPlan.weeks.map((newWeek) => {
          const mergedSessions = newWeek.sessions.map((newSession) => {
            if (newSession.scheduledDate <= today) {
              // Look for a matching existing session on the same date with same type
              const existingSession = existingPlan.weeks
                .flatMap((w) => w.sessions)
                .find(
                  (s) =>
                    s.scheduledDate === newSession.scheduledDate &&
                    s.type === newSession.type &&
                    preservedSessionIds.has(s.id)
                );
              if (existingSession) {
                return existingSession;
              }
            }
            return newSession;
          });

          return { ...newWeek, sessions: mergedSessions };
        });

        // Create the updated plan preserving the existing plan's ID
        const updatedPlan = {
          ...newPlan,
          id: existingPlan.id,
          weeks: mergedWeeks,
          lastModifiedAt: new Date().toISOString(),
        };

        // Delete old and re-import merged plan with same label
        dispatch({ type: 'DELETE_PLAN', planId: existingPlan.id });
        dispatch({ type: 'IMPORT_PLAN', plan: updatedPlan, category: targetEntry.category, label: targetEntry.label });

        setUpdateResult('Plan updated successfully!');
        setTimeout(() => setUpdateResult(null), 3000);
      } catch (err) {
        setUpdateResult(err instanceof Error ? err.message : 'Failed to parse CSV');
        setTimeout(() => setUpdateResult(null), 5000);
      }
    };
    reader.onerror = () => {
      setUpdateResult('Failed to read file');
      setTimeout(() => setUpdateResult(null), 5000);
    };
    reader.readAsText(file);

    // Reset
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setUpdateTargetPlanId(null);
  }

  return (
    <section className="plan-switcher" aria-label="Training plans" ref={containerRef}>
      <h2 className="plan-switcher__title">My Plans</h2>
      {/* Hidden file input for plan updates */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv"
        onChange={handleUpdateFile}
        style={{ display: 'none' }}
        aria-hidden="true"
      />
      {updateResult && (
        <p
          className={updateResult.includes('success') ? 'csv-import__success' : 'csv-import__error'}
          role="status"
          style={{ margin: '0 0 8px 0' }}
        >
          {updateResult}
        </p>
      )}
      <div className="plan-switcher__list">
        {plans.map((entry) => (
          <div
            key={entry.plan.id}
            className={`plan-switcher__item${entry.isActive ? ' plan-switcher__item--active' : ''}${!entry.isVisible ? ' plan-switcher__item--hidden' : ''}`}
          >
            <button
              className="plan-switcher__visibility"
              onClick={() => handleToggleVisibility(entry.plan.id)}
              aria-label={entry.isVisible ? 'Hide plan' : 'Show plan'}
              title={entry.isVisible ? 'Hide from calendar' : 'Show in calendar'}
            >
              {entry.isVisible ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
              )}
            </button>

            <button
              className="plan-switcher__info"
              onClick={() => handleSetActive(entry.plan.id)}
              aria-label={`Set ${entry.label} as active plan`}
            >
              <div className="plan-switcher__details">
                {editingPlanId === entry.plan.id ? (
                  <input
                    type="text"
                    value={editLabel}
                    onChange={(e) => setEditLabel(e.target.value)}
                    onBlur={() => handleSaveRename(entry.plan.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveRename(entry.plan.id);
                      if (e.key === 'Escape') handleCancelRename();
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="plan-switcher__rename-input"
                    autoFocus
                    aria-label="Rename plan"
                  />
                ) : (
                  <span
                    className="plan-switcher__label"
                    onDoubleClick={(e) => { e.stopPropagation(); handleStartRename(entry); }}
                    title="Double-click to rename"
                  >
                    {entry.label}
                  </span>
                )}
                <span className="plan-switcher__category">
                  {CATEGORY_LABELS[entry.category] || entry.category}
                </span>
              </div>
              {entry.isActive && (
                <span className="plan-switcher__active-badge">Active</span>
              )}
            </button>

            <div className="plan-switcher__actions">
              <button
                className="plan-switcher__rename-btn"
                onClick={() => handleStartRename(entry)}
                aria-label={`Rename ${entry.label}`}
                title="Rename plan"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              </button>

              <button
                className="plan-switcher__update"
                onClick={() => handleUpdateClick(entry.plan.id)}
                aria-label={`Update ${entry.label}`}
                title="Update plan from CSV"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
              </button>

              <button
                className="plan-switcher__rename-btn"
                onClick={() => handleEditGoal(entry)}
                aria-label={`Set goal pace for ${entry.label}`}
                title={entry.plan.goalPace ? `Goal: ${entry.plan.goalPace}` : 'Set goal pace'}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>
              </button>

              <button
                className="plan-switcher__delete"
                onClick={() => handleDelete(entry)}
                aria-label={`Delete ${entry.label}`}
                title="Delete plan"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
              </button>
            </div>

            {/* Goal pace editor */}
            {editingGoalPlanId === entry.plan.id && (
              <div className="plan-switcher__goal-editor" onClick={(e) => e.stopPropagation()}>
                <div className="plan-switcher__goal-row">
                  <label className="plan-switcher__goal-label">
                    Target pace (min/km)
                    <div className="plan-switcher__goal-pace-inputs">
                      <input
                        type="number"
                        value={goalPaceMin}
                        onChange={(e) => setGoalPaceMin(e.target.value)}
                        placeholder="min"
                        min="2"
                        max="10"
                        className="plan-switcher__goal-input"
                      />
                      <span>:</span>
                      <input
                        type="number"
                        value={goalPaceSec}
                        onChange={(e) => setGoalPaceSec(e.target.value)}
                        placeholder="sec"
                        min="0"
                        max="59"
                        className="plan-switcher__goal-input"
                      />
                    </div>
                  </label>
                </div>
                <div className="plan-switcher__goal-row">
                  <label className="plan-switcher__goal-label">
                    Goal description (e.g., "sub 1:20 HM")
                    <input
                      type="text"
                      value={goalTimeText}
                      onChange={(e) => setGoalTimeText(e.target.value)}
                      placeholder="e.g., sub 1:20:00"
                      className="plan-switcher__goal-text-input"
                    />
                  </label>
                </div>
                <div className="plan-switcher__goal-actions">
                  <button
                    type="button"
                    onClick={handleCancelGoal}
                    className="plan-switcher__goal-btn plan-switcher__goal-btn--cancel"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveGoal(entry.plan.id)}
                    className="plan-switcher__goal-btn plan-switcher__goal-btn--save"
                  >
                    Save
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

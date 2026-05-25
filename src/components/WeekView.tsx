import { useRef, useCallback, useMemo, useState } from 'react';
import { usePlan } from '../context/PlanContext';
import { WeekHeader } from './WeekHeader';
import { DayColumn } from './DayColumn';
import { DndProvider } from './DndProvider';
import { AddSession } from './AddSession';
import { SkipWeekDialog } from './SkipWeekDialog';
import { WeeklyNotesPanel } from './WeeklyNotesPanel';
import type { Session } from '../types';

function getISODateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getDatesForWeek(startDate: string): string[] {
  const dates: string[] = [];
  const start = new Date(startDate + 'T00:00:00');
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    dates.push(getISODateString(d));
  }
  return dates;
}

function getSessionsForDate(sessions: Session[], date: string): Session[] {
  return sessions.filter((s) => s.scheduledDate === date);
}

export function WeekView() {
  const { state, dispatch } = usePlan();
  const touchStartX = useRef<number | null>(null);
  const [showAddSession, setShowAddSession] = useState(false);
  const [showSkipWeekDialog, setShowSkipWeekDialog] = useState(false);
  const [showWeeklyNotes, setShowWeeklyNotes] = useState(false);

  const { plan, currentWeekNumber, plans } = state;

  // Merge sessions from all visible plans for the current week's date range
  const visibleOverlaySessions = useMemo(() => {
    if (!plan) return [];
    const currentWeek = plan.weeks.find((w) => w.weekNumber === currentWeekNumber);
    if (!currentWeek) return [];

    const dates = getDatesForWeek(currentWeek.startDate);
    const dateSet = new Set(dates);

    // Get sessions from other visible plans that fall within this week's dates
    const overlaySessions: Session[] = [];
    for (const entry of (plans || [])) {
      if (!entry.isVisible || entry.plan.id === plan.id) continue;
      for (const week of entry.plan.weeks) {
        for (const session of week.sessions) {
          if (dateSet.has(session.scheduledDate)) {
            overlaySessions.push(session);
          }
        }
      }
    }
    return overlaySessions;
  }, [plan, currentWeekNumber, plans]);

  const handlePrevious = useCallback(() => {
    if (currentWeekNumber > 1) {
      dispatch({ type: 'SET_CURRENT_WEEK', weekNumber: currentWeekNumber - 1 });
    }
  }, [currentWeekNumber, dispatch]);

  const handleNext = useCallback(() => {
    if (plan && currentWeekNumber < plan.weeks.length) {
      dispatch({ type: 'SET_CURRENT_WEEK', weekNumber: currentWeekNumber + 1 });
    }
  }, [currentWeekNumber, plan, dispatch]);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  }, []);

  const handleTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      if (touchStartX.current === null) return;

      const touchEndX = e.changedTouches[0].clientX;
      const delta = touchStartX.current - touchEndX;
      touchStartX.current = null;

      if (Math.abs(delta) > 50) {
        if (delta > 0) {
          handleNext();
        } else {
          handlePrevious();
        }
      }
    },
    [handleNext, handlePrevious]
  );

  if (state.isLoading) {
    return <div className="week-view week-view--loading">Loading plan...</div>;
  }

  if (!plan) {
    return <div className="week-view week-view--empty">No plan available.</div>;
  }

  const currentWeek = plan.weeks.find((w) => w.weekNumber === currentWeekNumber);
  if (!currentWeek) {
    return <div className="week-view week-view--empty">Week not found.</div>;
  }

  const dates = getDatesForWeek(currentWeek.startDate);

  // Find the phase for the current week
  const currentPhase = plan.phases?.find((p) =>
    p.weekNumbers.includes(currentWeek.weekNumber)
  );

  // Check if the active plan is visible
  const activePlanEntry = (plans || []).find((p) => p.plan.id === plan.id);
  const activePlanVisible = activePlanEntry?.isVisible ?? true;

  // Combine active plan sessions (if visible) with overlay sessions
  const allWeekSessions = [
    ...(activePlanVisible ? currentWeek.sessions : []),
    ...visibleOverlaySessions,
  ];

  return (
    <div
      className="week-view"
      style={{ position: 'relative' }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <WeekHeader
        weekNumber={currentWeek.weekNumber}
        startDate={currentWeek.startDate}
        endDate={currentWeek.endDate}
        totalWeeks={plan.weeks.length}
        sessions={allWeekSessions}
        phase={currentPhase}
        onPrevious={handlePrevious}
        onNext={handleNext}
      />
      <DndProvider>
        <div className="week-view__grid">
          {dates.map((date) => {
            const daySessions = getSessionsForDate(allWeekSessions, date);
            return (
              <DayColumn key={date} date={date} sessions={daySessions} />
            );
          })}
        </div>
      </DndProvider>
      <button
        className="week-view__add-btn"
        onClick={() => setShowAddSession(true)}
        aria-label="Add session"
        title="Add a new session"
      >
        +
      </button>
      <button
        className="week-view__skip-btn"
        onClick={() => setShowSkipWeekDialog(true)}
        aria-label="Skip this week"
        title="Skip this week"
      >
        Skip Week
      </button>
      {showAddSession && (
        <AddSession
          defaultDate={dates[0]}
          onClose={() => setShowAddSession(false)}
        />
      )}
      {showSkipWeekDialog && (
        <SkipWeekDialog
          open={showSkipWeekDialog}
          onClose={() => setShowSkipWeekDialog(false)}
          weekNumbers={plan.weeks.map((w) => w.weekNumber)}
        />
      )}
      <button
        className="week-view__notes-btn"
        onClick={() => setShowWeeklyNotes(true)}
        aria-label="Weekly notes"
        title="Weekly notes"
        type="button"
      >
        📝 Notes
      </button>
      {showWeeklyNotes && (
        <div className="week-view__notes-overlay" onClick={() => setShowWeeklyNotes(false)}>
          <div className="week-view__notes-modal" onClick={(e) => e.stopPropagation()}>
            <button
              className="week-view__notes-close"
              onClick={() => setShowWeeklyNotes(false)}
              aria-label="Close notes"
              type="button"
            >
              ✕
            </button>
            <WeeklyNotesPanel weekNumber={currentWeek.weekNumber} planId={plan.id} />
          </div>
        </div>
      )}
    </div>
  );
}

import { useMemo, useCallback, useEffect, useState } from 'react';
import { usePlan } from '../context/PlanContext';
import './MonthView.css';
import { getMonthRange, isValidDropTarget } from '../utils/calendarUtils';
import { DndProvider } from './DndProvider';
import { MonthNavigation } from './MonthNavigation';
import { CalendarGrid } from './CalendarGrid';
import { DayDetailPanel } from './DayDetailPanel';
import { LimitedPeriodPicker } from './LimitedPeriodPicker';
import type { TrainingPhase } from '../types/index';

export function MonthView() {
  const { state, dispatch } = usePlan();
  const { plan, currentMonth, selectedDay, plans } = state;
  const [showLimitedPeriodPicker, setShowLimitedPeriodPicker] = useState(false);

  // Flatten all sessions from the active plan (if visible) + visible overlay plans
  const allSessions = useMemo(() => {
    if (!plan) return [];

    // Check if the active plan is visible
    const activePlanEntry = (plans || []).find((p) => p.plan.id === plan.id);
    const activePlanVisible = activePlanEntry?.isVisible ?? true;

    const sessions = activePlanVisible
      ? plan.weeks.flatMap((week) => week.sessions)
      : [];

    // Add sessions from other visible plans
    for (const entry of (plans || [])) {
      if (!entry.isVisible || entry.plan.id === plan.id) continue;
      for (const week of entry.plan.weeks) {
        sessions.push(...week.sessions);
      }
    }

    return sessions;
  }, [plan, plans]);

  // Compute navigation boundaries
  const planStartDate = plan?.startDate ?? '';
  const planEndDate = plan?.raceDate ?? '';

  const { canGoBack, canGoForward } = useMemo(() => {
    if (!planStartDate || !planEndDate) {
      return { canGoBack: false, canGoForward: false };
    }
    const { minMonth, maxMonth } = getMonthRange(planStartDate, planEndDate);
    const back =
      currentMonth.year > minMonth.year ||
      (currentMonth.year === minMonth.year && currentMonth.month > minMonth.month);
    const forward =
      currentMonth.year < maxMonth.year ||
      (currentMonth.year === maxMonth.year && currentMonth.month < maxMonth.month);
    return { canGoBack: back, canGoForward: forward };
  }, [currentMonth, planStartDate, planEndDate]);

  // Initialize currentMonth to the month containing today on first render
  useEffect(() => {
    const now = new Date();
    const todayYear = now.getFullYear();
    const todayMonth = now.getMonth();
    if (currentMonth.year !== todayYear || currentMonth.month !== todayMonth) {
      if (planStartDate && planEndDate) {
        const { minMonth, maxMonth } = getMonthRange(planStartDate, planEndDate);
        const todayInRange =
          (todayYear > minMonth.year ||
            (todayYear === minMonth.year && todayMonth >= minMonth.month)) &&
          (todayYear < maxMonth.year ||
            (todayYear === maxMonth.year && todayMonth <= maxMonth.month));
        if (todayInRange) {
          dispatch({ type: 'SET_CURRENT_MONTH', year: todayYear, month: todayMonth });
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan]);

  // Handle month navigation
  const handlePrevious = useCallback(() => {
    let newYear = currentMonth.year;
    let newMonth = currentMonth.month - 1;
    if (newMonth < 0) {
      newMonth = 11;
      newYear -= 1;
    }
    dispatch({ type: 'SET_CURRENT_MONTH', year: newYear, month: newMonth });
    dispatch({ type: 'SET_SELECTED_DAY', date: null });
  }, [currentMonth, dispatch]);

  const handleNext = useCallback(() => {
    let newYear = currentMonth.year;
    let newMonth = currentMonth.month + 1;
    if (newMonth > 11) {
      newMonth = 0;
      newYear += 1;
    }
    dispatch({ type: 'SET_CURRENT_MONTH', year: newYear, month: newMonth });
    dispatch({ type: 'SET_SELECTED_DAY', date: null });
  }, [currentMonth, dispatch]);

  const handleDayTap = useCallback(
    (date: string) => {
      dispatch({ type: 'SET_SELECTED_DAY', date });
    },
    [dispatch]
  );

  const handleClosePanel = useCallback(() => {
    dispatch({ type: 'SET_SELECTED_DAY', date: null });
  }, [dispatch]);

  const handleToggleCompletion = useCallback(
    (sessionId: string) => {
      dispatch({ type: 'TOGGLE_COMPLETION', sessionId });
    },
    [dispatch]
  );

  const selectedDaySessions = useMemo(() => {
    if (!selectedDay) return [];
    return allSessions.filter((s) => s.scheduledDate === selectedDay);
  }, [allSessions, selectedDay]);

  // Get phases for the current month to display as a legend/indicator
  const currentMonthPhases = useMemo((): TrainingPhase[] => {
    if (!plan?.phases) return [];
    const monthStart = `${currentMonth.year}-${String(currentMonth.month + 1).padStart(2, '0')}-01`;
    const lastDay = new Date(currentMonth.year, currentMonth.month + 1, 0).getDate();
    const monthEnd = `${currentMonth.year}-${String(currentMonth.month + 1).padStart(2, '0')}-${lastDay}`;

    return plan.phases.filter(
      (p) => p.startDate <= monthEnd && p.endDate >= monthStart
    );
  }, [plan, currentMonth]);

  if (!plan) {
    return null;
  }

  return (
    <div className="month-view">
      <MonthNavigation
        year={currentMonth.year}
        month={currentMonth.month}
        canGoBack={canGoBack}
        canGoForward={canGoForward}
        onPrevious={handlePrevious}
        onNext={handleNext}
      />
      {currentMonthPhases.length > 0 && (
        <div className="month-view__phases">
          {currentMonthPhases.map((phase) => (
            <span
              key={phase.id}
              className="month-view__phase-tag"
              style={{ backgroundColor: phase.color + '20', borderColor: phase.color, color: phase.color }}
            >
              {phase.shortName}
            </span>
          ))}
        </div>
      )}
      <div className="month-view__actions" style={{ display: 'flex', gap: '8px', margin: '8px 0' }}>
        <button
          type="button"
          className="month-view__limited-period-btn"
          onClick={() => setShowLimitedPeriodPicker(true)}
          aria-label="Set limited training period"
          title="Set limited training period (travel/holiday)"
        >
          🏖️ Limited Period
        </button>
      </div>
      <DndProvider
        validateDrop={(targetDate: string) =>
          isValidDropTarget(targetDate, planStartDate, planEndDate)
        }
      >
        <CalendarGrid
          year={currentMonth.year}
          month={currentMonth.month}
          sessions={allSessions}
          selectedDay={selectedDay}
          planStartDate={planStartDate}
          planEndDate={planEndDate}
          phases={plan.phases}
          onDayTap={handleDayTap}
          onSwipeLeft={canGoForward ? handleNext : undefined}
          onSwipeRight={canGoBack ? handlePrevious : undefined}
        />
      </DndProvider>
      <DayDetailPanel
        date={selectedDay ?? ''}
        sessions={selectedDaySessions}
        isOpen={selectedDay !== null}
        onClose={handleClosePanel}
        onToggleCompletion={handleToggleCompletion}
      />
      {showLimitedPeriodPicker && (
        <LimitedPeriodPicker
          open={showLimitedPeriodPicker}
          onClose={() => setShowLimitedPeriodPicker(false)}
        />
      )}
    </div>
  );
}

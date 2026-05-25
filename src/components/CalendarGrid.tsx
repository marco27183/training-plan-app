import { useMemo, useRef } from 'react';
import type { Session, TrainingPhase } from '../types';
import { getCalendarDays, buildSessionMap } from '../utils/calendarUtils';
import { DayCell } from './DayCell';

export interface CalendarGridProps {
  year: number;
  month: number; // 0-indexed
  sessions: Session[]; // All sessions in the plan
  selectedDay: string | null;
  planStartDate: string; // ISO date
  planEndDate: string; // ISO date (race date)
  phases?: TrainingPhase[];
  onDayTap: (date: string) => void;
  onSwipeLeft?: () => void; // Navigate to next month
  onSwipeRight?: () => void; // Navigate to previous month
}

const DAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SWIPE_THRESHOLD = 50;

export function CalendarGrid({
  year,
  month,
  sessions,
  selectedDay,
  planStartDate,
  planEndDate,
  phases,
  onDayTap,
  onSwipeLeft,
  onSwipeRight,
}: CalendarGridProps) {
  const touchStartX = useRef<number | null>(null);

  const calendarDays = useMemo(
    () => getCalendarDays(year, month, planStartDate, planEndDate),
    [year, month, planStartDate, planEndDate]
  );

  const sessionMap = useMemo(() => buildSessionMap(sessions), [sessions]);

  // Build a map of date → phase color for background tinting
  const phaseColorMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!phases) return map;
    for (const phase of phases) {
      // For each day in the phase range, assign the color
      const start = new Date(phase.startDate + 'T00:00:00');
      const end = new Date(phase.endDate + 'T00:00:00');
      const current = new Date(start);
      while (current <= end) {
        const y = current.getFullYear();
        const m = String(current.getMonth() + 1).padStart(2, '0');
        const d = String(current.getDate()).padStart(2, '0');
        map.set(`${y}-${m}-${d}`, phase.color);
        current.setDate(current.getDate() + 1);
      }
    }
    return map;
  }, [phases]);

  function handleTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0].clientX;
  }

  function handleTouchEnd(e: React.TouchEvent) {
    if (touchStartX.current === null) return;

    const touchEndX = e.changedTouches[0].clientX;
    const delta = touchEndX - touchStartX.current;

    if (delta < -SWIPE_THRESHOLD) {
      onSwipeLeft?.();
    } else if (delta > SWIPE_THRESHOLD) {
      onSwipeRight?.();
    }

    touchStartX.current = null;
  }

  return (
    <div
      className="calendar-grid"
      style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)' }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {DAY_HEADERS.map((day) => (
        <div key={day} className="calendar-grid__header" aria-hidden="true">
          {day}
        </div>
      ))}
      {calendarDays.map((calDay) => (
        <DayCell
          key={calDay.date}
          date={calDay.date}
          dayNumber={calDay.dayNumber}
          isCurrentMonth={calDay.isCurrentMonth}
          isToday={calDay.isToday}
          isWithinPlan={calDay.isWithinPlan}
          isSelected={calDay.date === selectedDay}
          sessions={sessionMap.get(calDay.date) || []}
          phaseColor={phaseColorMap.get(calDay.date)}
          onTap={onDayTap}
        />
      ))}
    </div>
  );
}

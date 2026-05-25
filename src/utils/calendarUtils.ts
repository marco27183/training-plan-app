import type { Session, SessionType } from '../types';

/**
 * Represents a single day in the calendar grid.
 */
export interface CalendarDay {
  date: string; // ISO date (YYYY-MM-DD)
  dayNumber: number; // 1-31
  isCurrentMonth: boolean;
  isToday: boolean;
  isWithinPlan: boolean;
}

/**
 * Color mapping for session type categories.
 * Running types share green, swim is blue, strength is orange.
 */
export const SESSION_COLORS: Record<string, string> = {
  running: '#4CAF50',
  swim: '#2196F3',
  strength: '#FF9800',
  race: '#dc2626',
  rest: '#6b7280',
};

/**
 * Priority mapping for session types used in sorting.
 * Running types come first (1-6), then swim (7), then strength (8).
 */
const TYPE_PRIORITY: Record<SessionType, number> = {
  easy_run: 1,
  long_run: 2,
  interval: 3,
  tempo: 4,
  threshold: 5,
  recovery_run: 6,
  swim: 7,
  strength: 8,
  race: 0,
  rest: 9,
};

/**
 * Converts a Date object to an ISO date string (YYYY-MM-DD).
 */
function getISODateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Computes the full calendar grid for a given month.
 * The grid always starts on Sunday and contains either 35 or 42 days.
 * Each day includes flags for current month membership, today highlighting,
 * and whether it falls within the training plan date range.
 */
export function getCalendarDays(
  year: number,
  month: number,
  planStart: string,
  planEnd: string
): CalendarDay[] {
  const firstOfMonth = new Date(year, month, 1);
  // getDay() returns 0=Sun, which is already correct for Sunday-start weeks
  const startDayOfWeek = firstOfMonth.getDay();

  // Grid starts this many days before the 1st
  const gridStart = new Date(year, month, 1 - startDayOfWeek);

  const days: CalendarDay[] = [];
  const today = getISODateString(new Date());
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  // 5 rows if the month fits, 6 rows otherwise
  const totalCells = startDayOfWeek + daysInMonth > 35 ? 42 : 35;

  for (let i = 0; i < totalCells; i++) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    const isoDate = getISODateString(d);

    days.push({
      date: isoDate,
      dayNumber: d.getDate(),
      isCurrentMonth: d.getMonth() === month && d.getFullYear() === year,
      isToday: isoDate === today,
      isWithinPlan: isoDate >= planStart && isoDate <= planEnd,
    });
  }

  return days;
}

/**
 * Groups sessions by their scheduledDate for O(1) lookup.
 * Returns a Map where keys are ISO date strings and values are arrays of sessions.
 */
export function buildSessionMap(sessions: Session[]): Map<string, Session[]> {
  const map = new Map<string, Session[]>();

  for (const session of sessions) {
    const existing = map.get(session.scheduledDate);
    if (existing) {
      existing.push(session);
    } else {
      map.set(session.scheduledDate, [session]);
    }
  }

  return map;
}

/**
 * Returns the navigable month boundaries based on the training plan date range.
 * The min month is the month containing planStart, and the max month is the
 * month containing planEnd.
 */
export function getMonthRange(
  planStart: string,
  planEnd: string
): { minMonth: { year: number; month: number }; maxMonth: { year: number; month: number } } {
  const startDate = new Date(planStart + 'T00:00:00');
  const endDate = new Date(planEnd + 'T00:00:00');

  return {
    minMonth: { year: startDate.getFullYear(), month: startDate.getMonth() },
    maxMonth: { year: endDate.getFullYear(), month: endDate.getMonth() },
  };
}

/**
 * Sorts sessions by type priority: running types first, then swim, then strength.
 * Preserves relative order within each category (stable sort).
 * Returns a new array without mutating the input.
 */
export function sortSessionsByType(sessions: Session[]): Session[] {
  return [...sessions].sort(
    (a, b) => TYPE_PRIORITY[a.type] - TYPE_PRIORITY[b.type]
  );
}

/**
 * Returns true if the given date falls within the training plan date range (inclusive).
 */
export function isValidDropTarget(
  date: string,
  planStart: string,
  planEnd: string
): boolean {
  return date >= planStart && date <= planEnd;
}

/**
 * Formats an ISO date string as a human-readable date.
 * Example: "2026-05-18" → "Monday, May 18, 2026"
 */
export function formatDayDetailDate(isoDate: string): string {
  const date = new Date(isoDate + 'T00:00:00');
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

/**
 * Maps a session type to its color category.
 * All running types map to 'running', others map directly.
 */
export function getSessionColorCategory(
  type: SessionType
): 'running' | 'swim' | 'strength' | 'race' | 'rest' {
  if (
    type === 'easy_run' ||
    type === 'long_run' ||
    type === 'interval' ||
    type === 'tempo' ||
    type === 'threshold' ||
    type === 'recovery_run'
  ) {
    return 'running';
  }
  if (type === 'race') return 'race';
  if (type === 'rest') return 'rest';
  return type as 'swim' | 'strength';
}

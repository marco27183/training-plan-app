import { describe, it, expect } from 'vitest';
import {
  getCalendarDays,
  buildSessionMap,
  getMonthRange,
  sortSessionsByType,
  isValidDropTarget,
  formatDayDetailDate,
  getSessionColorCategory,
  SESSION_COLORS,
} from './calendarUtils';
import type { Session } from '../types';

function makeSession(overrides: Partial<Session> = {}): Session {
  return {
    id: 'test-id',
    type: 'easy_run',
    title: 'Easy Run',
    durationMinutes: 30,
    isCompleted: false,
    originalDate: '2026-05-18',
    scheduledDate: '2026-05-18',
    weekNumber: 1,
    trainingBlock: 'base',
    ...overrides,
  };
}

describe('getCalendarDays', () => {
  it('returns 35 or 42 days (divisible by 7)', () => {
    const days = getCalendarDays(2026, 4, '2026-05-12', '2026-09-19'); // May 2026
    expect(days.length % 7).toBe(0);
    expect([35, 42]).toContain(days.length);
  });

  it('starts on a Monday', () => {
    const days = getCalendarDays(2026, 4, '2026-05-12', '2026-09-19'); // May 2026
    const firstDate = new Date(days[0].date + 'T00:00:00');
    expect(firstDate.getDay()).toBe(1); // Monday
  });

  it('contains all days of the target month with isCurrentMonth true', () => {
    const days = getCalendarDays(2026, 4, '2026-05-12', '2026-09-19'); // May 2026
    const currentMonthDays = days.filter((d) => d.isCurrentMonth);
    // May has 31 days
    expect(currentMonthDays.length).toBe(31);
    // Day numbers should be 1 through 31
    const dayNumbers = currentMonthDays.map((d) => d.dayNumber).sort((a, b) => a - b);
    expect(dayNumbers).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));
  });

  it('marks adjacent month days with isCurrentMonth false', () => {
    const days = getCalendarDays(2026, 4, '2026-05-12', '2026-09-19'); // May 2026
    const adjacentDays = days.filter((d) => !d.isCurrentMonth);
    // All adjacent days should have dates outside May 2026
    for (const day of adjacentDays) {
      const date = new Date(day.date + 'T00:00:00');
      expect(date.getMonth() === 4 && date.getFullYear() === 2026).toBe(false);
    }
  });

  it('marks days within plan range with isWithinPlan true', () => {
    const days = getCalendarDays(2026, 4, '2026-05-12', '2026-09-19'); // May 2026
    for (const day of days) {
      if (day.date >= '2026-05-12' && day.date <= '2026-09-19') {
        expect(day.isWithinPlan).toBe(true);
      } else {
        expect(day.isWithinPlan).toBe(false);
      }
    }
  });

  it('handles February non-leap year (28 days)', () => {
    const days = getCalendarDays(2025, 1, '2025-01-01', '2025-12-31'); // Feb 2025
    const currentMonthDays = days.filter((d) => d.isCurrentMonth);
    expect(currentMonthDays.length).toBe(28);
  });

  it('handles month starting on Monday (no leading days from previous month)', () => {
    // June 2026 starts on Monday
    const days = getCalendarDays(2026, 5, '2026-05-12', '2026-09-19');
    expect(days[0].isCurrentMonth).toBe(true);
    expect(days[0].dayNumber).toBe(1);
  });

  it('handles month starting on Sunday (6 leading days)', () => {
    // March 2026 starts on Sunday
    const days = getCalendarDays(2026, 2, '2026-01-01', '2026-12-31');
    // First 6 days should be from February
    for (let i = 0; i < 6; i++) {
      expect(days[i].isCurrentMonth).toBe(false);
    }
    expect(days[6].isCurrentMonth).toBe(true);
    expect(days[6].dayNumber).toBe(1);
  });
});

describe('buildSessionMap', () => {
  it('returns an empty map for empty input', () => {
    const map = buildSessionMap([]);
    expect(map.size).toBe(0);
  });

  it('groups sessions by scheduledDate', () => {
    const sessions = [
      makeSession({ id: '1', scheduledDate: '2026-05-18' }),
      makeSession({ id: '2', scheduledDate: '2026-05-18' }),
      makeSession({ id: '3', scheduledDate: '2026-05-19' }),
    ];
    const map = buildSessionMap(sessions);
    expect(map.get('2026-05-18')?.length).toBe(2);
    expect(map.get('2026-05-19')?.length).toBe(1);
  });

  it('preserves total session count across all map values', () => {
    const sessions = [
      makeSession({ id: '1', scheduledDate: '2026-05-18' }),
      makeSession({ id: '2', scheduledDate: '2026-05-19' }),
      makeSession({ id: '3', scheduledDate: '2026-05-20' }),
      makeSession({ id: '4', scheduledDate: '2026-05-18' }),
    ];
    const map = buildSessionMap(sessions);
    let total = 0;
    for (const sessions of map.values()) {
      total += sessions.length;
    }
    expect(total).toBe(4);
  });
});

describe('getMonthRange', () => {
  it('returns correct min and max months for a plan range', () => {
    const result = getMonthRange('2026-05-12', '2026-09-19');
    expect(result.minMonth).toEqual({ year: 2026, month: 4 }); // May is month 4
    expect(result.maxMonth).toEqual({ year: 2026, month: 8 }); // September is month 8
  });

  it('handles plan range spanning year boundary', () => {
    const result = getMonthRange('2025-11-01', '2026-02-28');
    expect(result.minMonth).toEqual({ year: 2025, month: 10 }); // November
    expect(result.maxMonth).toEqual({ year: 2026, month: 1 }); // February
  });

  it('handles plan range within a single month', () => {
    const result = getMonthRange('2026-05-01', '2026-05-31');
    expect(result.minMonth).toEqual({ year: 2026, month: 4 });
    expect(result.maxMonth).toEqual({ year: 2026, month: 4 });
  });
});

describe('sortSessionsByType', () => {
  it('places running types before swim and strength', () => {
    const sessions = [
      makeSession({ id: '1', type: 'strength' }),
      makeSession({ id: '2', type: 'swim' }),
      makeSession({ id: '3', type: 'easy_run' }),
    ];
    const sorted = sortSessionsByType(sessions);
    expect(sorted[0].type).toBe('easy_run');
    expect(sorted[1].type).toBe('swim');
    expect(sorted[2].type).toBe('strength');
  });

  it('places swim before strength', () => {
    const sessions = [
      makeSession({ id: '1', type: 'strength' }),
      makeSession({ id: '2', type: 'swim' }),
    ];
    const sorted = sortSessionsByType(sessions);
    expect(sorted[0].type).toBe('swim');
    expect(sorted[1].type).toBe('strength');
  });

  it('preserves relative order within the same category', () => {
    const sessions = [
      makeSession({ id: '1', type: 'easy_run', title: 'First' }),
      makeSession({ id: '2', type: 'long_run', title: 'Second' }),
      makeSession({ id: '3', type: 'interval', title: 'Third' }),
    ];
    const sorted = sortSessionsByType(sessions);
    expect(sorted[0].type).toBe('easy_run');
    expect(sorted[1].type).toBe('long_run');
    expect(sorted[2].type).toBe('interval');
  });

  it('does not mutate the input array', () => {
    const sessions = [
      makeSession({ id: '1', type: 'strength' }),
      makeSession({ id: '2', type: 'easy_run' }),
    ];
    const original = [...sessions];
    sortSessionsByType(sessions);
    expect(sessions).toEqual(original);
  });
});

describe('isValidDropTarget', () => {
  it('returns true for date within plan range', () => {
    expect(isValidDropTarget('2026-05-15', '2026-05-12', '2026-09-19')).toBe(true);
  });

  it('returns true for exact plan start date', () => {
    expect(isValidDropTarget('2026-05-12', '2026-05-12', '2026-09-19')).toBe(true);
  });

  it('returns true for exact plan end date', () => {
    expect(isValidDropTarget('2026-09-19', '2026-05-12', '2026-09-19')).toBe(true);
  });

  it('returns false for date before plan start', () => {
    expect(isValidDropTarget('2026-05-11', '2026-05-12', '2026-09-19')).toBe(false);
  });

  it('returns false for date after plan end', () => {
    expect(isValidDropTarget('2026-09-20', '2026-05-12', '2026-09-19')).toBe(false);
  });
});

describe('formatDayDetailDate', () => {
  it('formats a date as "Weekday, Month Day, Year"', () => {
    // May 18, 2026 is a Monday
    const result = formatDayDetailDate('2026-05-18');
    expect(result).toBe('Monday, May 18, 2026');
  });

  it('formats another date correctly', () => {
    // January 1, 2026 is a Thursday
    const result = formatDayDetailDate('2026-01-01');
    expect(result).toBe('Thursday, January 1, 2026');
  });

  it('formats a weekend date correctly', () => {
    // May 17, 2026 is a Sunday
    const result = formatDayDetailDate('2026-05-17');
    expect(result).toBe('Sunday, May 17, 2026');
  });
});

describe('getSessionColorCategory', () => {
  it('maps easy_run to running', () => {
    expect(getSessionColorCategory('easy_run')).toBe('running');
  });

  it('maps long_run to running', () => {
    expect(getSessionColorCategory('long_run')).toBe('running');
  });

  it('maps interval to running', () => {
    expect(getSessionColorCategory('interval')).toBe('running');
  });

  it('maps tempo to running', () => {
    expect(getSessionColorCategory('tempo')).toBe('running');
  });

  it('maps threshold to running', () => {
    expect(getSessionColorCategory('threshold')).toBe('running');
  });

  it('maps recovery_run to running', () => {
    expect(getSessionColorCategory('recovery_run')).toBe('running');
  });

  it('maps swim to swim', () => {
    expect(getSessionColorCategory('swim')).toBe('swim');
  });

  it('maps strength to strength', () => {
    expect(getSessionColorCategory('strength')).toBe('strength');
  });
});

describe('SESSION_COLORS', () => {
  it('has a color for running', () => {
    expect(SESSION_COLORS.running).toBe('#4CAF50');
  });

  it('has a color for swim', () => {
    expect(SESSION_COLORS.swim).toBe('#2196F3');
  });

  it('has a color for strength', () => {
    expect(SESSION_COLORS.strength).toBe('#FF9800');
  });
});

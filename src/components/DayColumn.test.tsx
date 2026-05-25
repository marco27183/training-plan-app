import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import { DayColumn } from './DayColumn';
import type { Session } from '../types/index';

// Mock usePlan
vi.mock('../context/PlanContext', () => ({
  usePlan: () => ({ state: { plan: null }, dispatch: vi.fn() }),
}));

function createSession(overrides: Partial<Session> = {}): Session {
  return {
    id: 'session-1',
    type: 'easy_run',
    title: 'Easy Run',
    durationMinutes: 45,
    isCompleted: false,
    originalDate: '2026-05-12',
    scheduledDate: '2026-05-12',
    weekNumber: 1,
    trainingBlock: 'base',
    ...overrides,
  };
}

function renderDayColumn(date: string, sessions: Session[]) {
  return render(
    <MemoryRouter>
      <DayColumn date={date} sessions={sessions} />
    </MemoryRouter>
  );
}

describe('DayColumn', () => {
  it('displays the day name and day number', () => {
    // 2026-05-12 is a Tuesday
    renderDayColumn('2026-05-12', []);

    expect(screen.getByText('Tue')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
  });

  it('displays Monday correctly', () => {
    // 2026-05-11 is a Monday
    renderDayColumn('2026-05-11', []);

    expect(screen.getByText('Mon')).toBeInTheDocument();
    expect(screen.getByText('11')).toBeInTheDocument();
  });

  it('displays Sunday correctly', () => {
    // 2026-05-17 is a Sunday
    renderDayColumn('2026-05-17', []);

    expect(screen.getByText('Sun')).toBeInTheDocument();
    expect(screen.getByText('17')).toBeInTheDocument();
  });

  it('renders all sessions as WorkoutCards', () => {
    const sessions = [
      createSession({ id: 's1', title: 'Morning Run', type: 'easy_run' }),
      createSession({ id: 's2', title: 'Pool Laps', type: 'swim' }),
    ];

    renderDayColumn('2026-05-12', sessions);

    expect(screen.getByText('Morning Run')).toBeInTheDocument();
    expect(screen.getByText('Pool Laps')).toBeInTheDocument();
  });

  it('renders empty state when no sessions', () => {
    const { container } = renderDayColumn('2026-05-12', []);

    const sessionsContainer = container.querySelector('.day-column__sessions');
    expect(sessionsContainer).toBeInTheDocument();
    expect(sessionsContainer?.children.length).toBe(0);
  });

  it('highlights today with special class', () => {
    const today = new Date().toISOString().split('T')[0];
    const { container } = renderDayColumn(today, []);

    const column = container.querySelector('.day-column--today');
    expect(column).toBeInTheDocument();
  });

  it('does not highlight non-today dates', () => {
    // Use a date far in the future that won't be today
    const { container } = renderDayColumn('2099-01-01', []);

    const column = container.querySelector('.day-column--today');
    expect(column).not.toBeInTheDocument();
  });
});

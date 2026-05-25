import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WeekView } from './WeekView';
import { WeekNavigation } from './WeekNavigation';
import { WeeklySummary } from './WeeklySummary';
import { WeekHeader } from './WeekHeader';
import type { Session, WeekPlan, TrainingPlan, PlanState } from '../types';

// Mock usePlan hook
const mockDispatch = vi.fn();
let mockState: PlanState;

vi.mock('../context/PlanContext', () => ({
  usePlan: () => ({ state: mockState, dispatch: mockDispatch }),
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

function createWeek(overrides: Partial<WeekPlan> = {}): WeekPlan {
  return {
    weekNumber: 1,
    startDate: '2026-05-11',
    endDate: '2026-05-17',
    trainingBlock: 'base',
    isRecoveryWeek: false,
    isLimitedPeriod: false,
    targetVolumeKm: 50,
    sessions: [
      createSession({ id: 's1', scheduledDate: '2026-05-11', title: 'Easy Run' }),
      createSession({ id: 's2', scheduledDate: '2026-05-12', title: 'Interval', type: 'interval' }),
      createSession({ id: 's3', scheduledDate: '2026-05-13', title: 'Swim', type: 'swim' }),
      createSession({ id: 's4', scheduledDate: '2026-05-14', title: 'Tempo', type: 'tempo', isCompleted: true }),
    ],
    ...overrides,
  };
}

function createPlan(weeks: WeekPlan[] = [createWeek()]): TrainingPlan {
  return {
    id: 'plan-1',
    raceDate: '2026-09-19',
    startDate: '2026-05-11',
    weeks,
    createdAt: '2026-05-01T00:00:00Z',
    lastModifiedAt: '2026-05-01T00:00:00Z',
    version: 1,
  };
}

describe('WeekNavigation', () => {
  it('renders prev and next buttons', () => {
    const onPrev = vi.fn();
    const onNext = vi.fn();
    render(
      <WeekNavigation
        currentWeekNumber={5}
        totalWeeks={19}
        onPrevious={onPrev}
        onNext={onNext}
      />
    );

    const prevBtn = screen.getByLabelText('Previous week');
    const nextBtn = screen.getByLabelText('Next week');
    expect(prevBtn).toBeInTheDocument();
    expect(nextBtn).toBeInTheDocument();
  });

  it('disables previous button on first week', () => {
    render(
      <WeekNavigation
        currentWeekNumber={1}
        totalWeeks={19}
        onPrevious={vi.fn()}
        onNext={vi.fn()}
      />
    );
    expect(screen.getByLabelText('Previous week')).toBeDisabled();
  });

  it('disables next button on last week', () => {
    render(
      <WeekNavigation
        currentWeekNumber={19}
        totalWeeks={19}
        onPrevious={vi.fn()}
        onNext={vi.fn()}
      />
    );
    expect(screen.getByLabelText('Next week')).toBeDisabled();
  });

  it('calls onPrevious when prev button clicked', () => {
    const onPrev = vi.fn();
    render(
      <WeekNavigation
        currentWeekNumber={5}
        totalWeeks={19}
        onPrevious={onPrev}
        onNext={vi.fn()}
      />
    );
    fireEvent.click(screen.getByLabelText('Previous week'));
    expect(onPrev).toHaveBeenCalledTimes(1);
  });

  it('calls onNext when next button clicked', () => {
    const onNext = vi.fn();
    render(
      <WeekNavigation
        currentWeekNumber={5}
        totalWeeks={19}
        onPrevious={vi.fn()}
        onNext={onNext}
      />
    );
    fireEvent.click(screen.getByLabelText('Next week'));
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});

describe('WeeklySummary', () => {
  it('shows correct completed/total count', () => {
    const sessions = [
      createSession({ id: 's1', isCompleted: true }),
      createSession({ id: 's2', isCompleted: true }),
      createSession({ id: 's3', isCompleted: false }),
      createSession({ id: 's4', isCompleted: false }),
    ];
    render(<WeeklySummary sessions={sessions} />);
    expect(screen.getByText('2/4 completed')).toBeInTheDocument();
  });

  it('shows 0/0 for empty sessions', () => {
    render(<WeeklySummary sessions={[]} />);
    expect(screen.getByText('0/0 completed')).toBeInTheDocument();
  });
});

describe('WeekHeader', () => {
  it('displays week number and date range', () => {
    render(
      <WeekHeader
        weekNumber={3}
        startDate="2026-05-25"
        endDate="2026-05-31"
        totalWeeks={19}
        sessions={[]}
        onPrevious={vi.fn()}
        onNext={vi.fn()}
      />
    );
    expect(screen.getByText('Week 3')).toBeInTheDocument();
    expect(screen.getByText(/May 25/)).toBeInTheDocument();
    expect(screen.getByText(/May 31/)).toBeInTheDocument();
  });
});

describe('WeekView', () => {
  beforeEach(() => {
    mockDispatch.mockClear();
    mockState = {
      plan: createPlan([
        createWeek(),
        createWeek({
          weekNumber: 2,
          startDate: '2026-05-18',
          endDate: '2026-05-24',
          sessions: [],
        }),
      ]),
      currentWeekNumber: 1,
      currentMonth: { year: 2026, month: 4 },
      viewMode: 'week',
      selectedDay: null,
      storageType: 'indexeddb',
      storageError: null,
      storageWarning: null,
      isLoading: false,
    };
  });

  it('renders loading state', () => {
    mockState.isLoading = true;
    render(<WeekView />);
    expect(screen.getByText('Loading plan...')).toBeInTheDocument();
  });

  it('renders empty state when no plan', () => {
    mockState.plan = null;
    mockState.isLoading = false;
    render(<WeekView />);
    expect(screen.getByText('No plan available.')).toBeInTheDocument();
  });

  it('renders 7 day columns', () => {
    render(<MemoryRouter><WeekView /></MemoryRouter>);
    expect(screen.getByText('Mon')).toBeInTheDocument();
    expect(screen.getByText('Tue')).toBeInTheDocument();
    expect(screen.getByText('Wed')).toBeInTheDocument();
    expect(screen.getByText('Thu')).toBeInTheDocument();
    expect(screen.getByText('Fri')).toBeInTheDocument();
    expect(screen.getByText('Sat')).toBeInTheDocument();
    expect(screen.getByText('Sun')).toBeInTheDocument();
  });

  it('displays sessions in their correct day columns', () => {
    render(<MemoryRouter><WeekView /></MemoryRouter>);
    // WorkoutCard renders both the type label and the title, so some text appears twice
    expect(screen.getAllByText('Easy Run').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Interval')).toBeInTheDocument();
    expect(screen.getAllByText('Swim').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Tempo').length).toBeGreaterThanOrEqual(1);
  });

  it('dispatches SET_CURRENT_WEEK on next navigation', () => {
    render(<MemoryRouter><WeekView /></MemoryRouter>);
    fireEvent.click(screen.getByLabelText('Next week'));
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SET_CURRENT_WEEK',
      weekNumber: 2,
    });
  });

  it('dispatches SET_CURRENT_WEEK on previous navigation', () => {
    mockState.currentWeekNumber = 2;
    render(<MemoryRouter><WeekView /></MemoryRouter>);
    fireEvent.click(screen.getByLabelText('Previous week'));
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SET_CURRENT_WEEK',
      weekNumber: 1,
    });
  });

  it('navigates to next week on left swipe (delta > 50px)', () => {
    render(<MemoryRouter><WeekView /></MemoryRouter>);
    const weekView = document.querySelector('.week-view')!;

    fireEvent.touchStart(weekView, {
      touches: [{ clientX: 300 }],
    });
    fireEvent.touchEnd(weekView, {
      changedTouches: [{ clientX: 200 }],
    });

    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SET_CURRENT_WEEK',
      weekNumber: 2,
    });
  });

  it('navigates to previous week on right swipe (delta > 50px)', () => {
    mockState.currentWeekNumber = 2;
    render(<MemoryRouter><WeekView /></MemoryRouter>);
    const weekView = document.querySelector('.week-view')!;

    fireEvent.touchStart(weekView, {
      touches: [{ clientX: 200 }],
    });
    fireEvent.touchEnd(weekView, {
      changedTouches: [{ clientX: 300 }],
    });

    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SET_CURRENT_WEEK',
      weekNumber: 1,
    });
  });

  it('does not navigate on small swipe (delta < 50px)', () => {
    render(<MemoryRouter><WeekView /></MemoryRouter>);
    const weekView = document.querySelector('.week-view')!;

    fireEvent.touchStart(weekView, {
      touches: [{ clientX: 300 }],
    });
    fireEvent.touchEnd(weekView, {
      changedTouches: [{ clientX: 270 }],
    });

    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('highlights current day when week contains today', () => {
    // Set up a week that contains today
    const today = new Date();
    const monday = new Date(today);
    monday.setDate(today.getDate() - ((today.getDay() + 6) % 7)); // Get Monday of current week
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);

    const toISO = (d: Date) => {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    mockState.plan = createPlan([
      createWeek({
        weekNumber: 1,
        startDate: toISO(monday),
        endDate: toISO(sunday),
        sessions: [],
      }),
    ]);

    render(<MemoryRouter><WeekView /></MemoryRouter>);
    const todayColumn = document.querySelector('.day-column--today');
    expect(todayColumn).toBeInTheDocument();
  });

  it('dispatches TOGGLE_COMPLETION when completion toggle is clicked on a workout card', () => {
    render(<MemoryRouter><WeekView /></MemoryRouter>);

    // Find the completion toggle for an incomplete session and click it
    const toggleButtons = screen.getAllByLabelText('Mark as complete');
    expect(toggleButtons.length).toBeGreaterThan(0);

    fireEvent.click(toggleButtons[0]);

    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'TOGGLE_COMPLETION',
      sessionId: 's1',
    });
  });

  it('shows completed visual indicator on completed workout cards', () => {
    render(<MemoryRouter><WeekView /></MemoryRouter>);

    // Session s4 is marked as completed in our test data
    const completedCards = document.querySelectorAll('.workout-card--completed');
    expect(completedCards.length).toBe(1);
  });

  it('shows checkmark on completed session toggle and circle on incomplete', () => {
    render(<MemoryRouter><WeekView /></MemoryRouter>);

    // s4 is completed - should show "Mark as incomplete" with checkmark
    const incompleteToggle = screen.getByLabelText('Mark as incomplete');
    expect(incompleteToggle.textContent).toBe('✓');

    // Other sessions are not completed - should show "Mark as complete" with circle
    const completeToggles = screen.getAllByLabelText('Mark as complete');
    expect(completeToggles.length).toBe(3);
    completeToggles.forEach((toggle) => {
      expect(toggle.textContent).toBe('○');
    });
  });

  it('updates weekly summary count when sessions have different completion states', () => {
    // The default week has 4 sessions, 1 completed (s4)
    render(<MemoryRouter><WeekView /></MemoryRouter>);
    expect(screen.getByText('1/4 completed')).toBeInTheDocument();
  });
});

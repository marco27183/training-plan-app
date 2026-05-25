import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DashboardView } from './DashboardView';
import { TodaySection } from './TodaySection';
import { ProgressSummary } from './ProgressSummary';
import { UpcomingSection } from './UpcomingSection';
import { DashboardSessionCard } from './DashboardSessionCard';
import type { Session, WeekPlan, TrainingPlan, PlanState } from '../types';
import type { UpcomingDayGroup } from '../utils/dashboardUtils';

// Mock usePlan hook
const mockDispatch = vi.fn();
let mockState: PlanState;

vi.mock('../context/PlanContext', () => ({
  usePlan: () => ({ state: mockState, dispatch: mockDispatch }),
}));

// Mock useNavigate
const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

// Helper to create a session
function createSession(overrides: Partial<Session> = {}): Session {
  return {
    id: 'session-1',
    type: 'easy_run',
    title: 'Easy Run',
    durationMinutes: 45,
    isCompleted: false,
    originalDate: '2026-06-15',
    scheduledDate: '2026-06-15',
    weekNumber: 5,
    trainingBlock: 'build',
    ...overrides,
  };
}

// Helper to create a week
function createWeek(overrides: Partial<WeekPlan> = {}): WeekPlan {
  return {
    weekNumber: 5,
    startDate: '2026-06-15',
    endDate: '2026-06-21',
    trainingBlock: 'build',
    isRecoveryWeek: false,
    isLimitedPeriod: false,
    targetVolumeKm: 55,
    sessions: [
      createSession({ id: 's1', scheduledDate: '2026-06-15', type: 'easy_run', title: 'Easy Run' }),
      createSession({ id: 's2', scheduledDate: '2026-06-15', type: 'interval', title: 'Intervals' }),
      createSession({ id: 's3', scheduledDate: '2026-06-16', type: 'swim', title: 'Pool Session' }),
      createSession({ id: 's4', scheduledDate: '2026-06-17', type: 'strength', title: 'Gym Session' }),
      createSession({ id: 's5', scheduledDate: '2026-06-18', type: 'tempo', title: 'Tempo Run' }),
    ],
    ...overrides,
  };
}

// Helper to create a plan with today in range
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

// Helper to create a plan where "today" is a specific date within the plan
function createPlanForToday(today: string): TrainingPlan {
  // Create a week that contains today
  const todayDate = new Date(today + 'T00:00:00');
  const dayOfWeek = (todayDate.getDay() + 6) % 7; // 0=Mon, 6=Sun
  const monday = new Date(todayDate);
  monday.setDate(todayDate.getDate() - dayOfWeek);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const toISO = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const startDate = toISO(monday);
  const endDate = toISO(sunday);

  // Create sessions for today and upcoming days
  const nextDay1 = new Date(todayDate);
  nextDay1.setDate(todayDate.getDate() + 1);
  const nextDay2 = new Date(todayDate);
  nextDay2.setDate(todayDate.getDate() + 2);

  const week: WeekPlan = {
    weekNumber: 5,
    startDate,
    endDate,
    trainingBlock: 'build',
    isRecoveryWeek: false,
    isLimitedPeriod: false,
    targetVolumeKm: 55,
    sessions: [
      createSession({ id: 's1', scheduledDate: today, type: 'easy_run', title: 'Morning Easy Run' }),
      createSession({ id: 's2', scheduledDate: today, type: 'swim', title: 'Pool Session' }),
      createSession({ id: 's3', scheduledDate: toISO(nextDay1), type: 'interval', title: 'Track Intervals' }),
      createSession({ id: 's4', scheduledDate: toISO(nextDay2), type: 'strength', title: 'Gym Session' }),
    ],
  };

  // Set race date well after the plan
  const raceDate = new Date(todayDate);
  raceDate.setDate(todayDate.getDate() + 60);

  return {
    id: 'plan-1',
    raceDate: toISO(raceDate),
    startDate,
    weeks: [week],
    createdAt: '2026-05-01T00:00:00Z',
    lastModifiedAt: '2026-05-01T00:00:00Z',
    version: 1,
  };
}

// Get today's ISO date string (same logic as DashboardView)
function getToday(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

describe('DashboardView', () => {
  beforeEach(() => {
    mockDispatch.mockClear();
    mockNavigate.mockClear();
  });

  it('renders loading state with spinner', () => {
    mockState = {
      plan: null,
      currentWeekNumber: 1,
      currentMonth: { year: 2026, month: 4 },
      viewMode: 'week',
      selectedDay: null,
      storageType: 'indexeddb',
      storageError: null,
      storageWarning: null,
      isLoading: true,
    };

    render(
      <MemoryRouter>
        <DashboardView />
      </MemoryRouter>
    );

    expect(screen.getByText('Loading your plan...')).toBeInTheDocument();
    expect(screen.getByLabelText('Loading your plan...')).toBeInTheDocument();
  });

  it('renders empty state message when plan is null', () => {
    mockState = {
      plan: null,
      currentWeekNumber: 1,
      currentMonth: { year: 2026, month: 4 },
      viewMode: 'week',
      selectedDay: null,
      storageType: 'indexeddb',
      storageError: null,
      storageWarning: null,
      isLoading: false,
    };

    render(
      <MemoryRouter>
        <DashboardView />
      </MemoryRouter>
    );

    expect(
      screen.getByText('No training plan found. Import a plan or generate one to get started.')
    ).toBeInTheDocument();
  });

  it('renders all three sections with a valid plan', () => {
    const today = getToday();
    const plan = createPlanForToday(today);

    mockState = {
      plan,
      currentWeekNumber: 5,
      currentMonth: { year: 2026, month: 4 },
      viewMode: 'week',
      selectedDay: null,
      storageType: 'indexeddb',
      storageError: null,
      storageWarning: null,
      isLoading: false,
    };

    render(
      <MemoryRouter>
        <DashboardView />
      </MemoryRouter>
    );

    // Today section
    expect(screen.getByText('Today')).toBeInTheDocument();
    // Progress section
    expect(screen.getByText('Progress')).toBeInTheDocument();
    // Upcoming section
    expect(screen.getByText('Upcoming')).toBeInTheDocument();
  });
});

describe('TodaySection', () => {
  beforeEach(() => {
    mockDispatch.mockClear();
    mockNavigate.mockClear();
    mockState = {
      plan: null,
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

  it('displays rest day message when no sessions', () => {
    render(
      <MemoryRouter>
        <TodaySection sessions={[]} hasNoSessions={true} />
      </MemoryRouter>
    );

    expect(
      screen.getByText('Rest day — no training planned for today')
    ).toBeInTheDocument();
  });

  it('displays sessions in correct order (running before swim before strength)', () => {
    const sessions = [
      createSession({ id: 's1', type: 'easy_run', title: 'Easy Run' }),
      createSession({ id: 's2', type: 'swim', title: 'Pool Session' }),
      createSession({ id: 's3', type: 'strength', title: 'Gym Session' }),
    ];

    render(
      <MemoryRouter>
        <TodaySection sessions={sessions} hasNoSessions={false} />
      </MemoryRouter>
    );

    // Get the session card elements (not the completion toggle buttons)
    const easyRunCard = screen.getByRole('button', { name: /Easy Run: Easy Run/ });
    const swimCard = screen.getByRole('button', { name: /Swim: Pool Session/ });
    const strengthCard = screen.getByRole('button', { name: /Strength: Gym Session/ });

    // Verify all cards are rendered
    expect(easyRunCard).toBeInTheDocument();
    expect(swimCard).toBeInTheDocument();
    expect(strengthCard).toBeInTheDocument();

    // Verify order by checking DOM position
    const allCards = screen.getAllByRole('button').filter(
      (btn) => btn.getAttribute('aria-label')?.includes(':') && !btn.getAttribute('aria-label')?.startsWith('Mark')
    );
    expect(allCards[0]).toHaveAttribute('aria-label', expect.stringContaining('Easy Run'));
    expect(allCards[1]).toHaveAttribute('aria-label', expect.stringContaining('Pool Session'));
    expect(allCards[2]).toHaveAttribute('aria-label', expect.stringContaining('Gym Session'));
  });
});

describe('ProgressSummary', () => {
  it('shows all required metrics', () => {
    render(
      <ProgressSummary
        currentBlock="build"
        weekNumber={7}
        totalWeeks={19}
        completionPercentage={65}
        completedCount={13}
        totalScheduledCount={20}
        elapsedProportion={0.4}
        daysUntilRace={42}
        isFullAdherence={false}
      />
    );

    // Block name (capitalized)
    expect(screen.getByText('Build')).toBeInTheDocument();
    // Week X of Y
    expect(screen.getByText('Week 7 of 19')).toBeInTheDocument();
    // Completion count
    expect(screen.getByText('13/20')).toBeInTheDocument();
    // Days until race
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('days to race day')).toBeInTheDocument();
    // Progress bar
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('shows full adherence indicator when isFullAdherence is true', () => {
    render(
      <ProgressSummary
        currentBlock="base"
        weekNumber={3}
        totalWeeks={19}
        completionPercentage={100}
        completedCount={6}
        totalScheduledCount={6}
        elapsedProportion={0.15}
        daysUntilRace={100}
        isFullAdherence={true}
      />
    );

    expect(screen.getByText('🎯 On track!')).toBeInTheDocument();
  });

  it('hides full adherence indicator when isFullAdherence is false', () => {
    render(
      <ProgressSummary
        currentBlock="base"
        weekNumber={3}
        totalWeeks={19}
        completionPercentage={80}
        completedCount={4}
        totalScheduledCount={5}
        elapsedProportion={0.15}
        daysUntilRace={100}
        isFullAdherence={false}
      />
    );

    expect(screen.queryByText('🎯 On track!')).not.toBeInTheDocument();
  });
});

describe('UpcomingSection', () => {
  beforeEach(() => {
    mockDispatch.mockClear();
    mockNavigate.mockClear();
    mockState = {
      plan: null,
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

  it('groups sessions by day with correct labels', () => {
    const days: UpcomingDayGroup[] = [
      {
        date: '2026-06-16',
        weekdayName: 'Tuesday',
        displayDate: 'Jun 16',
        sessions: [
          createSession({ id: 's1', scheduledDate: '2026-06-16', type: 'interval', title: 'Track Intervals' }),
        ],
        isRestDay: false,
      },
      {
        date: '2026-06-17',
        weekdayName: 'Wednesday',
        displayDate: 'Jun 17',
        sessions: [],
        isRestDay: true,
      },
      {
        date: '2026-06-18',
        weekdayName: 'Thursday',
        displayDate: 'Jun 18',
        sessions: [
          createSession({ id: 's2', scheduledDate: '2026-06-18', type: 'tempo', title: 'Tempo Run' }),
        ],
        isRestDay: false,
      },
    ];

    render(
      <MemoryRouter>
        <UpcomingSection days={days} />
      </MemoryRouter>
    );

    // Check day labels
    expect(screen.getByText('Tuesday, Jun 16')).toBeInTheDocument();
    expect(screen.getByText('Wednesday, Jun 17')).toBeInTheDocument();
    expect(screen.getByText('Thursday, Jun 18')).toBeInTheDocument();
  });

  it('displays rest day indicator for days with no sessions', () => {
    const days: UpcomingDayGroup[] = [
      {
        date: '2026-06-17',
        weekdayName: 'Wednesday',
        displayDate: 'Jun 17',
        sessions: [],
        isRestDay: true,
      },
    ];

    render(
      <MemoryRouter>
        <UpcomingSection days={days} />
      </MemoryRouter>
    );

    expect(screen.getByText('Rest day')).toBeInTheDocument();
  });

  it('displays sessions for days that have them', () => {
    const days: UpcomingDayGroup[] = [
      {
        date: '2026-06-16',
        weekdayName: 'Tuesday',
        displayDate: 'Jun 16',
        sessions: [
          createSession({ id: 's1', scheduledDate: '2026-06-16', type: 'interval', title: 'Track Intervals' }),
          createSession({ id: 's2', scheduledDate: '2026-06-16', type: 'swim', title: 'Pool Session' }),
        ],
        isRestDay: false,
      },
    ];

    render(
      <MemoryRouter>
        <UpcomingSection days={days} />
      </MemoryRouter>
    );

    expect(screen.getByText('Track Intervals')).toBeInTheDocument();
    expect(screen.getByText('Pool Session')).toBeInTheDocument();
  });
});

describe('DashboardSessionCard', () => {
  beforeEach(() => {
    mockDispatch.mockClear();
    mockNavigate.mockClear();
    mockState = {
      plan: null,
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

  it('shows pace for running sessions with pace targets', () => {
    const session = createSession({
      id: 's1',
      type: 'easy_run',
      title: 'Easy Run',
      paceTarget: { minPaceSecondsPerKm: 300, maxPaceSecondsPerKm: 330 },
    });

    render(
      <MemoryRouter>
        <DashboardSessionCard session={session} showPace={true} showCompletion={true} />
      </MemoryRouter>
    );

    // Should show pace range formatted as "M:SS - M:SS /km"
    expect(screen.getByText('5:00 - 5:30 /km')).toBeInTheDocument();
  });

  it('hides pace for swim sessions', () => {
    const session = createSession({
      id: 's1',
      type: 'swim',
      title: 'Pool Session',
      paceTarget: { minPaceSecondsPerKm: 300, maxPaceSecondsPerKm: 330 },
    });

    render(
      <MemoryRouter>
        <DashboardSessionCard session={session} showPace={false} showCompletion={true} />
      </MemoryRouter>
    );

    expect(screen.queryByText(/\/km/)).not.toBeInTheDocument();
  });

  it('hides pace for strength sessions', () => {
    const session = createSession({
      id: 's1',
      type: 'strength',
      title: 'Gym Session',
    });

    render(
      <MemoryRouter>
        <DashboardSessionCard session={session} showPace={false} showCompletion={true} />
      </MemoryRouter>
    );

    expect(screen.queryByText(/\/km/)).not.toBeInTheDocument();
  });

  it('dispatches TOGGLE_COMPLETION action when completion toggle is clicked', () => {
    const session = createSession({ id: 'session-42', isCompleted: false });

    render(
      <MemoryRouter>
        <DashboardSessionCard session={session} showPace={false} showCompletion={true} />
      </MemoryRouter>
    );

    const toggle = screen.getByLabelText('Mark as complete');
    fireEvent.click(toggle);

    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'TOGGLE_COMPLETION',
      sessionId: 'session-42',
    });
  });

  it('does not show completion toggle when showCompletion is false', () => {
    const session = createSession({ id: 's1' });

    render(
      <MemoryRouter>
        <DashboardSessionCard session={session} showPace={false} showCompletion={false} />
      </MemoryRouter>
    );

    expect(screen.queryByLabelText('Mark as complete')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Mark as incomplete')).not.toBeInTheDocument();
  });

  it('navigates to detail view when card is clicked', () => {
    const session = createSession({ id: 'abc-123' });

    render(
      <MemoryRouter>
        <DashboardSessionCard session={session} showPace={false} showCompletion={false} />
      </MemoryRouter>
    );

    const card = screen.getByRole('button', { name: /Easy Run/ });
    fireEvent.click(card);

    expect(mockNavigate).toHaveBeenCalledWith('/detail/abc-123');
  });

  it('does not navigate when completion toggle is clicked', () => {
    const session = createSession({ id: 's1' });

    render(
      <MemoryRouter>
        <DashboardSessionCard session={session} showPace={false} showCompletion={true} />
      </MemoryRouter>
    );

    const toggle = screen.getByLabelText('Mark as complete');
    fireEvent.click(toggle);

    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('shows filled checkmark when session is completed', () => {
    const session = createSession({ id: 's1', isCompleted: true });

    render(
      <MemoryRouter>
        <DashboardSessionCard session={session} showPace={false} showCompletion={true} />
      </MemoryRouter>
    );

    const toggle = screen.getByLabelText('Mark as incomplete');
    expect(toggle.textContent).toBe('✓');
  });

  it('shows unfilled circle when session is not completed', () => {
    const session = createSession({ id: 's1', isCompleted: false });

    render(
      <MemoryRouter>
        <DashboardSessionCard session={session} showPace={false} showCompletion={true} />
      </MemoryRouter>
    );

    const toggle = screen.getByLabelText('Mark as complete');
    expect(toggle.textContent).toBe('○');
  });

  it('displays session title, duration, and type', () => {
    const session = createSession({
      id: 's1',
      type: 'tempo',
      title: 'Tempo Run',
      durationMinutes: 50,
    });

    render(
      <MemoryRouter>
        <DashboardSessionCard session={session} showPace={false} showCompletion={false} />
      </MemoryRouter>
    );

    expect(screen.getByText('Tempo Run')).toBeInTheDocument();
    expect(screen.getByText('50 min')).toBeInTheDocument();
    expect(screen.getByText('Tempo')).toBeInTheDocument();
  });
});

import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StatsView } from './StatsView';
import type { PlanState, ActivityData, Session, WeekPlan, TrainingPlan } from '../types';

// Mock usePlan hook
const mockDispatch = vi.fn();
let mockState: PlanState;

vi.mock('../context/PlanContext', () => ({
  usePlan: () => ({ state: mockState, dispatch: mockDispatch }),
}));

// Mock recharts — jsdom doesn't support SVG rendering
vi.mock('recharts', () => ({
  ComposedChart: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="composed-chart">{children}</div>
  ),
  Line: () => <div data-testid="chart-line" />,
  Scatter: () => <div data-testid="chart-scatter" />,
  XAxis: () => <div data-testid="x-axis" />,
  YAxis: () => <div data-testid="y-axis" />,
  Tooltip: () => <div data-testid="tooltip" />,
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="responsive-container">{children}</div>
  ),
  ReferenceLine: () => <div data-testid="reference-line" />,
}));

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

// Helper to create an activity
function createActivity(overrides: Partial<ActivityData> = {}): ActivityData {
  return {
    id: 'activity-1',
    sessionId: 'session-1',
    recordedDate: '2026-06-15',
    actualDistanceKm: 8,
    actualDurationMinutes: 45,
    averagePaceSecondsPerKm: 340,
    source: 'manual',
    ...overrides,
  };
}

// Helper to create a plan with sessions
function createPlan(sessions: Session[] = [createSession()]): TrainingPlan {
  const week: WeekPlan = {
    weekNumber: 5,
    startDate: '2026-06-15',
    endDate: '2026-06-21',
    trainingBlock: 'build',
    isRecoveryWeek: false,
    isLimitedPeriod: false,
    targetVolumeKm: 55,
    sessions,
  };

  return {
    id: 'plan-1',
    raceDate: '2026-09-19',
    startDate: '2026-05-11',
    weeks: [week],
    createdAt: '2026-05-01T00:00:00Z',
    lastModifiedAt: '2026-05-01T00:00:00Z',
    version: 1,
  };
}

// Helper to create a base PlanState
function createBaseState(overrides: Partial<PlanState> = {}): PlanState {
  return {
    plans: [],
    plan: null,
    currentWeekNumber: 1,
    currentMonth: { year: 2026, month: 6 },
    viewMode: 'week',
    selectedDay: null,
    storageType: 'indexeddb',
    storageError: null,
    storageWarning: null,
    isLoading: false,
    activities: [],
    surveys: [],
    weeklyNotes: [],
    healthEntries: [],
    adjustments: [],
    undoStack: { entries: [], pointer: -1 },
    injuryMode: { isActive: false },
    weightTrackingEnabled: false,
    ...overrides,
  };
}

describe('MetricSelector', () => {
  beforeEach(() => {
    mockDispatch.mockClear();
  });

  it('renders all 5 metric options', () => {
    mockState = createBaseState({
      plan: createPlan(),
      activities: [createActivity()],
    });

    render(<StatsView />);

    expect(screen.getByText('Pace')).toBeInTheDocument();
    expect(screen.getByText('Duration')).toBeInTheDocument();
    expect(screen.getByText('Heart Rate')).toBeInTheDocument();
    expect(screen.getByText('Temperature')).toBeInTheDocument();
    expect(screen.getByText('Distance')).toBeInTheDocument();

    // Verify there are exactly 5 radio inputs in the metric selector
    const radios = screen.getAllByRole('radio', { checked: undefined });
    const metricRadios = radios.filter(
      (r) => r.getAttribute('name') === 'metric'
    );
    expect(metricRadios).toHaveLength(5);
  });

  it('defaults to pace selected', () => {
    mockState = createBaseState({
      plan: createPlan(),
      activities: [createActivity()],
    });

    render(<StatsView />);

    const metricRadios = screen.getAllByRole('radio').filter(
      (r) => r.getAttribute('name') === 'metric'
    );
    const paceRadio = metricRadios.find(
      (r) => r.getAttribute('value') === 'pace'
    );
    expect(paceRadio).toBeChecked();
  });
});

describe('RunTypeFilter', () => {
  beforeEach(() => {
    mockDispatch.mockClear();
  });

  it('renders all 7 run type options', () => {
    mockState = createBaseState({
      plan: createPlan(),
      activities: [createActivity()],
    });

    render(<StatsView />);

    expect(screen.getByRole('radio', { name: 'All' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Easy Run' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Long Run' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Interval' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Tempo' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Threshold' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Recovery' })).toBeInTheDocument();
  });

  it('defaults to All selected', () => {
    mockState = createBaseState({
      plan: createPlan(),
      activities: [createActivity()],
    });

    render(<StatsView />);

    const allButton = screen.getByRole('radio', { name: 'All' });
    expect(allButton).toHaveAttribute('aria-checked', 'true');
  });
});

describe('StatsView empty states', () => {
  beforeEach(() => {
    mockDispatch.mockClear();
  });

  it('displays empty state message when no activities exist', () => {
    mockState = createBaseState({
      plan: createPlan(),
      activities: [],
    });

    render(<StatsView />);

    expect(
      screen.getByText(
        'No activity data available. Log activities from your session details to see stats here.'
      )
    ).toBeInTheDocument();
  });

  it('displays filter-specific empty state when activities exist but filter yields no results', () => {
    // Activity linked to an easy_run session
    const session = createSession({ id: 'session-1', type: 'easy_run' });
    const activity = createActivity({ sessionId: 'session-1' });

    mockState = createBaseState({
      plan: createPlan([session]),
      activities: [activity],
    });

    render(<StatsView />);

    // Click on "Long Run" filter — no activities match
    const longRunButton = screen.getByRole('radio', { name: 'Long Run' });
    fireEvent.click(longRunButton);

    expect(
      screen.getByText('No activities found for the selected run type.')
    ).toBeInTheDocument();
  });
});

describe('StatsView metric selection', () => {
  beforeEach(() => {
    mockDispatch.mockClear();
  });

  it('clicking a different metric option updates the selection', () => {
    mockState = createBaseState({
      plan: createPlan(),
      activities: [createActivity()],
    });

    render(<StatsView />);

    const metricRadios = screen.getAllByRole('radio').filter(
      (r) => r.getAttribute('name') === 'metric'
    );
    const paceRadio = metricRadios.find(
      (r) => r.getAttribute('value') === 'pace'
    )!;
    const durationRadio = metricRadios.find(
      (r) => r.getAttribute('value') === 'duration'
    )!;

    // Initially pace is selected
    expect(paceRadio).toBeChecked();

    // Click on Duration
    fireEvent.click(durationRadio);

    // Duration should now be selected
    expect(durationRadio).toBeChecked();
    expect(paceRadio).not.toBeChecked();
  });
});

describe('StatsView run type filter', () => {
  beforeEach(() => {
    mockDispatch.mockClear();
  });

  it('clicking a different filter option updates the selection', () => {
    mockState = createBaseState({
      plan: createPlan([
        createSession({ id: 'session-1', type: 'easy_run' }),
        createSession({ id: 'session-2', type: 'tempo' }),
      ]),
      activities: [
        createActivity({ id: 'a1', sessionId: 'session-1', recordedDate: '2026-06-15' }),
        createActivity({ id: 'a2', sessionId: 'session-2', recordedDate: '2026-06-16' }),
      ],
    });

    render(<StatsView />);

    // Initially All is selected
    const allButton = screen.getByRole('radio', { name: 'All' });
    expect(allButton).toHaveAttribute('aria-checked', 'true');

    // Click on Tempo filter
    const tempoButton = screen.getByRole('radio', { name: 'Tempo' });
    fireEvent.click(tempoButton);

    // Tempo should now be active
    expect(tempoButton).toHaveAttribute('aria-checked', 'true');
    expect(allButton).toHaveAttribute('aria-checked', 'false');
  });
});

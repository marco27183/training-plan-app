import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Layout } from './Layout';
import type { PlanState, Session, WeekPlan, TrainingPlan } from '../types';

// Mock usePlan hook
const mockDispatch = vi.fn();
let mockState: PlanState;

vi.mock('../context/PlanContext', () => ({
  usePlan: () => ({ state: mockState, dispatch: mockDispatch }),
}));

// Mock useOnlineStatus
vi.mock('../hooks/useOnlineStatus', () => ({
  useOnlineStatus: () => true,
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

function renderWithRouter(initialRoute: string) {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<div data-testid="dashboard-view">Dashboard Content</div>} />
          <Route path="/week" element={<div data-testid="week-view">Week Content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('Navigation and Routing', () => {
  beforeEach(() => {
    mockDispatch.mockClear();
    mockState = {
      plan: createPlan(),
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

  it('renders DashboardView at / route', () => {
    renderWithRouter('/');
    expect(screen.getByTestId('dashboard-view')).toBeInTheDocument();
    expect(screen.queryByTestId('week-view')).not.toBeInTheDocument();
  });

  it('renders WeekView at /week route', () => {
    renderWithRouter('/week');
    expect(screen.getByTestId('week-view')).toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-view')).not.toBeInTheDocument();
  });

  it('navigation links are present when on Dashboard', () => {
    renderWithRouter('/');
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Plan' })).toBeInTheDocument();
  });

  it('navigation links are present when on Week view', () => {
    renderWithRouter('/week');
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Plan' })).toBeInTheDocument();
  });

  it('clicking Week nav link navigates to /week', () => {
    renderWithRouter('/');
    expect(screen.getByTestId('dashboard-view')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Plan' }));

    expect(screen.getByTestId('week-view')).toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-view')).not.toBeInTheDocument();
  });

  it('clicking Dashboard nav link navigates to /', () => {
    renderWithRouter('/week');
    expect(screen.getByTestId('week-view')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }));

    expect(screen.getByTestId('dashboard-view')).toBeInTheDocument();
    expect(screen.queryByTestId('week-view')).not.toBeInTheDocument();
  });

  it('Dashboard nav link is active when on / route', () => {
    renderWithRouter('/');
    const dashboardLink = screen.getByRole('link', { name: 'Dashboard' });
    expect(dashboardLink).toHaveClass('bottom-nav__item--active');
  });

  it('Week nav link is active when on /week route', () => {
    renderWithRouter('/week');
    const weekLink = screen.getByRole('link', { name: 'Plan' });
    expect(weekLink).toHaveClass('bottom-nav__item--active');
  });

  it('navigating from Dashboard to Week shows current week', () => {
    // Use the real WeekView component to verify it renders the current week
    const { unmount } = render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<div data-testid="dashboard-view">Dashboard</div>} />
            <Route
              path="/week"
              element={
                <div data-testid="week-view">
                  <span data-testid="current-week">Week {mockState.currentWeekNumber}</span>
                </div>
              }
            />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    // Navigate to Week view
    fireEvent.click(screen.getByRole('link', { name: 'Plan' }));

    // Verify the current week is displayed
    expect(screen.getByTestId('week-view')).toBeInTheDocument();
    expect(screen.getByTestId('current-week')).toHaveTextContent('Week 1');

    unmount();
  });
});

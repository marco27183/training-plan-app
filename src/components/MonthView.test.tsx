import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MonthView } from './MonthView';
import type { Session, WeekPlan, TrainingPlan, PlanState } from '../types';

// Mock usePlan hook
const mockDispatch = vi.fn();
let mockState: PlanState;

vi.mock('../context/PlanContext', () => ({
  usePlan: () => ({ state: mockState, dispatch: mockDispatch }),
}));

// Mock the storage factory
vi.mock('../services/storageFactory', () => ({
  createStorageService: vi.fn(() =>
    Promise.resolve({
      storage: {
        setViewPreference: vi.fn(() => Promise.resolve()),
        getViewPreference: vi.fn(() => Promise.resolve(null)),
        getPlan: vi.fn(() => Promise.resolve(null)),
        savePlan: vi.fn(() => Promise.resolve()),
        updateSession: vi.fn(() => Promise.resolve()),
        moveSession: vi.fn(() => Promise.resolve()),
        getStorageType: () => 'indexeddb' as const,
        isAvailable: vi.fn(() => Promise.resolve(true)),
      },
      isFallback: false,
    })
  ),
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
      createSession({ id: 's1', scheduledDate: '2026-05-12', title: 'Easy Run', type: 'easy_run' }),
      createSession({ id: 's2', scheduledDate: '2026-05-13', title: 'Interval Session', type: 'interval' }),
      createSession({ id: 's3', scheduledDate: '2026-05-14', title: 'Swim Session', type: 'swim' }),
      createSession({ id: 's4', scheduledDate: '2026-05-15', title: 'Strength Session', type: 'strength' }),
    ],
    ...overrides,
  };
}

function createPlan(weeks: WeekPlan[] = [createWeek()]): TrainingPlan {
  return {
    id: 'plan-1',
    raceDate: '2026-09-19',
    startDate: '2026-05-12',
    weeks,
    createdAt: '2026-05-01T00:00:00Z',
    lastModifiedAt: '2026-05-01T00:00:00Z',
    version: 1,
  };
}

function renderMonthView() {
  return render(
    <MemoryRouter>
      <MonthView />
    </MemoryRouter>
  );
}

describe('MonthView Integration', () => {
  beforeEach(() => {
    mockDispatch.mockClear();
    mockState = {
      plan: createPlan(),
      currentWeekNumber: 1,
      currentMonth: { year: 2026, month: 4 }, // May 2026 (0-indexed)
      viewMode: 'month',
      selectedDay: null,
      storageType: 'indexeddb',
      storageError: null,
      storageWarning: null,
      isLoading: false,
    };
  });

  describe('Month grid rendering', () => {
    it('renders the month grid with day numbers and session indicators', () => {
      renderMonthView();

      // Should show the month navigation header
      expect(screen.getByText('May 2026')).toBeInTheDocument();

      // Should show day-of-week headers
      expect(screen.getByText('Mon')).toBeInTheDocument();
      expect(screen.getByText('Tue')).toBeInTheDocument();
      expect(screen.getByText('Wed')).toBeInTheDocument();
      expect(screen.getByText('Thu')).toBeInTheDocument();
      expect(screen.getByText('Fri')).toBeInTheDocument();
      expect(screen.getByText('Sat')).toBeInTheDocument();
      expect(screen.getByText('Sun')).toBeInTheDocument();

      // Should show day numbers for the month
      expect(screen.getByText('1')).toBeInTheDocument();
      expect(screen.getByText('15')).toBeInTheDocument();
      expect(screen.getByText('31')).toBeInTheDocument();
    });

    it('renders session indicators for days with sessions', () => {
      renderMonthView();

      // Day 12 has an easy_run session - should show a running session indicator
      const day12Button = screen.getByLabelText(/2026-05-12.*1 session/);
      expect(day12Button).toBeInTheDocument();

      // Day 13 has an interval session
      const day13Button = screen.getByLabelText(/2026-05-13.*1 session/);
      expect(day13Button).toBeInTheDocument();

      // Day 14 has a swim session
      const day14Button = screen.getByLabelText(/2026-05-14.*1 session/);
      expect(day14Button).toBeInTheDocument();
    });

    it('returns null when plan is not loaded', () => {
      mockState.plan = null;
      const { container } = renderMonthView();
      expect(container.querySelector('.month-view')).not.toBeInTheDocument();
    });
  });

  describe('Day cell tap and DayDetailPanel', () => {
    it('clicking a day cell dispatches SET_SELECTED_DAY', () => {
      renderMonthView();

      const day12Button = screen.getByLabelText(/2026-05-12/);
      fireEvent.click(day12Button);

      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'SET_SELECTED_DAY',
        date: '2026-05-12',
      });
    });

    it('opens DayDetailPanel showing sessions for the selected day', () => {
      mockState.selectedDay = '2026-05-12';
      renderMonthView();

      // DayDetailPanel should be open
      const panel = screen.getByRole('dialog');
      expect(panel).toBeInTheDocument();

      // Should show the formatted date
      expect(screen.getByText(/Tuesday, May 12, 2026/)).toBeInTheDocument();

      // Should show the session's workout card (title appears in card)
      const panelContent = within(panel);
      expect(panelContent.getAllByText('Easy Run').length).toBeGreaterThanOrEqual(1);
    });

    it('shows empty state when selected day has no sessions', () => {
      mockState.selectedDay = '2026-05-20'; // No sessions on this day
      renderMonthView();

      const panel = screen.getByRole('dialog');
      expect(panel).toBeInTheDocument();
      expect(screen.getByText('No sessions scheduled for this day.')).toBeInTheDocument();
    });

    it('clicking close button on DayDetailPanel dispatches SET_SELECTED_DAY null', () => {
      mockState.selectedDay = '2026-05-12';
      renderMonthView();

      const closeButton = screen.getByLabelText('Close panel');
      fireEvent.click(closeButton);

      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'SET_SELECTED_DAY',
        date: null,
      });
    });
  });

  describe('Month navigation', () => {
    it('clicking next month button dispatches SET_CURRENT_MONTH for June', () => {
      renderMonthView();

      const nextButton = screen.getByLabelText('Next month');
      fireEvent.click(nextButton);

      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'SET_CURRENT_MONTH',
        year: 2026,
        month: 5, // June
      });
    });

    it('clicking previous month button dispatches SET_CURRENT_MONTH for April', () => {
      // Set current month to June so we can go back
      mockState.currentMonth = { year: 2026, month: 5 }; // June
      renderMonthView();

      const prevButton = screen.getByLabelText('Previous month');
      fireEvent.click(prevButton);

      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'SET_CURRENT_MONTH',
        year: 2026,
        month: 4, // May
      });
    });

    it('disables previous button when at the start of plan range', () => {
      // May 2026 is the first month of the plan (startDate: 2026-05-12)
      mockState.currentMonth = { year: 2026, month: 4 }; // May
      renderMonthView();

      const prevButton = screen.getByLabelText('Previous month');
      expect(prevButton).toBeDisabled();
    });

    it('disables next button when at the end of plan range', () => {
      // September 2026 is the last month of the plan (raceDate: 2026-09-19)
      mockState.currentMonth = { year: 2026, month: 8 }; // September
      renderMonthView();

      const nextButton = screen.getByLabelText('Next month');
      expect(nextButton).toBeDisabled();
    });

    it('dismisses DayDetailPanel when navigating to a different month', () => {
      mockState.selectedDay = '2026-05-12';
      renderMonthView();

      const nextButton = screen.getByLabelText('Next month');
      fireEvent.click(nextButton);

      // Should dispatch SET_SELECTED_DAY with null to dismiss panel
      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'SET_SELECTED_DAY',
        date: null,
      });
    });
  });

  describe('Drag-and-drop', () => {
    it('DndProvider wraps the CalendarGrid for drag-and-drop support', () => {
      renderMonthView();

      // The calendar grid should be rendered within the DndProvider
      const grid = screen.getByText('Mon').closest('.calendar-grid');
      expect(grid).toBeInTheDocument();
    });

    it('day cells outside plan range are not droppable targets', () => {
      // May 2026 starts on a Friday, so May 1-11 are outside the plan (startDate: 2026-05-12)
      renderMonthView();

      // Day May 11 is outside the plan range
      const day11Button = screen.getByLabelText(/2026-05-11/);
      expect(day11Button.className).toContain('day-cell--outside-plan');
    });

    it('day cells within plan range are valid droppable targets', () => {
      renderMonthView();

      // Day May 12 is within the plan range
      const day12Button = screen.getByLabelText(/2026-05-12/);
      expect(day12Button.className).toContain('day-cell--within-plan');
    });
  });

  describe('Completion toggle in DayDetailPanel', () => {
    it('toggling completion in DayDetailPanel dispatches TOGGLE_COMPLETION', () => {
      mockState.selectedDay = '2026-05-12';
      renderMonthView();

      // Find the completion toggle button in the panel
      const panel = screen.getByRole('dialog');
      const toggleButton = within(panel).getByLabelText('Mark as complete');
      fireEvent.click(toggleButton);

      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'TOGGLE_COMPLETION',
        sessionId: 's1',
      });
    });

    it('completed sessions show completed indicator in the grid', () => {
      // Mark session s1 as completed
      const completedWeek = createWeek({
        sessions: [
          createSession({ id: 's1', scheduledDate: '2026-05-12', isCompleted: true }),
        ],
      });
      mockState.plan = createPlan([completedWeek]);
      renderMonthView();

      // The session indicator for the completed session should have completed styling
      const day12Button = screen.getByLabelText(/2026-05-12.*1 session/);
      const indicator = within(day12Button).getByLabelText(/running session \(completed\)/);
      expect(indicator).toBeInTheDocument();
    });
  });

  describe('View toggle integration', () => {
    it('MonthView renders when viewMode is month', () => {
      mockState.viewMode = 'month';
      renderMonthView();

      expect(screen.getByText('May 2026')).toBeInTheDocument();
      expect(screen.getByText('Mon')).toBeInTheDocument();
    });
  });

  describe('Swipe navigation', () => {
    it('swiping left on the grid navigates to next month', () => {
      renderMonthView();

      const grid = screen.getByText('Mon').closest('.calendar-grid')!;

      fireEvent.touchStart(grid, {
        touches: [{ clientX: 300 }],
      });
      fireEvent.touchEnd(grid, {
        changedTouches: [{ clientX: 200 }],
      });

      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'SET_CURRENT_MONTH',
        year: 2026,
        month: 5, // June
      });
    });

    it('swiping right on the grid navigates to previous month when possible', () => {
      // Set to June so we can go back
      mockState.currentMonth = { year: 2026, month: 5 }; // June
      renderMonthView();

      const grid = screen.getByText('Mon').closest('.calendar-grid')!;

      fireEvent.touchStart(grid, {
        touches: [{ clientX: 200 }],
      });
      fireEvent.touchEnd(grid, {
        changedTouches: [{ clientX: 300 }],
      });

      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'SET_CURRENT_MONTH',
        year: 2026,
        month: 4, // May
      });
    });
  });
});

import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { DetailView } from './DetailView';
import type {
  Session,
  TrainingPlan,
  WeekPlan,
  PlanState,
  ActivityData,
} from '../types/index';

/**
 * Unit Tests for DetailView Activity Button
 *
 * **Validates: Requirements 1.1, 1.2, 1.3, 1.4**
 */

// === Mock PlanContext ===
let mockState: Partial<PlanState>;

vi.mock('../context/PlanContext', () => ({
  usePlan: () => ({ state: mockState, dispatch: vi.fn() }),
  PlanProvider: ({ children }: { children: React.ReactNode }) => children,
}));

// === Mock fitExportService ===
vi.mock('../services/fitExport', () => ({
  fitExportService: {
    canExport: () => false,
    downloadWorkout: vi.fn(),
  },
}));

// === Test Helpers ===

function createSession(overrides: Partial<Session> = {}): Session {
  return {
    id: 'session-1',
    type: 'easy_run',
    title: 'Easy Run',
    durationMinutes: 45,
    estimatedDistanceKm: 8.0,
    paceTarget: { minPaceSecondsPerKm: 300, maxPaceSecondsPerKm: 330 },
    isCompleted: false,
    originalDate: '2026-06-01',
    scheduledDate: '2026-06-01',
    weekNumber: 4,
    trainingBlock: 'base',
    ...overrides,
  };
}

function createActivity(sessionId: string, overrides: Partial<ActivityData> = {}): ActivityData {
  return {
    id: 'activity-1',
    sessionId,
    recordedDate: '2026-06-01',
    actualDistanceKm: 8.2,
    actualDurationMinutes: 44.5,
    averagePaceSecondsPerKm: 325,
    averageHeartRate: 145,
    source: 'manual',
    ...overrides,
  };
}

function renderDetailView(session: Session, activity?: ActivityData) {
  const week: WeekPlan = {
    weekNumber: session.weekNumber,
    startDate: session.scheduledDate,
    endDate: session.scheduledDate,
    trainingBlock: session.trainingBlock,
    isRecoveryWeek: false,
    isLimitedPeriod: false,
    targetVolumeKm: 50,
    sessions: [session],
  };

  const plan: TrainingPlan = {
    id: 'test-plan',
    raceDate: '2026-09-19',
    startDate: '2026-05-11',
    weeks: [week],
    createdAt: '2026-05-01T00:00:00Z',
    lastModifiedAt: '2026-05-01T00:00:00Z',
    version: 1,
  };

  mockState = {
    plan,
    plans: [],
    currentWeekNumber: session.weekNumber,
    currentMonth: { year: 2026, month: 6 },
    viewMode: 'week',
    selectedDay: null,
    storageType: 'indexeddb',
    storageError: null,
    storageWarning: null,
    isLoading: false,
    activities: activity ? [activity] : [],
    surveys: [],
    weeklyNotes: [],
    healthEntries: [],
    adjustments: [],
    undoStack: { entries: [], maxSize: 10 },
    injuryMode: { isActive: false },
    weightTrackingEnabled: false,
  };

  return render(
    <MemoryRouter initialEntries={[`/detail/${session.id}`]}>
      <Routes>
        <Route path="/detail/:sessionId" element={<DetailView />} />
      </Routes>
    </MemoryRouter>
  );
}

// === Tests ===

describe('DetailView Activity Button', () => {
  describe('Button visibility', () => {
    it('displays activity button for non-rest sessions', () => {
      const session = createSession({ type: 'easy_run' });
      renderDetailView(session);

      const button = screen.getByRole('button', { name: /Log Activity|Edit Activity/ });
      expect(button).toBeInTheDocument();
    });

    it('hides activity button for rest sessions', () => {
      const session = createSession({ type: 'rest', title: 'Rest Day' });
      renderDetailView(session);

      const button = screen.queryByRole('button', { name: /Log Activity|Edit Activity/ });
      expect(button).not.toBeInTheDocument();
    });
  });

  describe('Button label', () => {
    it('shows "Log Activity" when no activity exists for the session', () => {
      const session = createSession();
      renderDetailView(session);

      expect(screen.getByRole('button', { name: 'Log Activity' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Edit Activity' })).not.toBeInTheDocument();
    });

    it('shows "Edit Activity" when activity exists for the session', () => {
      const session = createSession();
      const activity = createActivity(session.id);
      renderDetailView(session, activity);

      expect(screen.getByRole('button', { name: 'Edit Activity' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Log Activity' })).not.toBeInTheDocument();
    });
  });

  describe('Modal interaction', () => {
    it('opens ActivityEntry modal on button click with correct pre-population', () => {
      const session = createSession({ estimatedDistanceKm: 10.5 });
      renderDetailView(session);

      const button = screen.getByRole('button', { name: 'Log Activity' });
      fireEvent.click(button);

      // ActivityEntry modal should now be visible as a dialog
      const dialog = screen.getByRole('dialog', { name: /log activity/i });
      expect(dialog).toBeInTheDocument();

      // Distance input should be pre-populated with session's estimatedDistanceKm
      const distanceInput = screen.getByPlaceholderText('10.0') as HTMLInputElement;
      expect(distanceInput.value).toBe('10.5');
    });
  });
});

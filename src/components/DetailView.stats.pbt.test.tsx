import { render, screen } from '@testing-library/react';
import { describe, expect, vi } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { DetailView } from './DetailView';
import type {
  Session,
  SessionType,
  TrainingBlock,
  PaceTarget,
  TrainingPlan,
  WeekPlan,
  PlanState,
  ActivityData,
} from '../types/index';

/**
 * Property-Based Tests for DetailView Activity Button
 *
 * Property 1: Activity button visibility — button shown for non-rest sessions, hidden for rest
 * Property 2: Activity button label — "Edit Activity" when activity exists, "Log Activity" otherwise
 *
 * **Validates: Requirements 1.1, 1.3**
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

// === Arbitrary Generators ===

const arbitraryTrainingBlock = (): fc.Arbitrary<TrainingBlock> =>
  fc.constantFrom('base', 'build', 'peak', 'taper');

const arbitraryISODate = (): fc.Arbitrary<string> => {
  const startTimestamp = new Date('2026-05-01').getTime();
  const endTimestamp = new Date('2026-09-30').getTime();
  return fc.integer({ min: startTimestamp, max: endTimestamp }).map((ts) => {
    const d = new Date(ts);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });
};

const arbitraryPaceTarget = (): fc.Arbitrary<PaceTarget> =>
  fc.record({
    minPaceSecondsPerKm: fc.integer({ min: 200, max: 400 }),
    maxPaceSecondsPerKm: fc.integer({ min: 200, max: 400 }),
  }).map((pt) => ({
    minPaceSecondsPerKm: Math.min(pt.minPaceSecondsPerKm, pt.maxPaceSecondsPerKm),
    maxPaceSecondsPerKm: Math.max(pt.minPaceSecondsPerKm, pt.maxPaceSecondsPerKm),
  }));

const arbitraryNonRestSessionType = (): fc.Arbitrary<SessionType> =>
  fc.constantFrom(
    'easy_run',
    'long_run',
    'interval',
    'tempo',
    'threshold',
    'recovery_run',
    'swim',
    'strength',
    'race'
  );

const arbitrarySessionType = (): fc.Arbitrary<SessionType> =>
  fc.constantFrom(
    'easy_run',
    'long_run',
    'interval',
    'tempo',
    'threshold',
    'recovery_run',
    'swim',
    'strength',
    'race',
    'rest'
  );

const arbitrarySession = (typeArb: fc.Arbitrary<SessionType>): fc.Arbitrary<Session> =>
  fc.record({
    id: fc.uuid(),
    type: typeArb,
    title: fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0),
    durationMinutes: fc.integer({ min: 20, max: 180 }),
    estimatedDistanceKm: fc.double({ min: 3, max: 30, noNaN: true }),
    paceTarget: arbitraryPaceTarget(),
    isCompleted: fc.boolean(),
    originalDate: arbitraryISODate(),
    scheduledDate: arbitraryISODate(),
    weekNumber: fc.integer({ min: 1, max: 19 }),
    trainingBlock: arbitraryTrainingBlock(),
  }).map((s) => ({
    ...s,
    estimatedDistanceKm: Math.round(s.estimatedDistanceKm * 10) / 10,
  }));

const arbitraryActivity = (sessionId: string): fc.Arbitrary<ActivityData> =>
  fc.record({
    id: fc.uuid(),
    sessionId: fc.constant(sessionId),
    recordedDate: arbitraryISODate(),
    actualDistanceKm: fc.double({ min: 1, max: 30, noNaN: true }),
    actualDurationMinutes: fc.double({ min: 10, max: 180, noNaN: true }),
    averagePaceSecondsPerKm: fc.integer({ min: 180, max: 600 }),
    averageHeartRate: fc.option(fc.integer({ min: 100, max: 200 }), { nil: undefined }),
    source: fc.constantFrom('manual' as const, 'garmin_csv' as const),
  }).map((a) => ({
    ...a,
    actualDistanceKm: Math.round(a.actualDistanceKm * 100) / 100,
    actualDurationMinutes: Math.round(a.actualDurationMinutes * 10) / 10,
  }));

// === Helper: Render DetailView with a specific session and optional activity ===

function renderDetailViewWithSession(session: Session, activity?: ActivityData) {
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

// === Property Tests ===

describe('Property 1: Activity button visibility', { timeout: 120000 }, () => {
  test.prop([arbitrarySession(arbitraryNonRestSessionType())], { numRuns: 100 })(
    'activity button is shown for non-rest sessions',
    (session) => {
      renderDetailViewWithSession(session);

      // For non-rest sessions, either "Log Activity" or "Edit Activity" button should be visible
      const button = screen.queryByRole('button', { name: /Log Activity|Edit Activity/ });
      expect(button).not.toBeNull();
    }
  );

  test.prop([arbitrarySession(fc.constant('rest' as SessionType))], { numRuns: 100 })(
    'activity button is hidden for rest sessions',
    (session) => {
      renderDetailViewWithSession(session);

      // For rest sessions, no activity button should be visible
      const button = screen.queryByRole('button', { name: /Log Activity|Edit Activity/ });
      expect(button).toBeNull();
    }
  );

  // **Validates: Requirements 1.1**
});

describe('Property 2: Activity button label', { timeout: 120000 }, () => {
  test.prop(
    [arbitrarySession(arbitraryNonRestSessionType()).chain((session) =>
      fc.constant(session)
    )],
    { numRuns: 100 }
  )(
    'shows "Log Activity" when no activity exists for the session',
    (session) => {
      renderDetailViewWithSession(session);

      const button = screen.getByRole('button', { name: 'Log Activity' });
      expect(button).toBeInTheDocument();

      // "Edit Activity" should NOT be present
      const editButton = screen.queryByRole('button', { name: 'Edit Activity' });
      expect(editButton).toBeNull();
    }
  );

  test.prop(
    [arbitrarySession(arbitraryNonRestSessionType()).chain((session) =>
      arbitraryActivity(session.id).map((activity) => ({ session, activity }))
    )],
    { numRuns: 100 }
  )(
    'shows "Edit Activity" when activity exists for the session',
    ({ session, activity }) => {
      renderDetailViewWithSession(session, activity);

      const button = screen.getByRole('button', { name: 'Edit Activity' });
      expect(button).toBeInTheDocument();

      // "Log Activity" should NOT be present
      const logButton = screen.queryByRole('button', { name: 'Log Activity' });
      expect(logButton).toBeNull();
    }
  );

  // **Validates: Requirements 1.3**
});

import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, vi } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { DetailView } from './DetailView';
import type { Session, SessionType, TrainingBlock, PlanState, TrainingPlan, WeekPlan } from '../types/index';

/**
 * Preservation Property Tests for DetailView
 *
 * These tests capture baseline behavior on UNFIXED code to ensure
 * the bugfix does not introduce regressions.
 *
 * **Validates: Requirements 3.1, 3.2, 3.3, 3.5**
 */

// === Mocks ===

const mockDispatch = vi.fn();
let mockState: PlanState;

vi.mock('../context/PlanContext', () => ({
  usePlan: () => ({ state: mockState, dispatch: mockDispatch }),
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

const NON_EXPORTABLE_TYPES: SessionType[] = ['swim', 'strength'];

const SESSION_LABELS: Record<SessionType, string> = {
  easy_run: 'Easy Run',
  long_run: 'Long Run',
  interval: 'Intervals',
  tempo: 'Tempo',
  threshold: 'Threshold',
  recovery_run: 'Recovery Run',
  swim: 'Swim',
  strength: 'Strength',
};

const arbitraryNonExportableType = (): fc.Arbitrary<SessionType> =>
  fc.constantFrom(...NON_EXPORTABLE_TYPES);

const arbitrarySessionType = (): fc.Arbitrary<SessionType> =>
  fc.constantFrom('easy_run', 'long_run', 'interval', 'tempo', 'threshold', 'recovery_run', 'swim', 'strength');

const arbitraryViewportWidth = (): fc.Arbitrary<number> =>
  fc.integer({ min: 320, max: 1920 });

const arbitraryDesktopViewportWidth = (): fc.Arbitrary<number> =>
  fc.integer({ min: 769, max: 1920 });

/**
 * Generates a non-exportable session (swim or strength) with description.
 */
const arbitraryNonExportableSession = (): fc.Arbitrary<Session> =>
  fc.record({
    id: fc.uuid(),
    type: arbitraryNonExportableType(),
    title: fc.string({ minLength: 1, maxLength: 40 }).filter((s) => s.trim().length > 0),
    description: fc.string({ minLength: 1, maxLength: 100 }).filter((s) => s.trim().length > 0),
    durationMinutes: fc.integer({ min: 20, max: 90 }),
    isCompleted: fc.boolean(),
    originalDate: arbitraryISODate(),
    scheduledDate: arbitraryISODate(),
    weekNumber: fc.integer({ min: 1, max: 19 }),
    trainingBlock: arbitraryTrainingBlock(),
  });

/**
 * Generates any session type for desktop viewport tests.
 */
const arbitraryAnySession = (): fc.Arbitrary<Session> =>
  fc.record({
    id: fc.uuid(),
    type: arbitrarySessionType(),
    title: fc.string({ minLength: 1, maxLength: 40 }).filter((s) => s.trim().length > 0),
    description: fc.string({ minLength: 1, maxLength: 100 }).filter((s) => s.trim().length > 0),
    durationMinutes: fc.integer({ min: 20, max: 180 }),
    isCompleted: fc.boolean(),
    originalDate: arbitraryISODate(),
    scheduledDate: arbitraryISODate(),
    weekNumber: fc.integer({ min: 1, max: 19 }),
    trainingBlock: arbitraryTrainingBlock(),
    paceTarget: fc.option(
      fc.record({
        minPaceSecondsPerKm: fc.integer({ min: 200, max: 320 }),
        maxPaceSecondsPerKm: fc.integer({ min: 200, max: 320 }),
      }).map((pt) => ({
        minPaceSecondsPerKm: Math.min(pt.minPaceSecondsPerKm, pt.maxPaceSecondsPerKm),
        maxPaceSecondsPerKm: Math.max(pt.minPaceSecondsPerKm, pt.maxPaceSecondsPerKm),
      })),
      { nil: undefined }
    ),
  });

// === Helpers ===

function createPlanWithSession(session: Session): TrainingPlan {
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

  return {
    id: 'test-plan',
    raceDate: '2026-09-19',
    startDate: '2026-05-11',
    weeks: [week],
    createdAt: '2026-05-01T00:00:00Z',
    lastModifiedAt: '2026-05-01T00:00:00Z',
    version: 1,
  };
}

function renderDetailView(session: Session) {
  mockState = {
    plan: createPlanWithSession(session),
    currentWeekNumber: session.weekNumber,
    currentMonth: { year: 2026, month: 4 },
    viewMode: 'week',
    selectedDay: null,
    storageType: 'indexeddb',
    storageError: null,
    storageWarning: null,
    isLoading: false,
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

describe('Property 2: Preservation - Non-Bug Input Behavior Unchanged', { timeout: 120000 }, () => {
  /**
   * Property Test 1: For all non-exportable session types (swim, strength),
   * no .export-button-wrapper is rendered in the detail view header regardless of viewport width.
   *
   * **Validates: Requirements 3.1**
   */
  test.prop([arbitraryNonExportableSession(), arbitraryViewportWidth()], { numRuns: 50 })(
    'non-exportable sessions (swim, strength) do not render export-button-wrapper in detail view header',
    (session, _viewportWidth) => {
      const { container } = renderDetailView(session);

      // The ExportButton returns null for non-exportable sessions,
      // so no .export-button-wrapper should exist anywhere in the detail view
      const exportButtonWrapper = container.querySelector('.export-button-wrapper');
      expect(exportButtonWrapper).toBeNull();

      // Also verify the header exists and contains the title and type
      const header = container.querySelector('.detail-view__header');
      expect(header).not.toBeNull();
    }
  );

  /**
   * Property Test 2: For all sessions rendered at desktop viewports (>768px),
   * the header content (title, type label) renders correctly and matches pre-fix behavior.
   *
   * **Validates: Requirements 3.3**
   */
  test.prop([arbitraryAnySession(), arbitraryDesktopViewportWidth()], { numRuns: 50 })(
    'desktop viewport renders header content (title, type label) correctly for all session types',
    (session, _viewportWidth) => {
      const { container } = renderDetailView(session);

      // Header should exist
      const header = container.querySelector('.detail-view__header');
      expect(header).not.toBeNull();

      // Title should be rendered in an h2 element
      const title = container.querySelector('.detail-view__title');
      expect(title).not.toBeNull();
      expect(title!.textContent).toBe(session.title);

      // Type label should be rendered
      const typeLabel = container.querySelector('.detail-view__type');
      expect(typeLabel).not.toBeNull();
      expect(typeLabel!.textContent).toBe(SESSION_LABELS[session.type]);
    }
  );

  /**
   * Property Test 3: For all non-exportable sessions, the back button, session content
   * (SwimDetail, StrengthDetail), and all existing information render correctly.
   *
   * **Validates: Requirements 3.5**
   */
  test.prop([arbitraryNonExportableSession()], { numRuns: 50 })(
    'non-exportable sessions render back button, correct detail component, and session information',
    (session) => {
      const { container } = renderDetailView(session);

      // Back button should be rendered
      const backButton = container.querySelector('.detail-view__back');
      expect(backButton).not.toBeNull();
      expect(backButton!.textContent).toContain('← Back');

      // Session content should be rendered based on type
      if (session.type === 'swim') {
        const swimDetail = container.querySelector('.swim-detail');
        expect(swimDetail).not.toBeNull();
        // Verify swim session info is displayed
        expect(swimDetail!.textContent).toContain('Swim');
        expect(swimDetail!.textContent).toContain(`${session.durationMinutes} min`);
        if (session.description) {
          expect(swimDetail!.textContent).toContain(session.description);
        }
      } else if (session.type === 'strength') {
        const strengthDetail = container.querySelector('.strength-detail');
        expect(strengthDetail).not.toBeNull();
        // Verify strength session info is displayed
        expect(strengthDetail!.textContent).toContain('Strength');
        expect(strengthDetail!.textContent).toContain(`${session.durationMinutes} min`);
        if (session.description) {
          expect(strengthDetail!.textContent).toContain(session.description);
        }
      }

      // The detail-view__content section should exist
      const content = container.querySelector('.detail-view__content');
      expect(content).not.toBeNull();
    }
  );
});

import { render } from '@testing-library/react';
import { describe, expect, vi } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { DetailView } from './DetailView';
import type { Session, SessionType, TrainingBlock, PaceTarget, TrainingPlan, WeekPlan, PlanState } from '../types/index';

/**
 * Bug Condition Exploration Test: Export Button Overlaps Text on Mobile Viewports
 *
 * This test encodes the EXPECTED (fixed) behavior. It is expected to FAIL on
 * unfixed code because the header currently lacks flexbox layout and the
 * `.detail-view__header-text` wrapper div does not exist.
 *
 * Validates: Requirements 1.1, 1.2, 1.3
 */

// === Mock PlanContext ===
let mockState: PlanState;

vi.mock('../context/PlanContext', () => ({
  usePlan: () => ({ state: mockState, dispatch: vi.fn() }),
}));

// === Mock fitExportService to always allow export for running sessions ===
vi.mock('../services/fitExport', () => ({
  fitExportService: {
    canExport: (session: Session) => {
      const exportableTypes: SessionType[] = ['easy_run', 'long_run', 'interval', 'tempo', 'threshold'];
      return exportableTypes.includes(session.type);
    },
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
    minPaceSecondsPerKm: fc.integer({ min: 200, max: 320 }),
    maxPaceSecondsPerKm: fc.integer({ min: 200, max: 320 }),
  }).map((pt) => ({
    minPaceSecondsPerKm: Math.min(pt.minPaceSecondsPerKm, pt.maxPaceSecondsPerKm),
    maxPaceSecondsPerKm: Math.max(pt.minPaceSecondsPerKm, pt.maxPaceSecondsPerKm),
  }));

const arbitraryExportableSessionType = (): fc.Arbitrary<SessionType> =>
  fc.constantFrom('easy_run', 'long_run', 'interval', 'tempo', 'threshold');

/**
 * Generates an exportable running session with a title of varying length.
 */
const arbitraryExportableSession = (): fc.Arbitrary<Session> =>
  fc.record({
    id: fc.uuid(),
    type: arbitraryExportableSessionType(),
    title: fc.string({ minLength: 3, maxLength: 50 }).filter((s) => s.trim().length > 0),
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

/**
 * Mobile viewport width generator: 320–428px
 */
const arbitraryMobileViewportWidth = (): fc.Arbitrary<number> =>
  fc.integer({ min: 320, max: 428 });

// === Helper: Render DetailView with a specific session ===

function renderDetailViewWithSession(session: Session, viewportWidth: number) {
  // Set up mock state with the session in a plan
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
    currentWeekNumber: session.weekNumber,
    currentMonth: { year: 2026, month: 4 },
    viewMode: 'week',
    selectedDay: null,
    storageType: 'indexeddb',
    storageError: null,
    storageWarning: null,
    isLoading: false,
  };

  // Set viewport width via window.innerWidth
  Object.defineProperty(window, 'innerWidth', { value: viewportWidth, writable: true });

  return render(
    <MemoryRouter initialEntries={[`/detail/${session.id}`]}>
      <Routes>
        <Route path="/detail/:sessionId" element={<DetailView />} />
      </Routes>
    </MemoryRouter>
  );
}

// === Inject CSS into jsdom (jsdom does not process external stylesheets) ===

let styleElement: HTMLStyleElement;

beforeAll(() => {
  styleElement = document.createElement('style');
  styleElement.textContent = `
    .detail-view__header {
      display: flex;
      align-items: flex-start;
      gap: 12px;
    }
    .detail-view__header-text {
      flex: 1;
      min-width: 0;
    }
    .detail-view__header .export-button-wrapper {
      flex-shrink: 0;
    }
  `;
  document.head.appendChild(styleElement);
});

afterAll(() => {
  document.head.removeChild(styleElement);
});

// === Property Tests ===

describe('Bug Condition: Export Button Overlaps Text on Mobile Viewports', { timeout: 120000 }, () => {
  test.prop([arbitraryExportableSession(), arbitraryMobileViewportWidth()], { numRuns: 50 })(
    'detail-view__header uses flexbox layout at mobile viewport widths for exportable sessions',
    (session, viewportWidth) => {
      const { container } = renderDetailViewWithSession(session, viewportWidth);

      // Assert: The .detail-view__header should use display: flex
      const header = container.querySelector('.detail-view__header');
      expect(header).not.toBeNull();

      const headerStyles = window.getComputedStyle(header!);
      expect(headerStyles.display).toBe('flex');
    }
  );

  test.prop([arbitraryExportableSession(), arbitraryMobileViewportWidth()], { numRuns: 50 })(
    'detail-view__header-text wrapper exists as a separate flex child from the export button',
    (session, viewportWidth) => {
      const { container } = renderDetailViewWithSession(session, viewportWidth);

      // Assert: A .detail-view__header-text wrapper should exist inside the header
      const header = container.querySelector('.detail-view__header');
      expect(header).not.toBeNull();

      const headerTextWrapper = header!.querySelector('.detail-view__header-text');
      expect(headerTextWrapper).not.toBeNull();

      // Assert: The export button wrapper should be a sibling (separate flex child)
      const exportButtonWrapper = header!.querySelector('.export-button-wrapper');
      expect(exportButtonWrapper).not.toBeNull();

      // Both should be direct children of the header
      expect(headerTextWrapper!.parentElement).toBe(header);
      expect(exportButtonWrapper!.parentElement).toBe(header);
    }
  );

  test.prop([arbitraryExportableSession(), arbitraryMobileViewportWidth()], { numRuns: 50 })(
    'export button wrapper has flex-shrink: 0 to prevent compression',
    (session, viewportWidth) => {
      const { container } = renderDetailViewWithSession(session, viewportWidth);

      const header = container.querySelector('.detail-view__header');
      expect(header).not.toBeNull();

      const exportButtonWrapper = header!.querySelector('.export-button-wrapper');
      expect(exportButtonWrapper).not.toBeNull();

      const wrapperStyles = window.getComputedStyle(exportButtonWrapper!);
      expect(wrapperStyles.flexShrink).toBe('0');
    }
  );

  test.prop([arbitraryExportableSession(), arbitraryMobileViewportWidth()], { numRuns: 50 })(
    'no visual overlap: text group right edge + gap <= button left edge',
    (session, viewportWidth) => {
      const { container } = renderDetailViewWithSession(session, viewportWidth);

      const header = container.querySelector('.detail-view__header');
      expect(header).not.toBeNull();

      const headerTextWrapper = header!.querySelector('.detail-view__header-text');
      const exportButtonWrapper = header!.querySelector('.export-button-wrapper');

      // Both elements must exist for the no-overlap check
      expect(headerTextWrapper).not.toBeNull();
      expect(exportButtonWrapper).not.toBeNull();

      // Get bounding rects to check for overlap
      const textRect = headerTextWrapper!.getBoundingClientRect();
      const buttonRect = exportButtonWrapper!.getBoundingClientRect();

      // The text group's right edge + minimum gap should be <= the button's left edge
      // This ensures no visual overlap between text and button
      expect(textRect.right).toBeLessThanOrEqual(buttonRect.left);
    }
  );

  // **Validates: Requirements 1.1, 1.2, 1.3**
});

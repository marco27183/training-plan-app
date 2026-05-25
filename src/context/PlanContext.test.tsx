import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import React from 'react';
import { planReducer, PlanProvider, usePlan } from './PlanContext';
import type { PlanState, PlanAction, TrainingPlan } from '../types/index';

// Mock the storageFactory module
vi.mock('../services/storageFactory', () => ({
  createStorageService: vi.fn(),
}));

// === Reducer Tests ===

describe('planReducer', () => {
  const mockPlan: TrainingPlan = {
    id: 'test-plan-id',
    raceDate: '2026-09-19',
    startDate: '2026-05-12',
    weeks: [
      {
        weekNumber: 1,
        startDate: '2026-05-11',
        endDate: '2026-05-17',
        trainingBlock: 'base',
        isRecoveryWeek: false,
        isLimitedPeriod: false,
        targetVolumeKm: 60,
        sessions: [
          {
            id: 'session-1',
            type: 'easy_run',
            title: 'Easy Run',
            durationMinutes: 45,
            isCompleted: false,
            originalDate: '2026-05-12',
            scheduledDate: '2026-05-12',
            weekNumber: 1,
            trainingBlock: 'base',
          },
          {
            id: 'session-2',
            type: 'interval',
            title: 'Intervals',
            durationMinutes: 50,
            isCompleted: true,
            originalDate: '2026-05-14',
            scheduledDate: '2026-05-14',
            weekNumber: 1,
            trainingBlock: 'base',
          },
        ],
      },
    ],
    createdAt: '2026-05-01T00:00:00.000Z',
    lastModifiedAt: '2026-05-01T00:00:00.000Z',
    version: 1,
  };

  const initialState: PlanState = {
    plans: [],
    plan: null,
    currentWeekNumber: 1,
    currentMonth: { year: 2026, month: 4 },
    viewMode: 'week',
    selectedDay: null,
    storageType: 'indexeddb',
    storageError: null,
    storageWarning: null,
    isLoading: true,
    activities: [],
  };

  it('handles LOAD_PLAN action', () => {
    const action: PlanAction = { type: 'LOAD_PLAN', plan: mockPlan };
    const newState = planReducer(initialState, action);

    expect(newState.plan).toEqual(mockPlan);
    expect(newState.isLoading).toBe(false);
  });

  it('handles MOVE_SESSION action', () => {
    const stateWithPlan: PlanState = { ...initialState, plan: mockPlan, isLoading: false };
    const action: PlanAction = { type: 'MOVE_SESSION', sessionId: 'session-1', newDate: '2026-05-15' };
    const newState = planReducer(stateWithPlan, action);

    const movedSession = newState.plan!.weeks[0].sessions.find((s) => s.id === 'session-1');
    expect(movedSession!.scheduledDate).toBe('2026-05-15');

    // Other sessions unchanged
    const otherSession = newState.plan!.weeks[0].sessions.find((s) => s.id === 'session-2');
    expect(otherSession!.scheduledDate).toBe('2026-05-14');
  });

  it('handles MOVE_SESSION when plan is null', () => {
    const action: PlanAction = { type: 'MOVE_SESSION', sessionId: 'session-1', newDate: '2026-05-15' };
    const newState = planReducer(initialState, action);

    expect(newState).toEqual(initialState);
  });

  it('handles TOGGLE_COMPLETION action', () => {
    const stateWithPlan: PlanState = { ...initialState, plan: mockPlan, isLoading: false };
    const action: PlanAction = { type: 'TOGGLE_COMPLETION', sessionId: 'session-1' };
    const newState = planReducer(stateWithPlan, action);

    const toggledSession = newState.plan!.weeks[0].sessions.find((s) => s.id === 'session-1');
    expect(toggledSession!.isCompleted).toBe(true); // was false, now true
  });

  it('handles TOGGLE_COMPLETION for already completed session', () => {
    const stateWithPlan: PlanState = { ...initialState, plan: mockPlan, isLoading: false };
    const action: PlanAction = { type: 'TOGGLE_COMPLETION', sessionId: 'session-2' };
    const newState = planReducer(stateWithPlan, action);

    const toggledSession = newState.plan!.weeks[0].sessions.find((s) => s.id === 'session-2');
    expect(toggledSession!.isCompleted).toBe(false); // was true, now false
  });

  it('handles TOGGLE_COMPLETION when plan is null', () => {
    const action: PlanAction = { type: 'TOGGLE_COMPLETION', sessionId: 'session-1' };
    const newState = planReducer(initialState, action);

    expect(newState).toEqual(initialState);
  });

  it('handles SET_CURRENT_WEEK action', () => {
    const action: PlanAction = { type: 'SET_CURRENT_WEEK', weekNumber: 5 };
    const newState = planReducer(initialState, action);

    expect(newState.currentWeekNumber).toBe(5);
  });

  it('handles SET_CURRENT_MONTH action', () => {
    const action: PlanAction = { type: 'SET_CURRENT_MONTH', year: 2026, month: 7 };
    const newState = planReducer(initialState, action);

    expect(newState.currentMonth).toEqual({ year: 2026, month: 7 });
  });

  it('handles SET_VIEW_MODE action', () => {
    const action: PlanAction = { type: 'SET_VIEW_MODE', mode: 'month' };
    const newState = planReducer(initialState, action);

    expect(newState.viewMode).toBe('month');
  });

  it('handles SET_SELECTED_DAY action', () => {
    const action: PlanAction = { type: 'SET_SELECTED_DAY', date: '2026-05-15' };
    const newState = planReducer(initialState, action);

    expect(newState.selectedDay).toBe('2026-05-15');
  });

  it('handles SET_SELECTED_DAY with null to deselect', () => {
    const stateWithSelection: PlanState = { ...initialState, selectedDay: '2026-05-15' };
    const action: PlanAction = { type: 'SET_SELECTED_DAY', date: null };
    const newState = planReducer(stateWithSelection, action);

    expect(newState.selectedDay).toBeNull();
  });

  it('handles STORAGE_ERROR action', () => {
    const action: PlanAction = { type: 'STORAGE_ERROR', error: 'Write failed' };
    const newState = planReducer(initialState, action);

    expect(newState.storageError).toBe('Write failed');
  });

  it('handles STORAGE_WARNING action', () => {
    const action: PlanAction = { type: 'STORAGE_WARNING', message: 'Using localStorage fallback' };
    const newState = planReducer(initialState, action);

    expect(newState.storageWarning).toBe('Using localStorage fallback');
  });

  it('returns current state for unknown action type', () => {
    const action = { type: 'UNKNOWN_ACTION' } as unknown as PlanAction;
    const newState = planReducer(initialState, action);

    expect(newState).toEqual(initialState);
  });
});

// === usePlan Hook Tests ===

describe('usePlan', () => {
  it('throws when used outside PlanProvider', () => {
    // Suppress console.error for expected error
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => {
      renderHook(() => usePlan());
    }).toThrow('usePlan must be used within a PlanProvider');

    consoleSpy.mockRestore();
  });

  it('provides state and dispatch within PlanProvider', async () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <PlanProvider>{children}</PlanProvider>
    );

    const { result } = renderHook(() => usePlan(), { wrapper });

    // Initially loading
    expect(result.current.state.isLoading).toBe(true);
    expect(result.current.dispatch).toBeDefined();

    // Wait for initialization to complete
    await waitFor(() => {
      expect(result.current.state.isLoading).toBe(false);
    });

    // Plan should be loaded (either from storage or generated)
    expect(result.current.state.plan).not.toBeNull();
  });
});

// === View Preference Loading Tests ===

describe('PlanProvider view preference loading', () => {
  const mockPlan: TrainingPlan = {
    id: 'test-plan-id',
    raceDate: '2026-09-19',
    startDate: '2026-05-12',
    weeks: [{
      weekNumber: 1,
      startDate: '2026-05-11',
      endDate: '2026-05-17',
      trainingBlock: 'base',
      isRecoveryWeek: false,
      isLimitedPeriod: false,
      targetVolumeKm: 60,
      sessions: [],
    }],
    createdAt: '2026-05-01T00:00:00.000Z',
    lastModifiedAt: '2026-05-01T00:00:00.000Z',
    version: 1,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads persisted month view preference and dispatches SET_VIEW_MODE', async () => {
    const { createStorageService } = await import('../services/storageFactory');
    const mockedCreateStorageService = vi.mocked(createStorageService);

    const mockStorage = {
      getAllPlans: vi.fn().mockResolvedValue([]),
      getPlan: vi.fn().mockResolvedValue(mockPlan),
      getActivities: vi.fn().mockResolvedValue([]),
      saveActivity: vi.fn().mockResolvedValue(undefined),
      getActivityForSession: vi.fn().mockResolvedValue(null),
      savePlanEntry: vi.fn().mockResolvedValue(undefined),
      deletePlan: vi.fn().mockResolvedValue(undefined),
      savePlan: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockResolvedValue(undefined),
      moveSession: vi.fn().mockResolvedValue(undefined),
      getViewPreference: vi.fn().mockResolvedValue('month'),
      setViewPreference: vi.fn().mockResolvedValue(undefined),
      getStorageType: vi.fn().mockReturnValue('indexeddb' as const),
      isAvailable: vi.fn().mockResolvedValue(true),
    };

    mockedCreateStorageService.mockResolvedValue({ storage: mockStorage, isFallback: false });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <PlanProvider>{children}</PlanProvider>
    );

    const { result } = renderHook(() => usePlan(), { wrapper });

    await waitFor(() => {
      expect(result.current.state.isLoading).toBe(false);
    });

    // View mode should be set to 'month' from persisted preference
    expect(result.current.state.viewMode).toBe('month');
    expect(mockStorage.getViewPreference).toHaveBeenCalled();
  });

  it('defaults to week view when no persisted preference exists', async () => {
    const { createStorageService } = await import('../services/storageFactory');
    const mockedCreateStorageService = vi.mocked(createStorageService);

    const mockStorage = {
      getAllPlans: vi.fn().mockResolvedValue([]),
      getPlan: vi.fn().mockResolvedValue(mockPlan),
      getActivities: vi.fn().mockResolvedValue([]),
      saveActivity: vi.fn().mockResolvedValue(undefined),
      getActivityForSession: vi.fn().mockResolvedValue(null),
      savePlanEntry: vi.fn().mockResolvedValue(undefined),
      deletePlan: vi.fn().mockResolvedValue(undefined),
      savePlan: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockResolvedValue(undefined),
      moveSession: vi.fn().mockResolvedValue(undefined),
      getViewPreference: vi.fn().mockResolvedValue(null),
      setViewPreference: vi.fn().mockResolvedValue(undefined),
      getStorageType: vi.fn().mockReturnValue('indexeddb' as const),
      isAvailable: vi.fn().mockResolvedValue(true),
    };

    mockedCreateStorageService.mockResolvedValue({ storage: mockStorage, isFallback: false });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <PlanProvider>{children}</PlanProvider>
    );

    const { result } = renderHook(() => usePlan(), { wrapper });

    await waitFor(() => {
      expect(result.current.state.isLoading).toBe(false);
    });

    // View mode should remain 'week' (the default)
    expect(result.current.state.viewMode).toBe('week');
    expect(mockStorage.getViewPreference).toHaveBeenCalled();
  });

  it('defaults to week view when getViewPreference fails', async () => {
    const { createStorageService } = await import('../services/storageFactory');
    const mockedCreateStorageService = vi.mocked(createStorageService);

    const mockStorage = {
      getAllPlans: vi.fn().mockResolvedValue([]),
      getPlan: vi.fn().mockResolvedValue(mockPlan),
      getActivities: vi.fn().mockResolvedValue([]),
      saveActivity: vi.fn().mockResolvedValue(undefined),
      getActivityForSession: vi.fn().mockResolvedValue(null),
      savePlanEntry: vi.fn().mockResolvedValue(undefined),
      deletePlan: vi.fn().mockResolvedValue(undefined),
      savePlan: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockResolvedValue(undefined),
      moveSession: vi.fn().mockResolvedValue(undefined),
      getViewPreference: vi.fn().mockRejectedValue(new Error('Storage error')),
      setViewPreference: vi.fn().mockResolvedValue(undefined),
      getStorageType: vi.fn().mockReturnValue('indexeddb' as const),
      isAvailable: vi.fn().mockResolvedValue(true),
    };

    mockedCreateStorageService.mockResolvedValue({ storage: mockStorage, isFallback: false });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <PlanProvider>{children}</PlanProvider>
    );

    const { result } = renderHook(() => usePlan(), { wrapper });

    await waitFor(() => {
      expect(result.current.state.isLoading).toBe(false);
    });

    // View mode should remain 'week' since preference loading failed
    // The error is caught in the try/catch block
    expect(result.current.state.viewMode).toBe('week');
  });
});

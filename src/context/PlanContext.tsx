import React, { createContext, useContext, useReducer, useEffect, useRef, useCallback } from 'react';
import type { PlanAction, PlanState, TrainingPlan, StorageService, ActivityData, PlanEntry, Session } from '../types/index';
import { createStorageService } from '../services/storageFactory';
import { generatePlan, DEFAULT_CONFIG } from '../services/planGenerator';
import { v4 as uuidv4 } from 'uuid';
import { skipWeek, setLimitedPeriod, removeLimitedPeriod, activateInjuryMode } from '../services/scheduleAdjuster';
import { popUndo, pushUndo, buildInverseAction } from '../services/undoManager';

/**
 * Splits a full plan into a plan containing only sessions of a given category.
 * Categories: 'running' (all run types), 'swim', 'strength'
 */
function splitPlanByCategory(
  fullPlan: TrainingPlan,
  category: 'running' | 'swim' | 'strength'
): TrainingPlan {
  const runTypes = new Set(['easy_run', 'long_run', 'interval', 'tempo', 'threshold', 'recovery_run']);

  const filterFn = (s: Session): boolean => {
    if (category === 'running') return runTypes.has(s.type);
    if (category === 'swim') return s.type === 'swim';
    if (category === 'strength') return s.type === 'strength';
    return false;
  };

  const weeks = fullPlan.weeks.map((week) => ({
    ...week,
    sessions: week.sessions.filter(filterFn),
  }));

  // Add phases to the running plan based on training blocks
  const phases = category === 'running' ? generatePhasesFromBlocks(weeks) : undefined;

  return {
    ...fullPlan,
    id: uuidv4(),
    weeks,
    phases,
  };
}

/**
 * Generates TrainingPhase objects from the week plans based on training blocks.
 */
function generatePhasesFromBlocks(weeks: TrainingPlan['weeks']): TrainingPlan['phases'] {
  if (weeks.length === 0) return [];

  const PHASE_COLORS = ['#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6'];
  const BLOCK_NAMES: Record<string, string> = {
    base: 'Base Building',
    build: 'Build Phase',
    peak: 'Peak Phase',
    taper: 'Taper',
  };

  const phases: NonNullable<TrainingPlan['phases']> = [];
  let currentBlock = weeks[0].trainingBlock;
  let phaseStart = weeks[0].startDate;
  let phaseWeeks: number[] = [weeks[0].weekNumber];

  for (let i = 1; i < weeks.length; i++) {
    if (weeks[i].trainingBlock !== currentBlock) {
      // Close current phase
      phases.push({
        id: uuidv4(),
        name: BLOCK_NAMES[currentBlock] || currentBlock,
        shortName: BLOCK_NAMES[currentBlock] || currentBlock,
        startDate: phaseStart,
        endDate: weeks[i - 1].endDate,
        weekNumbers: phaseWeeks,
        color: PHASE_COLORS[phases.length % PHASE_COLORS.length],
      });
      // Start new phase
      currentBlock = weeks[i].trainingBlock;
      phaseStart = weeks[i].startDate;
      phaseWeeks = [weeks[i].weekNumber];
    } else {
      phaseWeeks.push(weeks[i].weekNumber);
    }
  }

  // Close last phase
  phases.push({
    id: uuidv4(),
    name: BLOCK_NAMES[currentBlock] || currentBlock,
    shortName: BLOCK_NAMES[currentBlock] || currentBlock,
    startDate: phaseStart,
    endDate: weeks[weeks.length - 1].endDate,
    weekNumbers: phaseWeeks,
    color: PHASE_COLORS[phases.length % PHASE_COLORS.length],
  });

  return phases;
}

// === Helper: derive active plan from plans array ===

function getActivePlan(plans: PlanEntry[]): TrainingPlan | null {
  const active = plans.find((p) => p.isActive);
  return active?.plan ?? plans[0]?.plan ?? null;
}

// === Reducer ===

const now = new Date();

const initialState: PlanState = {
  plans: [],
  plan: null,
  currentWeekNumber: 1,
  currentMonth: { year: now.getFullYear(), month: now.getMonth() },
  viewMode: 'week',
  selectedDay: null,
  storageType: 'indexeddb',
  storageError: null,
  storageWarning: null,
  isLoading: true,
  activities: [],
  surveys: [],
  weeklyNotes: [],
  healthEntries: [],
  adjustments: [],
  undoStack: { entries: [], maxSize: 10 },
  injuryMode: { isActive: false },
  weightTrackingEnabled: false,
  statsMetric: 'pace',
  statsRunTypes: ['all'],
};

export function planReducer(state: PlanState, action: PlanAction): PlanState {
  switch (action.type) {
    case 'LOAD_PLAN': {
      // Legacy: load a single plan as the first entry (backward compat)
      const entry: PlanEntry = {
        plan: action.plan,
        category: 'running',
        label: action.plan.goalPace || 'Training Plan',
        isVisible: true,
        isActive: true,
      };
      const plans = [entry];

      // Compute the current week number based on today's date
      let currentWeekNumber = 1;
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const matchingWeek = action.plan.weeks.find(
        (w) => today >= w.startDate && today <= w.endDate
      );
      if (matchingWeek) {
        currentWeekNumber = matchingWeek.weekNumber;
      }

      return {
        ...state,
        plans,
        plan: action.plan,
        currentWeekNumber,
        isLoading: false,
      };
    }

    case 'LOAD_ALL_PLANS': {
      const plans = action.entries;
      const activePlan = getActivePlan(plans);

      // Compute the current week number based on today's date
      let currentWeekNumber = 1;
      if (activePlan) {
        const now = new Date();
        const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const matchingWeek = activePlan.weeks.find(
          (w) => today >= w.startDate && today <= w.endDate
        );
        if (matchingWeek) {
          currentWeekNumber = matchingWeek.weekNumber;
        } else if (today > activePlan.raceDate) {
          // Past the plan — show last week
          currentWeekNumber = activePlan.weeks.length;
        }
      }

      return {
        ...state,
        plans,
        plan: activePlan,
        currentWeekNumber,
        isLoading: false,
      };
    }

    case 'IMPORT_PLAN': {
      const newEntry: PlanEntry = {
        plan: action.plan,
        category: action.category,
        label: action.label,
        isVisible: true,
        isActive: action.category === 'running', // running plans become active by default
      };

      // Add the new plan alongside existing ones.
      // Deactivate other plans if the new one will be active.
      const plans = state.plans.map((p) =>
        newEntry.isActive ? { ...p, isActive: false } : p
      );

      const allPlans = [...plans, newEntry];
      const activePlan = getActivePlan(allPlans);

      // Navigate to the current week based on today's date
      let currentWeekNumber = 1;
      if (activePlan) {
        const now = new Date();
        const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const matchingWeek = activePlan.weeks.find(
          (w) => today >= w.startDate && today <= w.endDate
        );
        if (matchingWeek) {
          currentWeekNumber = matchingWeek.weekNumber;
        }
      }

      return {
        ...state,
        plans: allPlans,
        plan: activePlan,
        currentWeekNumber,
      };
    }

    case 'DELETE_PLAN': {
      // Collect all session IDs from the plan being deleted
      const deletedPlanEntry = state.plans.find((p) => p.plan.id === action.planId);
      const deletedSessionIds = new Set<string>();
      if (deletedPlanEntry) {
        for (const week of deletedPlanEntry.plan.weeks) {
          for (const session of week.sessions) {
            deletedSessionIds.add(session.id);
          }
        }
      }

      // Collect session IDs that belong to OTHER plans (shared sessions should not be deleted)
      const otherPlanSessionIds = new Set<string>();
      for (const entry of state.plans) {
        if (entry.plan.id === action.planId) continue;
        for (const week of entry.plan.weeks) {
          for (const session of week.sessions) {
            otherPlanSessionIds.add(session.id);
          }
        }
      }

      // Remove activities that belong exclusively to the deleted plan
      const filteredActivities = state.activities.filter((a) => {
        // If activity has planId, use it directly
        if (a.planId) return a.planId !== action.planId;
        // Otherwise check by sessionId: only delete if session is NOT in another plan
        if (deletedSessionIds.has(a.sessionId) && !otherPlanSessionIds.has(a.sessionId)) {
          return false;
        }
        return true;
      });

      const plans = state.plans.filter((p) => p.plan.id !== action.planId);
      // If we deleted the active plan, activate the first remaining
      if (plans.length > 0 && !plans.some((p) => p.isActive)) {
        plans[0].isActive = true;
      }
      return {
        ...state,
        plans,
        plan: getActivePlan(plans),
        activities: filteredActivities,
      };
    }

    case 'RENAME_PLAN': {
      const plans = state.plans.map((p) =>
        p.plan.id === action.planId ? { ...p, label: action.label } : p
      );
      return { ...state, plans };
    }

    case 'SET_GOAL_PACE': {
      const plans = state.plans.map((p) =>
        p.plan.id === action.planId
          ? {
              ...p,
              plan: {
                ...p.plan,
                goalPace: action.goalPace,
                goalPaceSecondsPerKm: action.goalPaceSecondsPerKm,
                lastModifiedAt: new Date().toISOString(),
              },
            }
          : p
      );
      return {
        ...state,
        plans,
        plan: getActivePlan(plans),
      };
    }

    case 'TOGGLE_PLAN_VISIBILITY': {
      const plans = state.plans.map((p) =>
        p.plan.id === action.planId ? { ...p, isVisible: !p.isVisible } : p
      );
      return { ...state, plans };
    }

    case 'SET_ACTIVE_PLAN': {
      const plans = state.plans.map((p) => ({
        ...p,
        isActive: p.plan.id === action.planId,
      }));
      const activePlan = getActivePlan(plans);

      // Navigate to the current week based on today's date
      let currentWeekNumber = 1;
      if (activePlan) {
        const now = new Date();
        const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const matchingWeek = activePlan.weeks.find(
          (w) => today >= w.startDate && today <= w.endDate
        );
        if (matchingWeek) {
          currentWeekNumber = matchingWeek.weekNumber;
        } else if (today > (activePlan.raceDate || '')) {
          currentWeekNumber = activePlan.weeks.length;
        }
      }

      return {
        ...state,
        plans,
        plan: activePlan,
        currentWeekNumber,
      };
    }

    case 'MOVE_SESSION': {
      // Search across ALL plans for the session
      const plans = state.plans.map((entry) => ({
        ...entry,
        plan: {
          ...entry.plan,
          weeks: entry.plan.weeks.map((week) => ({
            ...week,
            sessions: week.sessions.map((session) =>
              session.id === action.sessionId
                ? { ...session, scheduledDate: action.newDate }
                : session
            ),
          })),
          lastModifiedAt: new Date().toISOString(),
        },
      }));

      // Also update state.plan directly for backward compat (when plans is empty)
      const updatedPlan = state.plan ? {
        ...state.plan,
        weeks: state.plan.weeks.map((week) => ({
          ...week,
          sessions: week.sessions.map((session) =>
            session.id === action.sessionId
              ? { ...session, scheduledDate: action.newDate }
              : session
          ),
        })),
        lastModifiedAt: new Date().toISOString(),
      } : null;

      return {
        ...state,
        plans,
        plan: plans.length > 0 ? getActivePlan(plans) : updatedPlan,
      };
    }

    case 'UPDATE_SESSION_TYPE': {
      const plans = state.plans.map((entry) => ({
        ...entry,
        plan: {
          ...entry.plan,
          weeks: entry.plan.weeks.map((week) => ({
            ...week,
            sessions: week.sessions.map((session) =>
              session.id === action.sessionId
                ? { ...session, type: action.newType }
                : session
            ),
          })),
          lastModifiedAt: new Date().toISOString(),
        },
      }));

      const updatedPlan = state.plan ? {
        ...state.plan,
        weeks: state.plan.weeks.map((week) => ({
          ...week,
          sessions: week.sessions.map((session) =>
            session.id === action.sessionId
              ? { ...session, type: action.newType }
              : session
          ),
        })),
        lastModifiedAt: new Date().toISOString(),
      } : null;

      return {
        ...state,
        plans,
        plan: plans.length > 0 ? getActivePlan(plans) : updatedPlan,
      };
    }

    case 'TOGGLE_COMPLETION': {
      const plans = state.plans.map((entry) => ({
        ...entry,
        plan: {
          ...entry.plan,
          weeks: entry.plan.weeks.map((week) => ({
            ...week,
            sessions: week.sessions.map((session) =>
              session.id === action.sessionId
                ? { ...session, isCompleted: !session.isCompleted }
                : session
            ),
          })),
          lastModifiedAt: new Date().toISOString(),
        },
      }));

      // Also update state.plan directly for backward compat
      const updatedPlan = state.plan ? {
        ...state.plan,
        weeks: state.plan.weeks.map((week) => ({
          ...week,
          sessions: week.sessions.map((session) =>
            session.id === action.sessionId
              ? { ...session, isCompleted: !session.isCompleted }
              : session
          ),
        })),
        lastModifiedAt: new Date().toISOString(),
      } : null;

      return {
        ...state,
        plans,
        plan: plans.length > 0 ? getActivePlan(plans) : updatedPlan,
      };
    }

    case 'ADD_SESSION': {
      const plans = state.plans.map((entry) => {
        if (entry.plan.id !== action.planId) return entry;
        // Check if a session with this ID already exists (prevents duplicates on re-import)
        const sessionExists = entry.plan.weeks.some((week) =>
          week.sessions.some((s) => s.id === action.session.id)
        );
        if (sessionExists) return entry;

        // Find the week that contains this session's date, or add to the closest week
        const targetDate = action.session.scheduledDate;
        const updatedWeeks = entry.plan.weeks.map((week) => {
          if (targetDate >= week.startDate && targetDate <= week.endDate) {
            return { ...week, sessions: [...week.sessions, action.session] };
          }
          return week;
        });
        return {
          ...entry,
          plan: { ...entry.plan, weeks: updatedWeeks, lastModifiedAt: new Date().toISOString() },
        };
      });
      return {
        ...state,
        plans,
        plan: getActivePlan(plans),
      };
    }

    case 'SET_CURRENT_WEEK':
      return { ...state, currentWeekNumber: action.weekNumber };

    case 'SET_CURRENT_MONTH':
      return { ...state, currentMonth: { year: action.year, month: action.month } };

    case 'SET_VIEW_MODE':
      return { ...state, viewMode: action.mode };

    case 'SET_SELECTED_DAY':
      return { ...state, selectedDay: action.date };

    case 'STORAGE_ERROR':
      return { ...state, storageError: action.error };

    case 'STORAGE_WARNING':
      return { ...state, storageWarning: action.message };

    case 'SAVE_ACTIVITY':
      return {
        ...state,
        activities: [
          // Remove any existing activity with the same sessionId (standard dedup).
          // Also remove activities with the same recordedDate AND source='garmin_csv'
          // when the new activity is also from garmin_csv — this prevents duplicates
          // from re-importing Garmin data after a plan re-import (which creates new session IDs).
          ...state.activities.filter((a) => {
            if (a.sessionId === action.activity.sessionId) return false;
            if (
              action.activity.source === 'garmin_csv' &&
              a.source === 'garmin_csv' &&
              a.recordedDate === action.activity.recordedDate
            ) {
              return false;
            }
            return true;
          }),
          action.activity,
        ],
      };

    case 'DELETE_ACTIVITY':
      return {
        ...state,
        activities: state.activities.filter((a) => a.id !== action.activityId),
      };

    case 'DELETE_SESSION': {
      const plans = state.plans.map((entry) => ({
        ...entry,
        plan: {
          ...entry.plan,
          weeks: entry.plan.weeks.map((week) => ({
            ...week,
            sessions: week.sessions.filter((s) => s.id !== action.sessionId),
          })),
          lastModifiedAt: new Date().toISOString(),
        },
      }));

      const updatedPlan = state.plan ? {
        ...state.plan,
        weeks: state.plan.weeks.map((week) => ({
          ...week,
          sessions: week.sessions.filter((s) => s.id !== action.sessionId),
        })),
        lastModifiedAt: new Date().toISOString(),
      } : null;

      return {
        ...state,
        plans,
        plan: plans.length > 0 ? getActivePlan(plans) : updatedPlan,
      };
    }

    case 'LOAD_ACTIVITIES':
      return { ...state, activities: action.activities };

    // === Schedule Management Actions ===

    case 'SKIP_WEEK': {
      const activePlan = getActivePlan(state.plans);
      if (!activePlan) return state;

      const { updatedPlan, adjustment } = skipWeek(activePlan, {
        weekNumber: action.weekNumber,
        reason: action.reason,
        shiftRemaining: action.shiftRemaining,
      });

      const plans = state.plans.map((entry) =>
        entry.plan.id === activePlan.id
          ? { ...entry, plan: updatedPlan }
          : entry
      );

      return {
        ...state,
        plans,
        plan: getActivePlan(plans),
        adjustments: [...state.adjustments, adjustment],
      };
    }

    case 'ACTIVATE_INJURY_MODE': {
      const activePlan = getActivePlan(state.plans);
      if (!activePlan) return state;

      const { updatedPlan, adjustment } = activateInjuryMode(activePlan, {
        pauseDate: action.pauseDate,
        expectedReturnDate: action.expectedReturnDate,
      });

      const plans = state.plans.map((entry) =>
        entry.plan.id === activePlan.id
          ? { ...entry, plan: updatedPlan }
          : entry
      );

      return {
        ...state,
        plans,
        plan: getActivePlan(plans),
        adjustments: [...state.adjustments, adjustment],
        injuryMode: {
          isActive: true,
          pauseDate: action.pauseDate,
          expectedReturnDate: action.expectedReturnDate,
        },
      };
    }

    case 'DEACTIVATE_INJURY_MODE': {
      return {
        ...state,
        injuryMode: { isActive: false },
      };
    }

    case 'SET_LIMITED_PERIOD': {
      const activePlan = getActivePlan(state.plans);
      if (!activePlan) return state;

      const { updatedPlan } = setLimitedPeriod(activePlan, {
        startDate: action.startDate,
        endDate: action.endDate,
      });

      const plans = state.plans.map((entry) =>
        entry.plan.id === activePlan.id
          ? { ...entry, plan: updatedPlan }
          : entry
      );

      return {
        ...state,
        plans,
        plan: getActivePlan(plans),
      };
    }

    case 'REMOVE_LIMITED_PERIOD': {
      const activePlan = getActivePlan(state.plans);
      if (!activePlan) return state;

      const updatedPlan = removeLimitedPeriod(activePlan, {
        startDate: action.startDate,
        endDate: action.endDate,
      });

      const plans = state.plans.map((entry) =>
        entry.plan.id === activePlan.id
          ? { ...entry, plan: updatedPlan }
          : entry
      );

      return {
        ...state,
        plans,
        plan: getActivePlan(plans),
      };
    }

    case 'RECALCULATE_PLAN': {
      // Placeholder for future implementation — recalculation logic will be wired in a later task
      return state;
    }

    // === Survey and Notes Actions ===

    case 'SAVE_SURVEY': {
      // Update existing survey for the same sessionId, or append new
      const existingIdx = state.surveys.findIndex(
        (s) => s.sessionId === action.survey.sessionId
      );
      if (existingIdx >= 0) {
        const updatedSurveys = [...state.surveys];
        updatedSurveys[existingIdx] = action.survey;
        return { ...state, surveys: updatedSurveys };
      }
      return {
        ...state,
        surveys: [...state.surveys, action.survey],
      };
    }

    case 'LOAD_SURVEYS': {
      return {
        ...state,
        surveys: action.surveys,
      };
    }

    case 'SAVE_WEEKLY_NOTE': {
      // Update existing note for the same week/plan, or append
      const existingIndex = state.weeklyNotes.findIndex(
        (n) => n.weekNumber === action.note.weekNumber && n.planId === action.note.planId
      );
      if (existingIndex >= 0) {
        const updatedNotes = [...state.weeklyNotes];
        updatedNotes[existingIndex] = action.note;
        return { ...state, weeklyNotes: updatedNotes };
      }
      return {
        ...state,
        weeklyNotes: [...state.weeklyNotes, action.note],
      };
    }

    case 'LOAD_WEEKLY_NOTES': {
      return {
        ...state,
        weeklyNotes: action.notes,
      };
    }

    // === Health Tracking Actions ===

    case 'SAVE_HEALTH_ENTRY': {
      return {
        ...state,
        healthEntries: [...state.healthEntries, action.entry],
      };
    }

    case 'LOAD_HEALTH_ENTRIES': {
      return {
        ...state,
        healthEntries: action.entries,
      };
    }

    // === Adjustment Actions ===

    case 'SAVE_ADJUSTMENT': {
      return {
        ...state,
        adjustments: [...state.adjustments, action.adjustment],
      };
    }

    case 'LOAD_ADJUSTMENTS': {
      return {
        ...state,
        adjustments: action.adjustments,
      };
    }

    // === Undo Action ===

    case 'UNDO': {
      const { entry, stack: newStack } = popUndo(state.undoStack);
      if (!entry) return state;
      // Pop from the undo stack — the actual dispatch of the inverse action
      // is handled by the provider (task 8.2)
      return {
        ...state,
        undoStack: newStack,
      };
    }

    // === Reschedule Actions ===

    case 'ACCEPT_RESCHEDULE': {
      // Move the session to the new date (same logic as MOVE_SESSION)
      const plans = state.plans.map((entry) => ({
        ...entry,
        plan: {
          ...entry.plan,
          weeks: entry.plan.weeks.map((week) => ({
            ...week,
            sessions: week.sessions.map((session) =>
              session.id === action.sessionId
                ? { ...session, scheduledDate: action.newDate }
                : session
            ),
          })),
          lastModifiedAt: new Date().toISOString(),
        },
      }));

      return {
        ...state,
        plans,
        plan: getActivePlan(plans),
      };
    }

    case 'DECLINE_RESCHEDULE': {
      // Mark the session as skipped (completed with no activity)
      const plans = state.plans.map((entry) => ({
        ...entry,
        plan: {
          ...entry.plan,
          weeks: entry.plan.weeks.map((week) => ({
            ...week,
            sessions: week.sessions.map((session) =>
              session.id === action.sessionId
                ? { ...session, isCompleted: true }
                : session
            ),
          })),
          lastModifiedAt: new Date().toISOString(),
        },
      }));

      return {
        ...state,
        plans,
        plan: getActivePlan(plans),
      };
    }

    // === Settings Actions ===

    case 'SET_WEIGHT_TRACKING_ENABLED': {
      return {
        ...state,
        weightTrackingEnabled: action.enabled,
      };
    }

    case 'SET_STATS_METRIC': {
      return { ...state, statsMetric: action.metric };
    }

    case 'SET_STATS_RUN_TYPES': {
      return { ...state, statsRunTypes: action.runTypes };
    }

    default:
      return state;
  }
}

// === Context ===

interface PlanContextValue {
  state: PlanState;
  dispatch: React.Dispatch<PlanAction>;
}

const PlanContext = createContext<PlanContextValue | null>(null);

// === Provider ===

interface PlanProviderProps {
  children: React.ReactNode;
}

export function PlanProvider({ children }: PlanProviderProps) {
  const [state, dispatch] = useReducer(planReducer, initialState);
  const storageRef = useRef<StorageService | null>(null);
  const undoStackRef = useRef(state.undoStack);
  const stateRef = useRef(state);

  // Keep refs in sync with latest state
  useEffect(() => {
    stateRef.current = state;
  });
  useEffect(() => {
    undoStackRef.current = state.undoStack;
  }, [state.undoStack]);

  // Load plans from storage on mount
  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      try {
        const { storage, isFallback } = await createStorageService();
        storageRef.current = storage;

        if (isFallback) {
          dispatch({
            type: 'STORAGE_WARNING',
            message: 'IndexedDB unavailable. Using localStorage with limited capacity.',
          });
        }

        // Try to load all plans
        const allPlans = await storage.getAllPlans();

        if (cancelled) return;

        let loadedPlans: PlanEntry[] = [];

        if (allPlans.length > 0) {
          loadedPlans = allPlans;
          dispatch({ type: 'LOAD_ALL_PLANS', entries: allPlans });
        } else {
          // Try legacy single plan or generate fresh
          const existingPlan = await storage.getPlan();
          if (cancelled) return;

          const planToSplit = existingPlan || generatePlan(DEFAULT_CONFIG);

          // Split into running-only, swim-only, and strength-only plans
          const runningPlan = splitPlanByCategory(planToSplit, 'running');
          const swimPlan = splitPlanByCategory(planToSplit, 'swim');
          const strengthPlan = splitPlanByCategory(planToSplit, 'strength');

          // Save all three as separate plan entries
          const entries: PlanEntry[] = [
            { plan: runningPlan, category: 'running', label: 'Running Plan', isVisible: true, isActive: true },
            { plan: swimPlan, category: 'cross_training', label: 'Swim Sessions', isVisible: true, isActive: false },
            { plan: strengthPlan, category: 'cross_training', label: 'Strength Sessions', isVisible: true, isActive: false },
          ];

          for (const entry of entries) {
            await storage.savePlanEntry(entry);
          }

          if (cancelled) return;
          loadedPlans = entries;
          dispatch({ type: 'LOAD_ALL_PLANS', entries });
        }

        // Load view preference
        const viewPreference = await storage.getViewPreference();
        if (!cancelled && viewPreference) {
          dispatch({ type: 'SET_VIEW_MODE', mode: viewPreference });
        }

        // Load activities
        try {
          const activities = await storage.getActivities();
          if (!cancelled && activities.length > 0) {
            dispatch({ type: 'LOAD_ACTIVITIES', activities });
          }
        } catch {
          // Non-critical
        }

        // Load surveys
        try {
          const surveys = await storage.getSurveys();
          if (!cancelled && surveys.length > 0) {
            dispatch({ type: 'LOAD_SURVEYS', surveys });
          }
        } catch {
          // Non-critical
        }

        // Load weekly notes
        try {
          const activePlan = loadedPlans.find((p) => p.isActive) ?? loadedPlans[0];
          if (activePlan) {
            const notes = await storage.getWeeklyNotes(activePlan.plan.id);
            if (!cancelled && notes.length > 0) {
              dispatch({ type: 'LOAD_WEEKLY_NOTES', notes });
            }
          }
        } catch {
          // Non-critical
        }

        // Load health entries
        try {
          const healthEntries = await storage.getHealthEntries();
          if (!cancelled && healthEntries.length > 0) {
            dispatch({ type: 'LOAD_HEALTH_ENTRIES', entries: healthEntries });
          }
        } catch {
          // Non-critical
        }

        // Load adjustments
        try {
          const activePlan = loadedPlans.find((p) => p.isActive) ?? loadedPlans[0];
          if (activePlan) {
            const adjustments = await storage.getAdjustments(activePlan.plan.id);
            if (!cancelled && adjustments.length > 0) {
              dispatch({ type: 'LOAD_ADJUSTMENTS', adjustments });
            }
          }
        } catch {
          // Non-critical
        }
      } catch (error) {
        if (cancelled) return;
        dispatch({
          type: 'STORAGE_ERROR',
          error: error instanceof Error ? error.message : 'Failed to initialize storage',
        });
        const newPlan = generatePlan(DEFAULT_CONFIG);
        dispatch({ type: 'LOAD_PLAN', plan: newPlan });
      }
    }

    initialize();
    return () => { cancelled = true; };
  }, []);

  // Persistence helpers
  const persistPlanEntry = useCallback(async (entry: PlanEntry) => {
    const storage = storageRef.current;
    if (!storage) return;
    try {
      await storage.savePlanEntry(entry);
    } catch (error) {
      dispatch({
        type: 'STORAGE_ERROR',
        error: error instanceof Error ? error.message : 'Failed to persist plan',
      });
    }
  }, []);

  const persistMove = useCallback(async (sessionId: string, newDate: string) => {
    const storage = storageRef.current;
    if (!storage) return;
    try {
      await storage.moveSession(sessionId, newDate);
    } catch (error) {
      dispatch({
        type: 'STORAGE_ERROR',
        error: error instanceof Error ? error.message : 'Failed to persist session move',
      });
    }
  }, []);

  const persistToggle = useCallback(async (sessionId: string, isCompleted: boolean) => {
    const storage = storageRef.current;
    if (!storage) return;
    try {
      await storage.updateSession(sessionId, { isCompleted });
    } catch (error) {
      dispatch({
        type: 'STORAGE_ERROR',
        error: error instanceof Error ? error.message : 'Failed to persist completion toggle',
      });
    }
  }, []);

  const persistActivity = useCallback(async (activity: ActivityData) => {
    const storage = storageRef.current;
    if (!storage) return;
    try {
      await storage.saveActivity(activity);
    } catch (error) {
      dispatch({
        type: 'STORAGE_ERROR',
        error: error instanceof Error ? error.message : 'Failed to persist activity',
      });
    }
  }, []);

  // Set of undoable action types
  const UNDOABLE_ACTIONS: Set<string> = new Set([
    'DELETE_SESSION',
    'TOGGLE_COMPLETION',
    'MOVE_SESSION',
    'SKIP_WEEK',
    'DELETE_ACTIVITY',
  ]);

  // Wrap dispatch with persistence side effects
  const dispatchWithPersistence = useCallback(
    (action: PlanAction) => {
      const currentState = stateRef.current;

      // === Undo Integration ===
      // Before dispatching undoable actions, build the inverse action and push onto the undo stack
      if (UNDOABLE_ACTIONS.has(action.type)) {
        const undoEntry = buildInverseAction(action, currentState);
        if (undoEntry) {
          const newStack = pushUndo(undoStackRef.current, undoEntry);
          undoStackRef.current = newStack;
        }
      }

      // === Handle UNDO specially ===
      if (action.type === 'UNDO') {
        const { entry } = popUndo(undoStackRef.current);
        if (!entry) return; // Nothing to undo

        // Dispatch UNDO to update the undoStack in state (reducer pops from state.undoStack)
        dispatch(action);

        // Dispatch the inverse action to restore state
        dispatch(entry.inverseAction);

        // Persist the restored state after undo
        setTimeout(async () => {
          const storage = storageRef.current;
          if (!storage) return;
          try {
            const latestState = stateRef.current;
            // Re-persist all plans after undo
            for (const planEntry of latestState.plans) {
              await storage.savePlanEntry(planEntry);
            }
            // If the inverse action was SAVE_ACTIVITY, persist it
            if (entry.inverseAction.type === 'SAVE_ACTIVITY') {
              await storage.saveActivity(entry.inverseAction.activity);
            }
          } catch (error) {
            dispatch({
              type: 'STORAGE_ERROR',
              error: error instanceof Error ? error.message : 'Failed to persist undo',
            });
          }
        }, 0);
        return;
      }

      dispatch(action);

      if (action.type === 'MOVE_SESSION') {
        persistMove(action.sessionId, action.newDate);
        // Also re-persist plan entries so the move survives reload
        setTimeout(async () => {
          const storage = storageRef.current;
          if (!storage) return;
          try {
            const latestState = stateRef.current;
            for (const entry of latestState.plans) {
              await storage.savePlanEntry(entry);
            }
          } catch (error) {
            dispatch({
              type: 'STORAGE_ERROR',
              error: error instanceof Error ? error.message : 'Failed to persist session move',
            });
          }
        }, 0);
      } else if (action.type === 'TOGGLE_COMPLETION') {
        const allSessions = currentState.plans.flatMap((p) => p.plan.weeks.flatMap((w) => w.sessions));
        const currentSession = allSessions.find((s) => s.id === action.sessionId);
        if (currentSession) {
          persistToggle(action.sessionId, !currentSession.isCompleted);
        }
        // Also re-persist plan entries so completion state survives reload
        setTimeout(async () => {
          const storage = storageRef.current;
          if (!storage) return;
          try {
            const latestState = stateRef.current;
            for (const entry of latestState.plans) {
              await storage.savePlanEntry(entry);
            }
          } catch (error) {
            dispatch({
              type: 'STORAGE_ERROR',
              error: error instanceof Error ? error.message : 'Failed to persist completion',
            });
          }
        }, 0);
      } else if (action.type === 'UPDATE_SESSION_TYPE') {
        // Persist the session type change
        const storage = storageRef.current;
        if (storage) {
          storage.updateSession(action.sessionId, { type: action.newType });
        }
        // Also re-persist plan entries so the type change survives reload
        setTimeout(async () => {
          const storage = storageRef.current;
          if (!storage) return;
          try {
            const latestState = stateRef.current;
            for (const entry of latestState.plans) {
              await storage.savePlanEntry(entry);
            }
          } catch (error) {
            dispatch({
              type: 'STORAGE_ERROR',
              error: error instanceof Error ? error.message : 'Failed to persist session type change',
            });
          }
        }, 0);
      } else if (action.type === 'IMPORT_PLAN') {
        const entry: PlanEntry = {
          plan: action.plan,
          category: action.category,
          label: action.label,
          isVisible: true,
          isActive: action.category === 'running',
        };
        persistPlanEntry(entry);
        // Also re-persist other plans in case their isActive state changed
        setTimeout(async () => {
          const storage = storageRef.current;
          if (!storage) return;
          const latestState = stateRef.current;
          for (const planEntry of latestState.plans) {
            if (planEntry.plan.id !== action.plan.id) {
              await storage.savePlanEntry(planEntry);
            }
          }
        }, 0);
      } else if (action.type === 'SAVE_ACTIVITY') {
        persistActivity(action.activity);
      } else if (action.type === 'DELETE_ACTIVITY') {
        const storage = storageRef.current;
        if (storage) {
          storage.deleteActivity(action.activityId);
        }
      } else if (action.type === 'DELETE_SESSION') {
        // Re-persist affected plans after session removal
        setTimeout(async () => {
          const storage = storageRef.current;
          if (!storage) return;
          const latestState = stateRef.current;
          for (const entry of latestState.plans) {
            await storage.savePlanEntry(entry);
          }
        }, 0);
      } else if (action.type === 'ADD_SESSION') {
        // Re-persist the affected plan
        setTimeout(async () => {
          const storage = storageRef.current;
          if (!storage) return;
          const latestState = stateRef.current;
          const updatedEntry = latestState.plans.find((p) => p.plan.id === action.planId);
          if (updatedEntry) {
            await storage.savePlanEntry(updatedEntry);
          }
        }, 0);
      } else if (action.type === 'TOGGLE_PLAN_VISIBILITY' || action.type === 'SET_ACTIVE_PLAN' || action.type === 'RENAME_PLAN' || action.type === 'SET_GOAL_PACE') {
        // Persist visibility/active/label state
        setTimeout(async () => {
          const storage = storageRef.current;
          if (!storage) return;
          const latestState = stateRef.current;
          for (const entry of latestState.plans) {
            await storage.savePlanEntry(entry);
          }
        }, 0);
      } else if (action.type === 'DELETE_PLAN') {
        const storage = storageRef.current;
        if (storage) {
          // Delete the plan
          storage.deletePlan(action.planId);
          // Delete associated activities from storage
          // (the reducer already computed which activities to keep — persist the filtered list)
          setTimeout(async () => {
            if (!storage) return;
            try {
              const allStoredActivities = await storage.getActivities();
              const latestState = stateRef.current;
              const keptActivityIds = new Set(latestState.activities.map((a) => a.id));
              // Delete activities that were removed from state
              for (const activity of allStoredActivities) {
                if (!keptActivityIds.has(activity.id)) {
                  await storage.deleteActivity(activity.id);
                }
              }
            } catch (error) {
              dispatch({
                type: 'STORAGE_ERROR',
                error: error instanceof Error ? error.message : 'Failed to clean up activities',
              });
            }
          }, 0);
        }
      } else if (action.type === 'SKIP_WEEK') {
        // Persist the updated plan entry and the adjustment
        setTimeout(async () => {
          const storage = storageRef.current;
          if (!storage) return;
          try {
            const latestState = stateRef.current;
            // Persist all plan entries (the reducer already updated the plan)
            for (const entry of latestState.plans) {
              await storage.savePlanEntry(entry);
            }
            // Persist the adjustment (the reducer appended it to state.adjustments)
            const latestAdjustment = latestState.adjustments[latestState.adjustments.length - 1];
            if (latestAdjustment) {
              await storage.saveAdjustment(latestAdjustment);
            }
          } catch (error) {
            dispatch({
              type: 'STORAGE_ERROR',
              error: error instanceof Error ? error.message : 'Failed to persist skip week',
            });
          }
        }, 0);
      } else if (action.type === 'ACTIVATE_INJURY_MODE') {
        // Persist the updated plan entry and the adjustment
        setTimeout(async () => {
          const storage = storageRef.current;
          if (!storage) return;
          try {
            const latestState = stateRef.current;
            for (const entry of latestState.plans) {
              await storage.savePlanEntry(entry);
            }
            const latestAdjustment = latestState.adjustments[latestState.adjustments.length - 1];
            if (latestAdjustment) {
              await storage.saveAdjustment(latestAdjustment);
            }
          } catch (error) {
            dispatch({
              type: 'STORAGE_ERROR',
              error: error instanceof Error ? error.message : 'Failed to persist injury mode',
            });
          }
        }, 0);
      } else if (action.type === 'DEACTIVATE_INJURY_MODE') {
        // Persist the updated plan entries
        setTimeout(async () => {
          const storage = storageRef.current;
          if (!storage) return;
          try {
            const latestState = stateRef.current;
            for (const entry of latestState.plans) {
              await storage.savePlanEntry(entry);
            }
          } catch (error) {
            dispatch({
              type: 'STORAGE_ERROR',
              error: error instanceof Error ? error.message : 'Failed to persist injury mode deactivation',
            });
          }
        }, 0);
      } else if (action.type === 'SET_LIMITED_PERIOD' || action.type === 'REMOVE_LIMITED_PERIOD') {
        // Persist the updated plan entry
        setTimeout(async () => {
          const storage = storageRef.current;
          if (!storage) return;
          try {
            const latestState = stateRef.current;
            for (const entry of latestState.plans) {
              await storage.savePlanEntry(entry);
            }
          } catch (error) {
            dispatch({
              type: 'STORAGE_ERROR',
              error: error instanceof Error ? error.message : 'Failed to persist limited period change',
            });
          }
        }, 0);
      } else if (action.type === 'SAVE_SURVEY') {
        const storage = storageRef.current;
        if (storage) {
          storage.saveSurvey(action.survey).catch((error) => {
            dispatch({
              type: 'STORAGE_ERROR',
              error: error instanceof Error ? error.message : 'Failed to persist survey',
            });
          });
        }
      } else if (action.type === 'SAVE_WEEKLY_NOTE') {
        const storage = storageRef.current;
        if (storage) {
          storage.saveWeeklyNote(action.note).catch((error) => {
            dispatch({
              type: 'STORAGE_ERROR',
              error: error instanceof Error ? error.message : 'Failed to persist weekly note',
            });
          });
        }
      } else if (action.type === 'SAVE_HEALTH_ENTRY') {
        const storage = storageRef.current;
        if (storage) {
          storage.saveHealthEntry(action.entry).catch((error) => {
            dispatch({
              type: 'STORAGE_ERROR',
              error: error instanceof Error ? error.message : 'Failed to persist health entry',
            });
          });
        }
      } else if (action.type === 'SAVE_ADJUSTMENT') {
        const storage = storageRef.current;
        if (storage) {
          storage.saveAdjustment(action.adjustment).catch((error) => {
            dispatch({
              type: 'STORAGE_ERROR',
              error: error instanceof Error ? error.message : 'Failed to persist adjustment',
            });
          });
        }
      } else if (action.type === 'ACCEPT_RESCHEDULE') {
        // Persist the updated plan entry (session moved to new date)
        setTimeout(async () => {
          const storage = storageRef.current;
          if (!storage) return;
          try {
            const latestState = stateRef.current;
            for (const entry of latestState.plans) {
              await storage.savePlanEntry(entry);
            }
          } catch (error) {
            dispatch({
              type: 'STORAGE_ERROR',
              error: error instanceof Error ? error.message : 'Failed to persist reschedule',
            });
          }
        }, 0);
      }
    },
    [state, persistMove, persistToggle, persistPlanEntry, persistActivity]
  );

  const contextValue: PlanContextValue = {
    state: { ...state, undoStack: undoStackRef.current },
    dispatch: dispatchWithPersistence,
  };

  return (
    <PlanContext.Provider value={contextValue}>
      {children}
    </PlanContext.Provider>
  );
}

// === Custom Hook ===

export function usePlan(): PlanContextValue {
  const context = useContext(PlanContext);
  if (!context) {
    throw new Error('usePlan must be used within a PlanProvider');
  }
  return context;
}

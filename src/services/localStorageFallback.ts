import type { StorageService, TrainingPlan, Session, ActivityData, PlanEntry, SessionSurvey, WeeklyNote, HealthEntry, PlanAdjustment } from '../types/index';

const STORAGE_KEY = 'training-plan-data';
const MAX_SIZE_BYTES = 4 * 1024 * 1024; // 4MB

/**
 * Migrates a plan's week boundaries from Monday-start to Sunday-start.
 * Also fixes any timezone-related boundary errors.
 * Sessions and their scheduledDates are NOT modified — only the week containers change.
 */
function migrateLocalStoragePlanWeeks(plan: TrainingPlan): TrainingPlan {
  const migratedWeeks = plan.weeks.map((week) => {
    const startDay = new Date(week.startDate + 'T00:00:00').getDay();
    const endDay = new Date(week.endDate + 'T00:00:00').getDay();
    if (startDay === 0 && endDay === 6) return week; // Already correct

    // Shift to Sunday of that week
    const startDate = new Date(week.startDate + 'T00:00:00');
    startDate.setDate(startDate.getDate() - startDate.getDay());
    const endDate = new Date(startDate);
    endDate.setDate(startDate.getDate() + 6);

    const fmt = (d: Date) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    return { ...week, startDate: fmt(startDate), endDate: fmt(endDate) };
  });

  return { ...plan, weeks: migratedWeeks, lastModifiedAt: new Date().toISOString() };
}

/**
 * Check if IndexedDB is available and functional.
 * Attempts to open a test database to verify real availability.
 */
export async function isIndexedDBAvailable(): Promise<boolean> {
  try {
    if (typeof indexedDB === 'undefined') {
      return false;
    }

    return await new Promise<boolean>((resolve) => {
      const testName = '__idb_availability_test__';
      const request = indexedDB.open(testName, 1);

      request.onerror = () => resolve(false);
      request.onsuccess = () => {
        try {
          request.result.close();
        } catch {
          // DB may already be closed
        }
        try {
          indexedDB.deleteDatabase(testName);
        } catch {
          // Cleanup is best-effort
        }
        resolve(true);
      };
      request.onupgradeneeded = () => {
        // Database created successfully — onsuccess will fire next
      };
    });
  } catch {
    return false;
  }
}

/**
 * Check if localStorage is available and functional.
 */
function isLocalStorageAvailable(): boolean {
  try {
    const testKey = '__ls_availability_test__';
    localStorage.setItem(testKey, 'test');
    localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

/**
 * Creates a localStorage-based StorageService implementation.
 * Used as a fallback when IndexedDB is unavailable.
 */
export function createLocalStorageService(): StorageService {
  // Non-destructive migration: shift week boundaries to Sunday-start
  const SCHEMA_VERSION_KEY = 'training-plan-schema-version';
  const CURRENT_SCHEMA_VERSION = '6';
  if (localStorage.getItem(SCHEMA_VERSION_KEY) !== CURRENT_SCHEMA_VERSION) {
    // Migrate plan entries in place (don't delete them)
    try {
      const entriesRaw = localStorage.getItem('training-plan-entries');
      if (entriesRaw) {
        const entries = JSON.parse(entriesRaw) as PlanEntry[];
        const migrated = entries.map((entry) => ({
          ...entry,
          plan: migrateLocalStoragePlanWeeks(entry.plan),
        }));
        localStorage.setItem('training-plan-entries', JSON.stringify(migrated));
      }

      const planRaw = localStorage.getItem(STORAGE_KEY);
      if (planRaw) {
        const plan = JSON.parse(planRaw) as TrainingPlan;
        const migrated = migrateLocalStoragePlanWeeks(plan);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      }
    } catch (err) {
      // If migration fails, leave data untouched — better stale than lost
      console.error('[LocalStorage] Migration failed (data preserved):', err);
    }
    localStorage.setItem(SCHEMA_VERSION_KEY, CURRENT_SCHEMA_VERSION);
  }

  function getPlanData(): TrainingPlan | null {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as TrainingPlan;
  }

  function setPlanData(plan: TrainingPlan): void {
    const serialized = JSON.stringify(plan);
    if (serialized.length > MAX_SIZE_BYTES) {
      throw new Error(
        'Storage capacity reached. Data exceeds 4MB localStorage limit. Please clear browser data.'
      );
    }
    localStorage.setItem(STORAGE_KEY, serialized);
  }

  async function getPlan(): Promise<TrainingPlan | null> {
    return getPlanData();
  }

  async function savePlan(plan: TrainingPlan): Promise<void> {
    setPlanData(plan);
  }

  async function updateSession(sessionId: string, updates: Partial<Session>): Promise<void> {
    const plan = getPlanData();
    if (!plan) {
      return;
    }

    let modified = false;
    for (const week of plan.weeks) {
      for (let i = 0; i < week.sessions.length; i++) {
        if (week.sessions[i].id === sessionId) {
          week.sessions[i] = { ...week.sessions[i], ...updates };
          modified = true;
          break;
        }
      }
      if (modified) break;
    }

    if (modified) {
      plan.lastModifiedAt = new Date().toISOString();
      setPlanData(plan);
    }
  }

  async function moveSession(sessionId: string, newDate: string): Promise<void> {
    const plan = getPlanData();
    if (!plan) {
      return;
    }

    let modified = false;
    for (const week of plan.weeks) {
      for (let i = 0; i < week.sessions.length; i++) {
        if (week.sessions[i].id === sessionId) {
          week.sessions[i].scheduledDate = newDate;
          modified = true;
          break;
        }
      }
      if (modified) break;
    }

    if (modified) {
      plan.lastModifiedAt = new Date().toISOString();
      setPlanData(plan);
    }
  }

  function getStorageType(): 'indexeddb' | 'localstorage' {
    return 'localstorage';
  }

  async function getViewPreference(): Promise<'month' | 'week' | null> {
    try {
      const value = localStorage.getItem('training-plan-view-preference');
      if (value === 'month' || value === 'week') {
        return value;
      }
      return null;
    } catch {
      return null;
    }
  }

  async function setViewPreference(mode: 'month' | 'week'): Promise<void> {
    localStorage.setItem('training-plan-view-preference', mode);
  }

  async function isAvailable(): Promise<boolean> {
    return isLocalStorageAvailable();
  }

  const ACTIVITIES_KEY = 'training-plan-activities';
  const PLAN_ENTRIES_KEY = 'training-plan-entries';
  const SURVEYS_KEY = 'training-plan-surveys';
  const WEEKLY_NOTES_KEY = 'training-plan-weekly-notes';
  const HEALTH_ENTRIES_KEY = 'training-plan-health-entries';
  const ADJUSTMENTS_KEY = 'training-plan-adjustments';

  async function saveActivity(activity: ActivityData): Promise<void> {
    const activities = await getActivities();
    const filtered = activities.filter((a) => a.sessionId !== activity.sessionId);
    filtered.push(activity);
    localStorage.setItem(ACTIVITIES_KEY, JSON.stringify(filtered));
  }

  async function deleteActivity(activityId: string): Promise<void> {
    const activities = await getActivities();
    const filtered = activities.filter((a) => a.id !== activityId);
    localStorage.setItem(ACTIVITIES_KEY, JSON.stringify(filtered));
  }

  async function getActivities(): Promise<ActivityData[]> {
    try {
      const raw = localStorage.getItem(ACTIVITIES_KEY);
      if (!raw) return [];
      return JSON.parse(raw) as ActivityData[];
    } catch {
      return [];
    }
  }

  async function getActivityForSession(sessionId: string): Promise<ActivityData | null> {
    const activities = await getActivities();
    return activities.find((a) => a.sessionId === sessionId) || null;
  }

  async function getAllPlans(): Promise<PlanEntry[]> {
    try {
      const raw = localStorage.getItem(PLAN_ENTRIES_KEY);
      if (!raw) return [];
      return JSON.parse(raw) as PlanEntry[];
    } catch {
      return [];
    }
  }

  async function savePlanEntry(entry: PlanEntry): Promise<void> {
    const entries = await getAllPlans();
    const filtered = entries.filter((e) => e.plan.id !== entry.plan.id);
    filtered.push(entry);
    localStorage.setItem(PLAN_ENTRIES_KEY, JSON.stringify(filtered));
    // Also update legacy storage
    setPlanData(entry.plan);
  }

  async function deletePlan(planId: string): Promise<void> {
    const entries = await getAllPlans();
    const filtered = entries.filter((e) => e.plan.id !== planId);
    localStorage.setItem(PLAN_ENTRIES_KEY, JSON.stringify(filtered));
  }

  // --- Surveys ---

  async function saveSurvey(survey: SessionSurvey): Promise<void> {
    const surveys = await getSurveys();
    const filtered = surveys.filter((s) => s.id !== survey.id);
    filtered.push(survey);
    localStorage.setItem(SURVEYS_KEY, JSON.stringify(filtered));
  }

  async function getSurveys(): Promise<SessionSurvey[]> {
    try {
      const raw = localStorage.getItem(SURVEYS_KEY);
      if (!raw) return [];
      return JSON.parse(raw) as SessionSurvey[];
    } catch {
      return [];
    }
  }

  async function getSurveyForSession(sessionId: string): Promise<SessionSurvey | null> {
    const surveys = await getSurveys();
    return surveys.find((s) => s.sessionId === sessionId) || null;
  }

  // --- Weekly Notes ---

  async function saveWeeklyNote(note: WeeklyNote): Promise<void> {
    const allNotes = await getAllWeeklyNotes();
    const filtered = allNotes.filter((n) => n.id !== note.id);
    filtered.push(note);
    localStorage.setItem(WEEKLY_NOTES_KEY, JSON.stringify(filtered));
  }

  async function getAllWeeklyNotes(): Promise<WeeklyNote[]> {
    try {
      const raw = localStorage.getItem(WEEKLY_NOTES_KEY);
      if (!raw) return [];
      return JSON.parse(raw) as WeeklyNote[];
    } catch {
      return [];
    }
  }

  async function getWeeklyNotes(planId: string): Promise<WeeklyNote[]> {
    const all = await getAllWeeklyNotes();
    return all.filter((n) => n.planId === planId);
  }

  // --- Health Entries ---

  async function saveHealthEntry(entry: HealthEntry): Promise<void> {
    const entries = await getHealthEntries();
    const filtered = entries.filter((e) => e.id !== entry.id);
    filtered.push(entry);
    localStorage.setItem(HEALTH_ENTRIES_KEY, JSON.stringify(filtered));
  }

  async function getHealthEntries(): Promise<HealthEntry[]> {
    try {
      const raw = localStorage.getItem(HEALTH_ENTRIES_KEY);
      if (!raw) return [];
      return JSON.parse(raw) as HealthEntry[];
    } catch {
      return [];
    }
  }

  // --- Adjustments ---

  async function saveAdjustment(adjustment: PlanAdjustment): Promise<void> {
    const all = await getAllAdjustments();
    const filtered = all.filter((a) => a.id !== adjustment.id);
    filtered.push(adjustment);
    localStorage.setItem(ADJUSTMENTS_KEY, JSON.stringify(filtered));
  }

  async function getAllAdjustments(): Promise<PlanAdjustment[]> {
    try {
      const raw = localStorage.getItem(ADJUSTMENTS_KEY);
      if (!raw) return [];
      return JSON.parse(raw) as PlanAdjustment[];
    } catch {
      return [];
    }
  }

  async function getAdjustments(planId: string): Promise<PlanAdjustment[]> {
    const all = await getAllAdjustments();
    return all.filter((a) => a.planId === planId);
  }

  async function exportAllData(): Promise<string> {
    const backup = {
      exportedAt: new Date().toISOString(),
      version: 5,
      data: {
        planEntries: await getAllPlans(),
        plans: getPlanData() ? [getPlanData()] : [],
        activities: await getActivities(),
        surveys: await getSurveys(),
        weeklyNotes: await getAllWeeklyNotes(),
        healthEntries: await getHealthEntries(),
        adjustments: await getAllAdjustments(),
      },
    };
    return JSON.stringify(backup, null, 2);
  }

  return {
    getPlan,
    getAllPlans,
    savePlan,
    savePlanEntry,
    deletePlan,
    updateSession,
    moveSession,
    getViewPreference,
    setViewPreference,
    getStorageType,
    isAvailable,
    saveActivity,
    deleteActivity,
    getActivities,
    getActivityForSession,
    saveSurvey,
    getSurveys,
    getSurveyForSession,
    saveWeeklyNote,
    getWeeklyNotes,
    saveHealthEntry,
    getHealthEntries,
    saveAdjustment,
    getAdjustments,
    exportAllData,
  };
}

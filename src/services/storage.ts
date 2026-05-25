import { openDB, type IDBPDatabase } from 'idb';
import type { StorageService, TrainingPlan, Session, ActivityData, PlanEntry, SessionSurvey, WeeklyNote, HealthEntry, PlanAdjustment } from '../types/index';

const DB_NAME = 'training-planner-db';
const DB_VERSION = 5;

/**
 * Key used in the metadata store to track which migrations have been applied.
 * Migrations are run post-upgrade (after the DB schema is ready) to transform
 * data non-destructively.
 */
const MIGRATION_VERSION_KEY = 'data-migration-version';

interface TrainingPlannerDB {
  plans: {
    key: string;
    value: TrainingPlan;
  };
  planEntries: {
    key: string;
    value: PlanEntry & { id: string };
  };
  sessions: {
    key: string;
    value: Session;
    indexes: {
      scheduledDate: string;
      weekNumber: number;
      type: string;
    };
  };
  metadata: {
    key: string;
    value: { key: string; [prop: string]: unknown };
  };
  activities: {
    key: string;
    value: ActivityData;
    indexes: {
      sessionId: string;
      recordedDate: string;
    };
  };
  surveys: {
    key: string;
    value: SessionSurvey;
    indexes: {
      sessionId: string;
      recordedDate: string;
    };
  };
  weeklyNotes: {
    key: string;
    value: WeeklyNote;
    indexes: {
      weekNumber: number;
      planId: string;
    };
  };
  healthEntries: {
    key: string;
    value: HealthEntry;
    indexes: {
      date: string;
    };
  };
  adjustments: {
    key: string;
    value: PlanAdjustment;
    indexes: {
      planId: string;
      date: string;
    };
  };
}

async function initDB(): Promise<IDBPDatabase<TrainingPlannerDB>> {
  return openDB<TrainingPlannerDB>(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion) {
      if (!db.objectStoreNames.contains('plans')) {
        db.createObjectStore('plans', { keyPath: 'id' });
      }

      if (!db.objectStoreNames.contains('planEntries')) {
        db.createObjectStore('planEntries', { keyPath: 'id' });
      }

      if (!db.objectStoreNames.contains('sessions')) {
        const sessionStore = db.createObjectStore('sessions', { keyPath: 'id' });
        sessionStore.createIndex('scheduledDate', 'scheduledDate');
        sessionStore.createIndex('weekNumber', 'weekNumber');
        sessionStore.createIndex('type', 'type');
      }

      if (!db.objectStoreNames.contains('metadata')) {
        db.createObjectStore('metadata', { keyPath: 'key' });
      }

      if (!db.objectStoreNames.contains('activities')) {
        const activityStore = db.createObjectStore('activities', { keyPath: 'id' });
        activityStore.createIndex('sessionId', 'sessionId');
        activityStore.createIndex('recordedDate', 'recordedDate');
      }

      // v4 stores
      if (!db.objectStoreNames.contains('surveys')) {
        const surveyStore = db.createObjectStore('surveys', { keyPath: 'id' });
        surveyStore.createIndex('sessionId', 'sessionId');
        surveyStore.createIndex('recordedDate', 'recordedDate');
      }

      if (!db.objectStoreNames.contains('weeklyNotes')) {
        const weeklyNotesStore = db.createObjectStore('weeklyNotes', { keyPath: 'id' });
        weeklyNotesStore.createIndex('weekNumber', 'weekNumber');
        weeklyNotesStore.createIndex('planId', 'planId');
      }

      if (!db.objectStoreNames.contains('healthEntries')) {
        const healthStore = db.createObjectStore('healthEntries', { keyPath: 'id' });
        healthStore.createIndex('date', 'date');
      }

      if (!db.objectStoreNames.contains('adjustments')) {
        const adjustmentStore = db.createObjectStore('adjustments', { keyPath: 'id' });
        adjustmentStore.createIndex('planId', 'planId');
        adjustmentStore.createIndex('date', 'date');
      }

      // v5: Schema-only upgrade. Data migration (week start day shift) is handled
      // post-upgrade in runDataMigrations() to avoid data loss.
    },
  });
}

/**
 * Shifts a date string to the Sunday of its week.
 * Used by the week-start migration.
 */
function shiftToSunday(dateStr: string): string {
  const date = new Date(dateStr + 'T00:00:00');
  const day = date.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  date.setDate(date.getDate() - day);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Shifts a date string to the Saturday of its week.
 */
function shiftToSaturday(dateStr: string): string {
  const date = new Date(dateStr + 'T00:00:00');
  const day = date.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  date.setDate(date.getDate() + (6 - day));
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Migrates a TrainingPlan's week boundaries from Monday-start to Sunday-start.
 * Also fixes any timezone-related boundary errors.
 * Sessions and their scheduledDates are NOT modified — only the week containers change.
 * This preserves all user data (custom sessions, completion state, etc.).
 */
function migrateWeekBoundaries(plan: TrainingPlan): TrainingPlan {
  const migratedWeeks = plan.weeks.map((week) => {
    // Check if this week already starts on Sunday
    const startDay = new Date(week.startDate + 'T00:00:00').getDay();
    const endDay = new Date(week.endDate + 'T00:00:00').getDay();

    if (startDay === 0 && endDay === 6) {
      // Already correct: Sunday-start, Saturday-end
      return week;
    }

    // Shift startDate to the Sunday of that week, endDate to Saturday
    const newStart = shiftToSunday(week.startDate);
    const newEnd = shiftToSaturday(week.startDate);

    return {
      ...week,
      startDate: newStart,
      endDate: newEnd,
    };
  });

  return {
    ...plan,
    weeks: migratedWeeks,
    lastModifiedAt: new Date().toISOString(),
  };
}

/**
 * Runs non-destructive data migrations after the DB schema is ready.
 * Each migration is idempotent and only runs once (tracked by version in metadata).
 *
 * SAFETY RULES for migrations:
 * 1. NEVER delete user data (plans, sessions, activities, notes, etc.)
 * 2. Always transform data in place — preserve IDs, completion state, custom fields
 * 3. Migrations must be idempotent (safe to run multiple times)
 * 4. Back up data to a metadata key before transforming (for potential rollback)
 * 5. If migration fails, catch the error and leave data untouched
 */
async function runDataMigrations(db: IDBPDatabase<TrainingPlannerDB>): Promise<void> {
  // Check current migration version
  const metaTx = db.transaction('metadata', 'readonly');
  const metaStore = metaTx.objectStore('metadata');
  const versionRecord = await metaStore.get(MIGRATION_VERSION_KEY);
  await metaTx.done;

  const currentVersion = (versionRecord?.value as number) ?? 0;

  // Migration 1: Shift week boundaries from Monday-start to Sunday-start
  // Migration 2: Re-run boundary fix for plans generated with timezone-unsafe addDays
  if (currentVersion < 2) {
    const tx = db.transaction(['planEntries', 'plans', 'metadata'], 'readwrite');
    const entryStore = tx.objectStore('planEntries');
    const planStore = tx.objectStore('plans');
    const metaStoreRW = tx.objectStore('metadata');

    // Back up plan entries before migration (stored as JSON in metadata for rollback)
    const allEntries = await entryStore.getAll();
    const allPlans = await planStore.getAll();
    if (allEntries.length > 0 || allPlans.length > 0) {
      await metaStoreRW.put({
        key: 'backup-pre-migration-2',
        value: JSON.stringify({ planEntries: allEntries, plans: allPlans }),
        timestamp: new Date().toISOString(),
      });
    }

    // Migrate planEntries
    for (const entry of allEntries) {
      const migratedPlan = migrateWeekBoundaries(entry.plan);
      await entryStore.put({ ...entry, plan: migratedPlan });
    }

    // Migrate legacy plans store
    for (const plan of allPlans) {
      const migratedPlan = migrateWeekBoundaries(plan);
      await planStore.put(migratedPlan);
    }

    // Mark migration as complete
    await metaStoreRW.put({ key: MIGRATION_VERSION_KEY, value: 2 });
    await tx.done;
  }
}

async function withRetry<T>(operation: () => Promise<T>, maxRetries = 3): Promise<T> {
  const delays = [100, 200, 400];
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
      }
    }
  }

  throw lastError;
}

export function createIndexedDBStorageService(): StorageService {
  let dbPromise: Promise<IDBPDatabase<TrainingPlannerDB>> | null = null;
  let migrationsRun = false;

  function getDB(): Promise<IDBPDatabase<TrainingPlannerDB>> {
    if (!dbPromise) {
      dbPromise = initDB().then(async (db) => {
        // Run data migrations once after DB is ready
        if (!migrationsRun) {
          migrationsRun = true;
          try {
            await runDataMigrations(db);
          } catch (err) {
            console.error('[Storage] Data migration failed (data preserved):', err);
          }
        }
        return db;
      });
    }
    return dbPromise;
  }

  async function getPlan(): Promise<TrainingPlan | null> {
    const db = await getDB();
    const tx = db.transaction('plans', 'readonly');
    const store = tx.objectStore('plans');
    const allPlans = await store.getAll();
    await tx.done;

    if (allPlans.length === 0) {
      return null;
    }

    return allPlans[0];
  }

  async function savePlan(plan: TrainingPlan): Promise<void> {
    await withRetry(async () => {
      const db = await getDB();
      const tx = db.transaction(['plans', 'sessions'], 'readwrite');
      const planStore = tx.objectStore('plans');
      const sessionStore = tx.objectStore('sessions');

      await planStore.put(plan);

      for (const week of plan.weeks) {
        for (const session of week.sessions) {
          await sessionStore.put(session);
        }
      }

      await tx.done;
    });
  }

  async function updateSession(sessionId: string, updates: Partial<Session>): Promise<void> {
    await withRetry(async () => {
      const db = await getDB();
      const tx = db.transaction(['plans', 'sessions'], 'readwrite');
      const planStore = tx.objectStore('plans');
      const sessionStore = tx.objectStore('sessions');

      // Update in sessions store
      const existingSession = await sessionStore.get(sessionId);
      if (existingSession) {
        const updatedSession = { ...existingSession, ...updates };
        await sessionStore.put(updatedSession);
      }

      // Update within the plan's weeks[].sessions[]
      const allPlans = await planStore.getAll();
      if (allPlans.length > 0) {
        const plan = allPlans[0];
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
          await planStore.put(plan);
        }
      }

      await tx.done;
    });
  }

  async function moveSession(sessionId: string, newDate: string): Promise<void> {
    await withRetry(async () => {
      const db = await getDB();
      const tx = db.transaction(['plans', 'sessions'], 'readwrite');
      const planStore = tx.objectStore('plans');
      const sessionStore = tx.objectStore('sessions');

      // Update scheduledDate in sessions store
      const existingSession = await sessionStore.get(sessionId);
      if (existingSession) {
        existingSession.scheduledDate = newDate;
        await sessionStore.put(existingSession);
      }

      // Update within the plan's weeks[].sessions[]
      const allPlans = await planStore.getAll();
      if (allPlans.length > 0) {
        const plan = allPlans[0];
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
          await planStore.put(plan);
        }
      }

      await tx.done;
    });
  }

  async function getViewPreference(): Promise<'month' | 'week' | null> {
    try {
      const db = await getDB();
      const tx = db.transaction('metadata', 'readonly');
      const store = tx.objectStore('metadata');
      const record = await store.get('viewPreference');
      await tx.done;

      if (record && (record.value === 'month' || record.value === 'week')) {
        return record.value as 'month' | 'week';
      }
      return null;
    } catch {
      return null;
    }
  }

  async function setViewPreference(mode: 'month' | 'week'): Promise<void> {
    const db = await getDB();
    const tx = db.transaction('metadata', 'readwrite');
    const store = tx.objectStore('metadata');
    await store.put({ key: 'viewPreference', value: mode });
    await tx.done;
  }

  function getStorageType(): 'indexeddb' | 'localstorage' {
    return 'indexeddb';
  }

  async function isAvailable(): Promise<boolean> {
    try {
      const db = await getDB();
      // Verify we can actually perform a transaction
      const tx = db.transaction('metadata', 'readonly');
      await tx.done;
      return true;
    } catch {
      return false;
    }
  }

  async function saveActivity(activity: ActivityData): Promise<void> {
    await withRetry(async () => {
      const db = await getDB();
      const tx = db.transaction('activities', 'readwrite');
      const store = tx.objectStore('activities');
      await store.put(activity);
      await tx.done;
    });
  }

  async function deleteActivity(activityId: string): Promise<void> {
    await withRetry(async () => {
      const db = await getDB();
      const tx = db.transaction('activities', 'readwrite');
      const store = tx.objectStore('activities');
      await store.delete(activityId);
      await tx.done;
    });
  }

  async function getActivities(): Promise<ActivityData[]> {
    const db = await getDB();
    const tx = db.transaction('activities', 'readonly');
    const store = tx.objectStore('activities');
    const all = await store.getAll();
    await tx.done;
    return all;
  }

  async function getActivityForSession(sessionId: string): Promise<ActivityData | null> {
    const db = await getDB();
    const tx = db.transaction('activities', 'readonly');
    const store = tx.objectStore('activities');
    const index = store.index('sessionId');
    const result = await index.get(sessionId);
    await tx.done;
    return result || null;
  }

  // --- Surveys ---

  async function saveSurvey(survey: SessionSurvey): Promise<void> {
    await withRetry(async () => {
      const db = await getDB();
      const tx = db.transaction('surveys', 'readwrite');
      const store = tx.objectStore('surveys');
      await store.put(survey);
      await tx.done;
    });
  }

  async function getSurveys(): Promise<SessionSurvey[]> {
    const db = await getDB();
    const tx = db.transaction('surveys', 'readonly');
    const store = tx.objectStore('surveys');
    const all = await store.getAll();
    await tx.done;
    return all;
  }

  async function getSurveyForSession(sessionId: string): Promise<SessionSurvey | null> {
    const db = await getDB();
    const tx = db.transaction('surveys', 'readonly');
    const store = tx.objectStore('surveys');
    const index = store.index('sessionId');
    const result = await index.get(sessionId);
    await tx.done;
    return result || null;
  }

  // --- Weekly Notes ---

  async function saveWeeklyNote(note: WeeklyNote): Promise<void> {
    await withRetry(async () => {
      const db = await getDB();
      const tx = db.transaction('weeklyNotes', 'readwrite');
      const store = tx.objectStore('weeklyNotes');
      await store.put(note);
      await tx.done;
    });
  }

  async function getWeeklyNotes(planId: string): Promise<WeeklyNote[]> {
    const db = await getDB();
    const tx = db.transaction('weeklyNotes', 'readonly');
    const store = tx.objectStore('weeklyNotes');
    const index = store.index('planId');
    const all = await index.getAll(planId);
    await tx.done;
    return all;
  }

  // --- Health Entries ---

  async function saveHealthEntry(entry: HealthEntry): Promise<void> {
    await withRetry(async () => {
      const db = await getDB();
      const tx = db.transaction('healthEntries', 'readwrite');
      const store = tx.objectStore('healthEntries');
      await store.put(entry);
      await tx.done;
    });
  }

  async function getHealthEntries(): Promise<HealthEntry[]> {
    const db = await getDB();
    const tx = db.transaction('healthEntries', 'readonly');
    const store = tx.objectStore('healthEntries');
    const all = await store.getAll();
    await tx.done;
    return all;
  }

  // --- Adjustments ---

  async function saveAdjustment(adjustment: PlanAdjustment): Promise<void> {
    await withRetry(async () => {
      const db = await getDB();
      const tx = db.transaction('adjustments', 'readwrite');
      const store = tx.objectStore('adjustments');
      await store.put(adjustment);
      await tx.done;
    });
  }

  async function getAdjustments(planId: string): Promise<PlanAdjustment[]> {
    const db = await getDB();
    const tx = db.transaction('adjustments', 'readonly');
    const store = tx.objectStore('adjustments');
    const index = store.index('planId');
    const all = await index.getAll(planId);
    await tx.done;
    return all;
  }

  async function getAllPlans(): Promise<PlanEntry[]> {
    const db = await getDB();
    const tx = db.transaction('planEntries', 'readonly');
    const store = tx.objectStore('planEntries');
    const all = await store.getAll();
    await tx.done;
    // Strip the storage 'id' field and return as PlanEntry[]
    return all.map(({ id: _id, ...entry }) => entry as unknown as PlanEntry);
  }

  async function savePlanEntry(entry: PlanEntry): Promise<void> {
    await withRetry(async () => {
      const db = await getDB();
      const tx = db.transaction(['planEntries', 'plans', 'sessions'], 'readwrite');
      const entryStore = tx.objectStore('planEntries');
      const planStore = tx.objectStore('plans');
      const sessionStore = tx.objectStore('sessions');

      // Store the entry with plan.id as the key
      await entryStore.put({ ...entry, id: entry.plan.id });
      // Also store the plan in the legacy plans store
      await planStore.put(entry.plan);
      // Store sessions
      for (const week of entry.plan.weeks) {
        for (const session of week.sessions) {
          await sessionStore.put(session);
        }
      }

      await tx.done;
    });
  }

  async function deletePlan(planId: string): Promise<void> {
    await withRetry(async () => {
      const db = await getDB();
      const tx = db.transaction(['planEntries', 'plans'], 'readwrite');
      const entryStore = tx.objectStore('planEntries');
      const planStore = tx.objectStore('plans');

      await entryStore.delete(planId);
      await planStore.delete(planId);

      await tx.done;
    });
  }

  async function exportAllData(): Promise<string> {
    const db = await getDB();

    const [planEntries, plans, activities, surveys, weeklyNotes, healthEntries, adjustments] =
      await Promise.all([
        db.getAll('planEntries'),
        db.getAll('plans'),
        db.getAll('activities'),
        db.getAll('surveys'),
        db.getAll('weeklyNotes'),
        db.getAll('healthEntries'),
        db.getAll('adjustments'),
      ]);

    const backup = {
      exportedAt: new Date().toISOString(),
      version: DB_VERSION,
      data: {
        planEntries,
        plans,
        activities,
        surveys,
        weeklyNotes,
        healthEntries,
        adjustments,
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

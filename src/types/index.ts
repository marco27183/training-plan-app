// === Domain Types ===

export type SessionType =
  | 'easy_run'
  | 'long_run'
  | 'interval'
  | 'tempo'
  | 'threshold'
  | 'recovery_run'
  | 'swim'
  | 'strength'
  | 'race'
  | 'rest';

export type TrainingBlock = 'base' | 'build' | 'peak' | 'taper';

// === Training Phases (from CSV import) ===

export interface TrainingPhase {
  id: string;
  name: string; // e.g., "Phase 1 – Aerobic Base Rebuild"
  shortName: string; // e.g., "Aerobic Base"
  startDate: string;
  endDate: string;
  weekNumbers: number[];
  color: string; // CSS color for visual representation
}

// === Activity Tracking ===

export interface ActivityData {
  id: string;
  sessionId: string; // links to the planned session
  planId?: string; // links to the plan this activity belongs to
  recordedDate: string; // ISO date
  actualDistanceKm: number;
  actualDurationMinutes: number;
  averagePaceSecondsPerKm: number;
  averageHeartRate?: number;
  maxHeartRate?: number;
  cadence?: number;
  elevationGainMeters?: number;
  perceivedEffort?: number; // 1-10 RPE scale
  notes?: string;
  source: 'manual' | 'garmin_csv';
  // Interval-specific data
  splits?: SplitData[];
  repData?: RepData[]; // Per-rep pace and heart rate
  recoveryType?: 'standing' | 'walking' | 'running';
  recoveryDurationSeconds?: number;
  // Manual activity entry fields
  manualOnly?: boolean; // Protects from Garmin CSV overwrite
  temperature?: number; // Degrees Celsius
  workPaceSecondsPerKm?: number; // Interval work pace (legacy/average)
  restPaceSecondsPerKm?: number; // Interval rest pace (legacy/average)
  repetitions?: number; // Interval rep count
  // Image attachment
  imageDataUrl?: string; // Base64 data URL of the run photo (resized)
}

export interface RepData {
  repNumber: number;
  paceSecondsPerKm: number;
  heartRate?: number;
  distanceMeters?: number;
}

export interface SplitData {
  distanceKm: number;
  paceSecondsPerKm: number;
  heartRate?: number;
}

// === Goal Likelihood ===

export interface GoalLikelihood {
  percentage: number; // 0-100
  confidence: 'low' | 'medium' | 'high';
  factors: LikelihoodFactor[];
  lastUpdated: string;
}

export interface LikelihoodFactor {
  name: string;
  score: number; // 0-1
  weight: number;
  description: string;
}

// === Post-Session Survey ===

export interface SessionSurvey {
  id: string;
  sessionId: string;
  recordedDate: string;
  feeling: number; // 1-5 (1=terrible, 5=great)
  painLevel: number; // 0-5 (0=none, 5=severe)
  perceivedIntensity: number; // 1-5 (1=very easy, 5=maximal)
  painLocation?: string; // e.g., "left knee", "right calf"
  notes?: string;
}

// === Weekly Journal ===

export interface WeeklyNote {
  id: string;
  weekNumber: number;
  planId: string;
  date: string; // ISO date when written
  overallFeeling: number; // 1-5
  sleepQuality: number; // 1-5
  stressLevel: number; // 1-5
  niggles?: string; // free text about minor issues
  notes: string; // general journal
}

// === Health Tracking ===

export interface HealthEntry {
  id: string;
  date: string; // ISO date
  restingHR?: number;
  weight?: number; // kg
  sleepHours?: number;
  notes?: string;
}

// === Plan Adjustment ===

export type AdjustmentReason = 'missed_sessions' | 'injury' | 'holiday' | 'fatigue' | 'manual';

export interface PlanAdjustment {
  id: string;
  planId: string;
  date: string;
  reason: AdjustmentReason;
  description: string;
  // What changed
  weeksShifted?: number;
  volumeReductionPercent?: number;
  skippedWeeks?: number[];
  returnDate?: string; // for injury mode
}

export interface PaceTarget {
  minPaceSecondsPerKm: number;
  maxPaceSecondsPerKm: number;
}

export interface IntervalStep {
  type: 'work' | 'rest';
  durationSeconds?: number;
  distanceMeters?: number;
  paceTarget?: PaceTarget;
  repetitions?: number;
}

export interface Session {
  id: string;
  type: SessionType;
  title: string;
  description?: string;
  durationMinutes: number;
  estimatedDistanceKm?: number;
  paceTarget?: PaceTarget;
  steps?: IntervalStep[];
  strides?: { count: number; distanceMeters: number };
  isCompleted: boolean;
  originalDate: string;
  scheduledDate: string;
  weekNumber: number;
  trainingBlock: TrainingBlock;
  /** Stores the original session type before limited period replacement, for round-trip restoration */
  originalType?: SessionType;
}

export interface WeekPlan {
  weekNumber: number;
  startDate: string;
  endDate: string;
  trainingBlock: TrainingBlock;
  isRecoveryWeek: boolean;
  isLimitedPeriod: boolean;
  targetVolumeKm: number;
  sessions: Session[];
}

export interface TrainingPlan {
  id: string;
  raceDate: string;
  startDate: string;
  weeks: WeekPlan[];
  phases?: TrainingPhase[];
  goalPace?: string; // e.g., "sub 1:20:00"
  goalPaceSecondsPerKm?: number; // target race pace in s/km
  createdAt: string;
  lastModifiedAt: string;
  version: number;
}

// === Storage Interface ===

export interface StorageService {
  getPlan(): Promise<TrainingPlan | null>;
  getAllPlans(): Promise<PlanEntry[]>;
  savePlan(plan: TrainingPlan): Promise<void>;
  savePlanEntry(entry: PlanEntry): Promise<void>;
  deletePlan(planId: string): Promise<void>;
  updateSession(sessionId: string, updates: Partial<Session>): Promise<void>;
  moveSession(sessionId: string, newDate: string): Promise<void>;
  getViewPreference(): Promise<'month' | 'week' | null>;
  setViewPreference(mode: 'month' | 'week'): Promise<void>;
  getStorageType(): 'indexeddb' | 'localstorage';
  isAvailable(): Promise<boolean>;
  // Activity tracking
  saveActivity(activity: ActivityData): Promise<void>;
  deleteActivity(activityId: string): Promise<void>;
  getActivities(): Promise<ActivityData[]>;
  getActivityForSession(sessionId: string): Promise<ActivityData | null>;
  // Surveys
  saveSurvey(survey: SessionSurvey): Promise<void>;
  getSurveys(): Promise<SessionSurvey[]>;
  getSurveyForSession(sessionId: string): Promise<SessionSurvey | null>;
  // Weekly Notes
  saveWeeklyNote(note: WeeklyNote): Promise<void>;
  getWeeklyNotes(planId: string): Promise<WeeklyNote[]>;
  // Health Entries
  saveHealthEntry(entry: HealthEntry): Promise<void>;
  getHealthEntries(): Promise<HealthEntry[]>;
  // Adjustments
  saveAdjustment(adjustment: PlanAdjustment): Promise<void>;
  getAdjustments(planId: string): Promise<PlanAdjustment[]>;
  // Data export (backup)
  exportAllData(): Promise<string>;
}

// === Plan Generation Interface ===

export interface PlanConfig {
  raceDate: string;
  startDate: string;
  racePaceSecondsPerKm: { min: number; max: number };
  runDaysPerWeek: number;
  restDay: number;
  swimSessionsPerWeek: number;
  strengthSessionsPerWeek: number;
  limitedPeriod: { start: string; end: string };
  initialWeeklyVolumeKm: number;
}

export interface PlanGenerator {
  generate(config: PlanConfig): TrainingPlan;
}

// === FIT Export Interface ===

export interface FitExportService {
  canExport(session: Session): boolean;
  exportWorkout(session: Session): Uint8Array;
  downloadWorkout(session: Session): void;
}

// === Undo Management ===

export type UndoableActionType =
  | 'DELETE_SESSION'
  | 'TOGGLE_COMPLETION'
  | 'MOVE_SESSION'
  | 'SKIP_WEEK'
  | 'DELETE_ACTIVITY';

export interface UndoEntry {
  id: string;
  actionType: UndoableActionType;
  timestamp: string;
  inverseAction: PlanAction;
  description: string;
}

export interface UndoStack {
  entries: UndoEntry[];
  maxSize: number; // 10
}

// === State Management ===

export type PlanCategory = 'running' | 'cross_training' | 'custom';

export interface PlanEntry {
  plan: TrainingPlan;
  category: PlanCategory;
  label: string; // user-facing name, e.g., "HM Sub 1:20"
  isVisible: boolean; // whether sessions show in calendar views
  isActive: boolean; // the "primary" plan for progress tracking
}

export type PlanAction =
  | { type: 'LOAD_PLAN'; plan: TrainingPlan }
  | { type: 'MOVE_SESSION'; sessionId: string; newDate: string }
  | { type: 'TOGGLE_COMPLETION'; sessionId: string }
  | { type: 'SET_CURRENT_WEEK'; weekNumber: number }
  | { type: 'SET_CURRENT_MONTH'; year: number; month: number }
  | { type: 'SET_VIEW_MODE'; mode: 'month' | 'week' }
  | { type: 'SET_SELECTED_DAY'; date: string | null }
  | { type: 'STORAGE_ERROR'; error: string }
  | { type: 'STORAGE_WARNING'; message: string }
  | { type: 'IMPORT_PLAN'; plan: TrainingPlan; category: PlanCategory; label: string }
  | { type: 'SAVE_ACTIVITY'; activity: ActivityData }
  | { type: 'LOAD_ACTIVITIES'; activities: ActivityData[] }
  | { type: 'DELETE_ACTIVITY'; activityId: string }
  | { type: 'DELETE_SESSION'; sessionId: string }
  | { type: 'TOGGLE_PLAN_VISIBILITY'; planId: string }
  | { type: 'SET_ACTIVE_PLAN'; planId: string }
  | { type: 'LOAD_ALL_PLANS'; entries: PlanEntry[] }
  | { type: 'ADD_SESSION'; session: Session; planId: string }
  | { type: 'DELETE_PLAN'; planId: string }
  | { type: 'RENAME_PLAN'; planId: string; label: string }
  | { type: 'SET_GOAL_PACE'; planId: string; goalPace: string; goalPaceSecondsPerKm: number }
  // Schedule management actions
  | { type: 'SKIP_WEEK'; weekNumber: number; reason: AdjustmentReason; shiftRemaining: boolean }
  | { type: 'ACTIVATE_INJURY_MODE'; pauseDate: string; expectedReturnDate: string }
  | { type: 'DEACTIVATE_INJURY_MODE'; actualReturnDate: string }
  | { type: 'SET_LIMITED_PERIOD'; startDate: string; endDate: string }
  | { type: 'REMOVE_LIMITED_PERIOD'; startDate: string; endDate: string }
  | { type: 'RECALCULATE_PLAN' }
  // Survey and notes actions
  | { type: 'SAVE_SURVEY'; survey: SessionSurvey }
  | { type: 'LOAD_SURVEYS'; surveys: SessionSurvey[] }
  | { type: 'SAVE_WEEKLY_NOTE'; note: WeeklyNote }
  | { type: 'LOAD_WEEKLY_NOTES'; notes: WeeklyNote[] }
  // Health tracking actions
  | { type: 'SAVE_HEALTH_ENTRY'; entry: HealthEntry }
  | { type: 'LOAD_HEALTH_ENTRIES'; entries: HealthEntry[] }
  // Adjustment actions
  | { type: 'SAVE_ADJUSTMENT'; adjustment: PlanAdjustment }
  | { type: 'LOAD_ADJUSTMENTS'; adjustments: PlanAdjustment[] }
  // Undo action
  | { type: 'UNDO' }
  // Reschedule actions
  | { type: 'ACCEPT_RESCHEDULE'; sessionId: string; newDate: string }
  | { type: 'DECLINE_RESCHEDULE'; sessionId: string }
  // Settings actions
  | { type: 'SET_WEIGHT_TRACKING_ENABLED'; enabled: boolean }
  // Stats filter persistence
  | { type: 'SET_STATS_METRIC'; metric: string }
  | { type: 'SET_STATS_RUN_TYPES'; runTypes: string[] }
  // Session type update
  | { type: 'UPDATE_SESSION_TYPE'; sessionId: string; newType: SessionType };

export interface PlanState {
  plans: PlanEntry[];
  plan: TrainingPlan | null; // derived: the active plan (for backward compat)
  currentWeekNumber: number;
  currentMonth: { year: number; month: number };
  viewMode: 'month' | 'week';
  selectedDay: string | null;
  storageType: 'indexeddb' | 'localstorage';
  storageError: string | null;
  storageWarning: string | null;
  isLoading: boolean;
  activities: ActivityData[];
  // Training lifecycle management fields
  surveys: SessionSurvey[];
  weeklyNotes: WeeklyNote[];
  healthEntries: HealthEntry[];
  adjustments: PlanAdjustment[];
  undoStack: UndoStack;
  injuryMode: {
    isActive: boolean;
    pauseDate?: string;
    expectedReturnDate?: string;
  };
  weightTrackingEnabled: boolean;
  // Stats filter persistence (survives tab switches)
  statsMetric: string;
  statsRunTypes: string[];
}

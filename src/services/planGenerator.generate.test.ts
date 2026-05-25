import { describe, it, expect } from 'vitest';
import { generatePlan, DEFAULT_CONFIG } from './planGenerator';

describe('DEFAULT_CONFIG', () => {
  it('should have the correct race date', () => {
    expect(DEFAULT_CONFIG.raceDate).toBe('2026-09-19');
  });

  it('should have the correct start date', () => {
    expect(DEFAULT_CONFIG.startDate).toBe('2026-05-18');
  });

  it('should have race pace targets of 235-240 s/km', () => {
    expect(DEFAULT_CONFIG.racePaceSecondsPerKm).toEqual({ min: 235, max: 240 });
  });

  it('should have 6 run days per week', () => {
    expect(DEFAULT_CONFIG.runDaysPerWeek).toBe(6);
  });

  it('should have rest day as Tuesday (1)', () => {
    expect(DEFAULT_CONFIG.restDay).toBe(1);
  });

  it('should have 2 swim sessions per week', () => {
    expect(DEFAULT_CONFIG.swimSessionsPerWeek).toBe(2);
  });

  it('should have 3 strength sessions per week', () => {
    expect(DEFAULT_CONFIG.strengthSessionsPerWeek).toBe(3);
  });

  it('should have limited period from July 15 to August 5, 2026', () => {
    expect(DEFAULT_CONFIG.limitedPeriod).toEqual({ start: '2026-07-15', end: '2026-08-05' });
  });

  it('should have initial weekly volume of 65 km', () => {
    expect(DEFAULT_CONFIG.initialWeeklyVolumeKm).toBe(65);
  });
});

describe('generatePlan', () => {
  const plan = generatePlan(DEFAULT_CONFIG);

  it('should return a TrainingPlan with a valid UUID id', () => {
    expect(plan.id).toBeDefined();
    expect(plan.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });

  it('should set raceDate from config', () => {
    expect(plan.raceDate).toBe('2026-09-19');
  });

  it('should set startDate from config', () => {
    expect(plan.startDate).toBe('2026-05-18');
  });

  it('should have version 1', () => {
    expect(plan.version).toBe(1);
  });

  it('should have createdAt as a valid ISO date string', () => {
    expect(new Date(plan.createdAt).toISOString()).toBe(plan.createdAt);
  });

  it('should have lastModifiedAt as a valid ISO date string', () => {
    expect(new Date(plan.lastModifiedAt).toISOString()).toBe(plan.lastModifiedAt);
  });

  it('should have createdAt equal to lastModifiedAt on generation', () => {
    expect(plan.createdAt).toBe(plan.lastModifiedAt);
  });

  it('should have exactly 18 weeks', () => {
    expect(plan.weeks).toHaveLength(18);
  });

  it('should have sessions in every week', () => {
    for (const week of plan.weeks) {
      expect(week.sessions.length).toBeGreaterThan(0);
    }
  });

  it('should have all sessions with isCompleted set to false', () => {
    for (const week of plan.weeks) {
      for (const session of week.sessions) {
        expect(session.isCompleted).toBe(false);
      }
    }
  });

  it('should have all sessions with unique UUIDs', () => {
    const allIds = new Set<string>();
    for (const week of plan.weeks) {
      for (const session of week.sessions) {
        expect(allIds.has(session.id)).toBe(false);
        allIds.add(session.id);
      }
    }
  });

  it('should have all sessions with valid UUID format', () => {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    for (const week of plan.weeks) {
      for (const session of week.sessions) {
        expect(session.id).toMatch(uuidRegex);
      }
    }
  });

  it('should have all sessions with originalDate equal to scheduledDate', () => {
    for (const week of plan.weeks) {
      for (const session of week.sessions) {
        expect(session.originalDate).toBe(session.scheduledDate);
      }
    }
  });

  it('should have all session scheduledDates within their week boundaries', () => {
    for (const week of plan.weeks) {
      const weekStart = new Date(week.startDate);
      const weekEnd = new Date(week.endDate);
      for (const session of week.sessions) {
        const sessionDate = new Date(session.scheduledDate);
        expect(sessionDate >= weekStart).toBe(true);
        expect(sessionDate <= weekEnd).toBe(true);
      }
    }
  });

  it('should include running, swim, and strength sessions', () => {
    const allSessions = plan.weeks.flatMap(w => w.sessions);
    const types = new Set(allSessions.map(s => s.type));
    expect(types.has('easy_run') || types.has('recovery_run')).toBe(true);
    expect(types.has('swim')).toBe(true);
    expect(types.has('strength')).toBe(true);
  });

  it('should have running sessions on non-Tuesday days', () => {
    const runningTypes = ['easy_run', 'long_run', 'interval', 'tempo', 'threshold', 'recovery_run'];
    for (const week of plan.weeks) {
      for (const session of week.sessions) {
        if (runningTypes.includes(session.type)) {
          const dayOfWeek = new Date(session.scheduledDate).getDay();
          expect(dayOfWeek).not.toBe(2); // Not Tuesday
        }
      }
    }
  });

  it('should generate a unique plan id each time', () => {
    const plan2 = generatePlan(DEFAULT_CONFIG);
    expect(plan.id).not.toBe(plan2.id);
  });

  it('should use default config when called without arguments', () => {
    const defaultPlan = generatePlan();
    expect(defaultPlan.raceDate).toBe('2026-09-19');
    expect(defaultPlan.startDate).toBe('2026-05-18');
    expect(defaultPlan.weeks).toHaveLength(18);
  });
});

import { describe, it, expect } from 'vitest';
import { computeWeeklyVolume, computeVolumeHistory } from './volumeTracker';
import type { WeekPlan, TrainingPlan, ActivityData } from '../types/index';

function makeWeek(overrides: Partial<WeekPlan> = {}): WeekPlan {
  return {
    weekNumber: 1,
    startDate: '2026-01-05',
    endDate: '2026-01-11',
    trainingBlock: 'base',
    isRecoveryWeek: false,
    isLimitedPeriod: false,
    targetVolumeKm: 40,
    sessions: [],
    ...overrides,
  };
}

function makeActivity(overrides: Partial<ActivityData> = {}): ActivityData {
  return {
    id: 'act-1',
    sessionId: 'sess-1',
    recordedDate: '2026-01-06',
    actualDistanceKm: 10,
    actualDurationMinutes: 50,
    averagePaceSecondsPerKm: 300,
    source: 'manual',
    ...overrides,
  };
}

describe('computeWeeklyVolume', () => {
  it('sums actualDistanceKm from activities within the week date range', () => {
    const week = makeWeek({ targetVolumeKm: 40 });
    const activities: ActivityData[] = [
      makeActivity({ id: 'a1', recordedDate: '2026-01-05', actualDistanceKm: 10 }),
      makeActivity({ id: 'a2', recordedDate: '2026-01-07', actualDistanceKm: 12 }),
      makeActivity({ id: 'a3', recordedDate: '2026-01-11', actualDistanceKm: 8 }),
    ];

    const result = computeWeeklyVolume(week, activities);
    expect(result.actualKm).toBe(30);
    expect(result.plannedKm).toBe(40);
    expect(result.percentOfPlanned).toBe(75);
  });

  it('excludes activities outside the week date range', () => {
    const week = makeWeek({ startDate: '2026-01-05', endDate: '2026-01-11' });
    const activities: ActivityData[] = [
      makeActivity({ id: 'a1', recordedDate: '2026-01-04', actualDistanceKm: 5 }),
      makeActivity({ id: 'a2', recordedDate: '2026-01-06', actualDistanceKm: 10 }),
      makeActivity({ id: 'a3', recordedDate: '2026-01-12', actualDistanceKm: 7 }),
    ];

    const result = computeWeeklyVolume(week, activities);
    expect(result.actualKm).toBe(10);
  });

  it('returns over_training warning when actual > planned × 1.2', () => {
    const week = makeWeek({ targetVolumeKm: 40 });
    const activities: ActivityData[] = [
      makeActivity({ id: 'a1', recordedDate: '2026-01-06', actualDistanceKm: 49 }),
    ];

    const result = computeWeeklyVolume(week, activities);
    expect(result.warning).toBe('over_training');
  });

  it('returns under_training warning when actual < planned × 0.7', () => {
    const week = makeWeek({ targetVolumeKm: 40 });
    const activities: ActivityData[] = [
      makeActivity({ id: 'a1', recordedDate: '2026-01-06', actualDistanceKm: 10 }),
    ];

    const result = computeWeeklyVolume(week, activities);
    expect(result.warning).toBe('under_training');
  });

  it('returns no warning when actual is within normal range', () => {
    const week = makeWeek({ targetVolumeKm: 40 });
    const activities: ActivityData[] = [
      makeActivity({ id: 'a1', recordedDate: '2026-01-06', actualDistanceKm: 35 }),
    ];

    const result = computeWeeklyVolume(week, activities);
    expect(result.warning).toBeUndefined();
  });

  it('returns no warning when planned is 0', () => {
    const week = makeWeek({ targetVolumeKm: 0 });
    const activities: ActivityData[] = [
      makeActivity({ id: 'a1', recordedDate: '2026-01-06', actualDistanceKm: 10 }),
    ];

    const result = computeWeeklyVolume(week, activities);
    expect(result.warning).toBeUndefined();
  });

  it('returns 0 actual when no activities in range', () => {
    const week = makeWeek({ targetVolumeKm: 40 });
    const result = computeWeeklyVolume(week, []);
    expect(result.actualKm).toBe(0);
    expect(result.percentOfPlanned).toBe(0);
  });
});

describe('computeVolumeHistory', () => {
  const makePlan = (weeks: WeekPlan[]): TrainingPlan => ({
    id: 'plan-1',
    raceDate: '2026-03-15',
    startDate: '2026-01-05',
    weeks,
    createdAt: '2026-01-01T00:00:00Z',
    lastModifiedAt: '2026-01-01T00:00:00Z',
    version: 1,
  });

  it('returns volume data for the past N weeks', () => {
    const weeks: WeekPlan[] = [
      makeWeek({ weekNumber: 1, startDate: '2026-01-05', endDate: '2026-01-11', targetVolumeKm: 30 }),
      makeWeek({ weekNumber: 2, startDate: '2026-01-12', endDate: '2026-01-18', targetVolumeKm: 35 }),
      makeWeek({ weekNumber: 3, startDate: '2026-01-19', endDate: '2026-01-25', targetVolumeKm: 40 }),
      makeWeek({ weekNumber: 4, startDate: '2026-01-26', endDate: '2026-02-01', targetVolumeKm: 45 }),
    ];
    const plan = makePlan(weeks);
    const activities: ActivityData[] = [
      makeActivity({ id: 'a1', recordedDate: '2026-01-06', actualDistanceKm: 10 }),
      makeActivity({ id: 'a2', recordedDate: '2026-01-13', actualDistanceKm: 15 }),
      makeActivity({ id: 'a3', recordedDate: '2026-01-20', actualDistanceKm: 20 }),
      makeActivity({ id: 'a4', recordedDate: '2026-01-27', actualDistanceKm: 25 }),
    ];

    const result = computeVolumeHistory(plan, activities, '2026-02-01', 4);
    expect(result).toHaveLength(4);
    expect(result[0].weekNumber).toBe(1);
    expect(result[0].actualKm).toBe(10);
    expect(result[3].weekNumber).toBe(4);
    expect(result[3].actualKm).toBe(25);
  });

  it('only includes weeks that have started on or before today', () => {
    const weeks: WeekPlan[] = [
      makeWeek({ weekNumber: 1, startDate: '2026-01-05', endDate: '2026-01-11', targetVolumeKm: 30 }),
      makeWeek({ weekNumber: 2, startDate: '2026-01-12', endDate: '2026-01-18', targetVolumeKm: 35 }),
      makeWeek({ weekNumber: 3, startDate: '2026-01-19', endDate: '2026-01-25', targetVolumeKm: 40 }),
    ];
    const plan = makePlan(weeks);

    const result = computeVolumeHistory(plan, [], '2026-01-15', 4);
    expect(result).toHaveLength(2);
    expect(result[0].weekNumber).toBe(1);
    expect(result[1].weekNumber).toBe(2);
  });

  it('limits results to weeksBack parameter', () => {
    const weeks: WeekPlan[] = [
      makeWeek({ weekNumber: 1, startDate: '2026-01-05', endDate: '2026-01-11' }),
      makeWeek({ weekNumber: 2, startDate: '2026-01-12', endDate: '2026-01-18' }),
      makeWeek({ weekNumber: 3, startDate: '2026-01-19', endDate: '2026-01-25' }),
      makeWeek({ weekNumber: 4, startDate: '2026-01-26', endDate: '2026-02-01' }),
    ];
    const plan = makePlan(weeks);

    const result = computeVolumeHistory(plan, [], '2026-02-01', 2);
    expect(result).toHaveLength(2);
    expect(result[0].weekNumber).toBe(3);
    expect(result[1].weekNumber).toBe(4);
  });

  it('returns empty array when no weeks have started', () => {
    const weeks: WeekPlan[] = [
      makeWeek({ weekNumber: 1, startDate: '2026-02-01', endDate: '2026-02-07' }),
    ];
    const plan = makePlan(weeks);

    const result = computeVolumeHistory(plan, [], '2026-01-15', 4);
    expect(result).toHaveLength(0);
  });
});

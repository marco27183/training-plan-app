import { describe, it, expect } from 'vitest';
import {
  allocateBlocks,
  getRecoveryWeeks,
  isWeekInLimitedPeriod,
  createWeekPlans,
  calculateVolume,
} from './planGenerator';
import { PlanConfig, WeekPlan } from '../types/index';

const defaultConfig: PlanConfig = {
  raceDate: '2026-09-19',
  startDate: '2026-05-18',
  racePaceSecondsPerKm: { min: 235, max: 240 },
  runDaysPerWeek: 6,
  restDay: 1, // Tuesday
  swimSessionsPerWeek: 2,
  strengthSessionsPerWeek: 3,
  limitedPeriod: { start: '2026-07-15', end: '2026-08-05' },
  initialWeeklyVolumeKm: 60,
};

describe('allocateBlocks', () => {
  it('should return 4 blocks totaling 18 weeks', () => {
    const blocks = allocateBlocks();
    expect(blocks).toHaveLength(4);
    const totalWeeks = blocks.reduce((sum, b) => sum + b.weeks, 0);
    expect(totalWeeks).toBe(18);
  });

  it('should have blocks in correct order: base, build, peak, taper', () => {
    const blocks = allocateBlocks();
    expect(blocks[0].block).toBe('base');
    expect(blocks[1].block).toBe('build');
    expect(blocks[2].block).toBe('peak');
    expect(blocks[3].block).toBe('taper');
  });

  it('should allocate base=4, build=6, peak=5, taper=3', () => {
    const blocks = allocateBlocks();
    expect(blocks[0].weeks).toBe(4);
    expect(blocks[1].weeks).toBe(6);
    expect(blocks[2].weeks).toBe(5);
    expect(blocks[3].weeks).toBe(3);
  });

  it('should meet minimum block requirements from spec', () => {
    const blocks = allocateBlocks();
    // base >= 4, build >= 4, peak >= 2, taper 2-3
    expect(blocks[0].weeks).toBeGreaterThanOrEqual(4);
    expect(blocks[1].weeks).toBeGreaterThanOrEqual(4);
    expect(blocks[2].weeks).toBeGreaterThanOrEqual(2);
    expect(blocks[3].weeks).toBeGreaterThanOrEqual(2);
    expect(blocks[3].weeks).toBeLessThanOrEqual(3);
  });
});

describe('getRecoveryWeeks', () => {
  it('should not include any taper weeks (16-18)', () => {
    const recovery = getRecoveryWeeks(18);
    expect(recovery.has(16)).toBe(false);
    expect(recovery.has(17)).toBe(false);
    expect(recovery.has(18)).toBe(false);
  });

  it('should place recovery weeks every 3rd or 4th week', () => {
    const recovery = getRecoveryWeeks(18);
    // Check that no two recovery weeks are less than 3 apart
    const sorted = Array.from(recovery).sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) {
      const gap = sorted[i] - sorted[i - 1];
      expect(gap).toBeGreaterThanOrEqual(3);
    }
  });

  it('should have recovery weeks within the first 15 weeks', () => {
    const recovery = getRecoveryWeeks(18);
    expect(recovery.size).toBeGreaterThan(0);
    for (const week of recovery) {
      expect(week).toBeLessThanOrEqual(15);
    }
  });
});

describe('isWeekInLimitedPeriod', () => {
  const limitedPeriod = { start: '2026-07-15', end: '2026-08-05' };

  it('should return true for a week fully within the limited period', () => {
    expect(isWeekInLimitedPeriod('2026-07-20', '2026-07-26', limitedPeriod)).toBe(true);
  });

  it('should return true for a week partially overlapping the start', () => {
    expect(isWeekInLimitedPeriod('2026-07-13', '2026-07-19', limitedPeriod)).toBe(true);
  });

  it('should return true for a week partially overlapping the end', () => {
    expect(isWeekInLimitedPeriod('2026-08-03', '2026-08-09', limitedPeriod)).toBe(true);
  });

  it('should return false for a week entirely before the limited period', () => {
    expect(isWeekInLimitedPeriod('2026-07-06', '2026-07-12', limitedPeriod)).toBe(false);
  });

  it('should return false for a week entirely after the limited period', () => {
    expect(isWeekInLimitedPeriod('2026-08-10', '2026-08-16', limitedPeriod)).toBe(false);
  });
});

describe('createWeekPlans', () => {
  it('should create exactly 18 week plans', () => {
    const weeks = createWeekPlans(defaultConfig);
    expect(weeks).toHaveLength(18);
  });

  it('should assign week numbers 1 through 18', () => {
    const weeks = createWeekPlans(defaultConfig);
    for (let i = 0; i < 18; i++) {
      expect(weeks[i].weekNumber).toBe(i + 1);
    }
  });

  it('should start each week on a Monday', () => {
    const weeks = createWeekPlans(defaultConfig);
    for (const week of weeks) {
      const day = new Date(week.startDate).getDay();
      expect(day).toBe(1); // Monday
    }
  });

  it('should end each week on a Sunday', () => {
    const weeks = createWeekPlans(defaultConfig);
    for (const week of weeks) {
      const day = new Date(week.endDate).getDay();
      expect(day).toBe(0); // Sunday
    }
  });

  it('should assign training blocks in correct order', () => {
    const weeks = createWeekPlans(defaultConfig);
    const blockOrder: string[] = [];
    let lastBlock = '';
    for (const week of weeks) {
      if (week.trainingBlock !== lastBlock) {
        blockOrder.push(week.trainingBlock);
        lastBlock = week.trainingBlock;
      }
    }
    expect(blockOrder).toEqual(['base', 'build', 'peak', 'taper']);
  });

  it('should assign base block to weeks 1-4', () => {
    const weeks = createWeekPlans(defaultConfig);
    for (let i = 0; i < 4; i++) {
      expect(weeks[i].trainingBlock).toBe('base');
    }
  });

  it('should assign build block to weeks 5-10', () => {
    const weeks = createWeekPlans(defaultConfig);
    for (let i = 4; i < 10; i++) {
      expect(weeks[i].trainingBlock).toBe('build');
    }
  });

  it('should assign peak block to weeks 11-15', () => {
    const weeks = createWeekPlans(defaultConfig);
    for (let i = 10; i < 15; i++) {
      expect(weeks[i].trainingBlock).toBe('peak');
    }
  });

  it('should assign taper block to weeks 16-18', () => {
    const weeks = createWeekPlans(defaultConfig);
    for (let i = 15; i < 18; i++) {
      expect(weeks[i].trainingBlock).toBe('taper');
    }
  });

  it('should mark limited period weeks correctly', () => {
    const weeks = createWeekPlans(defaultConfig);
    const limitedWeeks = weeks.filter(w => w.isLimitedPeriod);
    expect(limitedWeeks.length).toBeGreaterThan(0);

    // All limited weeks should overlap with July 15 - Aug 5
    for (const week of limitedWeeks) {
      const weekStart = new Date(week.startDate);
      const weekEnd = new Date(week.endDate);
      const limitedStart = new Date('2026-07-15');
      const limitedEnd = new Date('2026-08-05');
      expect(weekStart <= limitedEnd && weekEnd >= limitedStart).toBe(true);
    }
  });

  it('should have non-zero target volumes for all weeks', () => {
    const weeks = createWeekPlans(defaultConfig);
    for (const week of weeks) {
      expect(week.targetVolumeKm).toBeGreaterThan(0);
    }
  });

  it('should initialize sessions as empty arrays', () => {
    const weeks = createWeekPlans(defaultConfig);
    for (const week of weeks) {
      expect(week.sessions).toEqual([]);
    }
  });
});

describe('calculateVolume', () => {
  function makeWeekPlans(overrides: Partial<WeekPlan>[] = []): WeekPlan[] {
    const weeks: WeekPlan[] = [];
    for (let i = 0; i < 18; i++) {
      weeks.push({
        weekNumber: i + 1,
        startDate: `2026-05-${18 + i * 7}`,
        endDate: `2026-05-${24 + i * 7}`,
        trainingBlock: i < 4 ? 'base' : i < 10 ? 'build' : i < 15 ? 'peak' : 'taper',
        isRecoveryWeek: false,
        isLimitedPeriod: false,
        targetVolumeKm: 0,
        sessions: [],
        ...overrides[i],
      });
    }
    return weeks;
  }

  it('should start at the initial volume for the first week', () => {
    const weeks = makeWeekPlans();
    const volumes = calculateVolume(weeks, 60);
    expect(volumes[0]).toBe(60);
  });

  it('should not increase more than 10% per week for standard weeks', () => {
    const weeks = makeWeekPlans();
    const volumes = calculateVolume(weeks, 60);

    for (let i = 1; i < volumes.length; i++) {
      if (!weeks[i].isRecoveryWeek && !weeks[i].isLimitedPeriod && weeks[i].trainingBlock !== 'taper') {
        // Find the previous non-recovery, non-limited standard week
        let prevStandard = -1;
        for (let j = i - 1; j >= 0; j--) {
          if (!weeks[j].isRecoveryWeek && !weeks[j].isLimitedPeriod && weeks[j].trainingBlock !== 'taper') {
            prevStandard = j;
            break;
          }
        }
        if (prevStandard >= 0) {
          expect(volumes[i]).toBeLessThanOrEqual(volumes[prevStandard] * 1.1 + 0.1); // +0.1 for rounding tolerance
        }
      }
    }
  });

  it('should reduce volume for recovery weeks to 70-80% of preceding', () => {
    const overrides: Partial<WeekPlan>[] = [];
    overrides[2] = { isRecoveryWeek: true };
    const weeks = makeWeekPlans(overrides);
    const volumes = calculateVolume(weeks, 60);

    const recoveryVolume = volumes[2];
    const precedingVolume = volumes[1];
    expect(recoveryVolume).toBeGreaterThanOrEqual(precedingVolume * 0.7 - 0.1);
    expect(recoveryVolume).toBeLessThanOrEqual(precedingVolume * 0.8 + 0.1);
  });

  it('should reduce volume for limited period weeks to 50-70% of last non-limited week', () => {
    const overrides: Partial<WeekPlan>[] = [];
    overrides[9] = { isLimitedPeriod: true };
    overrides[10] = { isLimitedPeriod: true };
    const weeks = makeWeekPlans(overrides);
    const volumes = calculateVolume(weeks, 60);

    // Find last non-limited volume before week 10
    let lastNonLimited = 0;
    for (let i = 8; i >= 0; i--) {
      if (!weeks[i].isLimitedPeriod && !weeks[i].isRecoveryWeek && weeks[i].trainingBlock !== 'taper') {
        lastNonLimited = volumes[i];
        break;
      }
    }

    expect(volumes[9]).toBeGreaterThanOrEqual(lastNonLimited * 0.5 - 0.1);
    expect(volumes[9]).toBeLessThanOrEqual(lastNonLimited * 0.7 + 0.1);
  });

  it('should reduce taper volume by 20-40% per week relative to preceding', () => {
    const weeks = makeWeekPlans();
    const volumes = calculateVolume(weeks, 60);

    // Taper weeks are 16-18 (indices 15-17)
    for (let i = 15; i < 18; i++) {
      if (weeks[i].trainingBlock === 'taper') {
        const preceding = volumes[i - 1];
        const current = volumes[i];
        // Should be 60-80% of preceding (i.e., reduced by 20-40%)
        expect(current).toBeGreaterThanOrEqual(preceding * 0.6 - 0.1);
        expect(current).toBeLessThanOrEqual(preceding * 0.8 + 0.1);
      }
    }
  });

  it('should produce decreasing volumes during taper', () => {
    const weeks = makeWeekPlans();
    const volumes = calculateVolume(weeks, 60);

    // Taper weeks should have decreasing volumes
    for (let i = 16; i < 18; i++) {
      if (weeks[i].trainingBlock === 'taper') {
        expect(volumes[i]).toBeLessThan(volumes[i - 1]);
      }
    }
  });
});

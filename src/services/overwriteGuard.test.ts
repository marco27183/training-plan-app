import { describe, it, expect } from 'vitest';
import { applyOverwriteGuard } from './overwriteGuard';
import type { ActivityData } from '../types';

function makeActivity(overrides: Partial<ActivityData> & { sessionId: string }): ActivityData {
  return {
    id: overrides.id ?? `id-${overrides.sessionId}`,
    sessionId: overrides.sessionId,
    recordedDate: '2025-01-01',
    actualDistanceKm: 5,
    actualDurationMinutes: 30,
    averagePaceSecondsPerKm: 360,
    source: 'garmin_csv',
    ...overrides,
  };
}

describe('applyOverwriteGuard', () => {
  it('skips all parsed activities when all existing have manualOnly=true', () => {
    const parsed = [
      makeActivity({ sessionId: 's1' }),
      makeActivity({ sessionId: 's2' }),
    ];
    const existing = [
      makeActivity({ sessionId: 's1', manualOnly: true, source: 'manual' }),
      makeActivity({ sessionId: 's2', manualOnly: true, source: 'manual' }),
    ];

    const result = applyOverwriteGuard(parsed, existing);

    expect(result.activitiesToSave).toEqual([]);
    expect(result.skippedCount).toBe(2);
    expect(result.skippedSessionIds).toEqual(['s1', 's2']);
  });

  it('includes all parsed activities when no existing have manualOnly', () => {
    const parsed = [
      makeActivity({ sessionId: 's1' }),
      makeActivity({ sessionId: 's2' }),
    ];
    const existing = [
      makeActivity({ sessionId: 's1', manualOnly: false, source: 'manual' }),
      makeActivity({ sessionId: 's2', source: 'manual' }),
    ];

    const result = applyOverwriteGuard(parsed, existing);

    expect(result.activitiesToSave).toEqual(parsed);
    expect(result.skippedCount).toBe(0);
    expect(result.skippedSessionIds).toEqual([]);
  });

  it('correctly filters mixed: some protected, some not', () => {
    const parsed = [
      makeActivity({ sessionId: 's1' }),
      makeActivity({ sessionId: 's2' }),
      makeActivity({ sessionId: 's3' }),
    ];
    const existing = [
      makeActivity({ sessionId: 's1', manualOnly: true, source: 'manual' }),
      makeActivity({ sessionId: 's2', manualOnly: false, source: 'manual' }),
      makeActivity({ sessionId: 's3', manualOnly: true, source: 'manual' }),
    ];

    const result = applyOverwriteGuard(parsed, existing);

    expect(result.activitiesToSave).toEqual([parsed[1]]);
    expect(result.skippedCount).toBe(2);
    expect(result.skippedSessionIds).toEqual(['s1', 's3']);
  });

  it('includes all parsed activities when no existing activities at all', () => {
    const parsed = [
      makeActivity({ sessionId: 's1' }),
      makeActivity({ sessionId: 's2' }),
      makeActivity({ sessionId: 's3' }),
    ];

    const result = applyOverwriteGuard(parsed, []);

    expect(result.activitiesToSave).toEqual(parsed);
    expect(result.skippedCount).toBe(0);
    expect(result.skippedSessionIds).toEqual([]);
  });

  it('includes parsed activity with no matching sessionId in existing', () => {
    const parsed = [
      makeActivity({ sessionId: 's-new' }),
    ];
    const existing = [
      makeActivity({ sessionId: 's-other', manualOnly: true, source: 'manual' }),
    ];

    const result = applyOverwriteGuard(parsed, existing);

    expect(result.activitiesToSave).toEqual(parsed);
    expect(result.skippedCount).toBe(0);
    expect(result.skippedSessionIds).toEqual([]);
  });

  it('skippedCount matches actual number of skipped activities', () => {
    const parsed = [
      makeActivity({ sessionId: 's1' }),
      makeActivity({ sessionId: 's2' }),
      makeActivity({ sessionId: 's3' }),
      makeActivity({ sessionId: 's4' }),
    ];
    const existing = [
      makeActivity({ sessionId: 's1', manualOnly: true, source: 'manual' }),
      makeActivity({ sessionId: 's3', manualOnly: true, source: 'manual' }),
    ];

    const result = applyOverwriteGuard(parsed, existing);

    expect(result.skippedCount).toBe(2);
    expect(result.skippedCount).toBe(result.skippedSessionIds.length);
    expect(result.activitiesToSave.length).toBe(parsed.length - result.skippedCount);
  });

  it('skippedSessionIds contains the correct session IDs', () => {
    const parsed = [
      makeActivity({ sessionId: 'alpha' }),
      makeActivity({ sessionId: 'beta' }),
      makeActivity({ sessionId: 'gamma' }),
    ];
    const existing = [
      makeActivity({ sessionId: 'alpha', manualOnly: true, source: 'manual' }),
      makeActivity({ sessionId: 'gamma', manualOnly: true, source: 'manual' }),
    ];

    const result = applyOverwriteGuard(parsed, existing);

    expect(result.skippedSessionIds).toContain('alpha');
    expect(result.skippedSessionIds).toContain('gamma');
    expect(result.skippedSessionIds).not.toContain('beta');
  });
});

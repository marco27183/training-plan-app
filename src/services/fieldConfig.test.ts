import { describe, it, expect } from 'vitest';
import { getFieldsForSessionType } from './fieldConfig';

function fieldIds(sessionType: string) {
  return getFieldsForSessionType(sessionType as any).map((f) => f.id);
}

describe('getFieldsForSessionType', () => {
  it('returns correct fields for easy_run', () => {
    expect(fieldIds('easy_run')).toEqual([
      'averagePace',
      'distance',
      'averageHeartRate',
      'temperature',
      'time',
    ]);
  });

  it('returns correct fields for long_run', () => {
    expect(fieldIds('long_run')).toEqual([
      'averagePace',
      'distance',
      'averageHeartRate',
      'temperature',
      'time',
    ]);
  });

  it('returns correct fields for interval including workPace, restPace', () => {
    expect(fieldIds('interval')).toEqual([
      'workPace',
      'restPace',
      'distance',
      'averageHeartRate',
      'temperature',
      'time',
    ]);
  });

  it('returns correct fields for tempo', () => {
    expect(fieldIds('tempo')).toEqual([
      'averagePace',
      'distance',
      'averageHeartRate',
      'temperature',
      'time',
    ]);
  });

  it('returns correct fields for threshold', () => {
    expect(fieldIds('threshold')).toEqual([
      'averagePace',
      'distance',
      'averageHeartRate',
      'temperature',
      'time',
    ]);
  });

  it('returns correct fields for recovery_run (no temperature)', () => {
    const fields = fieldIds('recovery_run');
    expect(fields).toEqual([
      'averagePace',
      'distance',
      'averageHeartRate',
      'time',
    ]);
    expect(fields).not.toContain('temperature');
  });

  it('returns empty array for unknown session type', () => {
    expect(getFieldsForSessionType('unknown_type' as any)).toEqual([]);
  });
});

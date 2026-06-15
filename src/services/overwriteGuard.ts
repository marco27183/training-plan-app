import type { ActivityData } from '../types';

export interface OverwriteResult {
  activitiesToSave: ActivityData[];
  skippedCount: number;
  skippedSessionIds: string[];
}

/**
 * Filters parsed Garmin activities against existing manual-only entries.
 * Activities matching a session with manualOnly=true are excluded.
 * Activities matching a session without manualOnly (false/undefined) are included,
 * but their data is MERGED with the existing activity to preserve manually-entered
 * fields (intervals, repData, splits, imageDataUrl, perceivedEffort, etc.) that
 * are not present in the Garmin import.
 */
export function applyOverwriteGuard(
  parsedActivities: ActivityData[],
  existingActivities: ActivityData[]
): OverwriteResult {
  const existingBySessionId = new Map<string, ActivityData>();
  const existingByDate = new Map<string, ActivityData>();
  for (const activity of existingActivities) {
    existingBySessionId.set(activity.sessionId, activity);
    existingByDate.set(activity.recordedDate, activity);
  }

  const activitiesToSave: ActivityData[] = [];
  const skippedSessionIds: string[] = [];

  for (const parsed of parsedActivities) {
    // Look up existing by sessionId first, then by date (handles plan re-imports with new IDs)
    const existing = existingBySessionId.get(parsed.sessionId)
      || (parsed.source === 'garmin_csv' ? existingByDate.get(parsed.recordedDate) : undefined);

    if (existing && existing.manualOnly === true) {
      // Skip: existing entry is protected
      skippedSessionIds.push(parsed.sessionId);
    } else if (existing) {
      // Merge: preserve manually-entered fields that the Garmin import doesn't provide
      const merged: ActivityData = {
        ...existing,
        // Overwrite with Garmin data for fields it provides
        sessionId: parsed.sessionId,
        recordedDate: parsed.recordedDate,
        actualDistanceKm: parsed.actualDistanceKm,
        actualDurationMinutes: parsed.actualDurationMinutes,
        averagePaceSecondsPerKm: parsed.averagePaceSecondsPerKm,
        averageHeartRate: parsed.averageHeartRate ?? existing.averageHeartRate,
        maxHeartRate: parsed.maxHeartRate ?? existing.maxHeartRate,
        cadence: parsed.cadence ?? existing.cadence,
        elevationGainMeters: parsed.elevationGainMeters ?? existing.elevationGainMeters,
        source: parsed.source,
        // Preserve fields that Garmin doesn't provide
        splits: existing.splits,
        repData: existing.repData,
        recoveryType: existing.recoveryType,
        recoveryDurationSeconds: existing.recoveryDurationSeconds,
        perceivedEffort: existing.perceivedEffort,
        temperature: existing.temperature,
        workPaceSecondsPerKm: existing.workPaceSecondsPerKm,
        restPaceSecondsPerKm: existing.restPaceSecondsPerKm,
        repetitions: existing.repetitions,
        imageDataUrl: existing.imageDataUrl,
        // Keep notes from Garmin only if existing had none
        notes: existing.notes || parsed.notes,
        // Keep manualOnly flag from existing
        manualOnly: existing.manualOnly,
      };
      activitiesToSave.push(merged);
    } else {
      // No existing entry — include as-is
      activitiesToSave.push(parsed);
    }
  }

  return {
    activitiesToSave,
    skippedCount: skippedSessionIds.length,
    skippedSessionIds,
  };
}

import type { ActivityData } from '../types';

export interface OverwriteResult {
  activitiesToSave: ActivityData[];
  skippedCount: number;
  skippedSessionIds: string[];
}

/**
 * Filters parsed Garmin activities against existing manual-only entries.
 * Activities matching a session with manualOnly=true are excluded.
 * Activities matching a session without manualOnly (false/undefined) are included.
 * Activities with no matching existing entry are included.
 */
export function applyOverwriteGuard(
  parsedActivities: ActivityData[],
  existingActivities: ActivityData[]
): OverwriteResult {
  const existingBySessionId = new Map<string, ActivityData>();
  for (const activity of existingActivities) {
    existingBySessionId.set(activity.sessionId, activity);
  }

  const activitiesToSave: ActivityData[] = [];
  const skippedSessionIds: string[] = [];

  for (const parsed of parsedActivities) {
    const existing = existingBySessionId.get(parsed.sessionId);

    if (existing && existing.manualOnly === true) {
      // Skip: existing entry is protected
      skippedSessionIds.push(parsed.sessionId);
    } else {
      // Include: no match or existing entry is not protected
      activitiesToSave.push(parsed);
    }
  }

  return {
    activitiesToSave,
    skippedCount: skippedSessionIds.length,
    skippedSessionIds,
  };
}

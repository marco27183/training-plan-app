import type {
  TrainingPlan,
  ActivityData,
  GoalLikelihood,
  LikelihoodFactor,
  Session,
} from '../types/index';

/**
 * Calculates the likelihood of achieving the goal pace based on actual training data.
 *
 * Factors considered:
 * 1. Adherence: % of planned sessions completed
 * 2. Pace progression: Are workout paces trending toward goal pace?
 * 3. Volume consistency: Is the athlete hitting planned distances?
 * 4. Quality sessions: Performance in threshold/interval workouts
 * 5. Long run fitness: Long run pace and distance progression
 */
export function calculateGoalLikelihood(
  plan: TrainingPlan,
  activities: ActivityData[],
  today: string
): GoalLikelihood {
  const goalPace = plan.goalPaceSecondsPerKm || 227; // 3:47/km default
  const factors: LikelihoodFactor[] = [];

  // Get sessions up to today
  const pastSessions = plan.weeks
    .flatMap((w) => w.sessions)
    .filter((s) => s.scheduledDate <= today && s.type !== 'rest');

  const completedSessions = pastSessions.filter((s) => s.isCompleted);
  const activitiesMap = new Map(activities.map((a) => [a.sessionId, a]));

  // Factor 1: Adherence (weight: 0.20)
  const adherenceScore = pastSessions.length > 0
    ? completedSessions.length / pastSessions.length
    : 0;
  factors.push({
    name: 'Training Adherence',
    score: adherenceScore,
    weight: 0.20,
    description: `${completedSessions.length}/${pastSessions.length} sessions completed to date`,
  });

  // Factor 2: Pace Progression (weight: 0.30)
  const paceScore = calculatePaceProgression(activities, goalPace);
  factors.push({
    name: 'Pace Progression',
    score: paceScore.score,
    weight: 0.30,
    description: paceScore.description,
  });

  // Factor 3: Volume Consistency (weight: 0.15)
  const volumeScore = calculateVolumeConsistency(pastSessions, activitiesMap);
  factors.push({
    name: 'Volume Consistency',
    score: volumeScore.score,
    weight: 0.15,
    description: volumeScore.description,
  });

  // Factor 4: Quality Sessions (weight: 0.25)
  const qualityScore = calculateQualityPerformance(
    pastSessions.filter((s) => ['interval', 'threshold', 'tempo'].includes(s.type)),
    activitiesMap,
    goalPace
  );
  factors.push({
    name: 'Quality Workouts',
    score: qualityScore.score,
    weight: 0.25,
    description: qualityScore.description,
  });

  // Factor 5: Long Run Fitness (weight: 0.10)
  const longRunScore = calculateLongRunFitness(
    pastSessions.filter((s) => s.type === 'long_run'),
    activitiesMap
  );
  factors.push({
    name: 'Long Run Fitness',
    score: longRunScore.score,
    weight: 0.10,
    description: longRunScore.description,
  });

  // Calculate weighted total
  const totalWeight = factors.reduce((sum, f) => sum + f.weight, 0);
  const weightedScore = factors.reduce((sum, f) => sum + f.score * f.weight, 0) / totalWeight;
  const percentage = Math.round(weightedScore * 100);

  // Determine confidence based on data availability
  const confidence = getConfidence(activities.length, pastSessions.length);

  return {
    percentage: Math.min(100, Math.max(0, percentage)),
    confidence,
    factors,
    lastUpdated: new Date().toISOString(),
  };
}

function calculatePaceProgression(
  activities: ActivityData[],
  goalPace: number
): { score: number; description: string } {
  // Collect quality paces from individual rep data (most accurate) and overall activity pace
  // Rep data from threshold, tempo, and interval sessions gives the best fitness signal
  const qualityPaces: { date: string; pace: number }[] = [];

  for (const activity of activities) {
    // Use individual rep data if available — these are the actual work interval paces
    if (activity.repData && activity.repData.length > 0) {
      const validReps = activity.repData.filter(r => r.paceSecondsPerKm > 0 && r.paceSecondsPerKm < 400);
      if (validReps.length > 0) {
        // Use the average rep pace as the quality pace for this session
        const avgRepPace = Math.round(
          validReps.reduce((sum, r) => sum + r.paceSecondsPerKm, 0) / validReps.length
        );
        qualityPaces.push({ date: activity.recordedDate, pace: avgRepPace });
        continue; // Don't also count the overall pace
      }
    }

    // Fall back to overall activity pace for quality sessions (faster than 5:00/km)
    if (activity.averagePaceSecondsPerKm > 0 && activity.averagePaceSecondsPerKm < 300) {
      qualityPaces.push({ date: activity.recordedDate, pace: activity.averagePaceSecondsPerKm });
    }
  }

  // Sort by date
  qualityPaces.sort((a, b) => a.date.localeCompare(b.date));

  if (qualityPaces.length === 0) {
    // Fall back to all activities with pace data
    const allWithPace = activities.filter((a) => a.averagePaceSecondsPerKm > 0);
    if (allWithPace.length === 0) {
      return { score: 0.5, description: 'No pace data recorded yet' };
    }
    return { score: 0.5, description: 'No quality sessions (tempo/interval) recorded yet' };
  }

  // Use the best (fastest) recent quality paces to estimate race potential
  // Take the 3 most recent quality efforts
  const recentQuality = qualityPaces.slice(-3);

  // The fastest quality session pace is the best indicator of current fitness
  const bestRecentPace = Math.min(...recentQuality.map((q) => q.pace));

  // Estimate half marathon race pace from quality session pace using VDOT equivalence:
  // Tempo/threshold pace is roughly 10-15s/km faster than HM race pace
  // Interval (1km rep) pace is roughly 25-35s/km faster than HM race pace
  // Use a conservative estimate: add 15s/km to best quality pace for HM prediction
  const estimatedRacePace = bestRecentPace + 15;

  // Score: how close is estimated race pace to goal?
  const paceGap = estimatedRacePace - goalPace;
  let score: number;
  if (paceGap <= 0) {
    score = 1.0; // On track or ahead
  } else if (paceGap <= 15) {
    score = 0.85 - (paceGap / 100); // Close
  } else if (paceGap <= 30) {
    score = 0.7 - ((paceGap - 15) / 100); // Moderate gap
  } else {
    score = Math.max(0.1, 0.5 - ((paceGap - 30) / 120)); // Significant gap
  }

  // Trend bonus: if quality paces are improving over time
  if (qualityPaces.length >= 4) {
    const firstHalf = qualityPaces.slice(0, Math.ceil(qualityPaces.length / 2));
    const secondHalf = qualityPaces.slice(Math.ceil(qualityPaces.length / 2));
    const earlyBest = Math.min(...firstHalf.map((q) => q.pace));
    const lateBest = Math.min(...secondHalf.map((q) => q.pace));
    if (lateBest < earlyBest) {
      score = Math.min(1.0, score + 0.1);
    }
  }

  const estimatedStr = formatPaceFromSeconds(Math.round(estimatedRacePace));
  const goalStr = formatPaceFromSeconds(goalPace);
  const bestStr = formatPaceFromSeconds(Math.round(bestRecentPace));

  const sourceLabel = activities.some(a => a.repData && a.repData.length > 0)
    ? 'Best interval pace'
    : 'Best quality pace';

  return {
    score,
    description: `${sourceLabel}: ${bestStr}/km → est. race pace: ${estimatedStr}/km (goal: ${goalStr}/km)`,
  };
}

function calculateVolumeConsistency(
  pastSessions: Session[],
  activitiesMap: Map<string, ActivityData>
): { score: number; description: string } {
  const sessionsWithPlannedDistance = pastSessions.filter(
    (s) => s.estimatedDistanceKm && s.estimatedDistanceKm > 0
  );

  if (sessionsWithPlannedDistance.length === 0) {
    return { score: 0.5, description: 'No planned distances to compare' };
  }

  let totalPlanned = 0;
  let totalActual = 0;
  let matchedCount = 0;

  // Track which dates we've already counted to avoid double-counting
  // when the same real-world run is linked to multiple sessions (from duplicate imports)
  const countedDates = new Set<string>();

  for (const session of sessionsWithPlannedDistance) {
    const activity = activitiesMap.get(session.id);
    if (activity && activity.actualDistanceKm > 0) {
      // Skip if we already counted an activity for this date
      if (countedDates.has(activity.recordedDate)) continue;
      countedDates.add(activity.recordedDate);

      totalPlanned += session.estimatedDistanceKm!;
      totalActual += activity.actualDistanceKm;
      matchedCount++;
    }
  }

  if (matchedCount === 0) {
    return { score: 0.5, description: 'No activity data recorded yet' };
  }

  const ratio = totalActual / totalPlanned;
  // Score: 1.0 if hitting 100% of planned volume, drops linearly
  const score = Math.min(1.0, Math.max(0, ratio));

  return {
    score,
    description: `${Math.round(totalActual)}km recorded vs ${Math.round(totalPlanned)}km planned across ${matchedCount} sessions (${Math.round(ratio * 100)}%)`,
  };
}

function calculateQualityPerformance(
  qualitySessions: Session[],
  activitiesMap: Map<string, ActivityData>,
  goalPace: number
): { score: number; description: string } {
  if (qualitySessions.length === 0) {
    return { score: 0.5, description: 'No quality sessions scheduled yet' };
  }

  const sessionsWithData = qualitySessions.filter((s) => activitiesMap.has(s.id));

  if (sessionsWithData.length === 0) {
    return { score: 0.5, description: 'No quality session data recorded' };
  }

  let totalScore = 0;

  for (const session of sessionsWithData) {
    const activity = activitiesMap.get(session.id)!;
    const targetPace = session.paceTarget
      ? (session.paceTarget.minPaceSecondsPerKm + session.paceTarget.maxPaceSecondsPerKm) / 2
      : goalPace;

    // How close was actual pace to target?
    const paceGap = activity.averagePaceSecondsPerKm - targetPace;
    if (paceGap <= 0) {
      totalScore += 1.0; // Hit or beat target
    } else if (paceGap <= 10) {
      totalScore += 0.8; // Close to target
    } else if (paceGap <= 20) {
      totalScore += 0.5; // Somewhat off
    } else {
      totalScore += 0.2; // Significantly off
    }
  }

  const avgScore = totalScore / sessionsWithData.length;

  return {
    score: avgScore,
    description: `${sessionsWithData.length} quality sessions tracked, avg performance: ${Math.round(avgScore * 100)}%`,
  };
}

function calculateLongRunFitness(
  longRuns: Session[],
  activitiesMap: Map<string, ActivityData>
): { score: number; description: string } {
  const longRunsWithData = longRuns.filter((s) => activitiesMap.has(s.id));

  if (longRunsWithData.length === 0) {
    return { score: 0.5, description: 'No long run data recorded' };
  }

  let totalScore = 0;

  for (const session of longRunsWithData) {
    const activity = activitiesMap.get(session.id)!;
    const plannedDistance = session.estimatedDistanceKm || 20;

    // Score based on completing the planned distance
    const distanceRatio = activity.actualDistanceKm / plannedDistance;
    const distanceScore = Math.min(1.0, distanceRatio);

    // Bonus if pace was reasonable (not too slow)
    // Easy long run pace should be around 4:30-5:00/km (270-300 s/km)
    const paceScore = activity.averagePaceSecondsPerKm <= 300 ? 1.0 :
      activity.averagePaceSecondsPerKm <= 330 ? 0.8 : 0.6;

    totalScore += (distanceScore * 0.7 + paceScore * 0.3);
  }

  const avgScore = totalScore / longRunsWithData.length;

  return {
    score: avgScore,
    description: `${longRunsWithData.length} long runs tracked`,
  };
}

function getConfidence(
  activityCount: number,
  totalSessions: number
): 'low' | 'medium' | 'high' {
  const dataRatio = totalSessions > 0 ? activityCount / totalSessions : 0;
  if (activityCount < 3 || dataRatio < 0.2) return 'low';
  if (activityCount < 8 || dataRatio < 0.5) return 'medium';
  return 'high';
}

function formatPaceFromSeconds(seconds: number): string {
  const min = Math.floor(seconds / 60);
  const sec = seconds % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

import { ProgressBar } from './ProgressBar';
import type { DashboardProgress } from '../utils/dashboardUtils';

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export function ProgressSummary({
  currentBlock,
  weekNumber,
  totalWeeks,
  completionPercentage,
  completedCount,
  totalScheduledCount,
  elapsedProportion,
  daysUntilRace,
  isFullAdherence,
}: DashboardProgress) {
  return (
    <section className="progress-summary" aria-label="Training progress">
      <h2 className="progress-summary__title">Progress</h2>

      <div className="progress-summary__block">
        <span className="progress-summary__block-label">
          {capitalize(currentBlock)}
        </span>
        <span className="progress-summary__week">
          Week {weekNumber} of {totalWeeks}
        </span>
      </div>

      <div className="progress-summary__completion">
        <span className="progress-summary__percentage">
          {completedCount}/{totalScheduledCount}
        </span>
        <span className="progress-summary__percentage-label">
          sessions done ({completionPercentage}%)
        </span>
      </div>

      <ProgressBar proportion={elapsedProportion} label="Plan elapsed" />

      <div className="progress-summary__race">
        <span className="progress-summary__days">{daysUntilRace}</span>
        <span className="progress-summary__race-label">days to race day</span>
      </div>

      {isFullAdherence && (
        <div className="progress-summary__adherence">
          🎯 On track!
        </div>
      )}
    </section>
  );
}

import type { Session, TrainingPhase } from '../types';
import { WeekNavigation } from './WeekNavigation';
import { WeeklySummary } from './WeeklySummary';

interface WeekHeaderProps {
  weekNumber: number;
  startDate: string;
  endDate: string;
  totalWeeks: number;
  sessions: Session[];
  phase?: TrainingPhase;
  onPrevious: () => void;
  onNext: () => void;
}

function formatDateRange(startDate: string, endDate: string): string {
  const start = new Date(startDate + 'T00:00:00');
  const end = new Date(endDate + 'T00:00:00');

  const startFormatted = start.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const endFormatted = end.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

  return `${startFormatted} - ${endFormatted}`;
}

export function WeekHeader({
  weekNumber,
  startDate,
  endDate,
  totalWeeks,
  sessions,
  phase,
  onPrevious,
  onNext,
}: WeekHeaderProps) {
  return (
    <header className="week-header">
      {phase && (
        <div
          className="week-header__phase"
          style={{ backgroundColor: phase.color + '20', borderColor: phase.color }}
        >
          <span
            className="week-header__phase-dot"
            style={{ backgroundColor: phase.color }}
          />
          <span className="week-header__phase-name">{phase.shortName}</span>
        </div>
      )}
      <div className="week-header__top">
        <WeekNavigation
          currentWeekNumber={weekNumber}
          totalWeeks={totalWeeks}
          onPrevious={onPrevious}
          onNext={onNext}
        />
        <div className="week-header__info">
          <h2 className="week-header__title">Week {weekNumber}</h2>
          <span className="week-header__dates">
            {formatDateRange(startDate, endDate)}
          </span>
        </div>
        <WeeklySummary sessions={sessions} />
      </div>
    </header>
  );
}

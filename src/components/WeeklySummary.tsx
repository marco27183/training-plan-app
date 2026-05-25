import type { Session } from '../types';

interface WeeklySummaryProps {
  sessions: Session[];
}

export function WeeklySummary({ sessions }: WeeklySummaryProps) {
  const completed = sessions.filter((s) => s.isCompleted).length;
  const total = sessions.length;

  return (
    <div className="weekly-summary">
      <span className="weekly-summary__count">
        {completed}/{total} completed
      </span>
    </div>
  );
}

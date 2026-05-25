import { DashboardSessionCard } from './DashboardSessionCard';
import { isRunningSession } from '../utils/dashboardUtils';
import type { Session } from '../types';

interface TodaySectionProps {
  sessions: Session[];
  hasNoSessions: boolean;
}

export function TodaySection({ sessions, hasNoSessions }: TodaySectionProps) {
  const completedCount = sessions.filter((s) => s.isCompleted).length;
  const totalCount = sessions.length;

  return (
    <section className="today-section" aria-label="Today's sessions">
      <h2 className="section-header">Today</h2>
      {hasNoSessions ? (
        <p className="rest-day-message">
          Rest day — no training planned for today
        </p>
      ) : (
        <div className="today-sessions">
          <p style={{ fontSize: '0.8rem', color: 'var(--text)', margin: '0 0 4px 0' }}>
            {completedCount}/{totalCount} sessions completed today
          </p>
          {sessions.map((s) => (
            <DashboardSessionCard
              key={s.id}
              session={s}
              showPace={isRunningSession(s.type) && !!s.paceTarget}
              showCompletion={true}
            />
          ))}
        </div>
      )}
    </section>
  );
}

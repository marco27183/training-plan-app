import { DashboardSessionCard } from './DashboardSessionCard';
import type { UpcomingDayGroup } from '../utils/dashboardUtils';

interface UpcomingSectionProps {
  days: UpcomingDayGroup[];
}

export function UpcomingSection({ days }: UpcomingSectionProps) {
  return (
    <section className="upcoming-section" aria-label="Upcoming sessions">
      <h2 className="upcoming-section__title">Upcoming</h2>

      {days.map((day) => (
        <div key={day.date} className="upcoming-section__day">
          <h3 className="upcoming-section__date-label">
            {day.weekdayName}, {day.displayDate}
          </h3>

          {day.isRestDay ? (
            <div className="upcoming-section__rest-day">
              <span className="upcoming-section__rest-icon">😴</span>
              <span className="upcoming-section__rest-text">Rest day</span>
            </div>
          ) : (
            <div className="upcoming-section__sessions">
              {day.sessions.map((session) => (
                <DashboardSessionCard
                  key={session.id}
                  session={session}
                  showPace={false}
                  showCompletion={false}
                />
              ))}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

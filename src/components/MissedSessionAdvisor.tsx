import { useMemo } from 'react';
import { usePlan } from '../context/PlanContext';
import { generateRescheduleSuggestions, isKeyWorkout } from '../services/sessionAdvisor';
import type { Session } from '../types/index';
import type { RescheduleSuggestion } from '../services/sessionAdvisor';

/**
 * Returns a CSS color for the conflict level badge.
 */
function getConflictColor(level: RescheduleSuggestion['conflictLevel']): string {
  switch (level) {
    case 'none':
      return '#10b981'; // green
    case 'low':
      return '#f59e0b'; // amber
    case 'medium':
      return '#f97316'; // orange
  }
}

/**
 * Returns a human-readable label for the conflict level.
 */
function getConflictLabel(level: RescheduleSuggestion['conflictLevel']): string {
  switch (level) {
    case 'none':
      return 'No conflicts';
    case 'low':
      return 'Low conflict';
    case 'medium':
      return 'Medium conflict';
  }
}

interface MissedSessionWithSuggestions {
  session: Session;
  suggestions: RescheduleSuggestion[];
}

/**
 * MissedSessionAdvisor displays reschedule suggestion cards for missed key workouts.
 * It identifies sessions past their scheduled date that are not completed and are key workouts,
 * then generates reschedule suggestions for each.
 *
 * Requirements: 4.1, 4.2, 4.3, 4.4
 */
export function MissedSessionAdvisor() {
  const { state, dispatch } = usePlan();
  const { plan } = state;

  const today = useMemo(() => new Date().toISOString().split('T')[0], []);

  const missedSessions: MissedSessionWithSuggestions[] = useMemo(() => {
    if (!plan) return [];

    const activities = state.activities || [];
    // Build a set of session IDs that have tracked activities
    const sessionsWithActivities = new Set(activities.map((a) => a.sessionId));

    const missed: MissedSessionWithSuggestions[] = [];

    for (const week of plan.weeks) {
      for (const session of week.sessions) {
        // A missed key workout: past its scheduled date, not completed,
        // has no tracked activity, and is a key workout
        if (
          session.scheduledDate < today &&
          !session.isCompleted &&
          !sessionsWithActivities.has(session.id) &&
          isKeyWorkout(session)
        ) {
          const suggestions = generateRescheduleSuggestions(session, plan, today);
          missed.push({ session, suggestions });
        }
      }
    }

    return missed;
  }, [plan, today, state.activities]);

  if (missedSessions.length === 0) {
    return null;
  }

  return (
    <section className="missed-advisor" aria-label="Missed session reschedule suggestions">
      <h2 className="missed-advisor__title">Missed Key Workouts</h2>
      <p className="missed-advisor__description">
        These key workouts were missed. You can reschedule them to a nearby date or skip them.
      </p>
      <ul className="missed-advisor__list" role="list">
        {missedSessions.map(({ session, suggestions }) => (
          <li key={session.id} className="missed-advisor__session">
            <h3 className="missed-advisor__session-title">
              {session.title} — <span className="missed-advisor__session-date">{session.scheduledDate}</span>
            </h3>
            {suggestions.length === 0 ? (
              <p className="missed-advisor__no-suggestions">
                No available reschedule slots in the next 3 days.
              </p>
            ) : (
              <ul className="missed-advisor__suggestions" role="list">
                {suggestions.map((suggestion) => (
                  <li
                    key={suggestion.date}
                    className="missed-advisor__card"
                    aria-label={`Reschedule to ${suggestion.date}`}
                  >
                    <div className="missed-advisor__card-header">
                      <span className="missed-advisor__card-date">
                        {suggestion.date}
                      </span>
                      <span
                        className="missed-advisor__conflict-badge"
                        style={{ backgroundColor: getConflictColor(suggestion.conflictLevel) }}
                        aria-label={getConflictLabel(suggestion.conflictLevel)}
                      >
                        {getConflictLabel(suggestion.conflictLevel)}
                      </span>
                    </div>
                    <p className="missed-advisor__card-reason">{suggestion.reason}</p>
                    <div className="missed-advisor__card-actions">
                      <button
                        type="button"
                        className="missed-advisor__btn missed-advisor__btn--accept"
                        onClick={() =>
                          dispatch({
                            type: 'ACCEPT_RESCHEDULE',
                            sessionId: session.id,
                            newDate: suggestion.date,
                          })
                        }
                        aria-label={`Accept reschedule of ${session.title} to ${suggestion.date}`}
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        className="missed-advisor__btn missed-advisor__btn--decline"
                        onClick={() =>
                          dispatch({
                            type: 'DECLINE_RESCHEDULE',
                            sessionId: session.id,
                          })
                        }
                        aria-label={`Decline reschedule of ${session.title}`}
                      >
                        Decline
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

import { useNavigate } from 'react-router-dom';
import type { Session } from '../types/index';
import { SESSION_STYLES, getSessionStyle } from './WorkoutCard';
import { formatPaceRange, isRunningSession } from '../utils/dashboardUtils';
import { usePlan } from '../context/PlanContext';
import './Dashboard.css';

interface DashboardSessionCardProps {
  session: Session;
  showPace: boolean;
  showCompletion: boolean;
}

function formatPaceShort(secondsPerKm: number): string {
  if (secondsPerKm <= 0) return '--:--';
  const min = Math.floor(secondsPerKm / 60);
  const sec = Math.round(secondsPerKm % 60);
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

export function DashboardSessionCard({ session, showPace, showCompletion }: DashboardSessionCardProps) {
  const navigate = useNavigate();
  const { state, dispatch } = usePlan();
  const style = getSessionStyle(session.type);
  const activity = (state.activities || []).find((a) => a.sessionId === session.id);

  function handleCardClick() {
    navigate(`/detail/${session.id}`);
  }

  function handleCompletionToggle(e: React.MouseEvent) {
    e.stopPropagation();
    dispatch({ type: 'TOGGLE_COMPLETION', sessionId: session.id });
  }

  function handleDeleteActivity(e: React.MouseEvent) {
    e.stopPropagation();
    if (activity) {
      dispatch({ type: 'DELETE_ACTIVITY', activityId: activity.id });
    }
  }

  function handleDeleteSession(e: React.MouseEvent) {
    e.stopPropagation();
    dispatch({ type: 'DELETE_SESSION', sessionId: session.id });
  }

  return (
    <div
      className={`dashboard-session-card${session.isCompleted ? ' dashboard-session-card--completed' : ''}`}
      style={{
        borderLeftColor: style.color,
        backgroundColor: style.backgroundColor,
      }}
      onClick={handleCardClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleCardClick();
        }
      }}
      aria-label={`${style.label}: ${session.title}${session.isCompleted ? ' (completed)' : ''}`}
    >
      <div className="dashboard-session-card__content">
        <div className="dashboard-session-card__header">
          <span className="dashboard-session-card__type" style={{ color: style.color }}>
            {style.label}
          </span>
        </div>
        <div className={`dashboard-session-card__title${session.isCompleted ? ' dashboard-session-card__title--completed' : ''}`}>
          {session.title}
        </div>
        <div className="dashboard-session-card__duration">{session.durationMinutes} min</div>
        {showPace && session.paceTarget && (
          <div className="dashboard-session-card__pace">
            {formatPaceRange(session.paceTarget)}
          </div>
        )}
        {activity && (
          <div className="dashboard-session-card__activity">
            <span className="dashboard-session-card__activity-data">
              {activity.actualDistanceKm.toFixed(1)}km · {formatPaceShort(activity.averagePaceSecondsPerKm)}/km
              {activity.averageHeartRate ? ` · ${activity.averageHeartRate}bpm` : ''}
            </span>
            <button
              className="dashboard-session-card__delete-activity"
              onClick={handleDeleteActivity}
              aria-label="Delete activity"
              title="Delete recorded activity"
              type="button"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
        )}
      </div>
      {showCompletion && (
        <button
          className={`dashboard-session-card__completion${session.isCompleted ? ' dashboard-session-card__completion--completed' : ''}`}
          onClick={handleCompletionToggle}
          aria-label={session.isCompleted ? 'Mark as incomplete' : 'Mark as complete'}
          type="button"
        >
          {session.isCompleted ? '✓' : ''}
        </button>
      )}
      <button
        className="dashboard-session-card__delete"
        onClick={handleDeleteSession}
        aria-label="Delete session"
        title="Delete session"
        type="button"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
      </button>
    </div>
  );
}

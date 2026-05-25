import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDraggable } from '@dnd-kit/core';
import type { Session, SessionType } from '../types/index';
import { usePlan } from '../context/PlanContext';
import { ExportButton } from './ExportButton';
import { ActivityEntry } from './ActivityEntry';
import { SessionNotesPreview } from './SessionNotesPreview';
import { SurveyCollector } from './SurveyCollector';
import './WorkoutCard.css';

// === Session type visual configuration ===

export interface SessionStyle {
  color: string;
  backgroundColor: string;
  icon: string;
  label: string;
}

export const SESSION_STYLES: Record<SessionType, SessionStyle> = {
  easy_run: { color: '#2563eb', backgroundColor: '#dbeafe', icon: '🏃', label: 'Easy Run' },
  long_run: { color: '#16a34a', backgroundColor: '#dcfce7', icon: '🏃‍♂️', label: 'Long Run' },
  interval: { color: '#7c3aed', backgroundColor: '#ede9fe', icon: '⚡', label: 'Intervals' },
  tempo: { color: '#0891b2', backgroundColor: '#cffafe', icon: '💨', label: 'Tempo' },
  threshold: { color: '#0d9488', backgroundColor: '#ccfbf1', icon: '🔥', label: 'Threshold' },
  recovery_run: { color: '#4f46e5', backgroundColor: '#e0e7ff', icon: '🚶', label: 'Recovery' },
  swim: { color: '#0e7490', backgroundColor: '#cffafe', icon: '🏊', label: 'Swim' },
  strength: { color: '#d97706', backgroundColor: '#fef3c7', icon: '🏋️', label: 'Strength' },
  race: { color: '#dc2626', backgroundColor: '#fef2f2', icon: '🏁', label: 'Race' },
  rest: { color: '#6b7280', backgroundColor: '#f3f4f6', icon: '😴', label: 'Rest' },
};

export function getSessionStyle(type: SessionType): SessionStyle {
  return SESSION_STYLES[type];
}

// === CompletionToggle ===

interface CompletionToggleProps {
  sessionId: string;
  isCompleted: boolean;
}

function CompletionToggle({ sessionId, isCompleted }: CompletionToggleProps) {
  const { dispatch } = usePlan();

  function handleToggle(e: React.MouseEvent) {
    e.stopPropagation(); // Prevent card click navigation
    dispatch({ type: 'TOGGLE_COMPLETION', sessionId });
  }

  return (
    <button
      className={`completion-toggle ${isCompleted ? 'completion-toggle--completed' : ''}`}
      onClick={handleToggle}
      aria-label={isCompleted ? 'Mark as incomplete' : 'Mark as complete'}
      type="button"
    >
      {isCompleted ? '✓' : '○'}
    </button>
  );
}

// === WorkoutCard ===

interface WorkoutCardProps {
  session: Session;
}

export function WorkoutCard({ session }: WorkoutCardProps) {
  const navigate = useNavigate();
  const style = getSessionStyle(session.type);
  const [showActivityEntry, setShowActivityEntry] = useState(false);
  const [showSurvey, setShowSurvey] = useState(false);
  const { state, dispatch } = usePlan();

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: session.id,
  });

  const existingActivity = (state.activities || []).find((a) => a.sessionId === session.id) || null;

  // Get notes from the associated activity (if any)
  const activityNotes = existingActivity?.notes;

  // Get survey feeling for this session
  const survey = (state.surveys || []).find((s) => s.sessionId === session.id);
  const feelingEmoji = survey ? ['', '😫', '😕', '😐', '🙂', '😄'][survey.feeling] || '' : '';

  function handleCardClick() {
    // Don't navigate if we just finished a drag
    if (isDragging) return;
    navigate(`/detail/${session.id}`);
  }

  function handleLogActivity(e: React.MouseEvent) {
    e.stopPropagation();
    setShowActivityEntry(true);
  }

  function handleDeleteActivity(e: React.MouseEvent) {
    e.stopPropagation();
    if (existingActivity) {
      dispatch({ type: 'DELETE_ACTIVITY', activityId: existingActivity.id });
    }
  }

  function handleDeleteSession(e: React.MouseEvent) {
    e.stopPropagation();
    dispatch({ type: 'DELETE_SESSION', sessionId: session.id });
  }

  function handleCompletionToggle(e: React.MouseEvent) {
    e.stopPropagation();
    const wasCompleted = session.isCompleted;
    dispatch({ type: 'TOGGLE_COMPLETION', sessionId: session.id });
    // Show survey when marking as complete (not when uncompleting)
    if (!wasCompleted) {
      setShowSurvey(true);
    }
  }

  return (
    <>
      <div
        ref={setNodeRef}
        {...listeners}
        {...attributes}
        className={`workout-card${session.isCompleted ? ' workout-card--completed' : ''}${isDragging ? ' workout-card--dragging' : ''}${existingActivity ? ' workout-card--has-activity' : ''}`}
        style={{
          borderLeftColor: style.color,
          backgroundColor: style.backgroundColor,
          opacity: isDragging ? 0.4 : undefined,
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
        <div className="workout-card__header">
          <span className="workout-card__icon">{style.icon}</span>
          <span className="workout-card__type" style={{ color: style.color }}>
            {style.label}
          </span>
          <span className="workout-card__header-spacer" />
          <ExportButton session={session} variant="card" />
          <button
            className="workout-card__log-btn"
            onClick={handleLogActivity}
            aria-label="Log activity"
            title="Log activity data"
            type="button"
          >
            📊
          </button>
          <button
            className="workout-card__delete-btn"
            onClick={handleDeleteSession}
            aria-label="Delete session"
            title="Delete session"
            type="button"
          >
            🗑️
          </button>
          <button
            className={`completion-toggle ${session.isCompleted ? 'completion-toggle--completed' : ''}`}
            onClick={handleCompletionToggle}
            aria-label={session.isCompleted ? 'Mark as incomplete' : 'Mark as complete'}
            type="button"
          >
            {session.isCompleted ? '✓' : '○'}
          </button>
        </div>
        <div className="workout-card__title">{session.title}</div>
        <div className="workout-card__duration">{session.durationMinutes} min</div>
        {existingActivity && (
          <div className="workout-card__activity-badge">
            {formatPaceShort(existingActivity.averagePaceSecondsPerKm)}/km
            {feelingEmoji && <span className="workout-card__feeling" title="How I felt">{feelingEmoji}</span>}
            <button
              className="workout-card__delete-activity"
              onClick={handleDeleteActivity}
              aria-label="Delete activity"
              title="Delete recorded activity"
              type="button"
            >
              🗑️
            </button>
          </div>
        )}
        {existingActivity?.imageDataUrl && (
          <div className="workout-card__image-thumb">
            <img
              src={existingActivity.imageDataUrl}
              alt="Run photo"
              className="workout-card__image-thumb-img"
            />
          </div>
        )}
        <SessionNotesPreview notes={activityNotes} onShowFull={handleCardClick} />
      </div>
      {showActivityEntry && (
        <ActivityEntry
          session={session}
          existingActivity={existingActivity}
          onClose={() => setShowActivityEntry(false)}
        />
      )}
      {showSurvey && (
        <SurveyCollector
          open={showSurvey}
          onClose={() => setShowSurvey(false)}
          sessionId={session.id}
        />
      )}
    </>
  );
}

function formatPaceShort(secondsPerKm: number): string {
  if (secondsPerKm <= 0) return '--:--';
  const min = Math.floor(secondsPerKm / 60);
  const sec = Math.round(secondsPerKm % 60);
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { usePlan } from '../context/PlanContext';
import { RunningDetail } from './RunningDetail';
import { SwimDetail } from './SwimDetail';
import { StrengthDetail } from './StrengthDetail';
import { ExportButton } from './ExportButton';
import { ActivityEntry } from './ActivityEntry';
import type { Session, SessionType } from '../types/index';
import './DetailView.css';

const RUNNING_TYPES: SessionType[] = [
  'easy_run',
  'long_run',
  'interval',
  'tempo',
  'threshold',
  'recovery_run',
];

function isRunningSession(type: SessionType): boolean {
  return RUNNING_TYPES.includes(type);
}

const SESSION_LABELS: Record<SessionType, string> = {
  easy_run: 'Easy Run',
  long_run: 'Long Run',
  interval: 'Intervals',
  tempo: 'Tempo',
  threshold: 'Threshold',
  recovery_run: 'Recovery Run',
  swim: 'Swim',
  strength: 'Strength',
  race: 'Race',
  rest: 'Rest',
};

export function DetailView() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { state } = usePlan();
  const [showActivityEntry, setShowActivityEntry] = useState(false);

  // Find the session across all weeks
  const session: Session | undefined = state.plan?.weeks
    .flatMap((week) => week.sessions)
    .find((s) => s.id === sessionId);

  // Look up existing activity for the session
  const existingActivity = (state.activities || []).find((a) => a.sessionId === sessionId) || null;

  function handleBack() {
    navigate(-1);
  }

  function handleActivityButtonClick() {
    setShowActivityEntry(true);
  }

  function handleActivityClose() {
    setShowActivityEntry(false);
  }

  if (state.isLoading) {
    return (
      <div className="detail-view">
        <p>Loading...</p>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="detail-view">
        <button className="detail-view__back" onClick={handleBack} type="button">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
          Back
        </button>
        <p className="detail-view__not-found">Session not found.</p>
      </div>
    );
  }

  const showActivityButton = session.type !== 'rest';
  const activityButtonLabel = existingActivity ? 'Edit Activity' : 'Log Activity';

  return (
    <div className="detail-view">
      <button className="detail-view__back" onClick={handleBack} type="button">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        Back
      </button>

      <header className="detail-view__header">
        <div className="detail-view__header-text">
          <h2 className="detail-view__title">{session.title}</h2>
          <span className="detail-view__type">{SESSION_LABELS[session.type]}</span>
        </div>
        <ExportButton session={session} variant="detail" />
      </header>

      <div className="detail-view__content">
        {isRunningSession(session.type) && <RunningDetail session={session} />}
        {session.type === 'swim' && <SwimDetail session={session} />}
        {session.type === 'strength' && <StrengthDetail session={session} />}
      </div>

      {showActivityButton && (
        <div className="detail-view__activity-section">
          <button
            className="detail-view__activity-btn"
            onClick={handleActivityButtonClick}
            type="button"
          >
            {activityButtonLabel}
          </button>
          {state.storageError && showActivityEntry && (
            <p className="detail-view__error" role="alert">{state.storageError}</p>
          )}
        </div>
      )}

      {showActivityEntry && (
        <ActivityEntry
          session={session}
          existingActivity={existingActivity}
          onClose={handleActivityClose}
        />
      )}
    </div>
  );
}

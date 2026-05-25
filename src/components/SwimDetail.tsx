import type { Session } from '../types/index';

interface SwimDetailProps {
  session: Session;
}

export function SwimDetail({ session }: SwimDetailProps) {
  return (
    <div className="swim-detail">
      <div className="detail-section">
        <h3 className="detail-section__title">Session Info</h3>
        <dl className="detail-list">
          <div className="detail-list__item">
            <dt>Type</dt>
            <dd>Swim</dd>
          </div>
          <div className="detail-list__item">
            <dt>Duration</dt>
            <dd>{session.durationMinutes} min</dd>
          </div>
          {session.description && (
            <div className="detail-list__item">
              <dt>Notes</dt>
              <dd>{session.description}</dd>
            </div>
          )}
        </dl>
      </div>
    </div>
  );
}

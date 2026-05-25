import type { Session } from '../types/index';

interface StrengthDetailProps {
  session: Session;
}

export function StrengthDetail({ session }: StrengthDetailProps) {
  return (
    <div className="strength-detail">
      <div className="detail-section">
        <h3 className="detail-section__title">Session Info</h3>
        <dl className="detail-list">
          <div className="detail-list__item">
            <dt>Type</dt>
            <dd>Strength</dd>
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

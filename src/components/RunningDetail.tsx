import { useState } from 'react';
import type { Session } from '../types/index';
import { usePlan } from '../context/PlanContext';
import { formatPace } from '../utils/paceFormat';

const FEELING_EMOJIS = ['', '😫', '😕', '😐', '🙂', '😄'];
const FEELING_LABELS = ['', 'Terrible', 'Poor', 'OK', 'Good', 'Great'];
const INTENSITY_LABELS = ['', 'Very Easy', 'Easy', 'Moderate', 'Hard', 'Maximal'];

interface RunningDetailProps {
  session: Session;
}

export function RunningDetail({ session }: RunningDetailProps) {
  const { state, dispatch } = usePlan();
  const isInterval = session.type === 'interval';
  const hasStrides = session.strides && session.strides.count > 0;

  // Find the activity for this session
  const activity = (state.activities || []).find((a) => a.sessionId === session.id);

  // Find the survey for this session
  const survey = (state.surveys || []).find((s) => s.sessionId === session.id);

  // Confirmation dialog state for disabling manualOnly
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);

  function handleManualOnlyToggle() {
    if (!activity) return;

    if (activity.manualOnly) {
      // Disabling protection — show confirmation dialog
      setShowConfirmDialog(true);
    } else {
      // Enabling protection — save immediately, no confirmation needed
      dispatch({
        type: 'SAVE_ACTIVITY',
        activity: { ...activity, manualOnly: true },
      });
    }
  }

  function handleConfirmDisable() {
    if (!activity) return;
    dispatch({
      type: 'SAVE_ACTIVITY',
      activity: { ...activity, manualOnly: false },
    });
    setShowConfirmDialog(false);
  }

  function handleCancelDisable() {
    setShowConfirmDialog(false);
  }

  return (
    <div className="running-detail">
      {/* Manual-Only Protection Section */}
      {activity && (
        <div className="detail-section">
          <h3 className="detail-section__title">Import Protection</h3>
          <div className="running-detail__manual-only">
            <div className="running-detail__manual-only-row">
              <div className="running-detail__manual-only-info">
                {activity.manualOnly && (
                  <span className="running-detail__protected-badge" aria-label="Protected from import overwrite">
                    🛡️ Protected
                  </span>
                )}
                <span className="running-detail__manual-only-label">
                  {activity.manualOnly
                    ? 'This activity is protected from Garmin import overwrite'
                    : 'This activity can be overwritten by Garmin imports'}
                </span>
              </div>
              <label className="running-detail__toggle-label">
                <input
                  type="checkbox"
                  checked={!!activity.manualOnly}
                  onChange={handleManualOnlyToggle}
                  className="running-detail__toggle"
                  aria-label="Toggle manual-only protection"
                />
                <span className="running-detail__toggle-text">
                  {activity.manualOnly ? 'On' : 'Off'}
                </span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {showConfirmDialog && (
        <div className="running-detail__confirm-overlay" role="dialog" aria-label="Confirm disable protection">
          <div className="running-detail__confirm-dialog">
            <h4 className="running-detail__confirm-title">Disable Import Protection?</h4>
            <p className="running-detail__confirm-message">
              Removing protection means future Garmin CSV imports may overwrite this activity's data.
              Are you sure you want to continue?
            </p>
            <div className="running-detail__confirm-actions">
              <button
                type="button"
                onClick={handleCancelDisable}
                className="running-detail__confirm-btn running-detail__confirm-btn--cancel"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDisable}
                className="running-detail__confirm-btn running-detail__confirm-btn--confirm"
              >
                Disable Protection
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="detail-section">
        <h3 className="detail-section__title">Overview</h3>
        <dl className="detail-list">
          <div className="detail-list__item">
            <dt>Duration</dt>
            <dd>{session.durationMinutes} min</dd>
          </div>
          {session.estimatedDistanceKm !== undefined && (
            <div className="detail-list__item">
              <dt>Planned Distance</dt>
              <dd>{session.estimatedDistanceKm.toFixed(1)} km</dd>
            </div>
          )}
          {session.paceTarget && (
            <div className="detail-list__item">
              <dt>Pace Target</dt>
              <dd>
                {formatPace(session.paceTarget.minPaceSecondsPerKm)} -{' '}
                {formatPace(session.paceTarget.maxPaceSecondsPerKm)} /km
              </dd>
            </div>
          )}
          {session.description && (
            <div className="detail-list__item">
              <dt>Notes</dt>
              <dd className="running-detail__notes">{session.description}</dd>
            </div>
          )}
        </dl>
      </div>

      {/* Recorded Activity Stats */}
      {activity && (
        <div className="detail-section">
          <h3 className="detail-section__title">Recorded Activity</h3>
          <dl className="detail-list">
            <div className="detail-list__item">
              <dt>Distance</dt>
              <dd>{activity.actualDistanceKm.toFixed(2)} km</dd>
            </div>
            <div className="detail-list__item">
              <dt>Duration</dt>
              <dd>{Math.floor(activity.actualDurationMinutes)}:{Math.round((activity.actualDurationMinutes % 1) * 60).toString().padStart(2, '0')} min</dd>
            </div>
            {activity.averagePaceSecondsPerKm > 0 && (
              <div className="detail-list__item">
                <dt>Avg Pace</dt>
                <dd>{formatPace(activity.averagePaceSecondsPerKm)} /km</dd>
              </div>
            )}
            {activity.averageHeartRate && (
              <div className="detail-list__item">
                <dt>Avg HR</dt>
                <dd>{activity.averageHeartRate} bpm</dd>
              </div>
            )}
            {activity.maxHeartRate && (
              <div className="detail-list__item">
                <dt>Max HR</dt>
                <dd>{activity.maxHeartRate} bpm</dd>
              </div>
            )}
            {activity.cadence && (
              <div className="detail-list__item">
                <dt>Avg Cadence</dt>
                <dd>{activity.cadence} spm</dd>
              </div>
            )}
            {activity.elevationGainMeters && (
              <div className="detail-list__item">
                <dt>Elevation Gain</dt>
                <dd>{activity.elevationGainMeters} m</dd>
              </div>
            )}
            {activity.temperature !== undefined && (
              <div className="detail-list__item">
                <dt>Temperature</dt>
                <dd>{activity.temperature}°C</dd>
              </div>
            )}
            {activity.perceivedEffort && (
              <div className="detail-list__item">
                <dt>Effort</dt>
                <dd>{activity.perceivedEffort}/10</dd>
              </div>
            )}
            {activity.notes && (
              <div className="detail-list__item">
                <dt>Notes</dt>
                <dd>{activity.notes}</dd>
              </div>
            )}
          </dl>

          {/* Per-rep data for intervals */}
          {activity.repData && activity.repData.length > 0 && (
            <div className="running-detail__reps">
              <h4 className="running-detail__reps-title">Rep Data</h4>
              {activity.repData.map((rep) => (
                <div key={rep.repNumber} className="running-detail__rep-item">
                  <span className="running-detail__rep-label">Rep {rep.repNumber}</span>
                  {rep.distanceMeters && (
                    <span className="running-detail__rep-dist">
                      {rep.distanceMeters >= 1000 ? `${(rep.distanceMeters / 1000).toFixed(rep.distanceMeters % 1000 === 0 ? 0 : 1)}km` : `${rep.distanceMeters}m`}
                    </span>
                  )}
                  {rep.paceSecondsPerKm > 0 && <span className="running-detail__rep-pace">{formatPace(rep.paceSecondsPerKm)}/km</span>}
                  {rep.heartRate && <span className="running-detail__rep-hr">{rep.heartRate} bpm</span>}
                </div>
              ))}
              {activity.recoveryType && (
                <div className="running-detail__recovery">
                  Recovery: {activity.recoveryType}
                  {activity.recoveryDurationSeconds && (
                    <> · {Math.floor(activity.recoveryDurationSeconds / 60)}:{(activity.recoveryDurationSeconds % 60).toString().padStart(2, '0')}</>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* How I Felt (Survey) */}
      {survey && (
        <div className="detail-section">
          <h3 className="detail-section__title">How I Felt</h3>
          <dl className="detail-list">
            <div className="detail-list__item">
              <dt>Feeling</dt>
              <dd>{FEELING_EMOJIS[survey.feeling]} {FEELING_LABELS[survey.feeling]}</dd>
            </div>
            <div className="detail-list__item">
              <dt>Intensity</dt>
              <dd>{INTENSITY_LABELS[survey.perceivedIntensity]}</dd>
            </div>
            {survey.painLevel > 0 && (
              <div className="detail-list__item">
                <dt>Pain</dt>
                <dd>{survey.painLevel}/5{survey.painLocation ? ` (${survey.painLocation})` : ''}</dd>
              </div>
            )}
            {survey.notes && (
              <div className="detail-list__item">
                <dt>Notes</dt>
                <dd>{survey.notes}</dd>
              </div>
            )}
          </dl>
        </div>
      )}

      {(isInterval || session.type === 'threshold' || session.type === 'tempo') && session.steps && session.steps.length > 0 && (
        <div className="detail-section">
          <h3 className="detail-section__title">Workout Structure</h3>
          <dl className="detail-list">
            {session.steps.map((step, index) => {
              if (step.type === 'rest') {
                return (
                  <div key={index} className="detail-list__interval-group">
                    <div className="detail-list__item">
                      <dt>Recovery</dt>
                      <dd>{step.durationSeconds ? `${step.durationSeconds}s` : 'Open recovery'} jog</dd>
                    </div>
                  </div>
                );
              }

              // Work step
              const isWarmUp = index === 0 && session.steps!.filter(s => s.type === 'work').length > 1 && !step.repetitions;
              const workSteps = session.steps!.filter(s => s.type === 'work');
              const isCoolDown = index === session.steps!.length - 1 && workSteps.length > 1 && !step.repetitions && workSteps.indexOf(step) === workSteps.length - 1;
              const isMainWork = !isWarmUp && !isCoolDown;

              let label = 'Work';
              if (isWarmUp) label = 'Warm-up';
              else if (isCoolDown) label = 'Cool-down';

              return (
                <div key={index} className="detail-list__interval-group">
                  <div className="detail-list__item">
                    <dt>{label}</dt>
                    <dd>
                      {step.repetitions && step.repetitions > 1 && `${step.repetitions}× `}
                      {step.distanceMeters
                        ? `${step.distanceMeters}m`
                        : step.durationSeconds
                          ? `${Math.floor(step.durationSeconds / 60)}:${(step.durationSeconds % 60).toString().padStart(2, '0')}`
                          : 'Open'}
                      {step.paceTarget && isMainWork && (
                        <> @ {formatPace(step.paceTarget.minPaceSecondsPerKm)}/km</>
                      )}
                      {!step.paceTarget && (isWarmUp || isCoolDown) && ' easy'}
                    </dd>
                  </div>
                </div>
              );
            })}
          </dl>
        </div>
      )}

      {hasStrides && (
        <div className="detail-section">
          <h3 className="detail-section__title">Strides</h3>
          <dl className="detail-list">
            <div className="detail-list__item">
              <dt>Count</dt>
              <dd>{session.strides!.count} strides</dd>
            </div>
            <div className="detail-list__item">
              <dt>Distance</dt>
              <dd>{session.strides!.distanceMeters}m each</dd>
            </div>
          </dl>
        </div>
      )}

      {activity?.imageDataUrl && (
        <div className="detail-section">
          <h3 className="detail-section__title">Run Photo</h3>
          <div className="running-detail__image">
            <img
              src={activity.imageDataUrl}
              alt="Run photo"
              className="running-detail__image-full"
            />
          </div>
        </div>
      )}
    </div>
  );
}

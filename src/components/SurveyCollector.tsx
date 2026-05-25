import { useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { usePlan } from '../context/PlanContext';
import type { SessionSurvey } from '../types/index';

interface SurveyCollectorProps {
  open: boolean;
  onClose: () => void;
  sessionId: string;
}

/**
 * Post-session survey modal that captures feeling, pain level, perceived intensity,
 * and optional pain location. Dispatches SAVE_SURVEY on submit and detects
 * consecutive high pain to suggest intensity reduction.
 *
 * Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5
 */
export function SurveyCollector({ open, onClose, sessionId }: SurveyCollectorProps) {
  const { state, dispatch } = usePlan();

  const [feeling, setFeeling] = useState<number>(3);
  const [painLevel, setPainLevel] = useState<number>(0);
  const [perceivedIntensity, setPerceivedIntensity] = useState<number>(3);
  const [painLocation, setPainLocation] = useState('');
  const [showSuggestion, setShowSuggestion] = useState(false);

  if (!open) return null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const survey: SessionSurvey = {
      id: uuidv4(),
      sessionId,
      recordedDate: new Date().toISOString().split('T')[0],
      feeling,
      painLevel,
      perceivedIntensity,
      painLocation: painLevel > 0 ? painLocation : undefined,
    };

    dispatch({ type: 'SAVE_SURVEY', survey });

    // Check for consecutive pain >= 3 (including this new survey)
    if (hasConsecutiveHighPain(state.surveys, survey)) {
      setShowSuggestion(true);
    } else {
      resetAndClose();
    }
  }

  function handleDismiss() {
    resetAndClose();
  }

  function handleSuggestionAcknowledge() {
    setShowSuggestion(false);
    resetAndClose();
  }

  function resetAndClose() {
    setFeeling(3);
    setPainLevel(0);
    setPerceivedIntensity(3);
    setPainLocation('');
    setShowSuggestion(false);
    onClose();
  }

  if (showSuggestion) {
    return (
      <div className="activity-entry" role="dialog" aria-label="Intensity reduction suggestion" aria-modal="true">
        <div className="activity-entry__overlay" onClick={handleSuggestionAcknowledge} />
        <div className="activity-entry__modal">
          <div className="activity-entry__header">
            <h3>Pain Alert</h3>
            <button onClick={handleSuggestionAcknowledge} className="activity-entry__close" aria-label="Close">
              ✕
            </button>
          </div>
          <div className="activity-entry__form">
            <div role="alert" aria-live="assertive">
              <p>
                You have reported pain level 3 or higher for two consecutive sessions.
                Consider reducing training intensity for the next 3 days to allow recovery.
              </p>
            </div>
            <div className="activity-entry__actions">
              <button
                type="button"
                onClick={handleSuggestionAcknowledge}
                className="activity-entry__btn activity-entry__btn--save"
              >
                Understood
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="activity-entry" role="dialog" aria-label="Post-session survey" aria-modal="true">
      <div className="activity-entry__overlay" onClick={handleDismiss} />
      <div className="activity-entry__modal">
        <div className="activity-entry__header">
          <h3>Post-Session Survey</h3>
          <button onClick={handleDismiss} className="activity-entry__close" aria-label="Close">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="activity-entry__form">
          {/* Feeling scale (1-5) */}
          <fieldset className="survey-collector__fieldset">
            <legend className="survey-collector__legend">How did you feel? (1 = terrible, 5 = great)</legend>
            <div className="survey-collector__scale" role="radiogroup" aria-label="Feeling rating">
              {[1, 2, 3, 4, 5].map((value) => (
                <label key={value} className="survey-collector__radio-label">
                  <input
                    type="radio"
                    name="feeling"
                    value={value}
                    checked={feeling === value}
                    onChange={() => setFeeling(value)}
                    aria-label={`Feeling ${value}`}
                  />
                  <span className="survey-collector__radio-value">{value}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {/* Pain scale (0-5) */}
          <fieldset className="survey-collector__fieldset">
            <legend className="survey-collector__legend">Pain level (0 = none, 5 = severe)</legend>
            <div className="survey-collector__scale" role="radiogroup" aria-label="Pain level rating">
              {[0, 1, 2, 3, 4, 5].map((value) => (
                <label key={value} className="survey-collector__radio-label">
                  <input
                    type="radio"
                    name="painLevel"
                    value={value}
                    checked={painLevel === value}
                    onChange={() => setPainLevel(value)}
                    aria-label={`Pain level ${value}`}
                  />
                  <span className="survey-collector__radio-value">{value}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {/* Pain location (shown when pain > 0) */}
          {painLevel > 0 && (
            <div className="activity-entry__row">
              <label className="activity-entry__label">
                Pain location
                <input
                  type="text"
                  value={painLocation}
                  onChange={(e) => setPainLocation(e.target.value)}
                  className="activity-entry__input"
                  placeholder="e.g., left knee, right calf"
                  aria-label="Pain location"
                />
              </label>
            </div>
          )}

          {/* Perceived intensity scale (1-5) */}
          <fieldset className="survey-collector__fieldset">
            <legend className="survey-collector__legend">Perceived intensity (1 = very easy, 5 = maximal)</legend>
            <div className="survey-collector__scale" role="radiogroup" aria-label="Perceived intensity rating">
              {[1, 2, 3, 4, 5].map((value) => (
                <label key={value} className="survey-collector__radio-label">
                  <input
                    type="radio"
                    name="perceivedIntensity"
                    value={value}
                    checked={perceivedIntensity === value}
                    onChange={() => setPerceivedIntensity(value)}
                    aria-label={`Perceived intensity ${value}`}
                  />
                  <span className="survey-collector__radio-value">{value}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="activity-entry__actions">
            <button
              type="button"
              onClick={handleDismiss}
              className="activity-entry__btn activity-entry__btn--cancel"
            >
              Dismiss
            </button>
            <button
              type="submit"
              className="activity-entry__btn activity-entry__btn--save"
            >
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * Checks if the last two surveys (including the new one) have painLevel >= 3.
 * Surveys are ordered by recordedDate.
 */
export function hasConsecutiveHighPain(
  existingSurveys: SessionSurvey[],
  newSurvey: SessionSurvey
): boolean {
  // Sort existing surveys by date (most recent last)
  const sorted = [...existingSurveys].sort(
    (a, b) => a.recordedDate.localeCompare(b.recordedDate)
  );

  // The new survey is the most recent one
  if (newSurvey.painLevel < 3) return false;

  // Check if the previous survey also had pain >= 3
  const previousSurvey = sorted[sorted.length - 1];
  if (!previousSurvey) return false;

  return previousSurvey.painLevel >= 3;
}

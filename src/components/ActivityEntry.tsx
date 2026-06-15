import { useState, useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { usePlan } from '../context/PlanContext';
import { getFieldsForSessionType } from '../services/fieldConfig';
import { computeDuration } from '../services/timeCalculator';
import type { FieldDefinition } from '../services/fieldConfig';
import type { ActivityData, RepData, Session, SessionSurvey, SessionType } from '../types/index';

const SESSION_TYPE_OPTIONS: { value: SessionType; label: string }[] = [
  { value: 'easy_run', label: 'Easy Run' },
  { value: 'long_run', label: 'Long Run' },
  { value: 'interval', label: 'Intervals' },
  { value: 'tempo', label: 'Tempo' },
  { value: 'threshold', label: 'Threshold' },
  { value: 'recovery_run', label: 'Recovery Run' },
  { value: 'race', label: 'Race' },
  { value: 'swim', label: 'Swim' },
  { value: 'strength', label: 'Strength' },
];

interface ActivityEntryProps {
  session: Session;
  existingActivity?: ActivityData | null;
  onClose: () => void;
}

export function ActivityEntry({ session, existingActivity, onClose }: ActivityEntryProps) {
  const { state, dispatch } = usePlan();
  const [selectedType, setSelectedType] = useState<SessionType>(session.type);
  const fields = getFieldsForSessionType(selectedType);
  const isInterval = selectedType === 'interval';
  const isRunning = ['easy_run', 'long_run', 'interval', 'tempo', 'threshold', 'recovery_run', 'race'].includes(selectedType);

  // Determine which plan this session belongs to
  const sessionPlanId = (state.plans || []).find((entry) =>
    entry.plan.weeks.some((w) => w.sessions.some((s) => s.id === session.id))
  )?.plan.id;

  // Distance - pre-populate from session.estimatedDistanceKm
  const [distance, setDistance] = useState(
    existingActivity?.actualDistanceKm?.toString() || session.estimatedDistanceKm?.toString() || ''
  );

  // Duration (time field)
  const [durationMin, setDurationMin] = useState(
    existingActivity ? Math.floor(existingActivity.actualDurationMinutes).toString() : ''
  );
  const [durationSec, setDurationSec] = useState(
    existingActivity ? Math.round((existingActivity.actualDurationMinutes % 1) * 60).toString() : ''
  );

  // Track whether user has manually edited the time field
  const [isManualTime, setIsManualTime] = useState(
    existingActivity ? true : false
  );

  // Average pace (non-interval sessions)
  const [avgPaceMin, setAvgPaceMin] = useState(
    existingActivity ? Math.floor(existingActivity.averagePaceSecondsPerKm / 60).toString() : ''
  );
  const [avgPaceSec, setAvgPaceSec] = useState(
    existingActivity ? (existingActivity.averagePaceSecondsPerKm % 60).toString() : ''
  );

  // Repetitions (intervals)
  const [repetitions, setRepetitions] = useState(
    existingActivity?.repetitions?.toString() || ''
  );

  // Per-rep data (intervals)
  // Distance unit for reps (m or km)
  const [repDistUnit, setRepDistUnit] = useState<'m' | 'km'>(() => {
    if (existingActivity?.repData && existingActivity.repData.length > 0) {
      const first = existingActivity.repData[0];
      if (first.distanceMeters && first.distanceMeters < 100) return 'km';
    }
    return 'm';
  });

  // Per-rep data
  const [repData, setRepData] = useState<{ paceMin: string; paceSec: string; hr: string; dist: string }[]>(() => {
    if (existingActivity?.repData && existingActivity.repData.length > 0) {
      return existingActivity.repData.map((r) => ({
        paceMin: Math.floor(r.paceSecondsPerKm / 60).toString(),
        paceSec: (r.paceSecondsPerKm % 60).toString(),
        hr: r.heartRate?.toString() || '',
        dist: r.distanceMeters ? r.distanceMeters.toString() : '',
      }));
    }
    return [];
  });

  // Recovery (intervals)
  const [recoveryType, setRecoveryType] = useState<'standing' | 'walking' | 'running'>(
    existingActivity?.recoveryType || 'walking'
  );
  const [recoveryMin, setRecoveryMin] = useState(() => {
    if (existingActivity?.recoveryDurationSeconds) {
      return Math.floor(existingActivity.recoveryDurationSeconds / 60).toString();
    }
    return '';
  });
  const [recoverySec, setRecoverySec] = useState(() => {
    if (existingActivity?.recoveryDurationSeconds) {
      return (existingActivity.recoveryDurationSeconds % 60).toString();
    }
    return '';
  });

  // Heart rate (non-interval)
  const [avgHr, setAvgHr] = useState(existingActivity?.averageHeartRate?.toString() || '');

  // Temperature
  const [temperature, setTemperature] = useState(
    existingActivity?.temperature?.toString() || ''
  );

  // Manual only toggle
  const [manualOnly, setManualOnly] = useState(existingActivity?.manualOnly ?? false);

  // Additional fields
  const [maxHr, setMaxHr] = useState(existingActivity?.maxHeartRate?.toString() || '');
  const [cadence, setCadence] = useState(existingActivity?.cadence?.toString() || '');
  const [elevation, setElevation] = useState(existingActivity?.elevationGainMeters?.toString() || '');
  const [effort, setEffort] = useState(existingActivity?.perceivedEffort?.toString() || '');
  const [notes, setNotes] = useState(existingActivity?.notes || '');
  const [imageDataUrl, setImageDataUrl] = useState(existingActivity?.imageDataUrl || '');

  // Survey fields
  const existingSurvey = (state.surveys || []).find((s) => s.sessionId === session.id);
  const [feeling, setFeeling] = useState(existingSurvey?.feeling ?? 3);
  const [painLevel, setPainLevel] = useState(existingSurvey?.painLevel ?? 0);
  const [perceivedIntensity, setPerceivedIntensity] = useState(existingSurvey?.perceivedIntensity ?? 3);
  const [painLocation, setPainLocation] = useState(existingSurvey?.painLocation || '');

  // Sync rep data array when repetitions changes (any running session with reps)
  useEffect(() => {
    if (!isRunning) return;
    const reps = parseInt(repetitions) || 0;
    if (reps > 0 && reps !== repData.length) {
      setRepData((prev) => {
        const newData = [...prev];
        while (newData.length < reps) {
          newData.push({ paceMin: '', paceSec: '', hr: '', dist: '' });
        }
        return newData.slice(0, reps);
      });
    }
  }, [repetitions, isRunning]);

  // Resize image to reduce storage footprint (max 800px wide, JPEG quality 0.7)
  function resizeImage(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const MAX_WIDTH = 800;
          const MAX_HEIGHT = 800;
          let { width, height } = img;

          if (width > MAX_WIDTH || height > MAX_HEIGHT) {
            const ratio = Math.min(MAX_WIDTH / width, MAX_HEIGHT / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas context unavailable'));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
          resolve(dataUrl);
        };
        img.onerror = () => reject(new Error('Failed to load image'));
        img.src = e.target?.result as string;
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const resized = await resizeImage(file);
      setImageDataUrl(resized);
    } catch {
      // Silently fail — user can retry
    }
  }

  // Auto-compute duration from pace and distance (when not manually edited)
  useEffect(() => {
    if (isManualTime) return;

    const avgPaceSeconds = (parseInt(avgPaceMin) || 0) * 60 + (parseInt(avgPaceSec) || 0);
    const distanceKm = parseFloat(distance) || 0;

    const result = computeDuration({
      averagePaceSecondsPerKm: avgPaceSeconds > 0 ? avgPaceSeconds : undefined,
      distanceKm: distanceKm > 0 ? distanceKm : undefined,
    });

    if (result) {
      const totalMinutes = result.durationMinutes;
      const mins = Math.floor(totalMinutes);
      const secs = Math.round((totalMinutes - mins) * 60);
      setDurationMin(mins.toString());
      setDurationSec(secs.toString());
    }
  }, [avgPaceMin, avgPaceSec, distance, isManualTime]);

  function updateRepField(index: number, field: 'paceMin' | 'paceSec' | 'hr' | 'dist', value: string) {
    setRepData((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const distanceKm = parseFloat(distance) || 0;
    const totalMinutes = (parseInt(durationMin) || 0) + (parseInt(durationSec) || 0) / 60;
    const paceSeconds = (parseInt(avgPaceMin) || 0) * 60 + (parseInt(avgPaceSec) || 0);

    // For intervals, compute average pace from rep data
    let calculatedPace = paceSeconds;
    let parsedRepData: RepData[] | undefined;

    if (repData.length > 0) {
      const reps: RepData[] = repData
        .map((r, i) => {
          const paceSeconds = (parseInt(r.paceMin) || 0) * 60 + (parseInt(r.paceSec) || 0);
          const distValue = parseFloat(r.dist) || 0;
          const distanceMeters = distValue > 0
            ? (repDistUnit === 'km' ? Math.round(distValue * 1000) : Math.round(distValue))
            : undefined;
          return {
            repNumber: i + 1,
            paceSecondsPerKm: paceSeconds,
            heartRate: r.hr ? parseInt(r.hr) : undefined,
            distanceMeters,
          };
        })
        .filter((r) => r.paceSecondsPerKm > 0 || r.distanceMeters);

      if (reps.length > 0) {
        parsedRepData = reps;
        // For interval sessions, use rep average as the overall pace if no explicit pace given
        if (isInterval && calculatedPace <= 0) {
          const repsWithPace = reps.filter(r => r.paceSecondsPerKm > 0);
          if (repsWithPace.length > 0) {
            const totalPace = repsWithPace.reduce((sum, r) => sum + r.paceSecondsPerKm, 0);
            calculatedPace = Math.round(totalPace / repsWithPace.length);
          }
        }
      }
    }

    // Auto-calculate pace from distance and duration if pace not provided
    if (calculatedPace <= 0 && distanceKm > 0 && totalMinutes > 0) {
      calculatedPace = Math.round((totalMinutes * 60) / distanceKm);
    }

    const recoverySeconds = (parseInt(recoveryMin) || 0) * 60 + (parseInt(recoverySec) || 0);

    const activity: ActivityData = {
      id: existingActivity?.id || uuidv4(),
      sessionId: session.id,
      planId: sessionPlanId,
      recordedDate: session.scheduledDate,
      actualDistanceKm: distanceKm,
      actualDurationMinutes: totalMinutes,
      averagePaceSecondsPerKm: calculatedPace,
      averageHeartRate: avgHr ? parseInt(avgHr) : undefined,
      maxHeartRate: maxHr ? parseInt(maxHr) : undefined,
      cadence: cadence ? parseInt(cadence) : undefined,
      elevationGainMeters: elevation ? parseInt(elevation) : undefined,
      perceivedEffort: effort ? parseInt(effort) : undefined,
      notes: notes || undefined,
      source: 'manual',
      manualOnly: manualOnly || undefined,
      temperature: temperature ? parseFloat(temperature) : undefined,
      repetitions: repetitions ? parseInt(repetitions) : undefined,
      repData: parsedRepData,
      recoveryType: recoverySeconds > 0 ? recoveryType : undefined,
      recoveryDurationSeconds: recoverySeconds > 0 ? recoverySeconds : undefined,
      imageDataUrl: imageDataUrl || undefined,
    };

    dispatch({ type: 'SAVE_ACTIVITY', activity });

    // Update session type if changed
    if (selectedType !== session.type) {
      dispatch({ type: 'UPDATE_SESSION_TYPE', sessionId: session.id, newType: selectedType });
    }

    // Save the survey
    const survey: SessionSurvey = {
      id: existingSurvey?.id || uuidv4(),
      sessionId: session.id,
      recordedDate: session.scheduledDate,
      feeling,
      painLevel,
      perceivedIntensity,
      painLocation: painLevel > 0 ? painLocation || undefined : undefined,
    };
    dispatch({ type: 'SAVE_SURVEY', survey });

    // Also mark session as completed
    if (!session.isCompleted) {
      dispatch({ type: 'TOGGLE_COMPLETION', sessionId: session.id });
    }

    onClose();
  }

  function renderField(field: FieldDefinition) {
    // Skip legacy work/rest pace fields for intervals — we use per-rep entry instead
    if (isInterval && (field.id === 'workPace' || field.id === 'restPace')) {
      return null;
    }

    switch (field.id) {
      case 'distance':
        return (
          <div key={field.id} className="activity-entry__row">
            <label className="activity-entry__label">
              {field.label} ({field.unit})
              <input
                type="number"
                step="0.1"
                value={distance}
                onChange={(e) => setDistance(e.target.value)}
                className="activity-entry__input"
                placeholder={field.placeholder}
              />
            </label>
          </div>
        );

      case 'averagePace':
        return (
          <div key={field.id} className="activity-entry__row">
            <label className="activity-entry__label">
              {field.label} ({field.unit})
              <div className="activity-entry__time-inputs">
                <input
                  type="number"
                  value={avgPaceMin}
                  onChange={(e) => setAvgPaceMin(e.target.value)}
                  className="activity-entry__input activity-entry__input--time"
                  placeholder="min"
                  min="0"
                />
                <span>:</span>
                <input
                  type="number"
                  value={avgPaceSec}
                  onChange={(e) => setAvgPaceSec(e.target.value)}
                  className="activity-entry__input activity-entry__input--time"
                  placeholder="sec"
                  min="0"
                  max="59"
                />
              </div>
            </label>
          </div>
        );

      case 'repetitions':
        // Handled in renderIntervalReps section
        return null;

      case 'averageHeartRate':
        return (
          <div key={field.id} className="activity-entry__row">
            <label className="activity-entry__label">
              {field.label} ({field.unit})
              <input
                type="number"
                value={avgHr}
                onChange={(e) => setAvgHr(e.target.value)}
                className="activity-entry__input"
                placeholder={field.placeholder}
              />
            </label>
          </div>
        );

      case 'temperature':
        return (
          <div key={field.id} className="activity-entry__row">
            <label className="activity-entry__label">
              {field.label} ({field.unit})
              <input
                type="number"
                step="0.1"
                value={temperature}
                onChange={(e) => setTemperature(e.target.value)}
                className="activity-entry__input"
                placeholder={field.placeholder}
              />
            </label>
          </div>
        );

      case 'time':
        return (
          <div key={field.id} className="activity-entry__row">
            <label className="activity-entry__label">
              {field.label}
              <div className="activity-entry__time-inputs">
                <input
                  type="number"
                  value={durationMin}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDurationMin(val);
                    if (val === '' && durationSec === '') {
                      setIsManualTime(false);
                    } else {
                      setIsManualTime(true);
                    }
                  }}
                  className="activity-entry__input activity-entry__input--time"
                  placeholder="min"
                  min="0"
                />
                <span>:</span>
                <input
                  type="number"
                  value={durationSec}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDurationSec(val);
                    if (val === '' && durationMin === '') {
                      setIsManualTime(false);
                    } else {
                      setIsManualTime(true);
                    }
                  }}
                  className="activity-entry__input activity-entry__input--time"
                  placeholder="sec"
                  min="0"
                  max="59"
                />
              </div>
            </label>
          </div>
        );

      case 'manualOnly':
        return (
          <div key={field.id} className="activity-entry__row">
            <label className="activity-entry__label activity-entry__label--toggle">
              <input
                type="checkbox"
                checked={manualOnly}
                onChange={(e) => setManualOnly(e.target.checked)}
                className="activity-entry__toggle"
              />
              {field.label}
            </label>
          </div>
        );

      default:
        return null;
    }
  }

  function renderIntervalReps() {
    const reps = parseInt(repetitions) || 0;

    return (
      <div className="activity-entry__reps-section">
        <div className="activity-entry__reps-header">
          <span className="activity-entry__label">Interval / Rep Data</span>
        </div>

        {/* Repetitions input — always shown for running sessions */}
        <div className="activity-entry__row">
          <label className="activity-entry__label">
            Number of Reps
            <input
              type="number"
              value={repetitions}
              onChange={(e) => setRepetitions(e.target.value)}
              className="activity-entry__input"
              placeholder="e.g., 6"
              min="0"
            />
          </label>
        </div>

        {reps > 0 && (
          <>
            {/* Distance unit selector */}
            <div className="activity-entry__row">
              <span className="activity-entry__label">Rep distance unit</span>
              <div className="activity-entry__unit-toggle">
                <button
                  type="button"
                  className={`activity-entry__unit-btn${repDistUnit === 'm' ? ' activity-entry__unit-btn--active' : ''}`}
                  onClick={() => setRepDistUnit('m')}
                >
                  meters
                </button>
                <button
                  type="button"
                  className={`activity-entry__unit-btn${repDistUnit === 'km' ? ' activity-entry__unit-btn--active' : ''}`}
                  onClick={() => setRepDistUnit('km')}
                >
                  km
                </button>
              </div>
            </div>

            {repData.slice(0, reps).map((rep, index) => (
              <div key={index} className="activity-entry__rep-row">
                <span className="activity-entry__rep-number">Rep {index + 1}</span>
                <div className="activity-entry__rep-fields">
                  <div className="activity-entry__rep-field-group">
                    <span className="activity-entry__rep-field-label">Distance ({repDistUnit})</span>
                    <input
                      type="number"
                      step={repDistUnit === 'km' ? '0.01' : '1'}
                      value={rep.dist}
                      onChange={(e) => updateRepField(index, 'dist', e.target.value)}
                      className="activity-entry__input activity-entry__input--rep-dist"
                      placeholder={repDistUnit === 'km' ? '1.0' : '800'}
                      min="0"
                      aria-label={`Rep ${index + 1} distance in ${repDistUnit}`}
                    />
                  </div>
                  <div className="activity-entry__rep-field-group">
                    <span className="activity-entry__rep-field-label">Avg Pace</span>
                    <div className="activity-entry__time-inputs">
                      <input
                        type="number"
                        value={rep.paceMin}
                        onChange={(e) => updateRepField(index, 'paceMin', e.target.value)}
                        className="activity-entry__input activity-entry__input--time"
                        placeholder="min"
                        min="0"
                        aria-label={`Rep ${index + 1} average pace minutes`}
                      />
                      <span>:</span>
                      <input
                        type="number"
                        value={rep.paceSec}
                        onChange={(e) => updateRepField(index, 'paceSec', e.target.value)}
                        className="activity-entry__input activity-entry__input--time"
                        placeholder="sec"
                        min="0"
                        max="59"
                        aria-label={`Rep ${index + 1} average pace seconds`}
                      />
                      <span className="activity-entry__rep-unit">/km</span>
                    </div>
                  </div>
                  <div className="activity-entry__rep-field-group">
                    <span className="activity-entry__rep-field-label">Avg HR</span>
                    <input
                      type="number"
                      value={rep.hr}
                      onChange={(e) => updateRepField(index, 'hr', e.target.value)}
                      className="activity-entry__input activity-entry__input--rep-hr"
                      placeholder="bpm"
                      min="60"
                      max="220"
                      aria-label={`Rep ${index + 1} average heart rate`}
                    />
                  </div>
                </div>
              </div>
            ))}

            {/* Recovery section */}
            <div className="activity-entry__recovery-section">
              <span className="activity-entry__label">Recovery Between Reps</span>
              <div className="activity-entry__recovery-type">
                {(['standing', 'walking', 'running'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    className={`activity-entry__recovery-btn${recoveryType === type ? ' activity-entry__recovery-btn--active' : ''}`}
                    onClick={() => setRecoveryType(type)}
                  >
                    {type.charAt(0).toUpperCase() + type.slice(1)}
                  </button>
                ))}
              </div>
              <div className="activity-entry__time-inputs">
                <input
                  type="number"
                  value={recoveryMin}
                  onChange={(e) => setRecoveryMin(e.target.value)}
                  className="activity-entry__input activity-entry__input--time"
                  placeholder="min"
                  min="0"
                  aria-label="Recovery duration minutes"
                />
                <span>:</span>
                <input
                  type="number"
                  value={recoverySec}
                  onChange={(e) => setRecoverySec(e.target.value)}
                  className="activity-entry__input activity-entry__input--time"
                  placeholder="sec"
                  min="0"
                  max="59"
                  aria-label="Recovery duration seconds"
                />
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="activity-entry" role="dialog" aria-label="Log activity">
      <div className="activity-entry__overlay" onClick={onClose} />
      <div className="activity-entry__modal">
        <div className="activity-entry__header">
          <h3>Log Activity: {session.title}</h3>
          <button onClick={onClose} className="activity-entry__close" aria-label="Close">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="activity-entry__form">
          {/* Activity type selector */}
          <div className="activity-entry__row">
            <label className="activity-entry__label">
              Activity Type
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value as SessionType)}
                className="activity-entry__input activity-entry__select"
              >
                {SESSION_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {fields.map((field) => renderField(field))}

          {/* Per-rep interval data — available for all running sessions */}
          {isRunning && renderIntervalReps()}

          {/* Manual Only toggle - always shown, defaults to off */}
          <div className="activity-entry__row">
            <label className="activity-entry__label activity-entry__label--toggle">
              <input
                type="checkbox"
                checked={manualOnly}
                onChange={(e) => setManualOnly(e.target.checked)}
                className="activity-entry__toggle"
              />
              Manual Only
            </label>
          </div>

          {/* Additional fields not driven by field config */}
          <div className="activity-entry__row activity-entry__row--split">
            <label className="activity-entry__label">
              Max HR (bpm)
              <input
                type="number"
                value={maxHr}
                onChange={(e) => setMaxHr(e.target.value)}
                className="activity-entry__input"
                placeholder="e.g., 172"
              />
            </label>

            <label className="activity-entry__label">
              Avg Cadence (spm)
              <input
                type="number"
                value={cadence}
                onChange={(e) => setCadence(e.target.value)}
                className="activity-entry__input"
                placeholder="e.g., 180"
              />
            </label>
          </div>

          <div className="activity-entry__row activity-entry__row--split">
            <label className="activity-entry__label">
              Elevation Gain (m)
              <input
                type="number"
                value={elevation}
                onChange={(e) => setElevation(e.target.value)}
                className="activity-entry__input"
                placeholder="e.g., 120"
              />
            </label>
          </div>

          <div className="activity-entry__row">
            <label className="activity-entry__label">
              Perceived Effort (1-10)
              <input
                type="range"
                min="1"
                max="10"
                value={effort || '5'}
                onChange={(e) => setEffort(e.target.value)}
                className="activity-entry__slider"
              />
              <span className="activity-entry__effort-value">{effort || '5'} / 10</span>
            </label>
          </div>

          <div className="activity-entry__row">
            <label className="activity-entry__label">
              Notes
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="activity-entry__textarea"
                placeholder="How did it feel? Any issues?"
                rows={2}
              />
            </label>
          </div>

          <div className="activity-entry__row">
            <label className="activity-entry__label">
              Run Photo
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="activity-entry__file-input"
                aria-label="Upload run photo"
              />
            </label>
            {imageDataUrl && (
              <div className="activity-entry__image-preview">
                <img
                  src={imageDataUrl}
                  alt="Run photo preview"
                  className="activity-entry__image-preview-img"
                />
                <button
                  type="button"
                  className="activity-entry__image-remove"
                  onClick={() => setImageDataUrl('')}
                  aria-label="Remove photo"
                >
                  ✕
                </button>
              </div>
            )}
          </div>

          {/* Survey: How did it feel? */}
          <div className="activity-entry__row">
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
                    <span className="survey-collector__radio-value">
                      {['', '1', '2', '3', '4', '5'][value]}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          <div className="activity-entry__row">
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
          </div>

          <div className="activity-entry__row">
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
          </div>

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
                />
              </label>
            </div>
          )}

          <div className="activity-entry__actions">
            <button type="button" onClick={onClose} className="activity-entry__btn activity-entry__btn--cancel">
              Cancel
            </button>
            <button type="submit" className="activity-entry__btn activity-entry__btn--save">
              Save Activity
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

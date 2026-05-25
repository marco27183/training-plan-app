import { useState, useMemo, useCallback } from 'react';
import { usePlan } from '../context/PlanContext';
import { computeHRTrend, isHRAlertTriggered } from '../services/healthMonitor';
import { HRTrendChart } from './HRTrendChart';
import { WeightTrendChart } from './WeightTrendChart';
import { v4 as uuidv4 } from 'uuid';
import type { HealthEntry } from '../types';

/**
 * Returns today's date as an ISO string (YYYY-MM-DD).
 */
function getToday(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * HealthInputPanel provides daily input for resting heart rate and optional body weight,
 * displays the current 7-day average HR, shows elevated HR warnings, and renders
 * trend charts for both metrics.
 *
 * Validates: Requirements 13.1, 13.2, 13.3, 13.5, 14.1, 14.2, 14.3, 14.4
 */
export function HealthInputPanel() {
  const { state, dispatch } = usePlan();
  const healthEntries = state.healthEntries || [];
  const weightTrackingEnabled = state.weightTrackingEnabled ?? false;

  const today = getToday();

  const [hrInput, setHrInput] = useState('');
  const [weightInput, setWeightInput] = useState('');
  const [hrError, setHrError] = useState<string | null>(null);
  const [weightError, setWeightError] = useState<string | null>(null);

  // Compute HR trend data
  const hrTrend = useMemo(
    () => computeHRTrend(healthEntries, today),
    [healthEntries, today]
  );

  // Check if HR alert is triggered
  const hrAlertTriggered = useMemo(
    () => isHRAlertTriggered(healthEntries, today),
    [healthEntries, today]
  );

  const validateHR = useCallback((value: string): boolean => {
    if (!value.trim()) {
      setHrError('Heart rate is required');
      return false;
    }
    const num = Number(value);
    if (isNaN(num) || !Number.isFinite(num)) {
      setHrError('Please enter a valid number');
      return false;
    }
    if (num < 30 || num > 220) {
      setHrError('Heart rate must be between 30 and 220 bpm');
      return false;
    }
    setHrError(null);
    return true;
  }, []);

  const validateWeight = useCallback((value: string): boolean => {
    if (!value.trim()) {
      // Weight is optional, empty is valid
      setWeightError(null);
      return true;
    }
    const num = Number(value);
    if (isNaN(num) || !Number.isFinite(num)) {
      setWeightError('Please enter a valid number');
      return false;
    }
    if (num < 20 || num > 300) {
      setWeightError('Weight must be between 20 and 300 kg');
      return false;
    }
    setWeightError(null);
    return true;
  }, []);

  const handleSave = useCallback(() => {
    const hrValid = validateHR(hrInput);
    const weightValid = validateWeight(weightInput);

    if (!hrValid || !weightValid) return;

    const entry: HealthEntry = {
      id: uuidv4(),
      date: today,
      restingHR: Number(hrInput),
      ...(weightInput.trim() ? { weight: Number(weightInput) } : {}),
    };

    dispatch({ type: 'SAVE_HEALTH_ENTRY', entry });

    // Reset inputs
    setHrInput('');
    setWeightInput('');
    setHrError(null);
    setWeightError(null);
  }, [hrInput, weightInput, today, dispatch, validateHR, validateWeight]);

  return (
    <section className="health-input-panel" aria-label="Health tracking">
      <h3 style={{ margin: '0 0 12px 0', fontSize: '1rem', fontWeight: 600 }}>
        Health Tracking
      </h3>

      {/* 7-day average HR display */}
      {hrTrend.rollingAverage7Day > 0 && (
        <div
          className="health-input-panel__avg-hr"
          style={{
            marginBottom: '12px',
            padding: '8px 12px',
            backgroundColor: '#f0f9ff',
            borderRadius: '6px',
            fontSize: '0.875rem',
          }}
        >
          <strong>7-day avg HR:</strong>{' '}
          <span>{Math.round(hrTrend.rollingAverage7Day)} bpm</span>
        </div>
      )}

      {/* Elevated HR warning */}
      {hrAlertTriggered && (
        <div
          className="health-input-panel__hr-warning"
          role="alert"
          style={{
            marginBottom: '12px',
            padding: '8px 12px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: '6px',
            fontSize: '0.8rem',
            color: '#dc2626',
          }}
        >
          ⚠️ Elevated HR detected — your resting heart rate is significantly above your 7-day
          average. Consider rest or reduced intensity. Possible overtraining or illness.
        </div>
      )}

      {/* Input form */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '16px' }}>
        {/* HR input */}
        <div>
          <label
            htmlFor="health-hr-input"
            style={{ display: 'block', fontSize: '0.8rem', fontWeight: 500, marginBottom: '4px' }}
          >
            Resting Heart Rate (bpm)
          </label>
          <input
            id="health-hr-input"
            type="number"
            min={30}
            max={220}
            value={hrInput}
            onChange={(e) => {
              setHrInput(e.target.value);
              if (hrError) setHrError(null);
            }}
            placeholder="e.g. 55"
            aria-describedby={hrError ? 'health-hr-error' : undefined}
            aria-invalid={hrError ? true : undefined}
            style={{
              width: '100%',
              padding: '6px 10px',
              borderRadius: '4px',
              border: hrError ? '1px solid #ef4444' : '1px solid #d1d5db',
              fontSize: '0.875rem',
              boxSizing: 'border-box',
            }}
          />
          {hrError && (
            <p
              id="health-hr-error"
              style={{ color: '#ef4444', fontSize: '0.75rem', margin: '2px 0 0 0' }}
              role="alert"
            >
              {hrError}
            </p>
          )}
        </div>

        {/* Weight input — only shown when weightTrackingEnabled */}
        {weightTrackingEnabled && (
          <div>
            <label
              htmlFor="health-weight-input"
              style={{ display: 'block', fontSize: '0.8rem', fontWeight: 500, marginBottom: '4px' }}
            >
              Body Weight (kg) — optional
            </label>
            <input
              id="health-weight-input"
              type="number"
              min={20}
              max={300}
              step="0.1"
              value={weightInput}
              onChange={(e) => {
                setWeightInput(e.target.value);
                if (weightError) setWeightError(null);
              }}
              placeholder="e.g. 72.5"
              aria-describedby={weightError ? 'health-weight-error' : undefined}
              aria-invalid={weightError ? true : undefined}
              style={{
                width: '100%',
                padding: '6px 10px',
                borderRadius: '4px',
                border: weightError ? '1px solid #ef4444' : '1px solid #d1d5db',
                fontSize: '0.875rem',
                boxSizing: 'border-box',
              }}
            />
            {weightError && (
              <p
                id="health-weight-error"
                style={{ color: '#ef4444', fontSize: '0.75rem', margin: '2px 0 0 0' }}
                role="alert"
              >
                {weightError}
              </p>
            )}
          </div>
        )}

        {/* Save button */}
        <button
          type="button"
          onClick={handleSave}
          style={{
            padding: '8px 16px',
            backgroundColor: '#3b82f6',
            color: '#ffffff',
            border: 'none',
            borderRadius: '6px',
            fontSize: '0.875rem',
            fontWeight: 500,
            cursor: 'pointer',
            alignSelf: 'flex-start',
          }}
        >
          Save Health Entry
        </button>
      </div>

      {/* Trend charts */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <HRTrendChart entries={healthEntries} today={today} />
        {weightTrackingEnabled && (
          <WeightTrendChart entries={healthEntries} today={today} />
        )}
      </div>
    </section>
  );
}

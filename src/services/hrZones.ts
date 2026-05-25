/**
 * Heart rate zone configuration.
 * Zones are defined by their upper BPM boundary.
 * Zone 1 starts at the lowest value, Zone 5 extends to max HR.
 */

export interface HrZone {
  name: string;
  label: string;
  min: number; // lower BPM boundary (inclusive)
  max: number; // upper BPM boundary (inclusive)
  color: string; // fill color (will be rendered with low opacity)
}

export interface HrZoneConfig {
  zones: HrZone[];
}

const STORAGE_KEY = 'training-plan-hr-zones';

/**
 * Default 5-zone model based on typical lactate thresholds.
 * Users can edit these to match their personal zones.
 */
export const DEFAULT_HR_ZONES: HrZone[] = [
  { name: 'zone1', label: 'Zone 1 – Recovery', min: 100, max: 140, color: '#93c5fd' },
  { name: 'zone2', label: 'Zone 2 – Aerobic', min: 140, max: 155, color: '#86efac' },
  { name: 'zone3', label: 'Zone 3 – Tempo', min: 155, max: 165, color: '#fde047' },
  { name: 'zone4', label: 'Zone 4 – Threshold', min: 165, max: 175, color: '#fdba74' },
  { name: 'zone5', label: 'Zone 5 – VO2max', min: 175, max: 200, color: '#fca5a5' },
];

/**
 * Load HR zones from localStorage, falling back to defaults.
 */
export function loadHrZones(): HrZone[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fall back to defaults
  }
  return DEFAULT_HR_ZONES;
}

/**
 * Save HR zones to localStorage.
 */
export function saveHrZones(zones: HrZone[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(zones));
  } catch {
    // Silently fail
  }
}

import { v4 as uuidv4 } from 'uuid';
import type { ActivityData, Session } from '../types/index';

/**
 * Parses Garmin Connect CSV export data and matches activities to planned sessions.
 *
 * Garmin Connect CSV format (observed):
 * Activity Type, Date, Favorite, Title, Distance, Calories, Time, Avg HR, Max HR,
 * Aerobic TE, Avg Run Cadence, Max Run Cadence, Avg Pace, Best Pace, Total Ascent,
 * Total Descent, Avg Stride Length, ...
 *
 * Handles:
 * - Date format: "2026-05-17 19:00:22"
 * - Distance: plain number in km (e.g., "13.99")
 * - Time: "HH:MM:SS" format
 * - Avg Pace: "M:SS" or "MM:SS" per km
 * - Numbers with comma thousands separators (e.g., "11,472")
 * - Non-running activities (filtered out)
 * - Duplicate imports (matched by date, updates existing)
 */
export function parseGarminCsv(
  csvText: string,
  sessions: Session[],
  existingActivities: ActivityData[] = []
): ActivityData[] {
  const lines = csvText.trim().split('\n');
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const activities: ActivityData[] = [];

  // Build a map of existing activities by date for deduplication
  const existingByDate = new Map<string, ActivityData>();
  for (const a of existingActivities) {
    existingByDate.set(a.recordedDate, a);
  }

  // Find column indices
  const typeCol = findColumn(headers, ['activity type', 'aktivitätstyp']);
  const dateCol = findColumn(headers, ['date', 'datum']);
  const distanceCol = findColumn(headers, ['distance', 'distanz']);
  const timeCol = findColumn(headers, ['time', 'zeit']);
  const avgHrCol = findColumn(headers, ['avg hr', 'avg heart rate', 'durchschn. hf']);
  const maxHrCol = findColumn(headers, ['max hr', 'max heart rate', 'max. hf']);
  const avgPaceCol = findColumn(headers, ['avg pace', 'durchschn. pace']);
  const cadenceCol = findColumn(headers, ['avg run cadence', 'avg cadence', 'durchschn. schrittfrequenz']);
  const ascentCol = findColumn(headers, ['total ascent', 'total elevation gain', 'gesamtanstieg']);
  const titleCol = findColumn(headers, ['title', 'titel']);

  if (dateCol === -1) {
    throw new Error('Could not find "Date" column in Garmin CSV. Make sure you exported from Garmin Connect.');
  }

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const fields = parseCsvLine(line);
    if (fields.length <= dateCol) continue;

    // Filter to running activities only
    if (typeCol >= 0) {
      const activityType = fields[typeCol].trim().toLowerCase();
      if (!activityType.includes('running') && !activityType.includes('laufen')) {
        continue;
      }
    }

    const dateStr = parseGarminDate(fields[dateCol].trim());
    if (!dateStr) continue;

    const distance = distanceCol >= 0 ? parseGarminNumber(fields[distanceCol]) || 0 : 0;
    const duration = timeCol >= 0 ? parseGarminTime(fields[timeCol]) : 0;
    const avgHr = avgHrCol >= 0 ? parseGarminInt(fields[avgHrCol]) : undefined;
    const maxHr = maxHrCol >= 0 ? parseGarminInt(fields[maxHrCol]) : undefined;
    const avgPace = avgPaceCol >= 0 ? parseGarminPace(fields[avgPaceCol]) : 0;
    const cadenceVal = cadenceCol >= 0 ? parseGarminInt(fields[cadenceCol]) : undefined;
    const elevGain = ascentCol >= 0 ? parseGarminInt(fields[ascentCol]) : undefined;
    const title = titleCol >= 0 ? fields[titleCol].trim().replace(/^"|"$/g, '') : '';

    // Calculate pace from distance and duration if not provided
    const calculatedPace = avgPace > 0
      ? avgPace
      : distance > 0 && duration > 0
        ? Math.round((duration * 60) / distance)
        : 0;

    // Match to a planned running session on the same date
    // Only match to running-type sessions (not swim/strength)
    const runningTypes = new Set(['easy_run', 'long_run', 'interval', 'tempo', 'threshold', 'recovery_run', 'race']);
    const matchedSession = sessions.find(
      (s) => s.scheduledDate === dateStr && runningTypes.has(s.type)
    );

    // If no matching running session exists for this date, create a standalone session
    let sessionId: string;
    if (matchedSession) {
      sessionId = matchedSession.id;
    } else {
      // Generate a deterministic ID based on date so re-imports don't create duplicates
      sessionId = `garmin-unmatched-${dateStr}`;
    }

    // Check for existing activity on this date (deduplication)
    const existingId = existingByDate.get(dateStr)?.id;

    activities.push({
      id: existingId || uuidv4(),
      sessionId,
      recordedDate: dateStr,
      actualDistanceKm: distance,
      actualDurationMinutes: duration,
      averagePaceSecondsPerKm: calculatedPace,
      averageHeartRate: avgHr,
      maxHeartRate: maxHr,
      cadence: cadenceVal,
      elevationGainMeters: elevGain,
      notes: title || undefined,
      source: 'garmin_csv',
    });
  }

  return activities;
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      fields.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  fields.push(current);
  return fields;
}

function findColumn(headers: string[], candidates: string[]): number {
  for (const candidate of candidates) {
    const idx = headers.findIndex((h) => h.includes(candidate));
    if (idx >= 0) return idx;
  }
  return -1;
}

/**
 * Parses Garmin date format: "2026-05-17 19:00:22" → "2026-05-17"
 * Also handles: "2026-05-17", "17.05.2026", "May 17, 2026"
 */
function parseGarminDate(dateStr: string): string {
  // ISO format: 2026-05-17 or 2026-05-17 08:30:00
  const isoMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;

  // European: 17.05.2026
  const euMatch = dateStr.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (euMatch) {
    return `${euMatch[3]}-${euMatch[2].padStart(2, '0')}-${euMatch[1].padStart(2, '0')}`;
  }

  // US: May 17, 2026
  const months: Record<string, string> = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
  };
  const usMatch = dateStr.match(/^(\w+)\s+(\d{1,2}),?\s+(\d{4})/);
  if (usMatch) {
    const month = months[usMatch[1].toLowerCase().substring(0, 3)];
    if (month) {
      return `${usMatch[3]}-${month}-${usMatch[2].padStart(2, '0')}`;
    }
  }

  return '';
}

/**
 * Parses a number that may have comma thousands separators: "11,472" → 11472
 * Also handles decimals: "13.99" → 13.99
 */
function parseGarminNumber(value: string): number | undefined {
  const cleaned = value.trim().replace(/"/g, '');
  if (!cleaned || cleaned === '--') return undefined;
  // Remove comma thousands separators but keep decimal point
  const normalized = cleaned.replace(/,(\d{3})/g, '$1');
  const num = parseFloat(normalized);
  return isNaN(num) ? undefined : num;
}

/**
 * Parses an integer value, handling commas and dashes.
 */
function parseGarminInt(value: string): number | undefined {
  const num = parseGarminNumber(value);
  return num !== undefined ? Math.round(num) : undefined;
}

/**
 * Parses time values like "01:25:53" (HH:MM:SS).
 * Returns duration in minutes.
 */
function parseGarminTime(value: string): number {
  const cleaned = value.trim().replace(/"/g, '');
  if (!cleaned || cleaned === '--') return 0;

  const parts = cleaned.split(':').map(Number);

  if (parts.length === 3) {
    // H:M:S
    return parts[0] * 60 + parts[1] + parts[2] / 60;
  } else if (parts.length === 2) {
    // M:S
    return parts[0] + parts[1] / 60;
  }
  return 0;
}

/**
 * Parses pace values like "6:08", "5:33" (M:SS per km).
 * Returns seconds per km.
 */
function parseGarminPace(value: string): number {
  const cleaned = value.trim().replace(/"/g, '');
  if (!cleaned || cleaned === '--') return 0;

  const parts = cleaned.split(':').map(Number);

  if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
    return parts[0] * 60 + parts[1];
  }
  return 0;
}

import { v4 as uuidv4 } from 'uuid';
import type {
  TrainingPlan,
  WeekPlan,
  Session,
  SessionType,
  TrainingBlock,
  TrainingPhase,
  PaceTarget,
  IntervalStep,
} from '../types/index';

interface CsvRow {
  week: string;
  phase: string;
  date: string;
  day: string;
  sessionType: string;
  distance: string;
  intervalsStructure: string;
  notes: string;
}

/**
 * Parses a CSV string into an array of row objects.
 * Handles quoted fields with commas inside them.
 *
 * Supports two CSV formats:
 * - New format (2026): Week, Phase, Date, Day, Session Type, Distance (km), Intervals / Structure, Notes
 * - Legacy format: Week, Phase, Date, Day, Session Type, Session Description, Distance, Notes
 *
 * Detection: if the header contains "Distance (km)" or "Intervals" it's the new format.
 */
function parseCsvRows(csvText: string): CsvRow[] {
  const lines = csvText.trim().split('\n');
  if (lines.length < 2) return [];

  // Detect format from header
  const headerLine = lines[0].toLowerCase();
  const isNewFormat = headerLine.includes('distance (km)') || headerLine.includes('intervals');

  const rows: CsvRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const fields = parseCsvLine(lines[i]);
    if (fields.length < 5) continue;

    if (isNewFormat) {
      // New format: Week, Phase, Date, Day, Session Type, Distance (km), Intervals / Structure, Notes
      rows.push({
        week: fields[0]?.trim() || '',
        phase: fields[1]?.trim() || '',
        date: fields[2]?.trim() || '',
        day: fields[3]?.trim() || '',
        sessionType: fields[4]?.trim() || '',
        distance: fields[5]?.trim() || '',
        intervalsStructure: fields[6]?.trim() || '',
        notes: fields[7]?.trim() || '',
      });
    } else {
      // Legacy format: Week, Phase, Date, Day, Session Type, Session Description, Distance, Notes
      rows.push({
        week: fields[0]?.trim() || '',
        phase: fields[1]?.trim() || '',
        date: fields[2]?.trim() || '',
        day: fields[3]?.trim() || '',
        sessionType: fields[4]?.trim() || '',
        distance: fields[6]?.trim() || '',
        intervalsStructure: '',
        notes: fields[7]?.trim() || fields[5]?.trim() || '',
      });
    }
  }

  return rows;
}

/**
 * Parses a single CSV line, respecting quoted fields.
 */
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

/**
 * Converts DD.MM.YYYY date format to ISO YYYY-MM-DD.
 */
function parseDate(dateStr: string): string {
  const parts = dateStr.split('.');
  if (parts.length !== 3) return '';
  const [day, month, year] = parts;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

/**
 * Maps CSV session type strings to our SessionType enum.
 */
function mapSessionType(csvType: string): SessionType {
  const normalized = csvType.toLowerCase().trim();
  switch (normalized) {
    case 'easy run':
      return 'easy_run';
    case 'long run':
      return 'long_run';
    case 'intervals':
    case 'interval':
      return 'interval';
    case 'tempo':
      return 'tempo';
    case 'threshold':
      return 'threshold';
    case 'recovery run':
      return 'recovery_run';
    case 'swim':
      return 'swim';
    case 'strength':
      return 'strength';
    case 'race':
      return 'race';
    case 'rest':
      return 'rest';
    default:
      return 'easy_run';
  }
}

/**
 * Maps phase names to a TrainingBlock.
 */
function mapPhaseToBlock(phaseName: string): TrainingBlock {
  const lower = phaseName.toLowerCase();
  if (lower.includes('base') || lower.includes('aerobic')) return 'base';
  if (lower.includes('tempo') || lower.includes('development')) return 'build';
  if (lower.includes('race-specific') || lower.includes('race specific')) return 'peak';
  if (lower.includes('peak') || lower.includes('taper') || lower.includes('race week')) return 'taper';
  return 'base';
}

/**
 * Extracts pace target from session description/notes.
 * Looks for patterns like "3:55/km", "@ 3:38/km", etc.
 */
function extractPaceTarget(description: string, notes: string): PaceTarget | undefined {
  const combined = `${description} ${notes}`;
  const paceRegex = /(\d):(\d{2})\/km/g;
  const paces: number[] = [];

  let match;
  while ((match = paceRegex.exec(combined)) !== null) {
    const minutes = parseInt(match[1]);
    const seconds = parseInt(match[2]);
    paces.push(minutes * 60 + seconds);
  }

  if (paces.length === 0) return undefined;
  if (paces.length === 1) {
    return { minPaceSecondsPerKm: paces[0] - 5, maxPaceSecondsPerKm: paces[0] + 5 };
  }
  return {
    minPaceSecondsPerKm: Math.min(...paces),
    maxPaceSecondsPerKm: Math.max(...paces),
  };
}

/**
 * Parses the "Intervals / Structure" column into IntervalStep[].
 * Format: parts separated by pipe (|).
 * Examples:
 *   "WU: 2km@easy | 6x800m@3:40/km | 90s jog rec | CD: 2km@easy"
 *   "WU: 2km@easy | 2x2km@threshold-feel | 2.5min jog rec | CD: 2km@easy"
 *   "WU: 2km@easy | 8km@3:47/km | CD: 2km@easy"
 *
 * Returns structured steps for the FIT export.
 */
function parseIntervalsStructure(structure: string): IntervalStep[] {
  if (!structure || structure.trim() === '') return [];

  const parts = structure.split('|').map(p => p.trim()).filter(p => p.length > 0);
  const steps: IntervalStep[] = [];

  for (const part of parts) {
    const lower = part.toLowerCase();

    // Warm-up: "WU: 2km@easy"
    if (lower.startsWith('wu:') || lower.startsWith('warm')) {
      const distMatch = part.match(/(\d+\.?\d*)\s*km/i);
      const paceMatch = part.match(/(\d):(\d{2})\/km/);
      const step: IntervalStep = {
        type: 'work',
        distanceMeters: distMatch ? Math.round(parseFloat(distMatch[1]) * 1000) : 2000,
      };
      if (paceMatch) {
        const pace = parseInt(paceMatch[1]) * 60 + parseInt(paceMatch[2]);
        step.paceTarget = { minPaceSecondsPerKm: pace - 10, maxPaceSecondsPerKm: pace + 10 };
      }
      steps.push(step);
      continue;
    }

    // Cool-down: "CD: 2km@easy"
    if (lower.startsWith('cd:') || lower.startsWith('cool')) {
      const distMatch = part.match(/(\d+\.?\d*)\s*km/i);
      const paceMatch = part.match(/(\d):(\d{2})\/km/);
      const step: IntervalStep = {
        type: 'work',
        distanceMeters: distMatch ? Math.round(parseFloat(distMatch[1]) * 1000) : 2000,
      };
      if (paceMatch) {
        const pace = parseInt(paceMatch[1]) * 60 + parseInt(paceMatch[2]);
        step.paceTarget = { minPaceSecondsPerKm: pace - 10, maxPaceSecondsPerKm: pace + 10 };
      }
      steps.push(step);
      continue;
    }

    // Recovery/rest: "90s jog rec", "2.5min jog rec", "2min jog rec", "75s jog rec"
    if (lower.includes('rec') || lower.includes('rest') || lower.includes('recovery')) {
      const secMatch = part.match(/(\d+\.?\d*)\s*s/i);
      const minMatch = part.match(/(\d+\.?\d*)\s*min/i);
      let durationSeconds = 90; // default
      if (secMatch) {
        durationSeconds = Math.round(parseFloat(secMatch[1]));
      } else if (minMatch) {
        durationSeconds = Math.round(parseFloat(minMatch[1]) * 60);
      }
      steps.push({
        type: 'rest',
        durationSeconds,
      });
      continue;
    }

    // Work intervals: "6x800m@3:40/km", "2x2km@threshold-feel", "4x2.5km@3:53/km", "8km@3:47/km"
    const repMatch = part.match(/(\d+)\s*x\s*(\d+\.?\d*)\s*(m|km)/i);
    const singleDistMatch = part.match(/^(\d+\.?\d*)\s*(m|km)@/i);
    const paceMatch = part.match(/(\d):(\d{2})\/km/);

    if (repMatch) {
      // Repeated intervals: "6x800m@3:40/km"
      const reps = parseInt(repMatch[1]);
      const dist = parseFloat(repMatch[2]);
      const unit = repMatch[3].toLowerCase();
      const distanceMeters = unit === 'km' ? Math.round(dist * 1000) : Math.round(dist);

      const step: IntervalStep = {
        type: 'work',
        distanceMeters,
        repetitions: reps,
      };

      if (paceMatch) {
        const pace = parseInt(paceMatch[1]) * 60 + parseInt(paceMatch[2]);
        step.paceTarget = { minPaceSecondsPerKm: pace - 5, maxPaceSecondsPerKm: pace + 5 };
      }

      steps.push(step);
    } else if (singleDistMatch) {
      // Single continuous block: "8km@3:47/km"
      const dist = parseFloat(singleDistMatch[1]);
      const unit = singleDistMatch[2].toLowerCase();
      const distanceMeters = unit === 'km' ? Math.round(dist * 1000) : Math.round(dist);

      const step: IntervalStep = {
        type: 'work',
        distanceMeters,
        repetitions: 1,
      };

      if (paceMatch) {
        const pace = parseInt(paceMatch[1]) * 60 + parseInt(paceMatch[2]);
        step.paceTarget = { minPaceSecondsPerKm: pace - 5, maxPaceSecondsPerKm: pace + 5 };
      }

      steps.push(step);
    }
  }

  return steps;
}

/**
 * Generates a session title from the available CSV data.
 * Combines session type, distance, and key interval info.
 */
function generateSessionTitle(
  sessionType: string,
  distanceKm: number | undefined,
  intervalsStructure: string,
  notes: string
): string {
  const type = sessionType.trim();
  const parts: string[] = [];

  // Start with session type
  parts.push(type);

  // Add distance
  if (distanceKm) {
    parts.push(`${distanceKm}km`);
  }

  // Add key interval info if available
  if (intervalsStructure) {
    // Extract the main work portion (not WU/CD/rec)
    const workParts = intervalsStructure.split('|')
      .map(p => p.trim())
      .filter(p => {
        const lower = p.toLowerCase();
        return !lower.startsWith('wu:') && !lower.startsWith('cd:') &&
               !lower.startsWith('warm') && !lower.startsWith('cool') &&
               !lower.includes('rec') && !lower.includes('rest') &&
               !lower.includes('recovery');
      });

    if (workParts.length > 0) {
      parts.push('–');
      parts.push(workParts.join(' + '));
    }
  }

  return parts.join(' ');
}

/**
 * Parses distance string. Supports:
 * - New format: plain number like "14", "21.1"
 * - Legacy format: "14 km", "~15 km w/ warm-up/cool-down", "21.1 km"
 */
function parseDistance(distanceStr: string): number | undefined {
  if (!distanceStr) return undefined;
  // Try plain number first (new format)
  const plainNum = parseFloat(distanceStr);
  if (!isNaN(plainNum) && plainNum > 0) return plainNum;
  // Legacy format with "km" suffix
  const match = distanceStr.match(/~?(\d+\.?\d*)\s*km/);
  if (match) return parseFloat(match[1]);
  return undefined;
}

/**
 * Estimates duration in minutes from distance and session type.
 */
function estimateDuration(distanceKm: number | undefined, sessionType: SessionType): number {
  if (!distanceKm) {
    switch (sessionType) {
      case 'easy_run': return 60;
      case 'long_run': return 100;
      case 'interval': return 70;
      case 'tempo': return 60;
      case 'threshold': return 65;
      case 'race': return 80;
      default: return 60;
    }
  }

  // Estimate based on typical paces
  switch (sessionType) {
    case 'easy_run':
    case 'recovery_run':
      return Math.round(distanceKm * 4.75); // ~4:45/km
    case 'long_run':
      return Math.round(distanceKm * 4.8); // ~4:48/km
    case 'interval':
    case 'threshold':
    case 'tempo':
      return Math.round(distanceKm * 4.5); // includes warm-up/cool-down
    case 'race':
      return Math.round(distanceKm * 3.8); // race pace ~3:47/km
    default:
      return Math.round(distanceKm * 5);
  }
}

/** Phase color palette */
const PHASE_COLORS = [
  '#3b82f6', // blue - base
  '#f59e0b', // amber - tempo development
  '#ef4444', // red - race specific
  '#8b5cf6', // purple - peak/taper
  '#10b981', // green - race week
  '#6366f1', // indigo - recovery
];

/**
 * Gets the Sunday (start of week) for a given ISO date string.
 */
function getSundayOfWeek(dateStr: string): string {
  const date = new Date(dateStr + 'T00:00:00');
  date.setDate(date.getDate() - date.getDay());
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Gets the Saturday (end of week) for a given ISO date string.
 */
function getSaturdayOfWeek(dateStr: string): string {
  const date = new Date(dateStr + 'T00:00:00');
  date.setDate(date.getDate() + (6 - date.getDay()));
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Extracts a short name from a phase string.
 * "Phase 1 – Aerobic Base Rebuild" → "Aerobic Base"
 * "Phase 2 – Tempo Development" → "Tempo Development"
 */
function getPhaseShortName(phaseName: string): string {
  const dashIndex = phaseName.indexOf('–');
  if (dashIndex >= 0) {
    return phaseName.substring(dashIndex + 1).trim();
  }
  return phaseName;
}

/**
 * Parses a CSV training plan file and returns a TrainingPlan object.
 */
export function parseTrainingPlanCsv(csvText: string): TrainingPlan {
  const rows = parseCsvRows(csvText);
  if (rows.length === 0) {
    throw new Error('CSV file is empty or has no data rows');
  }

  // Group rows by week
  const weekGroups = new Map<string, CsvRow[]>();
  for (const row of rows) {
    if (!row.week) continue;
    const existing = weekGroups.get(row.week) || [];
    existing.push(row);
    weekGroups.set(row.week, existing);
  }

  // Extract phases
  const phaseMap = new Map<string, { rows: CsvRow[]; weekNumbers: number[] }>();
  let weekNum = 0;
  for (const [weekKey, weekRows] of weekGroups) {
    weekNum++;
    const phaseName = weekRows[0]?.phase || 'Unknown';
    const existing = phaseMap.get(phaseName) || { rows: [], weekNumbers: [] };
    existing.rows.push(...weekRows);
    existing.weekNumbers.push(weekNum);
    phaseMap.set(phaseName, existing);
  }

  // Build phases
  const phases: TrainingPhase[] = [];
  let colorIndex = 0;
  for (const [phaseName, phaseData] of phaseMap) {
    const phaseDates = phaseData.rows
      .map((r) => parseDate(r.date))
      .filter((d) => d !== '');

    if (phaseDates.length === 0) continue;

    phases.push({
      id: uuidv4(),
      name: phaseName,
      shortName: getPhaseShortName(phaseName),
      startDate: getSundayOfWeek(phaseDates[0]),
      endDate: getSaturdayOfWeek(phaseDates[phaseDates.length - 1]),
      weekNumbers: phaseData.weekNumbers,
      color: PHASE_COLORS[colorIndex % PHASE_COLORS.length],
    });
    colorIndex++;
  }

  // Build weeks and sessions
  const weeks: WeekPlan[] = [];
  let raceDate = '';
  weekNum = 0;

  for (const [, weekRows] of weekGroups) {
    weekNum++;
    const phaseName = weekRows[0]?.phase || '';
    const trainingBlock = mapPhaseToBlock(phaseName);
    const isRecovery = phaseName.toLowerCase().includes('recovery');

    const weekDates = weekRows.map((r) => parseDate(r.date)).filter((d) => d !== '');
    // Compute Sunday–Saturday boundaries from the first date in this week
    const firstDate = weekDates[0] || '';
    const startDate = firstDate ? getSundayOfWeek(firstDate) : '';
    const endDate = firstDate ? getSaturdayOfWeek(firstDate) : '';

    const sessions: Session[] = [];

    for (const row of weekRows) {
      const csvType = row.sessionType.toUpperCase();
      if (csvType === 'REST') continue; // Skip rest days

      const sessionType = mapSessionType(row.sessionType);
      const isoDate = parseDate(row.date);
      if (!isoDate) continue;

      const distance = parseDistance(row.distance);
      const paceTarget = extractPaceTarget(row.intervalsStructure, row.notes);
      const intervalSteps = parseIntervalsStructure(row.intervalsStructure);

      if (sessionType === 'race') {
        raceDate = isoDate;
      }

      // Generate a meaningful title from all available data
      const title = generateSessionTitle(row.sessionType, distance, row.intervalsStructure, row.notes);

      // Build the session
      const session: Session = {
        id: uuidv4(),
        type: sessionType,
        title,
        description: row.notes || undefined,
        durationMinutes: estimateDuration(distance, sessionType),
        estimatedDistanceKm: distance,
        paceTarget,
        isCompleted: false,
        originalDate: isoDate,
        scheduledDate: isoDate,
        weekNumber: weekNum,
        trainingBlock,
      };

      // Add structured steps for interval/threshold/tempo sessions
      if (intervalSteps.length > 0) {
        session.steps = intervalSteps;
      }

      sessions.push(session);
    }

    weeks.push({
      weekNumber: weekNum,
      startDate,
      endDate,
      trainingBlock,
      isRecoveryWeek: isRecovery,
      isLimitedPeriod: false,
      targetVolumeKm: sessions.reduce((sum, s) => sum + (s.estimatedDistanceKm || 0), 0),
      sessions,
    });
  }

  // If no race date found, use the last date in the plan
  if (!raceDate && weeks.length > 0) {
    raceDate = weeks[weeks.length - 1].endDate;
  }

  const now = new Date().toISOString();

  return {
    id: uuidv4(),
    raceDate,
    startDate: weeks[0]?.startDate || now.split('T')[0],
    weeks,
    phases,
    goalPace: 'sub 1:20:00',
    goalPaceSecondsPerKm: 227, // 3:47/km for 21.1km in 1:19:xx
    createdAt: now,
    lastModifiedAt: now,
    version: 1,
  };
}

import type { Session, TrainingPlan } from '../types/index';

/**
 * ICS event representation for a training session.
 */
export interface ICSEvent {
  uid: string;
  dtstart: string; // YYYYMMDD format
  dtend: string;
  summary: string;
  description: string;
  duration: string; // ISO 8601 duration e.g. PT60M
}

/**
 * Convert a Session to an ICS event object.
 * Maps session fields to RFC 5545 VEVENT properties.
 */
export function sessionToICSEvent(session: Session): ICSEvent {
  // Convert scheduledDate (ISO format YYYY-MM-DD) to YYYYMMDD
  const dtstart = session.scheduledDate.replace(/-/g, '');

  // Compute dtend by adding durationMinutes to the start date
  // For all-day-style events we just use the same date
  const dtend = dtstart;

  // Build description from session details
  const descriptionParts: string[] = [];
  if (session.description) {
    descriptionParts.push(session.description);
  }
  if (session.estimatedDistanceKm) {
    descriptionParts.push(`Distance: ${session.estimatedDistanceKm}km`);
  }
  descriptionParts.push(`Type: ${session.type}`);
  descriptionParts.push(`Block: ${session.trainingBlock}`);

  return {
    uid: `${session.id}@training-plan`,
    dtstart,
    dtend,
    summary: session.title,
    description: descriptionParts.join('\\n'),
    duration: `PT${session.durationMinutes}M`,
  };
}

/**
 * Generate a valid RFC 5545 VCALENDAR string with VEVENT blocks
 * for all future sessions in the training plan.
 *
 * @param plan - The training plan to export
 * @param today - Today's date in YYYY-MM-DD format, used to filter future sessions
 * @returns A valid .ics file content string
 */
export function generateICS(plan: TrainingPlan, today: string): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Training Plan//Half Marathon Planner//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  // Collect all future sessions across all weeks
  const futureSessions: Session[] = [];
  for (const week of plan.weeks) {
    for (const session of week.sessions) {
      if (session.scheduledDate >= today) {
        futureSessions.push(session);
      }
    }
  }

  // Generate a VEVENT block for each future session
  for (const session of futureSessions) {
    const event = sessionToICSEvent(session);
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${event.uid}`);
    lines.push(`DTSTART;VALUE=DATE:${event.dtstart}`);
    lines.push(`DURATION:${event.duration}`);
    lines.push(`SUMMARY:${event.summary}`);
    lines.push(`DESCRIPTION:${event.description}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');

  return lines.join('\r\n');
}

/**
 * Trigger a browser file download of the ICS content.
 *
 * @param icsContent - The generated .ics file content
 * @param planId - The plan ID used in the filename
 */
export function downloadICSFile(icsContent: string, planId: string): void {
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `training-plan-${planId}.ics`;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  URL.revokeObjectURL(url);
}

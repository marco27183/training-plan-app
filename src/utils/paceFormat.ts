/**
 * Pace formatting utilities for converting between seconds per km
 * and human-readable "M:SS" format.
 */

/**
 * Formats a pace value in seconds per km to "M:SS" string format.
 *
 * @param secondsPerKm - Pace in seconds per kilometer (must be >= 0)
 * @returns Formatted pace string in "M:SS" format (e.g., 235 → "3:55")
 */
export function formatPace(secondsPerKm: number): string {
  if (secondsPerKm < 0) {
    throw new Error('Pace must be a non-negative number');
  }

  const totalSeconds = Math.round(secondsPerKm);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

/**
 * Parses a pace string in "M:SS" format back to seconds per km.
 *
 * @param formatted - Pace string in "M:SS" format (e.g., "3:55")
 * @returns Pace in seconds per kilometer (e.g., 235)
 */
export function parsePace(formatted: string): number {
  const match = formatted.match(/^(\d+):([0-5]\d)$/);

  if (!match) {
    throw new Error(
      `Invalid pace format: "${formatted}". Expected "M:SS" where M is minutes and SS is 00-59.`
    );
  }

  const minutes = parseInt(match[1], 10);
  const seconds = parseInt(match[2], 10);

  return minutes * 60 + seconds;
}

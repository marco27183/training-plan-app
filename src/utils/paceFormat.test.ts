import { describe, it, expect } from 'vitest';
import { formatPace, parsePace } from './paceFormat';

describe('formatPace', () => {
  it('formats 235 seconds as "3:55"', () => {
    expect(formatPace(235)).toBe('3:55');
  });

  it('formats 300 seconds as "5:00"', () => {
    expect(formatPace(300)).toBe('5:00');
  });

  it('formats 270 seconds as "4:30"', () => {
    expect(formatPace(270)).toBe('4:30');
  });

  it('formats 0 seconds as "0:00"', () => {
    expect(formatPace(0)).toBe('0:00');
  });

  it('formats 60 seconds as "1:00"', () => {
    expect(formatPace(60)).toBe('1:00');
  });

  it('formats 61 seconds as "1:01"', () => {
    expect(formatPace(61)).toBe('1:01');
  });

  it('formats large values correctly (600 seconds = "10:00")', () => {
    expect(formatPace(600)).toBe('10:00');
  });

  it('rounds fractional seconds', () => {
    expect(formatPace(235.4)).toBe('3:55');
    expect(formatPace(235.6)).toBe('3:56');
  });

  it('throws for negative values', () => {
    expect(() => formatPace(-1)).toThrow('Pace must be a non-negative number');
  });
});

describe('parsePace', () => {
  it('parses "3:55" to 235 seconds', () => {
    expect(parsePace('3:55')).toBe(235);
  });

  it('parses "5:00" to 300 seconds', () => {
    expect(parsePace('5:00')).toBe(300);
  });

  it('parses "4:30" to 270 seconds', () => {
    expect(parsePace('4:30')).toBe(270);
  });

  it('parses "0:00" to 0 seconds', () => {
    expect(parsePace('0:00')).toBe(0);
  });

  it('parses "10:00" to 600 seconds', () => {
    expect(parsePace('10:00')).toBe(600);
  });

  it('parses "1:01" to 61 seconds', () => {
    expect(parsePace('1:01')).toBe(61);
  });

  it('throws for invalid format (missing colon)', () => {
    expect(() => parsePace('355')).toThrow('Invalid pace format');
  });

  it('throws for invalid format (seconds > 59)', () => {
    expect(() => parsePace('3:60')).toThrow('Invalid pace format');
  });

  it('throws for invalid format (non-numeric)', () => {
    expect(() => parsePace('a:bc')).toThrow('Invalid pace format');
  });

  it('throws for empty string', () => {
    expect(() => parsePace('')).toThrow('Invalid pace format');
  });
});

describe('formatPace and parsePace round-trip', () => {
  const testValues = [0, 60, 61, 120, 210, 235, 270, 300, 310, 360, 600];

  it.each(testValues)('round-trips correctly for %i seconds', (seconds) => {
    expect(parsePace(formatPace(seconds))).toBe(seconds);
  });
});

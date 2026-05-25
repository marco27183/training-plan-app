import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { truncateNotes } from './SessionNotesPreview';

// Feature: training-lifecycle-management, Property 17: Session notes truncation

describe('Property 17: Session notes truncation', { timeout: 120000 }, () => {
  test.prop(
    [fc.string({ minLength: 0, maxLength: 50 })],
    { numRuns: 100 }
  )(
    'truncateNotes returns the full string when length <= 50',
    (notes) => {
      const result = truncateNotes(notes);
      expect(result).toBe(notes);
    }
  );

  test.prop(
    [fc.string({ minLength: 51, maxLength: 500 })],
    { numRuns: 100 }
  )(
    'truncateNotes returns the first 50 chars + "..." when length > 50',
    (notes) => {
      const result = truncateNotes(notes);
      expect(result).toBe(notes.slice(0, 50) + '...');
    }
  );

  // **Validates: Requirements 10.1**
});

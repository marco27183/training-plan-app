import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SessionNotesPreview, truncateNotes } from './SessionNotesPreview';

describe('SessionNotesPreview', () => {
  it('renders nothing when notes is undefined', () => {
    const { container } = render(<SessionNotesPreview notes={undefined} />);
    expect(container.innerHTML).toBe('');
  });

  it('renders nothing when notes is empty string', () => {
    const { container } = render(<SessionNotesPreview notes="" />);
    expect(container.innerHTML).toBe('');
  });

  it('renders notes icon and full text when notes <= 50 chars', () => {
    const shortNotes = 'Felt great today, easy pace throughout.';
    render(<SessionNotesPreview notes={shortNotes} />);

    expect(screen.getByText('📝')).toBeInTheDocument();
    expect(screen.getByText(shortNotes)).toBeInTheDocument();
  });

  it('renders truncated text with ellipsis when notes > 50 chars', () => {
    const longNotes = 'This is a very long note that exceeds fifty characters and should be truncated with dots';
    render(<SessionNotesPreview notes={longNotes} />);

    const expectedTruncated = longNotes.slice(0, 50) + '...';
    expect(screen.getByText(expectedTruncated)).toBeInTheDocument();
  });

  it('calls onShowFull when clicked', () => {
    const onShowFull = vi.fn();
    render(<SessionNotesPreview notes="Some notes" onShowFull={onShowFull} />);

    const button = screen.getByRole('button');
    fireEvent.click(button);

    expect(onShowFull).toHaveBeenCalledTimes(1);
  });

  it('has accessible aria-label for short notes', () => {
    const notes = 'Quick easy run';
    render(<SessionNotesPreview notes={notes} />);

    const button = screen.getByRole('button');
    expect(button).toHaveAttribute('aria-label', `Session notes: ${notes}`);
  });

  it('has accessible aria-label for truncated notes', () => {
    const longNotes = 'This is a very long note that exceeds fifty characters and should be truncated';
    render(<SessionNotesPreview notes={longNotes} />);

    const button = screen.getByRole('button');
    const truncated = longNotes.slice(0, 50) + '...';
    expect(button).toHaveAttribute(
      'aria-label',
      `Session notes preview: ${truncated} Click to view full notes.`
    );
  });

  it('renders as a button element for accessibility', () => {
    render(<SessionNotesPreview notes="Test notes" />);
    expect(screen.getByRole('button')).toBeInTheDocument();
  });
});

describe('truncateNotes', () => {
  it('returns full string when length <= 50', () => {
    const short = 'Hello world';
    expect(truncateNotes(short)).toBe(short);
  });

  it('returns exactly 50 chars when length is 50', () => {
    const exact = 'a'.repeat(50);
    expect(truncateNotes(exact)).toBe(exact);
  });

  it('truncates and appends ... when length > 50', () => {
    const long = 'a'.repeat(60);
    expect(truncateNotes(long)).toBe('a'.repeat(50) + '...');
  });

  it('respects custom maxLength', () => {
    const text = 'Hello world, this is a test';
    expect(truncateNotes(text, 10)).toBe('Hello worl...');
  });
});

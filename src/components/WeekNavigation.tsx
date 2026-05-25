interface WeekNavigationProps {
  currentWeekNumber: number;
  totalWeeks: number;
  onPrevious: () => void;
  onNext: () => void;
}

export function WeekNavigation({
  currentWeekNumber,
  totalWeeks,
  onPrevious,
  onNext,
}: WeekNavigationProps) {
  return (
    <div className="week-navigation">
      <button
        className="week-navigation__btn"
        onClick={onPrevious}
        disabled={currentWeekNumber <= 1}
        aria-label="Previous week"
      >
        ‹
      </button>
      <button
        className="week-navigation__btn"
        onClick={onNext}
        disabled={currentWeekNumber >= totalWeeks}
        aria-label="Next week"
      >
        ›
      </button>
    </div>
  );
}

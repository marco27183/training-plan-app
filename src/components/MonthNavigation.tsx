interface MonthNavigationProps {
  year: number;
  month: number; // 0-indexed
  canGoBack: boolean;
  canGoForward: boolean;
  onPrevious: () => void;
  onNext: () => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function MonthNavigation({
  year,
  month,
  canGoBack,
  canGoForward,
  onPrevious,
  onNext,
}: MonthNavigationProps) {
  const label = `${MONTH_NAMES[month]} ${year}`;

  return (
    <div className="month-navigation">
      <button
        className="month-navigation__btn"
        onClick={onPrevious}
        disabled={!canGoBack}
        aria-label="Previous month"
      >
        ‹
      </button>
      <span className="month-navigation__label">{label}</span>
      <button
        className="month-navigation__btn"
        onClick={onNext}
        disabled={!canGoForward}
        aria-label="Next month"
      >
        ›
      </button>
    </div>
  );
}

import type { GoalLikelihood } from '../types/index';

interface GoalLikelihoodCardProps {
  likelihood: GoalLikelihood;
  goalPace?: string;
}

function getGaugeColor(percentage: number): string {
  if (percentage >= 75) return '#10b981'; // green
  if (percentage >= 50) return '#f59e0b'; // amber
  if (percentage >= 25) return '#f97316'; // orange
  return '#ef4444'; // red
}

function getConfidenceLabel(confidence: 'low' | 'medium' | 'high'): string {
  switch (confidence) {
    case 'low': return 'Low confidence (need more data)';
    case 'medium': return 'Medium confidence';
    case 'high': return 'High confidence';
  }
}

export function GoalLikelihoodCard({ likelihood, goalPace }: GoalLikelihoodCardProps) {
  const color = getGaugeColor(likelihood.percentage);

  return (
    <section className="goal-likelihood" aria-label="Goal likelihood">
      <h2 className="goal-likelihood__title">
        Goal: {goalPace || 'Sub 1:20 HM'}
      </h2>

      <div className="goal-likelihood__gauge">
        <div className="goal-likelihood__circle">
          <svg viewBox="0 0 100 100" className="goal-likelihood__svg">
            <circle
              cx="50"
              cy="50"
              r="42"
              fill="none"
              stroke="#e5e7eb"
              strokeWidth="8"
            />
            <circle
              cx="50"
              cy="50"
              r="42"
              fill="none"
              stroke={color}
              strokeWidth="8"
              strokeDasharray={`${likelihood.percentage * 2.64} 264`}
              strokeLinecap="round"
              transform="rotate(-90 50 50)"
            />
          </svg>
          <div className="goal-likelihood__percentage">
            <span className="goal-likelihood__number">{likelihood.percentage}</span>
            <span className="goal-likelihood__percent">%</span>
          </div>
        </div>
        <p className="goal-likelihood__confidence">
          {getConfidenceLabel(likelihood.confidence)}
        </p>
      </div>

      <div className="goal-likelihood__factors">
        {likelihood.factors.map((factor) => (
          <div key={factor.name} className="goal-likelihood__factor">
            <div className="goal-likelihood__factor-header">
              <span className="goal-likelihood__factor-name">{factor.name}</span>
              <span className="goal-likelihood__factor-score">
                {Math.round(factor.score * 100)}%
              </span>
            </div>
            <div className="goal-likelihood__factor-bar-bg">
              <div
                className="goal-likelihood__factor-bar"
                style={{
                  width: `${factor.score * 100}%`,
                  backgroundColor: getGaugeColor(factor.score * 100),
                }}
              />
            </div>
            <p className="goal-likelihood__factor-desc">{factor.description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

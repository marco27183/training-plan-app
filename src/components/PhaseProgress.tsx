import type { TrainingPhase, TrainingPlan } from '../types/index';

interface PhaseProgressProps {
  plan: TrainingPlan;
  today: string;
}

function getPhaseStatus(phase: TrainingPhase, today: string): 'completed' | 'active' | 'upcoming' {
  if (today > phase.endDate) return 'completed';
  if (today >= phase.startDate && today <= phase.endDate) return 'active';
  return 'upcoming';
}

function getPhaseCompletion(plan: TrainingPlan, phase: TrainingPhase): { percentage: number; completed: number; total: number } | 'just_started' {
  const allPhaseSessions = plan.weeks
    .filter((w) => phase.weekNumbers.includes(w.weekNumber))
    .flatMap((w) => w.sessions);

  if (allPhaseSessions.length === 0) return 'just_started';

  const completed = allPhaseSessions.filter((s) => s.isCompleted).length;
  const total = allPhaseSessions.length;
  return { percentage: Math.round((completed / total) * 100), completed, total };
}

function getPhaseTimeProgress(phase: TrainingPhase, today: string): number {
  const start = new Date(phase.startDate + 'T00:00:00').getTime();
  const end = new Date(phase.endDate + 'T00:00:00').getTime();
  const now = new Date(today + 'T00:00:00').getTime();

  if (now <= start) return 0;
  if (now >= end) return 100;

  return Math.round(((now - start) / (end - start)) * 100);
}

export function PhaseProgress({ plan, today }: PhaseProgressProps) {
  const phases = plan.phases;
  if (!phases || phases.length === 0) return null;

  return (
    <section className="phase-progress" aria-label="Training phases">
      <h2 className="phase-progress__title">Training Phases</h2>
      <div className="phase-progress__timeline">
        {phases.map((phase) => {
          const status = getPhaseStatus(phase, today);
          const completion = getPhaseCompletion(plan, phase);
          const timeProgress = getPhaseTimeProgress(phase, today);

          return (
            <div
              key={phase.id}
              className={`phase-progress__phase phase-progress__phase--${status}`}
            >
              <div className="phase-progress__header">
                <span
                  className="phase-progress__dot"
                  style={{ backgroundColor: phase.color }}
                />
                <span className="phase-progress__name">{phase.shortName}</span>
                {status === 'active' && (
                  <span className="phase-progress__badge">Active</span>
                )}
                {status === 'completed' && (
                  <span className="phase-progress__badge phase-progress__badge--done">Done</span>
                )}
              </div>

              <div className="phase-progress__bar-container">
                <div
                  className="phase-progress__bar"
                  style={{
                    width: `${status === 'completed' ? 100 : timeProgress}%`,
                    backgroundColor: phase.color,
                    opacity: status === 'upcoming' ? 0.3 : 1,
                  }}
                />
              </div>

              <div className="phase-progress__stats">
                <span className="phase-progress__weeks">
                  {phase.weekNumbers.length} weeks
                </span>
                {status !== 'upcoming' && (
                  <span className="phase-progress__completion">
                    {completion === 'just_started'
                      ? 'Just started'
                      : `${completion.completed}/${completion.total} sessions done (${completion.percentage}%)`}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

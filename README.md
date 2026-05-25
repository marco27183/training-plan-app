# Training Plan App

A progressive web app for planning, tracking, and analyzing half marathon training. Built for a sub-1:20 half marathon goal with periodized training blocks, smart scheduling, and Garmin integration.

## Features

- **Plan generation** — Automatically generates an 18-week periodized plan (base → build → peak → taper) with progressive overload for intervals, tempo/threshold runs, long runs, and easy runs
- **Multi-plan support** — Manage multiple training plans with visibility toggles
- **Dashboard** — Today's sessions, upcoming schedule, training load indicator, weekly volume chart, goal likelihood estimation, and phase progress
- **Week and month views** — Calendar-based plan visualization with drag-and-drop session reordering
- **Session detail** — Per-session view with pace targets, interval structure, notes, and completion tracking
- **Statistics** — Charts for weekly mileage, HR trends, weight tracking, and custom metric selection
- **Garmin import** — Import activity data from Garmin Connect CSV exports
- **CSV import** — Load a structured training plan from CSV
- **Calendar export** — Export sessions to .ics for calendar integration
- **FIT export** — Export workout files compatible with Garmin devices
- **Health monitoring** — Track health inputs and detect injury risk
- **Injury mode** — Pause and adjust the plan when injured
- **Missed session advisor** — Suggests rescheduling options for skipped workouts
- **Undo support** — Revert recent changes
- **Offline-first** — PWA with IndexedDB storage and service worker caching
- **Dark/light theme** — Toggleable with system preference detection

## Tech Stack

- React 19 + TypeScript
- Vite (build tooling)
- React Router (navigation)
- Recharts (charts)
- @dnd-kit (drag and drop)
- IndexedDB via `idb` (offline storage)
- Workbox (service worker / PWA)
- Vitest + Testing Library + fast-check (testing)

## Getting Started

```bash
# Install dependencies
npm install

# Start dev server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server with HMR |
| `npm run build` | Type-check and build for production |
| `npm run preview` | Preview the production build |
| `npm run lint` | Run ESLint |
| `npm run test` | Run tests (single run) |
| `npm run test:watch` | Run tests in watch mode |
| `npm run test:coverage` | Run tests with coverage report |

## Project Structure

```
src/
├── components/     # React components (views, cards, panels, charts)
├── context/        # PlanContext (global state management via useReducer)
├── hooks/          # Custom hooks (online status detection)
├── services/       # Business logic (plan generation, storage, stats, exports)
├── assets/         # Static assets
└── main.tsx        # App entry point
```

## License

Private project — not licensed for redistribution.

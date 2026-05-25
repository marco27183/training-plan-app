import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { PlanProvider } from './context/PlanContext';
import { Layout } from './components/Layout';
import { DashboardView } from './components/DashboardView';
import { WeekView } from './components/WeekView';
import { MonthView } from './components/MonthView';
import { DetailView } from './components/DetailView';
import { StatsView } from './components/StatsView';
import { usePlan } from './context/PlanContext';

function PlanView() {
  const { state } = usePlan();

  if (state.viewMode === 'month') {
    return <MonthView />;
  }

  return <WeekView />;
}

function App() {
  return (
    <BrowserRouter basename="/training-plan-app">
      <PlanProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<DashboardView />} />
            <Route path="/week" element={<PlanView />} />
            <Route path="/detail/:sessionId" element={<DetailView />} />
            <Route path="/stats" element={<StatsView />} />
          </Route>
        </Routes>
      </PlanProvider>
    </BrowserRouter>
  );
}

export default App;

import { createRoot } from 'react-dom/client';
import type { ComponentType } from 'react';
import { usePathname } from './shims/navigation';
import { AppStateProvider } from '@/state/AppState';
import { Shell } from '@/components/Shell';
import Executive from '@/app/page';
import Schedule from '@/app/schedule/page';
import Risks from '@/app/risks/page';
import Dependencies from '@/app/dependencies/page';
import Simulator from '@/app/simulator/page';
import Recovery from '@/app/recovery/page';
import Control from '@/app/control/page';
import Report from '@/app/report/page';
import About from '@/app/about/page';
import Presentation from '@/app/presentation/page';

const ROUTES: Record<string, ComponentType> = {
  '/': Executive, '/schedule/': Schedule, '/risks/': Risks, '/dependencies/': Dependencies, '/simulator/': Simulator,
  '/recovery/': Recovery, '/control/': Control, '/report/': Report, '/about/': About, '/presentation/': Presentation,
};

function App() {
  const path = usePathname();
  const Page = ROUTES[path] ?? Executive;
  return (
    <AppStateProvider>
      <Shell><Page key={path} /></Shell>
    </AppStateProvider>
  );
}
createRoot(document.getElementById('root')!).render(<App />);

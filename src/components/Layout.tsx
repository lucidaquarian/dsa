import { Outlet } from 'react-router';
import { AlgorithmSidebar } from './AlgorithmSidebar';

export function Layout() {
  return (
    <div className="flex h-full flex-col lg:flex-row">
      <aside className="border-border bg-surface-alt/50 shrink-0 border-b lg:w-56 lg:border-r lg:border-b-0">
        <div className="border-border flex items-center gap-2 border-b px-3 py-2">
          <span className="text-lg">🌱</span>
          <span className="font-semibold">AlgoGarden</span>
        </div>
        <AlgorithmSidebar />
      </aside>
      <div className="min-h-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}

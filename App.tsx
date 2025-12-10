import React from 'react';
import { HandTrackingStage } from './components/HandTrackingStage';

const App: React.FC = () => {
  return (
    <div className="min-h-screen bg-slate-900 text-white selection:bg-cyan-500/30">
      {/* Header Overlay */}
      <header className="fixed top-0 left-0 w-full z-10 p-6 pointer-events-none">
        <div className="flex items-center justify-start pointer-events-auto">
          <h1 className="text-2xl font-bold text-cyan-400 animate-pulse drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
            试试对镜头比1，2，3，4～
          </h1>
        </div>
      </header>

      <main className="w-full h-screen">
        <HandTrackingStage />
      </main>
    </div>
  );
};

export default App;
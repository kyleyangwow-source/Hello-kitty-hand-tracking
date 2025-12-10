import React from 'react';

interface GeminiAnalysisPanelProps {
  analysis: string | null;
  isAnalyzing: boolean;
  onAnalyzeClick: () => void;
}

export const GeminiAnalysisPanel: React.FC<GeminiAnalysisPanelProps> = ({ 
  analysis, 
  isAnalyzing, 
  onAnalyzeClick 
}) => {
  return (
    <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2 w-full max-w-lg px-4 z-20">
      <div className="bg-slate-900/80 backdrop-blur-md border border-slate-700 rounded-2xl p-4 shadow-2xl flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xl">✨</span>
            <h3 className="font-semibold text-slate-100">Gemini Intelligence</h3>
          </div>
          <button
            onClick={onAnalyzeClick}
            disabled={isAnalyzing}
            className={`
              px-4 py-2 rounded-lg font-medium transition-all duration-200
              ${isAnalyzing 
                ? 'bg-slate-700 text-slate-400 cursor-not-allowed' 
                : 'bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 text-white shadow-lg hover:shadow-cyan-500/25'}
            `}
          >
            {isAnalyzing ? 'Analyzing...' : 'Analyze Gesture'}
          </button>
        </div>
        
        {analysis && (
          <div className="bg-slate-800/50 rounded-lg p-3 border border-slate-700/50 animate-fade-in">
            <p className="text-slate-200 text-sm leading-relaxed">
              <span className="text-cyan-400 font-bold mr-2">AI:</span>
              {analysis}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
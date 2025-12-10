import React from 'react';

interface LoadingSpinnerProps {
  message?: string;
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({ message }) => {
  return (
    <div className="flex flex-col items-center justify-center p-8 space-y-4 animate-fade-in">
      <div className="relative w-16 h-16">
        <div className="absolute top-0 left-0 w-full h-full border-4 border-cyan-500/30 rounded-full"></div>
        <div className="absolute top-0 left-0 w-full h-full border-4 border-cyan-400 rounded-full animate-spin border-t-transparent"></div>
      </div>
      {message && (
        <p className="text-cyan-100 text-lg font-medium tracking-wide">{message}</p>
      )}
    </div>
  );
};
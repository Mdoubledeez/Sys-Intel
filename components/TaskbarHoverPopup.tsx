
import React, { useState } from 'react';
import { ProcessInfo } from '../types';

interface TaskbarHoverPopupProps {
  processes: ProcessInfo[];
  isVisible: boolean;
}

const TaskbarHoverPopup: React.FC<TaskbarHoverPopupProps> = ({ processes, isVisible }) => {
  const [hoveredPid, setHoveredPid] = useState<number | null>(null);

  if (!isVisible) return null;

  const topProcesses = [...processes].sort((a, b) => b.cpu - a.cpu).slice(0, 5);

  return (
    <div className="absolute bottom-14 right-4 w-64 bg-[#0a0a0f]/95 border border-emerald-500/40 backdrop-blur-2xl rounded-lg p-3 shadow-[0_0_30px_rgba(16,185,129,0.2)] z-50 animate-in fade-in slide-in-from-bottom-2 duration-200 pointer-events-auto">
      <div className="flex items-center justify-between mb-3 border-b border-emerald-500/20 pb-2">
        <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest font-mono">Top Consumers</span>
        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_5px_#10b981]" />
      </div>
      
      <div className="space-y-2">
        {topProcesses.map((p) => (
          <div 
            key={p.pid} 
            className={`flex flex-col group p-1.5 rounded transition-all duration-200 cursor-default ${hoveredPid === p.pid ? 'bg-emerald-500/10' : ''}`}
            onMouseEnter={() => setHoveredPid(p.pid)}
            onMouseLeave={() => setHoveredPid(null)}
          >
            <div className="flex items-center justify-between">
              <div className="flex flex-col">
                <span className={`text-[11px] font-bold font-mono transition-colors ${hoveredPid === p.pid ? 'text-emerald-400' : 'text-slate-200'}`}>
                  {p.name}
                </span>
                <span className="text-[8px] text-slate-500 font-mono">PID: {p.pid}</span>
              </div>
              <div className="flex gap-3 text-right">
                <div className="flex flex-col">
                  <span className="text-[9px] text-emerald-500 font-bold font-mono">{p.cpu}%</span>
                  <span className="text-[7px] text-slate-600 uppercase font-bold">CPU</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[9px] text-cyan-500 font-bold font-mono">{p.mem}%</span>
                  <span className="text-[7px] text-slate-600 uppercase font-bold">MEM</span>
                </div>
              </div>
            </div>
            
            {/* Dynamic Hover Details */}
            {hoveredPid === p.pid && (
              <div className="mt-1.5 pt-1.5 border-t border-emerald-500/10 flex justify-between items-center animate-in slide-in-from-top-1 fade-in duration-200">
                <div className="flex items-center gap-1">
                   <span className="text-[7px] text-slate-500 font-mono uppercase font-bold">Owner:</span>
                   <span className={`text-[8px] font-mono font-bold ${p.user === 'root' ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {p.user}
                   </span>
                </div>
                <div className="flex items-center gap-1">
                   <span className="text-[7px] text-slate-500 font-mono uppercase font-bold">Status:</span>
                   <span className="text-[8px] text-slate-300 font-mono uppercase font-bold">
                    {p.status}
                   </span>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
      
      <div className="mt-3 pt-2 border-t border-white/5 text-center">
        <span className="text-[8px] text-slate-600 font-mono italic uppercase tracking-tighter">Click widget for AI detail view</span>
      </div>
    </div>
  );
};

export default TaskbarHoverPopup;

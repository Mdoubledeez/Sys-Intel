import React, { useState, useEffect } from 'react';
import { ProcessInfo, SecurityAnalysis } from '../types';
import { GoogleGenAI, Type } from "@google/genai";

interface ProcessTooltipProps {
  process: ProcessInfo | null;
  onKill?: (pid: number) => void;
  onFix?: (process: ProcessInfo) => Promise<void>;
}

const ProcessTooltip: React.FC<ProcessTooltipProps> = ({ process: proc, onKill, onFix }) => {
  const [analysis, setAnalysis] = useState<SecurityAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmKill, setConfirmKill] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);

  useEffect(() => {
    if (!proc) {
      setAnalysis(null);
      setConfirmKill(false);
      setCopySuccess(false);
      return;
    }

    const analyzeProcess = async () => {
      setLoading(true);
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        const response = await ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: `Analyze this specific process for potential security risks in a Linux (Parrot OS) environment. Context: ${JSON.stringify(proc)}`,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                riskScore: { type: Type.NUMBER, description: "0 to 100 security risk score" },
                findings: { type: Type.ARRAY, items: { type: Type.STRING } },
                recommendation: { type: Type.STRING }
              },
              required: ["riskScore", "findings", "recommendation"]
            }
          }
        });
        
        if (response.text) {
          setAnalysis(JSON.parse(response.text));
        }
      } catch (error) {
        console.error("AI Analysis failed", error);
      } finally {
        setLoading(false);
      }
    };

    const timer = setTimeout(analyzeProcess, 500);
    return () => clearTimeout(timer);
  }, [proc?.pid]); 

  const handleCopyPath = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (proc?.path) {
      navigator.clipboard.writeText(proc.path);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    }
  };

  const handleConfirmKill = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (proc && onKill) {
      onKill(proc.pid);
      setConfirmKill(false);
    }
  };

  if (!proc) return null;

  // Status Badge Styling Logic
  const getStatusStyles = (status: ProcessInfo['status']) => {
    switch (status) {
      case 'running':
        return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40 shadow-[0_0_8px_rgba(16,185,129,0.3)]';
      case 'sleeping':
        return 'bg-slate-500/20 text-slate-400 border-slate-500/40';
      case 'stopped':
        return 'bg-amber-500/20 text-amber-400 border-amber-500/40';
      case 'zombie':
        return 'bg-rose-500/20 text-rose-400 border-rose-500/40 animate-pulse';
      default:
        return 'bg-slate-500/10 text-slate-500 border-slate-500/20';
    }
  };

  return (
    <div 
      className="absolute bottom-16 right-4 w-80 bg-slate-900/98 border border-emerald-500/30 backdrop-blur-3xl rounded-lg p-5 shadow-[0_0_50px_rgba(0,0,0,0.5)] z-50 animate-in fade-in slide-in-from-bottom-2 duration-300 pointer-events-auto"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex justify-between items-start mb-4">
        <div className="flex flex-col">
          <h3 className="text-emerald-400 font-bold font-mono text-sm leading-tight uppercase">{proc.name}</h3>
          <span className="text-[9px] text-slate-500 font-mono tracking-tighter">PID: {proc.pid} | PPID: {proc.ppid}</span>
        </div>
        <div className={`text-[9px] px-2.5 py-1 rounded-full border font-black tracking-widest uppercase transition-all duration-300 ${getStatusStyles(proc.status)}`}>
          {proc.status}
        </div>
      </div>

      <div className="space-y-2.5 text-xs font-mono">
        <div className="flex justify-between border-b border-white/5 pb-1.5 items-center">
          <span className="text-slate-500 uppercase tracking-tighter">Owner:</span>
          <div className="flex items-center gap-1.5">
            {proc.user === 'root' && (
              <svg className="w-3 h-3 text-red-500" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M2.166 4.999A11.954 11.954 0 0010 1.944 11.954 11.954 0 0017.834 5c.11.65.166 1.32.166 2.001 0 5.225-3.34 9.67-8 11.317C5.34 16.67 2 12.225 2 7c0-.682.057-1.35.166-2.001zm11.541 3.708a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
              </svg>
            )}
            <span className={proc.user === 'root' ? 'text-red-500 font-black' : 'text-slate-300'}>
              {proc.user}
            </span>
          </div>
        </div>
        <div className="flex justify-between border-b border-white/5 pb-1.5">
          <span className="text-slate-500 uppercase tracking-tighter">Threads:</span>
          <span className="text-slate-300">{proc.threads}</span>
        </div>
        <div className="flex justify-between border-b border-white/5 pb-1.5">
          <span className="text-slate-500 uppercase tracking-tighter">CPU_Load:</span>
          <span className="text-slate-300 font-bold">{proc.cpu}%</span>
        </div>
        <div className="flex justify-between border-b border-white/5 pb-1.5">
          <span className="text-slate-500 uppercase tracking-tighter">Mem_Alloc:</span>
          <span className="text-slate-300 font-bold">{proc.mem}%</span>
        </div>
        <div className="flex flex-col gap-1 border-b border-white/5 pb-1.5">
          <div className="flex justify-between items-center">
            <span className="text-slate-500 uppercase tracking-tighter">Bin_Path:</span>
            <button 
              onClick={handleCopyPath}
              className={`text-[8px] px-1.5 py-0.5 rounded border transition-all duration-200 font-bold ${
                copySuccess 
                  ? 'bg-emerald-500 border-emerald-400 text-black' 
                  : 'bg-emerald-500/5 border-emerald-500/20 text-emerald-500/70 hover:bg-emerald-500/20 hover:text-emerald-400'
              }`}
            >
              {copySuccess ? 'COPIED!' : 'COPY'}
            </button>
          </div>
          <span className="text-slate-400 text-[10px] break-all bg-black/30 p-1.5 rounded border border-white/5">{proc.path}</span>
        </div>
        
        {proc.riskFlag && (
          <div className="mt-2 p-2.5 bg-amber-500/10 border border-amber-500/30 rounded text-amber-400 text-[9px] leading-relaxed shadow-[0_0_15px_rgba(245,158,11,0.1)]">
            <strong className="text-amber-500 block mb-0.5 font-bold uppercase tracking-widest">Audit_Alert:</strong> {proc.riskReason}
          </div>
        )}
      </div>

      <div className="mt-5 pt-4 border-t border-emerald-500/20">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
          <h4 className="text-[10px] uppercase tracking-widest text-emerald-500 font-black">AI Threat Intel</h4>
        </div>
        
        {loading ? (
          <div className="space-y-2">
            <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
               <div className="h-full bg-emerald-500/40 animate-[shimmer_2s_infinite] w-1/2" />
            </div>
            <div className="text-[9px] text-emerald-500 font-mono italic">Probing...</div>
          </div>
        ) : analysis ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-tighter">Risk Score:</span>
              <span className={`text-[11px] font-black ${analysis.riskScore > 50 ? 'text-rose-500' : 'text-emerald-400'}`}>
                {analysis.riskScore}/100
              </span>
            </div>
            <div className="text-[10.5px] text-slate-300 italic leading-relaxed bg-emerald-500/5 p-2 rounded border border-emerald-500/10">
              "{analysis.recommendation}"
            </div>
          </div>
        ) : (
          <div className="text-[10px] text-slate-600 italic">Probing process memory space...</div>
        )}
      </div>

      <div className="mt-5 flex gap-2">
        {confirmKill ? (
          <div className="flex w-full gap-2 animate-in zoom-in-95 duration-200">
            <button 
              onClick={handleConfirmKill}
              className="flex-1 py-2 bg-rose-500 text-white text-[10px] font-black uppercase rounded shadow-lg shadow-rose-500/20 active:scale-95 transition-all"
            >
              CONFIRM SIGKILL
            </button>
            <button 
              onClick={(e) => { e.stopPropagation(); setConfirmKill(false); }}
              className="px-4 py-2 bg-slate-800 border border-white/10 text-slate-300 text-[10px] font-bold uppercase rounded hover:text-white"
            >
              X
            </button>
          </div>
        ) : (
          <>
            <div className="flex-1 group relative">
              <button 
                onClick={(e) => { e.stopPropagation(); setConfirmKill(true); }}
                className="w-full py-2 bg-rose-500/10 border border-rose-500/40 text-rose-500 text-[10px] font-black uppercase rounded hover:bg-rose-500 hover:text-white transition-all flex items-center justify-center gap-2"
              >
                SIGKILL
              </button>
              {/* SIGKILL Tooltip */}
              <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 w-48 p-2 bg-slate-950 border border-rose-500/50 rounded shadow-xl pointer-events-none invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 z-[60]">
                <p className="text-[8px] text-rose-400 font-mono leading-tight text-center">
                  Forcefully terminate process (Signal 9). Unsaved data will be lost.
                </p>
                <div className="absolute top-full left-1/2 -translate-x-1/2 border-x-4 border-x-transparent border-t-4 border-t-rose-500/50"></div>
              </div>
            </div>

            <div className="group relative">
              <button 
                onClick={handleCopyPath}
                className="px-3 py-2 bg-emerald-500/10 border border-emerald-500/40 text-emerald-400 text-[10px] font-black uppercase rounded hover:bg-emerald-500 hover:text-white transition-all"
              >
                {copySuccess ? '✓' : 'PATH'}
              </button>
              {/* PATH Tooltip */}
              <div className="absolute bottom-full mb-2 right-0 w-40 p-2 bg-slate-950 border border-emerald-500/50 rounded shadow-xl pointer-events-none invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 z-[60]">
                <p className="text-[8px] text-emerald-400 font-mono leading-tight text-center">
                  Copy absolute binary path to system clipboard.
                </p>
                <div className="absolute top-full right-4 border-x-4 border-x-transparent border-t-4 border-t-emerald-500/50"></div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default ProcessTooltip;
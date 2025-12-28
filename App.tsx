
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ResourceData, ProcessInfo, SecurityAnalysis } from './types';
import { generateMockProcessList, getNextMetric } from './services/mockDataService';
import ResourceChart from './components/ResourceChart';
import ProcessTooltip from './components/ProcessTooltip';
import TaskbarHoverPopup from './components/TaskbarHoverPopup';
import { GoogleGenAI, Type } from "@google/genai";

const App: React.FC = () => {
  const [metrics, setMetrics] = useState<ResourceData[]>([]);
  const [processes, setProcesses] = useState<ProcessInfo[]>([]);
  const [hoveredProcess, setHoveredProcess] = useState<ProcessInfo | null>(null);
  const [selectedProcess, setSelectedProcess] = useState<ProcessInfo | null>(null);
  const [isTaskbarHovered, setIsTaskbarHovered] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  
  // Selection Analysis State
  const [analysis, setAnalysis] = useState<SecurityAnalysis | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  
  // Interactive State
  const [confirmingPid, setConfirmingPid] = useState<number | null>(null);
  const [isFixing, setIsFixing] = useState(false);
  const [isFixingAll, setIsFixingAll] = useState(false);
  const [fixResult, setFixResult] = useState<{ command: string; explanation: string } | null>(null);

  // Boost State
  const [isBoosting, setIsBoosting] = useState(false);
  const [lastBoostGains, setLastBoostGains] = useState<number | null>(null);

  // AI Filtering States
  const [isThreatHunterActive, setIsThreatHunterActive] = useState(false);
  const [viewMode, setViewMode] = useState<'all' | 'threats'>('all');
  const [isAuditing, setIsAuditing] = useState(false);
  const [isConfirmingThreatHunter, setIsConfirmingThreatHunter] = useState(false);
  const [lastAuditTime, setLastAuditTime] = useState<number>(0);
  
  // Ref to store audited PIDs to avoid redundant checks
  const auditedPidsRef = useRef<Set<number>>(new Set());

  // Initialize and Update Metrics
  useEffect(() => {
    const initialMetrics = Array.from({ length: 20 }, (_, i) => ({
      time: new Date(Date.now() - (20 - i) * 1000).toLocaleTimeString(),
      cpu: 15 + Math.random() * 10,
      mem: 35 + Math.random() * 5,
      freq: 1800 + Math.random() * 400
    }));
    setMetrics(initialMetrics);
    setProcesses(generateMockProcessList());

    const interval = setInterval(() => {
      setMetrics(prev => [...prev.slice(1), getNextMetric(prev)]);
      if (Math.random() > 0.95) {
        setProcesses(generateMockProcessList());
      }
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  // Deep Analysis for Selected Process
  useEffect(() => {
    if (!selectedProcess) {
      setAnalysis(null);
      setFixResult(null);
      return;
    }

    const analyzeSelected = async () => {
      setIsAnalyzing(true);
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        const response = await ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: `Deep security probe for PID ${selectedProcess.pid} (${selectedProcess.name}). Path: ${selectedProcess.path}. Context: User ${selectedProcess.user}, Status ${selectedProcess.status}. Identify specific Parrot OS vectors.`,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                riskScore: { type: Type.NUMBER },
                findings: { type: Type.ARRAY, items: { type: Type.STRING } },
                recommendation: { type: Type.STRING }
              },
              required: ["riskScore", "findings", "recommendation"]
            }
          }
        });
        if (response.text) setAnalysis(JSON.parse(response.text));
      } catch (e) {
        console.error("AI deep analysis failed", e);
      } finally {
        setIsAnalyzing(false);
      }
    };

    analyzeSelected();
  }, [selectedProcess?.pid]);

  // Action: Boost Memory
  const handleBoost = useCallback(() => {
    if (isBoosting) return;
    setIsBoosting(true);
    
    // Simulate cache purging and memory reclamation
    setTimeout(() => {
      const reclaimedPercent = 5 + Math.random() * 10;
      setLastBoostGains(reclaimedPercent);
      
      setMetrics(prev => {
        const last = prev[prev.length - 1];
        if (!last) return prev;
        const updated = { ...last, mem: Math.max(10, last.mem - reclaimedPercent) };
        return [...prev.slice(0, -1), updated];
      });

      setProcesses(prev => prev.map(p => ({
        ...p,
        mem: parseFloat(Math.max(0.1, p.mem * 0.8).toFixed(1))
      })));

      setTimeout(() => {
        setIsBoosting(false);
        setLastBoostGains(null);
      }, 3000);
    }, 1500);
  }, [isBoosting]);

  // Action: Kill Process
  const handleKillProcess = useCallback((pid: number) => {
    setProcesses(prev => prev.filter(p => p.pid !== pid));
    if (hoveredProcess?.pid === pid) setHoveredProcess(null);
    if (selectedProcess?.pid === pid) setSelectedProcess(null);
    setConfirmingPid(null);
  }, [hoveredProcess, selectedProcess]);

  // Action: AI Fix Process
  const handleFixProcess = useCallback(async (targetProcess: ProcessInfo) => {
    if (isFixing) return;
    setIsFixing(true);
    setFixResult(null);
    
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Provide a specific Linux command to remediate security risks for this process on Parrot OS. Process: ${JSON.stringify(targetProcess)}`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              command: { type: Type.STRING },
              explanation: { type: Type.STRING }
            },
            required: ["command", "explanation"]
          }
        }
      });

      if (response.text) {
        const result = JSON.parse(response.text);
        setFixResult(result);
        
        setTimeout(() => {
          setProcesses(prev => prev.map(p => 
            p.pid === targetProcess.pid 
              ? { ...p, riskFlag: false, riskReason: undefined, status: 'running' as const } 
              : p
          ));
          setIsFixing(false);
        }, 2000);
      }
    } catch (e) {
      console.error("Fix failed", e);
      setIsFixing(false);
    }
  }, [isFixing]);

  // Action: AI Fix All Flagged
  const handleFixAll = useCallback(async () => {
    const flagged = processes.filter(p => p.riskFlag);
    if (isFixingAll || flagged.length === 0) return;
    setIsFixingAll(true);
    
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Generate a unified remediation script (one-liner or small block) for these suspicious processes on Parrot OS: ${JSON.stringify(flagged.map(f => ({pid: f.pid, name: f.name})))}`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              script: { type: Type.STRING },
              explanation: { type: Type.STRING }
            },
            required: ["script", "explanation"]
          }
        }
      });

      if (response.text) {
        setTimeout(() => {
          setProcesses(prev => prev.map(p => ({ ...p, riskFlag: false, riskReason: undefined })));
          setIsFixingAll(false);
        }, 3000);
      }
    } catch (e) {
      console.error("Fix All failed", e);
      setIsFixingAll(false);
    }
  }, [processes, isFixingAll]);

  // Optimized AI Audit Function (Batched and Filtered)
  const runSecurityAudit = useCallback(async () => {
    if (isAuditing) return;
    setIsAuditing(true);
    
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const candidateList = processes
        .filter(p => !auditedPidsRef.current.has(p.pid) || p.cpu > 5 || p.mem > 5)
        .slice(0, 15);

      if (candidateList.length === 0) {
        setIsAuditing(false);
        return;
      }

      const processSnapshot = candidateList.map(p => ({
        pid: p.pid,
        name: p.name,
        user: p.user,
        cpu: p.cpu,
        mem: p.mem,
        path: p.path
      }));

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Red Team Auditor: Screen these active Parrot OS processes for anomalous behavior or malicious signatures. Filter for high-risk candidates. Return JSON list of suspicious PIDs and reasons. Snapshot: ${JSON.stringify(processSnapshot)}`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                pid: { type: Type.INTEGER },
                reason: { type: Type.STRING }
              },
              required: ["pid", "reason"]
            }
          }
        }
      });

      if (response.text) {
        const findings = JSON.parse(response.text);
        setProcesses(prev => prev.map(p => {
          const finding = findings.find((f: any) => f.pid === p.pid);
          if (finding) {
            return { ...p, riskFlag: true, riskReason: finding.reason };
          }
          return p;
        }));
        candidateList.forEach(p => auditedPidsRef.current.add(p.pid));
        setLastAuditTime(Date.now());
      }
    } catch (error) {
      console.error("Audit failed", error);
    } finally {
      setIsAuditing(false);
    }
  }, [processes, isAuditing]);

  // Adaptive Audit Cycle
  useEffect(() => {
    let timer: number;
    if (isThreatHunterActive) {
      runSecurityAudit();
      const currentCpu = metrics[metrics.length - 1]?.cpu || 0;
      const adaptiveInterval = currentCpu > 80 ? 45000 : 25000; 
      timer = window.setInterval(runSecurityAudit, adaptiveInterval);
    } else {
      auditedPidsRef.current.clear();
    }
    return () => clearInterval(timer);
  }, [isThreatHunterActive, runSecurityAudit, metrics.length]);

  const confirmThreatHunterToggle = () => {
    const newState = !isThreatHunterActive;
    setIsThreatHunterActive(newState);
    setViewMode(newState ? 'threats' : 'all');
    setIsConfirmingThreatHunter(false);
    if (!newState) setLastAuditTime(0);
  };

  const currentMetric = metrics[metrics.length - 1] || { cpu: 0, mem: 0, freq: 0 };
  
  const displayedProcesses = useMemo(() => {
    const list = viewMode === 'threats' ? processes.filter(p => p.riskFlag) : processes;
    return [...list].sort((a, b) => b.mem - a.mem);
  }, [processes, viewMode]);

  const totalProcessesCount = processes.length;
  const flaggedProcessesCount = processes.filter(p => p.riskFlag).length;

  return (
    <div className="relative h-screen w-screen bg-transparent overflow-hidden flex flex-col font-sans select-none">
      
      {/* Expanded Dashboard */}
      <div className={`absolute inset-0 z-10 bg-[#0a0a0f]/95 backdrop-blur-2xl transition-all duration-500 ease-in-out transform ${
        isExpanded ? 'translate-y-0 opacity-100 pointer-events-auto' : 'translate-y-full opacity-0 pointer-events-none'
      }`}>
        {/* Grid Background */}
        <div className="absolute inset-0 z-0 opacity-10 pointer-events-none overflow-hidden">
          <div className="grid grid-cols-[repeat(20,minmax(0,1fr))] h-full w-full">
            {Array.from({ length: 400 }).map((_, i) => (
              <div key={i} className="border-[0.5px] border-emerald-500/20" />
            ))}
          </div>
        </div>

        <div className="relative z-10 p-6 flex flex-col h-full max-w-5xl mx-auto">
          {/* Header Section */}
          <div className="flex justify-between items-center mb-6">
            <div className="flex flex-col gap-1">
              <div className="flex items-baseline gap-3">
                <h1 className="text-2xl font-black text-white italic tracking-tighter uppercase">Sys-Intel</h1>
                <span className="text-emerald-500 font-mono text-[10px] tracking-widest bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">STABLE_MODE</span>
              </div>
              <div className="flex gap-4 mt-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-slate-500 font-mono uppercase">Total PRCS:</span>
                  <span className="text-[10px] text-emerald-400 font-mono font-bold">{totalProcessesCount}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-slate-500 font-mono uppercase">Threats Found:</span>
                  <span className={`text-[10px] font-mono font-bold ${flaggedProcessesCount > 0 ? 'text-amber-500 underline decoration-amber-500/30' : 'text-slate-400'}`}>
                    {flaggedProcessesCount}
                  </span>
                </div>
              </div>
            </div>
            
            <div className="flex items-center gap-3">
              {/* Boost Button */}
              <button 
                onClick={handleBoost}
                disabled={isBoosting}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg border transition-all duration-500 group overflow-hidden relative ${
                  isBoosting 
                    ? 'bg-cyan-500/20 border-cyan-500 shadow-[0_0_20px_rgba(34,211,238,0.4)]' 
                    : 'bg-white/5 border-white/10 hover:border-cyan-500/50 hover:bg-cyan-500/5 text-slate-300'
                }`}
              >
                {isBoosting && (
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-cyan-500/10 to-transparent animate-[shimmer_1.5s_infinite] pointer-events-none" />
                )}
                <svg className={`w-4 h-4 ${isBoosting ? 'text-cyan-400 animate-spin' : 'text-slate-500 group-hover:text-cyan-400 transition-colors'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
                <span className={`text-[10px] font-black uppercase tracking-widest ${isBoosting ? 'text-cyan-400' : 'text-slate-400 group-hover:text-white'}`}>
                  {isBoosting ? 'Boosting...' : 'Boost Ram'}
                </span>
                {lastBoostGains && (
                  <span className="absolute -top-1 -right-1 bg-cyan-500 text-black text-[8px] font-black px-1 rounded animate-bounce">
                    -{lastBoostGains.toFixed(0)}%
                  </span>
                )}
              </button>

              <button 
                onClick={() => { setIsExpanded(false); setSelectedProcess(null); }}
                className="p-2 hover:bg-white/10 rounded-full text-slate-400 hover:text-white transition-colors"
              >
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 flex-grow overflow-hidden">
            {/* Process Inspector (Left Column) */}
            <div className="bg-slate-900/60 border border-emerald-500/20 rounded-xl flex flex-col overflow-hidden shadow-2xl">
              <div className="p-3 border-b border-emerald-500/10 flex flex-col gap-3 bg-emerald-500/5">
                <div className="flex justify-between items-center">
                  <h2 className="text-[10px] font-bold text-emerald-400 uppercase font-mono tracking-widest">Process Inspector</h2>
                  {isAuditing && (
                    <div className="flex items-center gap-1 text-[8px] text-emerald-500/60 font-mono">
                      <span className="animate-pulse">STABLE_PROBE_ACTIVE...</span>
                    </div>
                  )}
                </div>
                
                <div className="flex gap-2 items-center flex-wrap">
                  {/* Hunter Toggle */}
                  <button 
                    onClick={() => setIsConfirmingThreatHunter(true)}
                    className={`flex items-center gap-2 px-3 py-1 rounded-full border transition-all duration-300 ${
                      isThreatHunterActive 
                        ? 'bg-amber-500/20 border-amber-500 text-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.3)]' 
                        : 'bg-emerald-500/5 border-emerald-500/20 text-emerald-500/60 hover:text-emerald-400'
                    }`}
                  >
                    <svg className={`w-3 h-3 ${isThreatHunterActive ? 'animate-pulse' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                    </svg>
                    <span className="text-[9px] font-bold uppercase tracking-tighter">
                      {isThreatHunterActive ? 'Threat Hunter: ON' : 'Threat Hunter: OFF'}
                    </span>
                  </button>

                  {/* View Mode */}
                  <button 
                    onClick={() => setViewMode(viewMode === 'all' ? 'threats' : 'all')}
                    className={`px-3 py-1 rounded-full border text-[9px] font-bold uppercase tracking-tighter transition-all flex items-center gap-1.5 ${
                      viewMode === 'threats'
                      ? 'bg-emerald-500 border-emerald-500 text-black shadow-[0_0_10px_rgba(16,185,129,0.3)]'
                      : 'bg-emerald-500/5 border-emerald-500/20 text-emerald-500/60 hover:text-emerald-400'
                    }`}
                  >
                    {viewMode === 'all' ? 'ALL' : 'THREATS ONLY'}
                  </button>

                  <div className="h-4 w-[1px] bg-emerald-500/20 mx-1" />

                  {/* Fix All Button - Visible whenever there are threats */}
                  {flaggedProcessesCount > 0 && (
                    <button 
                      onClick={handleFixAll}
                      disabled={isFixingAll}
                      className={`px-3 py-1 rounded-full border text-[9px] font-black uppercase transition-all flex items-center gap-1.5 animate-in zoom-in-95 ${
                        isFixingAll
                        ? 'opacity-40 border-white/10 text-slate-500 cursor-not-allowed'
                        : 'bg-cyan-500/20 border-cyan-500 text-cyan-400 hover:bg-cyan-500 hover:text-black shadow-[0_0_15px_rgba(34,211,238,0.3)]'
                      }`}
                    >
                      {isFixingAll ? 'Remediating...' : 'Fix All Threats'}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-grow overflow-y-auto p-2 scrollbar-hide">
                <table className="w-full text-left font-mono text-[10px] border-separate border-spacing-y-1">
                  <thead className="sticky top-0 bg-slate-900/90 backdrop-blur z-20">
                    <tr className="text-slate-500">
                      <th className="pb-2 pl-2 uppercase tracking-tighter font-bold">Bin</th>
                      <th className="pb-2 uppercase tracking-tighter font-bold">Pid</th>
                      <th className="pb-2 text-right uppercase tracking-tighter font-bold">Cpu%</th>
                      <th className="pb-2 text-right pr-2 uppercase tracking-tighter w-12 font-bold">Sel</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedProcesses.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-12 text-center text-slate-600 italic">
                          {viewMode === 'threats' ? 'System clean. No threats detected.' : 'No active processes found.'}
                        </td>
                      </tr>
                    ) : (
                      displayedProcesses.map(p => (
                        <tr 
                          key={p.pid} 
                          className={`group transition-all duration-200 cursor-pointer rounded-lg ${
                            selectedProcess?.pid === p.pid 
                              ? 'bg-emerald-500/20 border-emerald-500/50 shadow-[inset_0_0_10px_rgba(16,185,129,0.1)]' 
                              : p.riskFlag 
                                ? 'bg-amber-500/10 hover:bg-amber-500/20' 
                                : 'hover:bg-emerald-500/10'
                          }`}
                          onMouseEnter={() => setHoveredProcess(p)}
                          onMouseLeave={() => setHoveredProcess(null)}
                          onClick={() => setSelectedProcess(p.pid === selectedProcess?.pid ? null : p)}
                        >
                          <td className="py-2 pl-2 rounded-l-lg">
                            <div className="flex items-center gap-2">
                              {p.riskFlag && (
                                <svg className="w-3 h-3 text-amber-500 animate-pulse" viewBox="0 0 20 20" fill="currentColor">
                                  <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                </svg>
                              )}
                              <span className={`font-bold max-w-[120px] truncate ${p.riskFlag ? 'text-amber-400' : 'text-slate-300 group-hover:text-emerald-400'}`}>
                                {p.name}
                              </span>
                            </div>
                          </td>
                          <td className="py-2 text-slate-500">{p.pid}</td>
                          <td className="py-2 text-right">
                            <span className={p.cpu > 10 ? 'text-rose-400 font-bold' : 'text-emerald-500/80'}>
                              {p.cpu}%
                            </span>
                          </td>
                          <td className="py-2 text-right pr-2 rounded-r-lg">
                            <div className={`w-1.5 h-1.5 rounded-full mx-auto transition-all duration-300 ${selectedProcess?.pid === p.pid ? 'bg-emerald-400 scale-150 shadow-[0_0_8px_#10b981]' : 'bg-white/10 group-hover:bg-emerald-500/40'}`} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Detail Column (Right) */}
            <div className="space-y-4 flex flex-col h-full">
              <div className={`bg-slate-900/60 border rounded-xl p-4 flex-grow transition-all duration-500 overflow-hidden flex flex-col ${selectedProcess ? 'border-emerald-500/40 bg-emerald-500/5 shadow-inner' : 'border-white/10'}`}>
                {!selectedProcess ? (
                  <div className="flex flex-col h-full animate-in fade-in duration-500">
                    <div className="flex justify-between items-center mb-6">
                      <div className="flex flex-col">
                        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest text-emerald-500/80">Stability_Monitor</span>
                        {lastAuditTime > 0 && (
                          <span className="text-[7px] text-slate-600 font-mono italic">Last Audit: {new Date(lastAuditTime).toLocaleTimeString()}</span>
                        )}
                      </div>
                      <span className="text-emerald-400 font-mono text-lg">{currentMetric.freq.toFixed(0)} MHz</span>
                    </div>
                    <div className="space-y-6">
                      <div>
                        <div className="flex justify-between text-[10px] mb-2 font-mono">
                          <span className="text-slate-400 uppercase tracking-tighter">Load_Core</span>
                          <span className="text-emerald-500">{currentMetric.cpu.toFixed(1)}%</span>
                        </div>
                        <div className="h-1 bg-slate-800 rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-500 shadow-[0_0_5px_#10b981]" style={{ width: `${currentMetric.cpu}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px] mb-2 font-mono">
                          <span className="text-slate-400 uppercase tracking-tighter">Mem_Buf</span>
                          <span className="text-cyan-500">{currentMetric.mem.toFixed(1)}%</span>
                        </div>
                        <div className="h-1 bg-slate-800 rounded-full overflow-hidden relative">
                          {isBoosting && (
                            <div className="absolute inset-0 bg-cyan-500/20 animate-pulse z-10" />
                          )}
                          <div className={`h-full bg-cyan-500 shadow-[0_0_5px_#22d3ee] transition-all duration-1000 ${isBoosting ? 'opacity-40' : ''}`} style={{ width: `${currentMetric.mem}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col h-full animate-in slide-in-from-right-4 duration-500">
                    <div className="flex justify-between items-start mb-4">
                      <div className="flex flex-col">
                        <h3 className="text-emerald-400 font-black font-mono text-base leading-tight uppercase tracking-tighter italic">
                          {selectedProcess.name}
                        </h3>
                        <span className="text-[9px] text-slate-500 font-mono tracking-tighter">PID: {selectedProcess.pid} | PPID: {selectedProcess.ppid}</span>
                      </div>
                      <button 
                        onClick={() => setSelectedProcess(null)}
                        className="p-1 hover:bg-white/10 rounded-full text-slate-500 hover:text-white transition-colors"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>

                    <div className="flex-grow space-y-3 overflow-y-auto pr-1 scrollbar-hide">
                      <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
                        <div className="bg-black/20 p-2 rounded border border-white/5">
                          <span className="text-slate-500 block text-[8px] uppercase font-bold tracking-tighter">Owner</span>
                          <span className={selectedProcess.user === 'root' ? 'text-rose-400 font-bold' : 'text-slate-300'}>{selectedProcess.user}</span>
                        </div>
                        <div className="bg-black/20 p-2 rounded border border-white/5">
                          <span className="text-slate-500 block text-[8px] uppercase font-bold tracking-tighter">Threads</span>
                          <span className="text-emerald-400 font-bold">{selectedProcess.threads}</span>
                        </div>
                      </div>

                      <div className="bg-black/20 p-2 rounded border border-white/5 text-[9px] font-mono">
                        <span className="text-slate-500 block text-[8px] uppercase font-bold mb-1 tracking-tighter">Binary Path</span>
                        <div className="text-slate-400 break-all leading-relaxed bg-black/40 p-1.5 rounded border border-emerald-500/10">{selectedProcess.path}</div>
                      </div>

                      <div className="border-t border-emerald-500/20 pt-3">
                         <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                               <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_5px_#10b981]" />
                               <span className="text-[9px] font-black text-emerald-500 uppercase tracking-widest">Isolated Probe</span>
                            </div>
                         </div>
                         
                         {isFixing ? (
                           <div className="space-y-3 py-2">
                             <div className="text-[10px] text-cyan-400 font-mono animate-pulse">EXECUTING_STABLE_FIX...</div>
                             <div className="h-1 bg-cyan-500/10 rounded-full overflow-hidden">
                               <div className="h-full bg-cyan-500 animate-[shimmer_1s_infinite] w-full" />
                             </div>
                           </div>
                         ) : fixResult ? (
                           <div className="space-y-2 animate-in fade-in duration-300">
                              <div className="bg-black/40 border border-cyan-500/30 p-2 rounded text-[9px] font-mono">
                                <span className="text-cyan-500 block mb-1">STABILITY CMD:</span>
                                <code className="text-slate-300">{fixResult.command}</code>
                              </div>
                           </div>
                         ) : isAnalyzing ? (
                           <div className="space-y-1.5 py-2">
                             <div className="h-1 bg-emerald-500/10 rounded-full overflow-hidden">
                               <div className="h-full bg-emerald-500/60 animate-[shimmer_2s_infinite] w-1/2" />
                             </div>
                           </div>
                         ) : analysis ? (
                           <div className="space-y-2">
                             <div className="flex justify-between items-center text-[10px] font-mono">
                               <span className="text-slate-500 uppercase tracking-tighter">Risk Score</span>
                               <span className={`font-black ${analysis.riskScore > 50 ? 'text-rose-500' : 'text-emerald-400'}`}>{analysis.riskScore}/100</span>
                             </div>
                             <div className="text-[10px] text-emerald-400/80 italic leading-snug bg-emerald-500/5 p-2 rounded border border-emerald-500/10">
                               "{analysis.recommendation}"
                             </div>
                           </div>
                         ) : (
                           <div className="text-[9px] text-slate-600 italic">Initializing stable kernel probe...</div>
                         )}
                      </div>
                    </div>

                    <div className="mt-4 pt-4 border-t border-white/5 flex gap-2">
                      <button 
                        onClick={() => setConfirmingPid(selectedProcess.pid)}
                        className="flex-1 py-1.5 bg-rose-500/10 border border-rose-500/30 text-rose-500 rounded text-[9px] font-black uppercase hover:bg-rose-500 hover:text-white transition-all"
                      >
                        {confirmingPid === selectedProcess.pid ? 'SURE?' : 'SIGKILL'}
                      </button>
                      
                      {/* SPECIFIC FIX BUTTON: Visible if process is flagged */}
                      {selectedProcess.riskFlag && (
                        <button 
                          onClick={() => handleFixProcess(selectedProcess)}
                          disabled={isFixing}
                          className="flex-1 py-1.5 bg-cyan-500/10 border border-cyan-500/40 text-cyan-400 rounded text-[9px] font-black uppercase hover:bg-cyan-500 hover:text-black transition-all animate-in slide-in-from-bottom-2"
                        >
                          {isFixing ? 'Fixing...' : 'AI Remediate'}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Card: Kernel Log */}
              <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-xl p-4 text-[10px] font-mono text-emerald-500/60 h-24 overflow-hidden shadow-inner">
                <div className="flex items-center gap-2 mb-1">
                  <div className={`w-1.5 h-1.5 rounded-full animate-pulse shadow-[0_0_5px_#10b981] ${isBoosting ? 'bg-cyan-500' : 'bg-emerald-500'}`} />
                  <span className={`font-bold uppercase tracking-tighter ${isBoosting ? 'text-cyan-400' : 'text-emerald-500'}`}>
                    {isBoosting ? 'Memory Purge Active' : 'Stability Kernel Log'}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5 opacity-80">
                  {isBoosting ? (
                    <>
                      <div className="truncate text-cyan-500/80 animate-pulse">[{new Date().toLocaleTimeString()}] kernel: reclaiming page caches...</div>
                      <div className="truncate text-cyan-500/80">[{new Date().toLocaleTimeString()}] kernel: dropping dentry/inode caches</div>
                    </>
                  ) : (
                    <>
                      {lastBoostGains && (
                         <div className="truncate text-cyan-400 font-bold">[{new Date().toLocaleTimeString()}] success: reclaimed {lastBoostGains.toFixed(1)}% RAM</div>
                      )}
                      <div className="truncate text-slate-400/80">[{new Date().toLocaleTimeString()}] watchdog: resource limiting active</div>
                      <div className="truncate text-slate-400/80">[{new Date().toLocaleTimeString()}] audit: PID {selectedProcess?.pid || '---'} cache validated</div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
        
        {/* Threat Hunter Confirmation Modal */}
        {isConfirmingThreatHunter && (
          <div className="absolute inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-[#0a0a0f] border border-emerald-500/30 rounded-xl p-6 max-w-sm w-full shadow-[0_0_40px_rgba(0,0,0,0.8)] animate-in zoom-in-95 duration-200">
              <div className="flex items-center gap-3 mb-4 text-emerald-500">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <h3 className="font-black uppercase tracking-tighter text-sm font-mono">Resource Allocation</h3>
              </div>
              <p className="text-slate-300 text-xs font-mono leading-relaxed mb-6">
                Enabling Threat Hunter starts periodic AI background probes. 
                <span className="block mt-2 text-emerald-500/80 italic font-bold">Stable Mode is active: Batching 15-process groups to maintain system fluidity.</span>
              </p>
              <div className="flex gap-3">
                <button 
                  onClick={confirmThreatHunterToggle}
                  className="flex-1 py-2 bg-emerald-500 text-black text-[10px] font-black uppercase rounded hover:bg-emerald-400 transition-colors font-mono"
                >
                  Confirm
                </button>
                <button 
                  onClick={() => setIsConfirmingThreatHunter(false)}
                  className="flex-1 py-2 bg-slate-800 text-slate-300 text-[10px] font-black uppercase rounded hover:text-white transition-colors font-mono"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
        
        {!selectedProcess && <ProcessTooltip process={hoveredProcess} onKill={handleKillProcess} onFix={handleFixProcess} />}
      </div>

      {/* Popover for Taskbar Hover */}
      <TaskbarHoverPopup processes={processes} isVisible={isTaskbarHovered && !isExpanded} />

      {/* Widget Taskbar Component */}
      <div 
        className="h-12 w-full bg-[#050507]/95 border-t border-emerald-500/10 backdrop-blur-md flex items-center px-4 justify-between mt-auto cursor-pointer transition-colors group z-20"
        onMouseEnter={() => setIsTaskbarHovered(true)}
        onMouseLeave={() => setIsTaskbarHovered(false)}
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-3">
           <div className="w-6 h-6 rounded bg-emerald-500/10 flex items-center justify-center border border-emerald-500/20 group-hover:bg-emerald-500/20 transition-all">
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-emerald-500 fill-current"><path d="M12,2L4,5V11C4,16.19 7.41,20.87 12,22C16.59,20.87 20,16.19 20,11V5L12,2M12,4.19L18,6.43V11C18,15.11 15.44,18.9 12,19.93C8.56,18.9 6,15.11 6,11V6.43L12,4.19Z" /></svg>
           </div>
           <div className="flex flex-col">
              <span className="text-[9px] font-bold text-slate-500 uppercase leading-none mb-1 group-hover:text-emerald-400 transition-colors">Sys-Intel</span>
              <div className="flex gap-1">
                 <div className={`w-1 h-1 rounded-full transition-colors ${isTaskbarHovered ? 'bg-emerald-500' : 'bg-emerald-500/50'}`} />
                 <div className="w-1 h-1 rounded-full bg-emerald-500/20" />
              </div>
           </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="flex flex-col items-end gap-0.5">
            <div className="flex items-center gap-2">
              <span className="text-[8px] text-slate-500 font-bold uppercase tracking-tighter">CPU</span>
              <span className="text-[9px] text-emerald-400 font-mono">{currentMetric.cpu.toFixed(0)}%</span>
            </div>
            <ResourceChart data={metrics} dataKey="cpu" color="#10b981" />
          </div>

          <div className="flex flex-col items-end gap-0.5 border-l border-white/5 pl-4">
            <div className="flex items-center gap-2">
              <span className="text-[8px] text-slate-500 font-bold uppercase tracking-tighter">RAM</span>
              <span className={`text-[9px] font-mono transition-colors ${isBoosting ? 'text-cyan-400 animate-pulse' : 'text-cyan-400'}`}>{currentMetric.mem.toFixed(0)}%</span>
            </div>
            <ResourceChart data={metrics} dataKey="mem" color={isBoosting ? '#22d3ee' : '#22d3ee'} />
          </div>

          <div className={`transition-transform duration-500 ${isExpanded ? 'rotate-180' : ''}`}>
             <svg className="w-4 h-4 text-slate-500 group-hover:text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
             </svg>
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;

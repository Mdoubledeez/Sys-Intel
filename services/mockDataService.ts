
import { ProcessInfo, ResourceData } from '../types';

const PROCESS_NAMES = [
  'systemd', 'kworker', 'plasmashell', 'firefox-esr', 'kwin_x11', 
  'konsole', 'metasploit', 'nmap', 'burpsuite', 'postgres', 
  'python3', 'docker-proxy', 'node', 'sh', 'bash'
];

export const generateMockProcessList = (): ProcessInfo[] => {
  return Array.from({ length: 12 }, (_, i) => ({
    pid: Math.floor(Math.random() * 90000) + 1000,
    ppid: Math.random() > 0.9 ? 1 : Math.floor(Math.random() * 5000) + 1,
    threads: Math.floor(Math.random() * 48) + 1,
    name: PROCESS_NAMES[Math.floor(Math.random() * PROCESS_NAMES.length)],
    user: Math.random() > 0.8 ? 'root' : 'parrot',
    cpu: parseFloat((Math.random() * 15).toFixed(1)),
    mem: parseFloat((Math.random() * 8).toFixed(1)),
    path: `/usr/bin/${PROCESS_NAMES[i % PROCESS_NAMES.length]}`,
    status: (Math.random() > 0.1 ? 'running' : 'sleeping') as ProcessInfo['status']
  })).sort((a, b) => b.cpu - a.cpu);
};

export const getNextMetric = (prevData: ResourceData[]): ResourceData => {
  const last = prevData[prevData.length - 1];
  const now = new Date();
  
  return {
    time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    cpu: Math.min(100, Math.max(0, (last?.cpu || 20) + (Math.random() * 10 - 5))),
    mem: Math.min(100, Math.max(0, (last?.mem || 45) + (Math.random() * 4 - 2))),
    freq: 1200 + (Math.random() * 2400) // Simulated MHz
  };
};

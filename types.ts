
export interface ProcessInfo {
  pid: number;
  ppid: number;
  threads: number;
  name: string;
  user: string;
  cpu: number;
  mem: number;
  path: string;
  status: 'running' | 'sleeping' | 'stopped' | 'zombie';
  riskFlag?: boolean;
  riskReason?: string;
}

export interface ResourceData {
  time: string;
  cpu: number;
  mem: number;
  freq: number;
}

export interface SecurityAnalysis {
  riskScore: number;
  findings: string[];
  recommendation: string;
}

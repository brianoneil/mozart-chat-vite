export interface MCPConfig {
  id: string;
  name: string;
  description?: string;
  serverType: 'npx' | 'http' | 'sse' | 'command';
  command?: string;
  args?: string[];
  url?: string;
  headers?: Record<string, string>;
  transport?: 'http' | 'sse';
  env?: Record<string, string>;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MCPConfigFile {
  mcps: Record<string, MCPConfig>;
  version: string;
}

export interface MCPStatus {
  id: string;
  connected: boolean;
  error?: string;
  tools?: string[];
  lastChecked: string;
}

export interface AddMCPRequest {
  name: string;
  description?: string;
  serverType: 'npx' | 'http' | 'sse' | 'command';
  command?: string;
  args?: string[];
  url?: string;
  headers?: Record<string, string>;
  transport?: 'http' | 'sse';
  env?: Record<string, string>;
  enabled?: boolean;
}

export interface UpdateMCPRequest extends Partial<AddMCPRequest> {
  id: string;
  enabled?: boolean;
}
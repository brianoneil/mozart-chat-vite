import { app } from 'electron';
import { promises as fs } from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import type { MCPConfig, MCPConfigFile, AddMCPRequest, UpdateMCPRequest } from '../types/mcp';

export class MCPConfigManager {
  private configPath: string;
  private config: MCPConfigFile;

  constructor() {
    const userDataPath = app.getPath('userData');
    this.configPath = path.join(userDataPath, 'mcp-config.json');
    this.config = {
      mcps: {},
      version: '1.0.0'
    };
  }

  async init(): Promise<void> {
    try {
      await this.loadConfig();
    } catch (error) {
      console.log('No existing MCP config found, creating new one');
      await this.saveConfig();
    }
  }

  private async loadConfig(): Promise<void> {
    try {
      const data = await fs.readFile(this.configPath, 'utf8');
      this.config = JSON.parse(data);
      
      // Migrate old configurations if needed
      let needsSave = false;
      for (const [id, mcp] of Object.entries(this.config.mcps)) {
        const updated = this.migrateMCPConfig(mcp);
        if (updated) {
          this.config.mcps[id] = updated;
          needsSave = true;
        }
      }
      
      if (needsSave) {
        console.log('Migrated MCP configuration format');
        await this.saveConfig();
      }
    } catch (error) {
      console.error('Failed to load MCP config:', error);
      throw error;
    }
  }
  
  private migrateMCPConfig(mcp: any): MCPConfig | null {
    let updated = false;
    const migrated = { ...mcp };
    
    // Add serverType if missing (legacy configs)
    if (!migrated.serverType) {
      if (migrated.command === 'npx') {
        migrated.serverType = 'npx';
      } else if (migrated.url) {
        migrated.serverType = migrated.transport || 'http';
      } else {
        migrated.serverType = 'command';
      }
      updated = true;
    }
    
    // Fix NPX configurations that have -y in wrong position
    if (migrated.serverType === 'npx' && migrated.args) {
      const args = [...migrated.args];
      const packageName = args[0];
      const yFlagIndex = args.indexOf('-y');
      
      // If -y flag is after the package name, remove it for packages that don't support it
      if (yFlagIndex > 0) {
        // Check if this package supports -y
        const packagesNotNeedingY = [
          '@antv/mcp-server-chart',
          '@playwright/mcp',
          '@upstash/context7-mcp'
        ];
        
        if (packagesNotNeedingY.some(pkg => packageName?.includes(pkg))) {
          // Remove -y entirely for packages that don't support it
          args.splice(yFlagIndex, 1);
          migrated.args = args;
          updated = true;
          console.log(`Removed -y flag for package: ${packageName}`);
        }
      }
    }
    
    return updated ? migrated : null;
  }

  private async saveConfig(): Promise<void> {
    try {
      const dir = path.dirname(this.configPath);
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(this.configPath, JSON.stringify(this.config, null, 2));
    } catch (error) {
      console.error('Failed to save MCP config:', error);
      throw error;
    }
  }

  async getAllMCPs(): Promise<MCPConfig[]> {
    return Object.values(this.config.mcps);
  }

  async getMCP(id: string): Promise<MCPConfig | null> {
    return this.config.mcps[id] || null;
  }

  async addMCP(request: AddMCPRequest): Promise<MCPConfig> {
    const id = uuidv4();
    const now = new Date().toISOString();
    
    const mcp: MCPConfig = {
      id,
      name: request.name,
      description: request.description,
      serverType: request.serverType,
      command: request.command,
      args: request.args || [],
      url: request.url,
      headers: request.headers,
      transport: request.transport,
      env: request.env || {},
      enabled: request.enabled ?? true,
      createdAt: now,
      updatedAt: now
    };

    this.config.mcps[id] = mcp;
    await this.saveConfig();
    return mcp;
  }

  async updateMCP(request: UpdateMCPRequest): Promise<MCPConfig | null> {
    const existingMCP = this.config.mcps[request.id];
    if (!existingMCP) {
      return null;
    }

    const updatedMCP: MCPConfig = {
      ...existingMCP,
      ...request,
      updatedAt: new Date().toISOString()
    };

    this.config.mcps[request.id] = updatedMCP;
    await this.saveConfig();
    return updatedMCP;
  }

  async deleteMCP(id: string): Promise<boolean> {
    if (!this.config.mcps[id]) {
      return false;
    }

    delete this.config.mcps[id];
    await this.saveConfig();
    return true;
  }

  async getEnabledMCPs(): Promise<MCPConfig[]> {
    return Object.values(this.config.mcps).filter(mcp => mcp.enabled);
  }

  getConfigForMCPUse(): Record<string, any> {
    const enabledMCPs = Object.values(this.config.mcps).filter(mcp => mcp.enabled);
    const mcpUseConfig: Record<string, any> = {};

    enabledMCPs.forEach(mcp => {
      mcpUseConfig[mcp.name] = {
        command: mcp.command,
        args: mcp.args || [],
        env: mcp.env || {}
      };
    });

    return mcpUseConfig;
  }
}
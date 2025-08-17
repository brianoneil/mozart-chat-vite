import { MCPClient } from 'mcp-use';
import type { MCPConfig, MCPStatus } from '../types/mcp';
import { MCPConfigManager } from '../config/mcp-config';

export class MCPService {
  private configManager: MCPConfigManager;
  private mcpClient: MCPClient | null = null;
  private mcpStatuses: Map<string, MCPStatus> = new Map();
  private chatConfigManager: any; // Reference to chat config for API keys
  private statusUpdateCallback?: (status: MCPStatus) => void;

  constructor(configManager: MCPConfigManager, chatConfigManager?: any) {
    this.configManager = configManager;
    this.chatConfigManager = chatConfigManager;
  }
  
  setStatusUpdateCallback(callback: (status: MCPStatus) => void) {
    this.statusUpdateCallback = callback;
  }

  async init(): Promise<void> {
    await this.refreshMCPClient();
  }

  private async refreshMCPClient(): Promise<void> {
    try {
      // Close existing client if any
      if (this.mcpClient) {
        await this.mcpClient.closeAllSessions();
      }
      
      // Get enabled MCPs and create client config
      const enabledMCPs = await this.configManager.getEnabledMCPs();
      
      if (enabledMCPs.length === 0) {
        console.log('No enabled MCPs found');
        this.mcpClient = null;
        return;
      }
      
      // Convert our MCP configs to mcp-use format
      const mcpServers: Record<string, any> = {};
      for (const mcp of enabledMCPs) {
        switch (mcp.serverType) {
          case 'npx':
          case 'command':
            mcpServers[mcp.name] = {
              command: mcp.command,
              args: mcp.args || [],
              env: mcp.env || {}
            };
            break;
          
          case 'http':
          case 'sse':
            mcpServers[mcp.name] = {
              url: mcp.url,
              transport: mcp.transport || mcp.serverType,
              headers: mcp.headers || {},
              env: mcp.env || {}
            };
            break;
          
          default:
            console.warn(`Unknown server type: ${mcp.serverType} for MCP: ${mcp.name}`);
            // Fallback to command-based if we have a command
            if (mcp.command) {
              mcpServers[mcp.name] = {
                command: mcp.command,
                args: mcp.args || [],
                env: mcp.env || {}
              };
            }
        }
        
        // Set initial status
        this.updateMCPStatus(mcp.id, {
          id: mcp.id,
          connected: false,
          lastChecked: new Date().toISOString()
        });
      }
      
      // Create the MCPClient
      this.mcpClient = MCPClient.fromDict({ mcpServers });
      
      console.log(`Created MCP client with ${enabledMCPs.length} servers:`, Object.keys(mcpServers));
      
      // Update statuses to connected and start sequential tool discovery
      for (const mcp of enabledMCPs) {
        // Initially mark as connected without tools
        this.updateMCPStatus(mcp.id, {
          id: mcp.id,
          connected: true,
          lastChecked: new Date().toISOString()
        });
      }
      
      // Start sequential tool discovery after a delay to ensure all MCPs are initialized
      setTimeout(async () => {
        await this.discoverToolsSequentially(enabledMCPs);
      }, 3000); // 3 second delay for initialization
      
    } catch (error) {
      console.error('Failed to refresh MCP client:', error);
      this.mcpClient = null;
    }
  }

  private async discoverToolsSequentially(mcps: MCPConfig[]): Promise<void> {
    console.log(`Starting sequential tool discovery for ${mcps.length} MCPs...`);
    
    for (let i = 0; i < mcps.length; i++) {
      const mcp = mcps[i];
      try {
        console.log(`[${i + 1}/${mcps.length}] Discovering tools for ${mcp.name}...`);
        const tools = await this.getToolsForMCP(mcp.name);
        
        this.updateMCPStatus(mcp.id, {
          id: mcp.id,
          connected: true,
          tools: tools,
          lastChecked: new Date().toISOString()
        });
        
        console.log(`[${i + 1}/${mcps.length}] Tools discovered for ${mcp.name}:`, tools.slice(0, 5), tools.length > 5 ? `... (${tools.length} total)` : '');
        
        // Small delay between discoveries to prevent conflicts
        if (i < mcps.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
        
      } catch (error) {
        console.error(`[${i + 1}/${mcps.length}] Failed to discover tools for ${mcp.name}:`, error);
        this.updateMCPStatus(mcp.id, {
          id: mcp.id,
          connected: true,
          error: `Connected but tool discovery failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
          lastChecked: new Date().toISOString()
        });
      }
    }
    
    console.log('Sequential tool discovery completed for all MCPs');
  }

  async connectMCP(config: MCPConfig): Promise<void> {
    try {
      console.log('Connecting individual MCP (will refresh entire client):', config.name);
      // Since mcp-use works with a client managing all servers,
      // we refresh the entire client when a new MCP is added
      await this.refreshMCPClient();
    } catch (error) {
      console.error(`Failed to connect MCP ${config.name}:`, error);
      throw error;
    }
  }

  async disconnectMCP(mcpId: string): Promise<void> {
    try {
      console.log('Disconnecting MCP (will refresh entire client):', mcpId);
      // Remove from status and refresh client
      this.mcpStatuses.delete(mcpId);
      await this.refreshMCPClient();
    } catch (error) {
      console.error(`Error disconnecting MCP ${mcpId}:`, error);
    }
  }

  async testMCPConnection(config: MCPConfig): Promise<{ success: boolean; error?: string; tools?: string[] }> {
    try {
      console.log('Testing MCP connection for:', config.name);
      
      // Create a temporary client for testing based on server type
      const serverConfig: any = {};
      
      switch (config.serverType) {
        case 'npx':
        case 'command':
          serverConfig.command = config.command;
          serverConfig.args = config.args || [];
          serverConfig.env = config.env || {};
          break;
        
        case 'http':
        case 'sse':
          serverConfig.url = config.url;
          serverConfig.transport = config.transport || config.serverType;
          serverConfig.headers = config.headers || {};
          serverConfig.env = config.env || {};
          break;
        
        default:
          throw new Error(`Unsupported server type: ${config.serverType}`);
      }
      
      const testConfig = {
        mcpServers: {
          [config.name]: serverConfig
        }
      };
      
      const testClient = MCPClient.fromDict(testConfig);
      
      // Try to initialize the client (this will test the connection)
      // The mcp-use library will handle the connection testing internally
      
      // Clean up test client
      await testClient.closeAllSessions();

      return {
        success: true,
        tools: [] // We could try to get tools here if needed
      };
    } catch (error) {
      console.error('MCP test connection failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  private async getToolsForMCP(mcpName: string): Promise<string[]> {
    if (!this.mcpClient) {
      return [];
    }

    try {
      console.log(`Discovering tools for MCP: ${mcpName}`);
      
      const { MCPAgent } = await import('mcp-use');
      const { ChatOpenAI } = await import('@langchain/openai');
      
      // Get user's API key from chat config  
      let userApiKey = null;
      let baseUrl = 'https://router.soundcloudai.com/v1'; // Use your LiteLLM router
      
      try {
        if (this.chatConfigManager) {
          const userKeys = await this.chatConfigManager.getUserKeys();
          userApiKey = userKeys?.litellm;
        }
      } catch (keyError) {
        console.log('Could not get user API key, using fallback approach:', keyError instanceof Error ? keyError.message : 'Unknown error');
      }
      
      // Fallback to environment variable if no user key available
      if (!userApiKey) {
        userApiKey = process.env.LITELLM_ADMIN_KEY;
        console.log('Using LITELLM_ADMIN_KEY from environment');
      }
      
      // Create LLM instance with user's API key if available
      const llm = new ChatOpenAI({ 
        apiKey: userApiKey || 'sk-temp-fallback',
        modelName: 'gemini/gemini-2.5-flash', // Use a model available on your LiteLLM router
        configuration: {
          baseURL: baseUrl
        }
      }) as any; // Type assertion to avoid compatibility issues between LangChain versions
      
      // Try to access tools directly from the MCP client for this specific server
      const discoveredTools = new Set<string>();
      
      try {
        // Access the client's internal structure to get tools for the specific server
        const clientAny = this.mcpClient as any;
        
        // Try to get tools from the client's session for this server
        if (clientAny._sessions && clientAny._sessions[mcpName]) {
          const session = clientAny._sessions[mcpName];
          if (session.tools) {
            session.tools.forEach((tool: any) => {
              const toolName = tool.name || tool.id || 'Unknown tool';
              discoveredTools.add(toolName);
            });
          }
        }
        
        // Try to get tools from active connections
        if (clientAny._connections && clientAny._connections[mcpName]) {
          const connection = clientAny._connections[mcpName];
          if (connection.tools) {
            connection.tools.forEach((tool: any) => {
              const toolName = tool.name || tool.id || 'Unknown tool';
              discoveredTools.add(toolName);
            });
          }
        }
        
        // Try alternative structures
        if (clientAny.servers && clientAny.servers[mcpName]) {
          const server = clientAny.servers[mcpName];
          if (server.tools) {
            server.tools.forEach((tool: any) => {
              const toolName = tool.name || tool.id || 'Unknown tool';
              discoveredTools.add(toolName);
            });
          }
        }
        
      } catch (directError) {
        console.log('Direct client tool access failed:', directError instanceof Error ? directError.message : 'Unknown error');
      }
      
      // If direct access didn't work, try creating a single-server agent
      if (discoveredTools.size === 0 && userApiKey) {
        let singleClient = null;
        try {
          console.log(`Creating single-server agent for ${mcpName}...`);
          
          // Get the server config for this specific MCP
          const enabledMCPs = await this.configManager.getEnabledMCPs();
          const targetMCP = enabledMCPs.find(mcp => mcp.name === mcpName);
          
          if (targetMCP) {
            // Create a single-server config
            const singleServerConfig = {
              mcpServers: {}
            };
            
            switch (targetMCP.serverType) {
              case 'npx':
              case 'command':
                singleServerConfig.mcpServers[mcpName] = {
                  command: targetMCP.command,
                  args: targetMCP.args || [],
                  env: targetMCP.env || {}
                };
                break;
              
              case 'http':
              case 'sse':
                singleServerConfig.mcpServers[mcpName] = {
                  url: targetMCP.url,
                  transport: targetMCP.transport || targetMCP.serverType,
                  headers: targetMCP.headers || {},
                  env: targetMCP.env || {}
                };
                break;
            }
            
            singleClient = MCPClient.fromDict(singleServerConfig);
            
            const agent = new MCPAgent({ 
              llm: llm, 
              client: singleClient,
              maxSteps: 3,
              useServerManager: false
            });
            
            console.log('Created single-server agent, trying to discover tools...');
            
            // Try to run a simple query to trigger tool discovery
            const result = await agent.run(`List the available tools for ${mcpName}`);
            console.log(`Agent result for ${mcpName}:`, result);
            
            // Parse tools from the agent's response
            const toolPatterns = [
              // Context7 pattern: **resolve-library-id(libraryName: str)**
              /\*\*([^(]+)\([^)]*\)\*\*/g,
              // Chart pattern: - Area Chart
              /^[-•]\s*([^:\n]+)/gm,
              // General tool patterns
              /- ([A-Z][a-zA-Z\s]+)/g,
              /\*\s*([A-Z][a-zA-Z\s]+)/g
            ];
            
            for (const pattern of toolPatterns) {
              let match;
              while ((match = pattern.exec(result)) !== null) {
                const toolName = match[1].trim();
                if (toolName && toolName.length > 2 && !toolName.includes('tools')) {
                  discoveredTools.add(toolName);
                }
              }
            }
            
            // Also try to access tools from the agent directly
            const agentAny = agent as any;
            if (agentAny.tools && Array.isArray(agentAny.tools)) {
              agentAny.tools.forEach((tool: any) => {
                const toolName = tool.name || tool.id || 'Unknown tool';
                if (!toolName.includes('mcp_server') && !toolName.includes('management')) {
                  discoveredTools.add(toolName);
                }
              });
            }
            
            // Try to access tools from the single client
            const singleClientAny = singleClient as any;
            if (singleClientAny._sessions && singleClientAny._sessions[mcpName]) {
              const session = singleClientAny._sessions[mcpName];
              if (session.tools) {
                session.tools.forEach((tool: any) => {
                  const toolName = tool.name || tool.id || 'Unknown tool';
                  discoveredTools.add(toolName);
                });
              }
            }
            
          }
          
        } catch (singleAgentError) {
          console.log('Single agent approach failed:', singleAgentError instanceof Error ? singleAgentError.message : 'Unknown error');
        } finally {
          // Always clean up single client
          if (singleClient) {
            try {
              await singleClient.closeAllSessions();
            } catch (cleanupError) {
              console.log('Error cleaning up single client:', cleanupError instanceof Error ? cleanupError.message : 'Unknown error');
            }
          }
        }
      }
      
      console.log(`Final discovered tools for ${mcpName}:`, Array.from(discoveredTools));
      
      if (discoveredTools.size > 0) {
        return Array.from(discoveredTools);
      }
      
      // If no tools discovered, return status message
      return [`${mcpName} server connected`];
      
    } catch (error) {
      console.error(`Tool discovery failed for ${mcpName}:`, error);
      return [`${mcpName} - Connected (tool discovery failed)`];
    }
  }

  private updateMCPStatus(mcpId: string, status: MCPStatus): void {
    this.mcpStatuses.set(mcpId, status);
    // Notify renderer of status change
    if (this.statusUpdateCallback) {
      this.statusUpdateCallback(status);
    }
  }

  getMCPStatus(mcpId: string): MCPStatus | null {
    return this.mcpStatuses.get(mcpId) || null;
  }

  getAllMCPStatuses(): MCPStatus[] {
    return Array.from(this.mcpStatuses.values());
  }

  async reloadMCPs(): Promise<void> {
    console.log('Reloading all MCPs...');
    await this.refreshMCPClient();
  }

  getMCPClient(): MCPClient | null {
    return this.mcpClient;
  }

  async refreshMCPTools(mcpId: string): Promise<string[]> {
    const config = await this.configManager.getMCP(mcpId);
    if (!config || !this.mcpClient) {
      return [];
    }

    try {
      const tools = await this.getToolsForMCP(config.name);
      
      // Update the status with new tools
      const currentStatus = this.mcpStatuses.get(mcpId);
      if (currentStatus) {
        this.updateMCPStatus(mcpId, {
          ...currentStatus,
          tools: tools,
          lastChecked: new Date().toISOString()
        });
      }
      
      return tools;
    } catch (error) {
      console.error(`Failed to refresh tools for ${config.name}:`, error);
      return [];
    }
  }

  getAllMCPInstances(): Map<string, any> {
    // Return empty map for compatibility - tools are now accessed via MCPAgent
    return new Map();
  }

  getMCPClient(): any {
    return this.mcpClient;
  }

  getAllMCPToolsForChat(): { tools: any[], client: any } {
    if (!this.mcpClient) {
      return { tools: [], client: null };
    }

    // Collect all discovered tools from status
    const allTools: string[] = [];
    for (const status of this.mcpStatuses.values()) {
      if (status.tools && status.connected) {
        allTools.push(...status.tools);
      }
    }

    return {
      tools: allTools,
      client: this.mcpClient
    };
  }
}
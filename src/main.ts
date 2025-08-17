import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'node:path';
import started from 'electron-squirrel-startup';
import { MCPConfigManager } from './backend/config/mcp-config';
import { MCPService } from './backend/services/mcp-service';
import { ChatConfigManager } from './backend/config/chat-config';
import { ChatService } from './backend/services/chat-service';
import { EnvConfigManager } from './backend/config/env-config';
import type { AddMCPRequest, UpdateMCPRequest, MCPStatus } from './backend/types/mcp';
import type { CreateChatRequest, SendMessageRequest } from './backend/types/chat';

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (started) {
  app.quit();
}

// Global instances
let envConfigManager: EnvConfigManager;
let mcpConfigManager: MCPConfigManager;
let mcpService: MCPService;
let chatConfigManager: ChatConfigManager;
let chatService: ChatService;

const createWindow = () => {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // and load the index.html of the app.
  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`));
  }

  // Open the DevTools in development
  if (process.env.NODE_ENV === 'development' || MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.webContents.openDevTools();
  }
};

// Initialize backend services
async function initializeServices() {
  try {
    console.log('Starting service initialization...');
    
    // Initialize Environment Config
    envConfigManager = new EnvConfigManager();
    await envConfigManager.init();
    console.log('Environment config initialized');

    // Initialize MCP Config Manager
    mcpConfigManager = new MCPConfigManager();
    await mcpConfigManager.init();
    console.log('MCP config initialized');

    // Initialize Chat Config Manager first (needed by MCP Service for API keys)
    chatConfigManager = new ChatConfigManager();
    await chatConfigManager.init();
    console.log('Chat config initialized');

    // Initialize MCP Service with chat config manager
    mcpService = new MCPService(mcpConfigManager, chatConfigManager);
    await mcpService.init();
    console.log('MCP service initialized');

    // Initialize Chat Service
    chatService = new ChatService(chatConfigManager, mcpService, envConfigManager);
    console.log('Chat service initialized');
    
    // Set up MCP status update callback to notify renderer
    mcpService.setStatusUpdateCallback((status: MCPStatus) => {
      // Send status update to all renderer windows
      BrowserWindow.getAllWindows().forEach(window => {
        window.webContents.send('mcp:statusUpdate', status);
      });
    });

    console.log('Backend services initialized successfully');
    
    // Log environment info in development
    if (envConfigManager.isDevelopment()) {
      console.log('Environment configuration loaded:', {
        hasAdminKey: !!envConfigManager.getLiteLLMAdminKey(),
        baseUrl: envConfigManager.getLiteLLMBaseUrl()
      });
    }
  } catch (error) {
    console.error('Failed to initialize backend services:', error);
    throw error; // Re-throw to see what's failing
  }
}

// Setup IPC handlers for MCP management
function setupIPCHandlers() {
  // Get all MCPs
  ipcMain.handle('mcp:getAll', async () => {
    try {
      const mcps = await mcpConfigManager.getAllMCPs();
      const statuses = mcpService.getAllMCPStatuses();
      
      return mcps.map(mcp => ({
        ...mcp,
        status: statuses.find(s => s.id === mcp.id) || null
      }));
    } catch (error) {
      console.error('Error getting MCPs:', error);
      throw error;
    }
  });

  // Add new MCP
  ipcMain.handle('mcp:add', async (event, request: AddMCPRequest) => {
    try {
      const mcp = await mcpConfigManager.addMCP(request);
      
      // Test connection
      const testResult = await mcpService.testMCPConnection(mcp);
      
      if (testResult.success && mcp.enabled) {
        await mcpService.connectMCP(mcp);
      }
      
      return {
        mcp,
        testResult
      };
    } catch (error) {
      console.error('Error adding MCP:', error);
      throw error;
    }
  });

  // Update MCP
  ipcMain.handle('mcp:update', async (event, request: UpdateMCPRequest) => {
    try {
      const updatedMCP = await mcpConfigManager.updateMCP(request);
      if (!updatedMCP) {
        throw new Error('MCP not found');
      }

      // Disconnect and reconnect if enabled
      await mcpService.disconnectMCP(request.id);
      if (updatedMCP.enabled) {
        await mcpService.connectMCP(updatedMCP);
      }

      return updatedMCP;
    } catch (error) {
      console.error('Error updating MCP:', error);
      throw error;
    }
  });

  // Delete MCP
  ipcMain.handle('mcp:delete', async (event, id: string) => {
    try {
      await mcpService.disconnectMCP(id);
      const deleted = await mcpConfigManager.deleteMCP(id);
      return deleted;
    } catch (error) {
      console.error('Error deleting MCP:', error);
      throw error;
    }
  });

  // Test MCP connection
  ipcMain.handle('mcp:test', async (event, config) => {
    try {
      return await mcpService.testMCPConnection(config);
    } catch (error) {
      console.error('Error testing MCP:', error);
      throw error;
    }
  });

  // Get MCP status
  ipcMain.handle('mcp:getStatus', async (event, id: string) => {
    try {
      return mcpService.getMCPStatus(id);
    } catch (error) {
      console.error('Error getting MCP status:', error);
      throw error;
    }
  });

  // Reload all MCPs
  ipcMain.handle('mcp:reload', async () => {
    try {
      await mcpService.reloadMCPs();
      return true;
    } catch (error) {
      console.error('Error reloading MCPs:', error);
      throw error;
    }
  });

  // Refresh tools for a specific MCP
  ipcMain.handle('mcp:refreshTools', async (event, mcpId: string) => {
    try {
      return await mcpService.refreshMCPTools(mcpId);
    } catch (error) {
      console.error('Error refreshing MCP tools:', error);
      throw error;
    }
  });

  // Chat API handlers
  
  // Create new chat
  ipcMain.handle('chat:create', async (event, request: CreateChatRequest) => {
    try {
      return await chatService.createChat(request);
    } catch (error) {
      console.error('Error creating chat:', error);
      throw error;
    }
  });

  // Get all chats
  ipcMain.handle('chat:getAll', async () => {
    try {
      return await chatService.getAllChats();
    } catch (error) {
      console.error('Error getting chats:', error);
      throw error;
    }
  });

  // Get specific chat
  ipcMain.handle('chat:get', async (event, chatId: string) => {
    try {
      return await chatService.getChat(chatId);
    } catch (error) {
      console.error('Error getting chat:', error);
      throw error;
    }
  });

  // Delete chat
  ipcMain.handle('chat:delete', async (event, chatId: string) => {
    try {
      return await chatService.deleteChat(chatId);
    } catch (error) {
      console.error('Error deleting chat:', error);
      throw error;
    }
  });

  // Send message with streaming
  ipcMain.handle('chat:sendMessage', async (event, request: SendMessageRequest) => {
    try {
      const chunks: any[] = [];
      
      for await (const chunk of chatService.sendMessage(request)) {
        // Send chunk immediately to renderer
        event.sender.send('chat:streamChunk', chunk);
        chunks.push(chunk);
      }
      
      return chunks;
    } catch (error) {
      console.error('Error sending message:', error);
      throw error;
    }
  });

  // Get available models
  ipcMain.handle('chat:getModels', async () => {
    try {
      return await chatService.getAvailableModels();
    } catch (error) {
      console.error('Error getting models:', error);
      throw error;
    }
  });

  // Get supported providers
  ipcMain.handle('chat:getProviders', async () => {
    try {
      return chatService.getSupportedProviders();
    } catch (error) {
      console.error('Error getting providers:', error);
      throw error;
    }
  });

  // Validate API key
  ipcMain.handle('chat:validateKey', async (event, provider: string, apiKey: string, model: string) => {
    try {
      return await chatService.validateUserKey(provider, apiKey, model);
    } catch (error) {
      console.error('Error validating API key:', error);
      throw error;
    }
  });

  // User keys management
  ipcMain.handle('chat:getUserKeys', async () => {
    try {
      return await chatService.getUserKeys();
    } catch (error) {
      console.error('Error getting user keys:', error);
      throw error;
    }
  });

  ipcMain.handle('chat:updateUserKeys', async (event, keys) => {
    try {
      return await chatService.updateUserKeys(keys);
    } catch (error) {
      console.error('Error updating user keys:', error);
      throw error;
    }
  });
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
app.whenReady().then(async () => {
  await initializeServices();
  setupIPCHandlers();
  createWindow();

  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Cleanup on app quit
app.on('before-quit', async () => {
  if (mcpService) {
    // Disconnect all MCPs before quitting
    const mcpInstances = mcpService.getAllMCPInstances();
    for (const mcpId of mcpInstances.keys()) {
      await mcpService.disconnectMCP(mcpId);
    }
  }
});
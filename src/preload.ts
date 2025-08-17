import { contextBridge, ipcRenderer } from 'electron';

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  // MCP API
  mcp: {
    getAll: () => ipcRenderer.invoke('mcp:getAll'),
    add: (request: any) => ipcRenderer.invoke('mcp:add', request),
    update: (request: any) => ipcRenderer.invoke('mcp:update', request),
    delete: (id: string) => ipcRenderer.invoke('mcp:delete', id),
    test: (config: any) => ipcRenderer.invoke('mcp:test', config),
    getStatus: (id: string) => ipcRenderer.invoke('mcp:getStatus', id),
    reload: () => ipcRenderer.invoke('mcp:reload'),
    refreshTools: (id: string) => ipcRenderer.invoke('mcp:refreshTools', id),
    onStatusUpdate: (callback: (status: any) => void) => {
      ipcRenderer.on('mcp:statusUpdate', (event, status) => callback(status));
    },
    removeStatusUpdateListener: () => {
      ipcRenderer.removeAllListeners('mcp:statusUpdate');
    },
  },

  // Chat API
  chat: {
    create: (request: any) => ipcRenderer.invoke('chat:create', request),
    getAll: () => ipcRenderer.invoke('chat:getAll'),
    get: (chatId: string) => ipcRenderer.invoke('chat:get', chatId),
    delete: (chatId: string) => ipcRenderer.invoke('chat:delete', chatId),
    sendMessage: (request: any) => ipcRenderer.invoke('chat:sendMessage', request),
    getModels: () => ipcRenderer.invoke('chat:getModels'),
    getProviders: () => ipcRenderer.invoke('chat:getProviders'),
    validateKey: (provider: string, apiKey: string, model: string) => 
      ipcRenderer.invoke('chat:validateKey', provider, apiKey, model),
    getUserKeys: () => ipcRenderer.invoke('chat:getUserKeys'),
    updateUserKeys: (keys: any) => ipcRenderer.invoke('chat:updateUserKeys', keys),
    
    // Stream listeners
    onStreamChunk: (callback: (chunk: any) => void) => {
      ipcRenderer.on('chat:streamChunk', (event, chunk) => callback(chunk));
    },
    removeStreamListener: () => {
      ipcRenderer.removeAllListeners('chat:streamChunk');
    }
  }
});

// Type definitions for the exposed API
declare global {
  interface Window {
    electronAPI: {
      mcp: {
        getAll: () => Promise<any[]>;
        add: (request: any) => Promise<any>;
        update: (request: any) => Promise<any>;
        delete: (id: string) => Promise<boolean>;
        test: (config: any) => Promise<{ success: boolean; error?: string; tools?: string[] }>;
        getStatus: (id: string) => Promise<any>;
        reload: () => Promise<boolean>;
        refreshTools: (id: string) => Promise<string[]>;
        onStatusUpdate: (callback: (status: any) => void) => void;
        removeStatusUpdateListener: () => void;
      };
      chat: {
        create: (request: any) => Promise<any>;
        getAll: () => Promise<any[]>;
        get: (chatId: string) => Promise<any>;
        delete: (chatId: string) => Promise<boolean>;
        sendMessage: (request: any) => Promise<any>;
        getModels: () => Promise<string[]>;
        getProviders: () => Promise<string[]>;
        validateKey: (provider: string, apiKey: string, model: string) => Promise<{ valid: boolean; error?: string }>;
        getUserKeys: () => Promise<any>;
        updateUserKeys: (keys: any) => Promise<void>;
        onStreamChunk: (callback: (chunk: any) => void) => void;
        removeStreamListener: () => void;
      };
    };
  }
}
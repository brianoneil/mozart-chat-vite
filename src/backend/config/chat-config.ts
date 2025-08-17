import { app } from 'electron';
import { promises as fs } from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import type { Chat, ChatMessage, CreateChatRequest, UserAPIKeys, LLMConfig } from '../types/chat';

export class ChatConfigManager {
  private configPath: string;
  private chatsPath: string;
  private userKeysPath: string;
  private chats: Map<string, Chat> = new Map();
  private userKeys: UserAPIKeys = {};

  constructor() {
    const userDataPath = app.getPath('userData');
    this.configPath = path.join(userDataPath, 'chat-config.json');
    this.chatsPath = path.join(userDataPath, 'chats');
    this.userKeysPath = path.join(userDataPath, 'user-keys.json');
  }

  async init(): Promise<void> {
    try {
      // Ensure chats directory exists
      await fs.mkdir(this.chatsPath, { recursive: true });
      
      // Load existing chats
      await this.loadChats();
      
      // Load user API keys
      await this.loadUserKeys();
    } catch (error) {
      console.error('Failed to initialize chat config:', error);
    }
  }

  private async loadChats(): Promise<void> {
    try {
      const chatFiles = await fs.readdir(this.chatsPath);
      for (const file of chatFiles) {
        if (file.endsWith('.json')) {
          try {
            const chatData = await fs.readFile(path.join(this.chatsPath, file), 'utf8');
            const chat: Chat = JSON.parse(chatData);
            this.chats.set(chat.id, chat);
          } catch (error) {
            console.error(`Failed to load chat ${file}:`, error);
          }
        }
      }
    } catch (error) {
      // Directory might not exist yet
      console.log('No existing chats found');
    }
  }

  private async loadUserKeys(): Promise<void> {
    try {
      const data = await fs.readFile(this.userKeysPath, 'utf8');
      this.userKeys = JSON.parse(data);
    } catch (error) {
      console.log('No existing user keys found');
    }
  }

  private async saveChat(chat: Chat): Promise<void> {
    const chatPath = path.join(this.chatsPath, `${chat.id}.json`);
    await fs.writeFile(chatPath, JSON.stringify(chat, null, 2));
  }

  private async saveUserKeys(): Promise<void> {
    await fs.writeFile(this.userKeysPath, JSON.stringify(this.userKeys, null, 2));
  }

  async createChat(request: CreateChatRequest): Promise<Chat> {
    const id = uuidv4();
    const now = new Date().toISOString();
    
    const chat: Chat = {
      id,
      title: request.title || 'New Chat',
      messages: [],
      createdAt: now,
      updatedAt: now,
      model: request.model,
      systemPrompt: request.systemPrompt
    };

    // Add system message if provided
    if (request.systemPrompt) {
      chat.messages.push({
        id: uuidv4(),
        role: 'system',
        content: request.systemPrompt,
        timestamp: now
      });
    }

    this.chats.set(id, chat);
    await this.saveChat(chat);
    return chat;
  }

  async getChat(chatId: string): Promise<Chat | null> {
    return this.chats.get(chatId) || null;
  }

  async getAllChats(): Promise<Chat[]> {
    return Array.from(this.chats.values()).sort((a, b) => 
      new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }

  async addMessage(chatId: string, message: Omit<ChatMessage, 'id' | 'timestamp'>): Promise<ChatMessage> {
    const chat = this.chats.get(chatId);
    if (!chat) {
      throw new Error('Chat not found');
    }

    const newMessage: ChatMessage = {
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      ...message
    };

    chat.messages.push(newMessage);
    chat.updatedAt = new Date().toISOString();

    // Update title if this is the first user message and title is default
    if (message.role === 'user' && chat.title === 'New Chat' && chat.messages.filter(m => m.role === 'user').length === 1) {
      chat.title = this.generateTitleFromMessage(message.content);
    }

    this.chats.set(chatId, chat);
    await this.saveChat(chat);
    return newMessage;
  }

  private generateTitleFromMessage(content: string): string {
    const words = content.split(' ').slice(0, 6);
    return words.join(' ') + (content.split(' ').length > 6 ? '...' : '');
  }

  async deleteChat(chatId: string): Promise<boolean> {
    const chat = this.chats.get(chatId);
    if (!chat) {
      return false;
    }

    this.chats.delete(chatId);
    
    try {
      const chatPath = path.join(this.chatsPath, `${chatId}.json`);
      await fs.unlink(chatPath);
    } catch (error) {
      console.error(`Failed to delete chat file ${chatId}:`, error);
    }

    return true;
  }

  async updateChat(chatId: string, updates: Partial<Pick<Chat, 'title' | 'model' | 'systemPrompt'>>): Promise<Chat | null> {
    const chat = this.chats.get(chatId);
    if (!chat) {
      return null;
    }

    const updatedChat = {
      ...chat,
      ...updates,
      updatedAt: new Date().toISOString()
    };

    this.chats.set(chatId, updatedChat);
    await this.saveChat(updatedChat);
    return updatedChat;
  }

  // User API Keys management
  async getUserKeys(): Promise<UserAPIKeys> {
    return { ...this.userKeys };
  }

  async updateUserKeys(keys: Partial<UserAPIKeys & { baseUrl?: string }>): Promise<void> {
    // Extract baseUrl separately as it's not part of UserAPIKeys but we want to handle it
    const { baseUrl, ...apiKeys } = keys;
    this.userKeys = { ...this.userKeys, ...apiKeys };
    
    if (baseUrl !== undefined) {
      // Store base URL in user keys as well for simplicity
      (this.userKeys as any).baseUrl = baseUrl;
    }
    
    await this.saveUserKeys();
  }

  async validateUserKey(key: string): Promise<boolean> {
    // Basic validation for LiteLLM API key
    if (!key || key.trim().length === 0) {
      return false;
    }

    // For LiteLLM, we'll accept any non-empty key and validate it during actual use
    return key.length > 5;
  }

  getUserKey(): string | undefined {
    return this.userKeys.litellm;
  }
}
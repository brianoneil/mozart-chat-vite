import { ChatConfigManager } from '../config/chat-config';
import { LLMService } from './llm-service';
import { MCPService } from './mcp-service';
import { EnvConfigManager } from '../config/env-config';
import type { 
  Chat, 
  ChatMessage, 
  CreateChatRequest, 
  SendMessageRequest, 
  StreamChunk, 
  LLMConfig 
} from '../types/chat';

export class ChatService {
  private chatConfig: ChatConfigManager;
  private llmService: LLMService;
  private mcpService: MCPService;
  private envConfig: EnvConfigManager;

  constructor(chatConfig: ChatConfigManager, mcpService: MCPService, envConfig: EnvConfigManager) {
    this.chatConfig = chatConfig;
    this.mcpService = mcpService;
    this.envConfig = envConfig;
    this.llmService = new LLMService(mcpService, envConfig);
  }

  async createChat(request: CreateChatRequest): Promise<Chat> {
    return await this.chatConfig.createChat(request);
  }

  async getChat(chatId: string): Promise<Chat | null> {
    return await this.chatConfig.getChat(chatId);
  }

  async getAllChats(): Promise<Chat[]> {
    return await this.chatConfig.getAllChats();
  }

  async deleteChat(chatId: string): Promise<boolean> {
    return await this.chatConfig.deleteChat(chatId);
  }

  async *sendMessage(request: SendMessageRequest): AsyncIterableIterator<StreamChunk> {
    try {
      // Debug logging
      console.log('SendMessage request:', {
        chatId: request.chatId,
        hasApiKey: !!request.apiKey,
        apiKeyLength: request.apiKey?.length || 0
      });

      // Validate API key
      if (!request.apiKey || request.apiKey.trim().length === 0) {
        yield {
          type: 'error',
          error: 'API key is required but was not provided'
        };
        return;
      }

      const chat = await this.chatConfig.getChat(request.chatId);
      if (!chat) {
        yield {
          type: 'error',
          error: 'Chat not found'
        };
        return;
      }

      // Add user message
      await this.chatConfig.addMessage(request.chatId, {
        role: 'user',
        content: request.content
      });

      // Prepare messages for LLM
      const updatedChat = await this.chatConfig.getChat(request.chatId);
      if (!updatedChat) {
        yield {
          type: 'error',
          error: 'Failed to retrieve updated chat'
        };
        return;
      }

      // Create LLM config
      const llmConfig: LLMConfig = {
        provider: this.extractProviderFromModel(updatedChat.model),
        model: updatedChat.model,
        temperature: 0.7,
        maxTokens: 4096
      };

      let assistantContent = '';

      // Stream the response
      for await (const chunk of this.llmService.streamChatCompletion(
        updatedChat.messages,
        llmConfig,
        request.apiKey
      )) {
        if (chunk.type === 'token' && chunk.content) {
          assistantContent += chunk.content;
        }

        yield chunk;

        // If it's done, save the assistant's response
        if (chunk.type === 'done') {
          await this.chatConfig.addMessage(request.chatId, {
            role: 'assistant',
            content: assistantContent,
            metadata: chunk.metadata
          });
        }
      }

    } catch (error) {
      console.error('Error in sendMessage:', error);
      yield {
        type: 'error',
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      };
    }
  }

  private extractProviderFromModel(model: string): string {
    if (model.startsWith('gpt-')) {
      return 'openai';
    } else if (model.startsWith('claude-')) {
      return 'anthropic';
    } else if (model.startsWith('gemini-')) {
      return 'google';
    }
    return 'openai'; // default
  }

  async validateUserKey(provider: string, apiKey: string, model: string): Promise<{ valid: boolean; error?: string }> {
    return await this.llmService.validateApiKey(provider, apiKey, model);
  }


  // User API Keys management
  async getUserKeys() {
    return await this.chatConfig.getUserKeys();
  }

  async updateUserKeys(keys: any) {
    return await this.chatConfig.updateUserKeys(keys);
  }

  async getAvailableModels(): Promise<string[]> {
    return await this.llmService.getAvailableModels();
  }

  async *regenerateResponse(chatId: string, messageId: string, userApiKey: string): AsyncIterableIterator<StreamChunk> {
    try {
      const chat = await this.chatConfig.getChat(chatId);
      if (!chat) {
        yield {
          type: 'error',
          error: 'Chat not found'
        };
        return;
      }

      // Find the message to regenerate
      const messageIndex = chat.messages.findIndex(m => m.id === messageId);
      if (messageIndex === -1 || chat.messages[messageIndex].role !== 'assistant') {
        yield {
          type: 'error',
          error: 'Message not found or not an assistant message'
        };
        return;
      }

      // Get messages up to the point before this assistant message
      const messagesBeforeRegeneration = chat.messages.slice(0, messageIndex);

      const llmConfig: LLMConfig = {
        provider: this.extractProviderFromModel(chat.model),
        model: chat.model,
        temperature: 0.7,
        maxTokens: 4096
      };

      let newAssistantContent = '';

      // Stream the new response
      for await (const chunk of this.llmService.streamChatCompletion(
        messagesBeforeRegeneration,
        llmConfig,
        userApiKey
      )) {
        if (chunk.type === 'token' && chunk.content) {
          newAssistantContent += chunk.content;
        }

        yield chunk;

        // If it's done, update the assistant's message
        if (chunk.type === 'done') {
          chat.messages[messageIndex] = {
            ...chat.messages[messageIndex],
            content: newAssistantContent,
            timestamp: new Date().toISOString(),
            metadata: chunk.metadata
          };
          
          // Save the updated chat
          await this.chatConfig.updateChat(chatId, { title: chat.title });
        }
      }

    } catch (error) {
      console.error('Error in regenerateResponse:', error);
      yield {
        type: 'error',
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      };
    }
  }
}
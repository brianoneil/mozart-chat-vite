export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  metadata?: {
    model?: string;
    tokens?: {
      input: number;
      output: number;
    };
    tools?: string[];
  };
}

export interface Chat {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
  model: string;
  systemPrompt?: string;
}

export interface CreateChatRequest {
  title?: string;
  model: string;
  systemPrompt?: string;
}

export interface SendMessageRequest {
  chatId: string;
  content: string;
  apiKey: string;
}

export interface StreamChunk {
  type: 'token' | 'done' | 'error';
  content?: string;
  error?: string;
  metadata?: {
    model?: string;
    tokens?: {
      input: number;
      output: number;
    };
  };
}

export interface LLMConfig {
  provider: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
}

export interface UserAPIKeys {
  litellm?: string; // Single API key for LiteLLM proxy
}
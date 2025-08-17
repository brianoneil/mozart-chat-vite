import { ChatOpenAI } from '@langchain/openai';
import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';
import { StringOutputParser } from '@langchain/core/output_parsers';
import type { ChatMessage, StreamChunk, LLMConfig } from '../types/chat';
import { MCPService } from './mcp-service';
import { EnvConfigManager } from '../config/env-config';

export class LLMService {
  private mcpService: MCPService;
  private envConfig: EnvConfigManager;

  constructor(mcpService: MCPService, envConfig: EnvConfigManager) {
    this.mcpService = mcpService;
    this.envConfig = envConfig;
  }

  private createLLMInstance(config: LLMConfig, apiKey: string): ChatOpenAI {
    // Use LiteLLM proxy with OpenAI-compatible interface
    const baseURL = this.envConfig.getLLMBaseUrl();
    
    console.log('Creating LLM instance:', {
      model: config.model,
      hasApiKey: !!apiKey,
      apiKeyLength: apiKey?.length || 0,
      baseURL: baseURL
    });
    
    return new ChatOpenAI({
      modelName: config.model,
      apiKey: apiKey, // User's LiteLLM API key - correct parameter name
      temperature: config.temperature || 0.7,
      maxTokens: config.maxTokens || 4096,
      streaming: true,
      configuration: {
        baseURL: baseURL,
      },
    });
  }

  private convertMessagesToLangChain(messages: ChatMessage[]) {
    return messages.map(message => {
      switch (message.role) {
        case 'system':
          return new SystemMessage(message.content);
        case 'user':
          return new HumanMessage(message.content);
        case 'assistant':
          return new AIMessage(message.content);
        default:
          return new HumanMessage(message.content);
      }
    });
  }

  async *streamChatCompletion(
    messages: ChatMessage[],
    config: LLMConfig,
    apiKey: string,
    onChunk?: (chunk: StreamChunk) => void
  ): AsyncIterableIterator<StreamChunk> {
    try {
      // Check if we have MCP tools available
      const mcpData = this.mcpService.getAllMCPToolsForChat();
      const hasMCPTools = mcpData.tools.length > 0 && mcpData.client;

      if (hasMCPTools) {
        // Use MCP Agent for tool-enabled conversations
        yield* this.streamWithMCPAgent(messages, config, apiKey, mcpData, onChunk);
      } else {
        // Use basic LLM for conversations without tools
        yield* this.streamBasicCompletion(messages, config, apiKey, onChunk);
      }
    } catch (error) {
      console.error('Error in LLM streaming:', error);
      
      const errorChunk: StreamChunk = {
        type: 'error',
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      };

      if (onChunk) {
        onChunk(errorChunk);
      }
      
      yield errorChunk;
    }
  }

  private async *streamBasicCompletion(
    messages: ChatMessage[],
    config: LLMConfig,
    apiKey: string,
    onChunk?: (chunk: StreamChunk) => void
  ): AsyncIterableIterator<StreamChunk> {
    const llm = this.createLLMInstance(config, apiKey);
    const langChainMessages = this.convertMessagesToLangChain(messages);

    const parser = new StringOutputParser();
    const stream = await llm.pipe(parser).stream(langChainMessages);

    let fullContent = '';
    
    for await (const chunk of stream) {
      fullContent += chunk;
      
      const streamChunk: StreamChunk = {
        type: 'token',
        content: chunk
      };

      if (onChunk) {
        onChunk(streamChunk);
      }
      
      yield streamChunk;
    }

    // Send completion signal
    const doneChunk: StreamChunk = {
      type: 'done',
      metadata: {
        model: config.model,
        // TODO: Add token counting when available
      }
    };

    if (onChunk) {
      onChunk(doneChunk);
    }
    
    yield doneChunk;
  }

  private async *streamWithMCPAgent(
    messages: ChatMessage[],
    config: LLMConfig,
    apiKey: string,
    mcpData: { tools: any[], client: any },
    onChunk?: (chunk: StreamChunk) => void
  ): AsyncIterableIterator<StreamChunk> {
    try {
      const { MCPAgent } = await import('mcp-use');
      
      const llm = this.createLLMInstance(config, apiKey);
      
      // Create MCP Agent with tools
      const agent = new MCPAgent({
        llm: llm,
        client: mcpData.client,
        maxSteps: 10,
        useServerManager: false // Don't use server manager so we get actual MCP tools
      });

      console.log(`Using MCP Agent with ${mcpData.tools.length} available tools:`, mcpData.tools.slice(0, 5));
      console.log('All available tools:', mcpData.tools);

      // Convert chat messages to a single prompt for the agent
      const lastMessage = messages[messages.length - 1];
      const conversationContext = messages.slice(0, -1).map(msg => 
        `${msg.role}: ${msg.content}`
      ).join('\n');
      
      // Add tool guidance to help the agent understand available capabilities
      const toolGuidance = `
You have access to these powerful tools:
- Context7 tools (resolve-library-id, get-library-docs): Fetch and display documentation for any library or framework. Always show the user the actual content you retrieve.
- Chart tools (generate_*_chart): Create various types of charts and visualizations
- Sequential thinking tool: Use this for complex problem-solving

When using Context7 tools, always share the documentation content you retrieve with the user. Don't just say you can't do something - show them what you found.

`;
      
      const basePrompt = conversationContext ? 
        `Context:\n${conversationContext}\n\nUser: ${lastMessage.content}` : 
        lastMessage.content;
        
      const prompt = toolGuidance + basePrompt;

      // Use agent.stream() to capture tool results
      console.log('Running MCP agent with prompt:', prompt);
      const stream = agent.stream(prompt);
      
      let toolResults: string[] = [];
      let finalResult = '';
      let stepCount = 0;
      
      for await (const step of stream) {
        stepCount++;
        console.log(`Step ${stepCount}:`, {
          tool: step.action?.tool,
          hasObservation: !!step.observation
        });
        
        // Capture tool usage
        if (step.action?.tool && step.action?.toolInput) {
          const toolInput = typeof step.action.toolInput === 'string' 
            ? step.action.toolInput 
            : JSON.stringify(step.action.toolInput, null, 2);
            
          const toolChunk: StreamChunk = {
            type: 'token',
            content: `\n<div class="tool-usage">🛠️ <strong>Using tool:</strong> ${step.action.tool}<br><details><summary>Tool input</summary><pre>${toolInput}</pre></details></div>\n`
          };
          
          if (onChunk) onChunk(toolChunk);
          yield toolChunk;
        }
        
        // Capture and display tool results
        if (step.observation) {
          toolResults.push(step.observation);
          
          // Check if the observation contains URLs (like chart URLs)
          const isUrl = step.observation.includes('http') && step.observation.includes('://');
          let formattedObservation = step.observation;
          
          if (isUrl) {
            // If it's a URL, make it clickable and show as an image if it looks like an image
            const urlMatch = step.observation.match(/(https?:\/\/[^\s]+)/);
            if (urlMatch) {
              const url = urlMatch[1];
              formattedObservation = `<a href="${url}" target="_blank">${url}</a><br><img src="${url}" alt="Generated content" style="max-width: 500px; margin: 10px 0;" />`;
            }
          }
          
          // Stream the observation immediately
          const observationChunk: StreamChunk = {
            type: 'token',
            content: `\n<div class="tool-result">📄 <strong>Tool Result:</strong><br>${formattedObservation}</div>\n\n`
          };
          
          if (onChunk) onChunk(observationChunk);
          yield observationChunk;
        }
        
        // Safety limit
        if (stepCount > 15) {
          console.log('Breaking MCP agent stream after 15 steps');
          break;
        }
      }
      
      // Always provide a summary if we used tools
      if (toolResults.length > 0) {
        const summaryChunk: StreamChunk = {
          type: 'token',
          content: `\n<div class="tool-summary">✅ <strong>Completed successfully!</strong> Used ${toolResults.length} tool call(s) to fulfill your request.</div>`
        };
        
        if (onChunk) onChunk(summaryChunk);
        yield summaryChunk;
      } else {
        // If no tools were used, fall back to basic completion
        console.log('No tools used, falling back to basic completion...');
        yield* this.streamBasicCompletion(messages, config, apiKey, onChunk);
        return;
      }

      // Send completion signal
      const doneChunk: StreamChunk = {
        type: 'done',
        metadata: {
          model: config.model,
          tools: mcpData.tools
        }
      };

      if (onChunk) {
        onChunk(doneChunk);
      }
      
      yield doneChunk;

    } catch (error) {
      console.error('Error in MCP agent streaming:', error);
      
      // Fallback to basic completion on MCP agent error
      console.log('Falling back to basic completion...');
      yield* this.streamBasicCompletion(messages, config, apiKey, onChunk);
    }
  }


  async validateApiKey(apiKey: string, model: string = 'gpt-3.5-turbo'): Promise<{ valid: boolean; error?: string }> {
    try {
      const config: LLMConfig = {
        provider: 'litellm',
        model,
        maxTokens: 10 // Minimal tokens for validation
      };

      const llm = this.createLLMInstance(config, apiKey);
      
      // Try a simple completion to validate the key
      const testMessages = [new HumanMessage('Hi')];
      
      await llm.invoke(testMessages);
      
      return { valid: true };
    } catch (error: any) {
      let errorMessage = 'Invalid API key or configuration';
      
      if (error.message?.includes('401')) {
        errorMessage = 'Invalid API key';
      } else if (error.message?.includes('403')) {
        errorMessage = 'API key does not have permission for this model';
      } else if (error.message?.includes('404')) {
        errorMessage = 'Model not found';
      } else if (error.message?.includes('429')) {
        errorMessage = 'Rate limit exceeded';
      }

      return { 
        valid: false, 
        error: errorMessage 
      };
    }
  }

  async getAvailableModels(): Promise<string[]> {
    try {
      const baseURL = this.envConfig.getLLMBaseUrl();
      const adminKey = this.envConfig.getLiteLLMAdminKey();
      
      if (!adminKey) {
        console.warn('No LiteLLM admin key found, returning default models');
        return this.getDefaultModels();
      }

      // Call LiteLLM /models endpoint
      const response = await fetch(`${baseURL}/models`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${adminKey}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        console.error('Failed to fetch models from LiteLLM:', response.status);
        return this.getDefaultModels();
      }

      const data = await response.json();
      
      // LiteLLM returns models in OpenAI format: { data: [{ id: "model-name" }] }
      if (data.data && Array.isArray(data.data)) {
        return data.data.map((model: any) => model.id).filter(Boolean);
      }

      console.warn('Unexpected response format from LiteLLM models endpoint');
      return this.getDefaultModels();

    } catch (error) {
      console.error('Error fetching available models:', error);
      return this.getDefaultModels();
    }
  }

  private getDefaultModels(): string[] {
    // Fallback models if LiteLLM API is not available
    return [
      'gpt-4o',
      'gpt-4o-mini', 
      'gpt-4-turbo',
      'gpt-4',
      'gpt-3.5-turbo',
      'claude-3-5-sonnet-20241022',
      'claude-3-opus-20240229'
    ];
  }

  getSupportedProviders(): string[] {
    return ['openai', 'anthropic', 'google'];
  }
}
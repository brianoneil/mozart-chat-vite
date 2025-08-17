import { app } from 'electron';
import { promises as fs } from 'fs';
import path from 'path';

export interface EnvironmentConfig {
  litellmAdminKey?: string;
  litellmBaseUrl?: string;
  llmBaseUrl?: string;
  nodeEnv: string;
}

export class EnvConfigManager {
  private config: EnvironmentConfig;

  constructor() {
    this.config = {
      nodeEnv: process.env.NODE_ENV || 'production'
    };
  }

  async init(): Promise<void> {
    try {
      // Try to load from .env file in app directory
      await this.loadEnvFile();
    } catch (error) {
      console.log('No .env file found, using environment variables only');
    }

    // Override with actual environment variables
    this.loadFromProcessEnv();
  }

  private async loadEnvFile(): Promise<void> {
    try {
      const appPath = app.getAppPath();
      const envPath = path.join(appPath, '.env');
      
      console.log('Loading .env file from:', envPath);
      
      const envContent = await fs.readFile(envPath, 'utf8');
      const envVars = this.parseEnvFile(envContent);
      
      console.log('Parsed .env variables:', envVars);
      
      this.config = {
        ...this.config,
        litellmAdminKey: envVars.LITELLM_ADMIN_KEY,
        litellmBaseUrl: envVars.LITELLM_BASE_URL,
        llmBaseUrl: envVars.LLM_BASE_URL,
        nodeEnv: envVars.NODE_ENV || this.config.nodeEnv
      };
      
      console.log('Updated config:', this.config);
    } catch (error) {
      console.error('Failed to load .env file:', error);
      // File doesn't exist or can't be read
      throw error;
    }
  }

  private loadFromProcessEnv(): void {
    // Environment variables take precedence over .env file
    if (process.env.LITELLM_ADMIN_KEY) {
      this.config.litellmAdminKey = process.env.LITELLM_ADMIN_KEY;
    }
    
    if (process.env.LITELLM_BASE_URL) {
      this.config.litellmBaseUrl = process.env.LITELLM_BASE_URL;
    }

    if (process.env.LLM_BASE_URL) {
      this.config.llmBaseUrl = process.env.LLM_BASE_URL;
    }

    if (process.env.NODE_ENV) {
      this.config.nodeEnv = process.env.NODE_ENV;
    }
  }

  private parseEnvFile(content: string): Record<string, string> {
    const envVars: Record<string, string> = {};
    
    const lines = content.split('\n');
    for (const line of lines) {
      const trimmedLine = line.trim();
      
      // Skip empty lines and comments
      if (!trimmedLine || trimmedLine.startsWith('#')) {
        continue;
      }

      // Parse KEY=value format
      const equalIndex = trimmedLine.indexOf('=');
      if (equalIndex > 0) {
        const key = trimmedLine.substring(0, equalIndex).trim();
        const value = trimmedLine.substring(equalIndex + 1).trim();
        
        // Remove quotes if present
        const cleanValue = value.replace(/^["']|["']$/g, '');
        envVars[key] = cleanValue;
      }
    }

    return envVars;
  }

  getConfig(): EnvironmentConfig {
    return { ...this.config };
  }

  getLiteLLMAdminKey(): string | undefined {
    return this.config.litellmAdminKey;
  }

  getLiteLLMBaseUrl(): string | undefined {
    return this.config.litellmBaseUrl || 'https://api.openai.com/v1';
  }

  getLLMBaseUrl(): string {
    return this.config.llmBaseUrl || 'https://api.openai.com/v1';
  }

  isDevelopment(): boolean {
    return this.config.nodeEnv === 'development';
  }

  isProduction(): boolean {
    return this.config.nodeEnv === 'production';
  }
}
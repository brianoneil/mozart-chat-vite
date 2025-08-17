# mcp-use-ts

🚀 TypeScript library for connecting LangChain.js-compatible LLMs with MCP servers. Build powerful AI agents with dynamic tool access.

## Requirements

- Node.js 22.0.0+
- npm/yarn/pnpm

## Installation

```bash
npm install mcp-use langchain @langchain/openai dotenv
```

Create `.env`:
```
OPENAI_API_KEY=your_api_key
```

## Basic Usage

```typescript
import { ChatOpenAI } from '@langchain/openai'
import { MCPAgent, MCPClient } from 'mcp-use'
import 'dotenv/config'

async function main() {
  // 1. Configure MCP servers
  const config = {
    mcpServers: {
      playwright: { command: 'npx', args: ['@playwright/mcp@latest'] }
    }
  }
  const client = MCPClient.fromDict(config)

  // 2. Create LLM
  const llm = new ChatOpenAI({ modelName: 'gpt-4o' })

  // 3. Create agent
  const agent = new MCPAgent({ llm, client, maxSteps: 20 })

  // 4. Run query
  const result = await agent.run('Find the best restaurant in Tokyo using Google Search')
  console.log('Result:', result)
}

main().catch(console.error)
```

## MCPAgent Methods

### `run()` - Simple execution
```typescript
const result = await agent.run('What tools are available?')
console.log(result)
```

### `stream()` - Step-by-step execution
```typescript
const stream = agent.stream('Search for restaurants in Tokyo')
for await (const step of stream) {
  console.log(`Tool: ${step.action.tool}, Input: ${step.action.toolInput}`)
  console.log(`Result: ${step.observation}`)
}
```

### `streamEvents()` - Token-level streaming
```typescript
const eventStream = agent.streamEvents('What is the weather today?')
for await (const event of eventStream) {
  switch (event.event) {
    case 'on_chat_model_stream':
      if (event.data?.chunk?.content) {
        process.stdout.write(event.data.chunk.content)
      }
      break
    case 'on_tool_start':
      console.log(`\nTool started: ${event.name}`)
      break
    case 'on_tool_end':
      console.log(`Tool completed: ${event.name}`)
      break
  }
}
```

## AI SDK Integration

### Basic Setup
```typescript
import { ChatAnthropic } from '@langchain/anthropic'
import { LangChainAdapter } from 'ai'
import { createReadableStreamFromGenerator, MCPAgent, MCPClient, streamEventsToAISDK } from 'mcp-use'

export async function POST(req: Request) {
  const { prompt } = await req.json()

  const config = {
    mcpServers: {
      everything: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-everything'] }
    }
  }

  const client = new MCPClient(config)
  const llm = new ChatAnthropic({ model: 'claude-sonnet-4-20250514' })
  const agent = new MCPAgent({ llm, client, maxSteps: 10 })

  try {
    const streamEvents = agent.streamEvents(prompt)
    const aiSDKStream = streamEventsToAISDK(streamEvents)
    const readableStream = createReadableStreamFromGenerator(aiSDKStream)

    return LangChainAdapter.toDataStreamResponse(readableStream)
  }
  finally {
    await client.closeAllSessions()
  }
}
```

### Frontend Component
```typescript
import { useCompletion } from 'ai/react'

export function Chat() {
  const { completion, input, handleInputChange, handleSubmit } = useCompletion({
    api: '/api/chat',
  })

  return (
    <div>
      <div>{completion}</div>
      <form onSubmit={handleSubmit}>
        <input
          value={input}
          onChange={handleInputChange}
          placeholder="Ask me anything..."
        />
      </form>
    </div>
  )
}
```

## Configuration

### From JSON file
```json
{
  "mcpServers": {
    "playwright": {
      "command": "npx",
      "args": ["@playwright/mcp@latest"]
    }
  }
}
```

```typescript
const client = MCPClient.fromConfigFile('./mcp-config.json')
```

### Multi-server setup
```typescript
const config = {
  mcpServers: {
    airbnb: { command: 'npx', args: ['@openbnb/mcp-server-airbnb'] },
    playwright: { command: 'npx', args: ['@playwright/mcp@latest'] }
  }
}
const client = MCPClient.fromDict(config)
const agent = new MCPAgent({ llm, client, useServerManager: true })
```

## Security

### Tool restrictions
```typescript
const agent = new MCPAgent({
  llm,
  client,
  disallowedTools: ['file_system', 'network']
})
```

## Examples

Run examples with:
```bash
npm run example:browser     # Browser automation
npm run example:chat        # Interactive chat
npm run example:stream      # Streaming methods
npm run example:ai_sdk      # AI SDK integration
npm run example:multi       # Multiple servers
```

## Resources

- [GitHub Repository](https://github.com/mcp-use/mcp-use-ts)
- [Examples Directory](https://github.com/mcp-use/mcp-use-ts/tree/main/examples)

## License

MIT © [Zane](https://github.com/zandko)
# Contributing to MongoDB MCP Server

Thank you for your interest in contributing! This guide will help you get started.

## Development Setup

### Prerequisites

- Node.js 18+ (we recommend v22.4.1+)
- MongoDB instance for testing
- Git

### Quick Start

1. **Fork and Clone**
   ```bash
   git clone https://github.com/YOUR_USERNAME/mongo-ts-mcp.git
   cd mongo-ts-mcp
   ```

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Setup Configuration**
   ```bash
   cp config.json.example config.json
   # Edit config.json with your MongoDB details
   ```

4. **Run Development Server**
   ```bash
   npm start
   # Or with auto-reload:
   npm run watch
   ```

## Project Architecture

```
src/
├── index.ts       # MCP server setup & main entry point
├── connection.ts  # MongoDB connection management
├── tools.ts       # MCP tool implementations
└── logger.ts      # Logging utilities
```

### Key Files

- **`start-mcp.sh`**: Shell script for starting the server (must be executable)
- **`config.json`**: MongoDB connections (NOT committed to repo)
- **`config.json.example`**: Template for users to copy
- **`tsconfig.json`**: TypeScript configuration

## Code Style

### TypeScript Guidelines

- Use **strict mode** (already configured)
- Prefer **explicit types** over `any`
- Use **ES modules** (`import/export`)
- **No `.js` extensions** in imports (we use `tsx`)

Example:
```typescript
// ✅ Good
import { something } from "./module";
import type { SomeType } from "./types";

// ❌ Bad
import { something } from "./module.js";
const x: any = getData();
```

### Naming Conventions

- **Functions**: `camelCase` - `connectDB()`, `handleToolCall()`
- **Constants**: `UPPER_SNAKE_CASE` - `MAX_RETRIES`
- **Types/Interfaces**: `PascalCase` - `ToolArguments`, `ConnectionConfig`
- **Files**: `camelCase.ts` - `connection.ts`, `toolsHandler.ts`

## Adding New Features

### Adding a New MCP Tool

1. **Define the tool in `tools.ts`**:
   ```typescript
   const myNewTool: Tool = {
     name: "my_new_tool",
     description: "What this tool does",
     inputSchema: {
       type: "object",
       properties: {
         connection: { type: "string" },
         // ... other parameters
       },
       required: ["connection"]
     }
   };
   ```

2. **Add to `toolsOperation` array**:
   ```typescript
   export const toolsOperation: Tool[] = [
     // ... existing tools
     myNewTool,
   ];
   ```

3. **Implement handler in `handleToolCall()`**:
   ```typescript
   case "my_new_tool":
     // Your implementation
     return {
       content: [{ type: "text", text: result }]
     };
   ```

4. **Test with Claude Desktop**

## Testing

### Manual Testing with Claude Desktop

1. Update your `claude_desktop_config.json`
2. Restart Claude Desktop
3. Test your new tool:
   ```
   Use the my_new_tool to ...
   ```

### Testing Script Changes

```bash
# Test start-mcp.sh
bash start-mcp.sh

# Should output Node version and start server
```

## Commit Guidelines

### Commit Message Format

```
<type>: <subject>

<body>

<footer>
```

**Types:**
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `refactor`: Code refactoring
- `test`: Adding tests
- `chore`: Maintenance tasks

**Examples:**
```
feat: add distinct_values tool for getting unique field values

fix: handle connection timeout in aggregation pipeline

docs: update README with Windows installation steps
```

### Before Committing

1. **Test locally**
   ```bash
   npm start
   # Verify no errors
   ```

2. **Check TypeScript**
   ```bash
   npx tsc --noEmit
   # Should have no errors
   ```

3. **Format code** (if using Prettier)
   ```bash
   npm run format
   ```

## Pull Request Process

1. **Create a feature branch**
   ```bash
   git checkout -b feature/my-new-feature
   ```

2. **Make your changes**
   - Follow code style guidelines
   - Add/update documentation
   - Test thoroughly

3. **Commit with clear messages**
   ```bash
   git commit -m "feat: add support for MongoDB transactions"
   ```

4. **Push to your fork**
   ```bash
   git push origin feature/my-new-feature
   ```

5. **Open Pull Request**
   - Describe what changed and why
   - Reference any related issues
   - Add screenshots/examples if applicable

## Common Issues

### "Cannot find module" Error

Make sure imports don't have `.js` extensions:
```typescript
// ✅ Correct (when using tsx)
import { logger } from "./logger";

// ❌ Wrong
import { logger } from "./logger.js";
```

### start-mcp.sh Not Executable

```bash
chmod +x start-mcp.sh
```

### Node Version Issues

Use nvm to manage Node versions:
```bash
nvm install 22.4.1
nvm use 22.4.1
```

## Need Help?

- 📖 Check the [README](./README.md)
- 🐛 [Open an issue](https://github.com/YOUR_USERNAME/mongo-ts-mcp/issues)
- 💬 Ask in the pull request

## License

By contributing, you agree that your contributions will be licensed under the same license as the project.

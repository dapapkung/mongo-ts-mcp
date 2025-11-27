import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

import { handleToolCall, ToolArguments, toolsOperation } from "./tools";
import logger from "./logger";
import { connectDB, connections, disconnectAll, loadConfig } from "./connection";

// ============================================================================
// MCP Server Setup
// ============================================================================

async function setupServer(): Promise<Server> {
  const server = new Server(
    {
      name: "mongo-ts-mcp-server",
      version: "1.0.0",
    },
    {
      capabilities: {
        tools: {
            listChanged: true
        },
      },
    }
  );

  // Register tool operation list handler
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
        tools: toolsOperation,
    };
  });


  // Register tool call handler
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    try {
      const { name } = request.params;
      const argsRaw = request.params.arguments;

      if (argsRaw == null || typeof argsRaw !== "object") {
        throw new Error("Invalid tool arguments");
      }

      return await handleToolCall(name, argsRaw as unknown as ToolArguments);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      logger.error(`Tool error (${request.params.name}):`, errorMessage);

      return {
        content: [
          {
            type: "text",
            text: `Error: ${errorMessage}`,
          },
        ],
        isError: true,
      };
    }
  });

  return server;
}

// ============================================================================
// Main Entry Point
// ============================================================================

async function main(): Promise<void> {
  try {
    logger.info("Starting MongoDB MCP Server...");

    // Load configuration
    const config = await loadConfig();
    logger.info(
      `Loaded ${Object.keys(config.connections).length} connection(s)`
    );

    // Connect to all databases
    await Promise.allSettled(
      Object.entries(config.connections).map(([name, connConfig]) =>
        connectDB(name, connConfig)
      )
    );

    if (connections.size === 0) {
      logger.error("No database connections established — MCP still running, but tools will error.");
    }

    logger.success(`Successfully connected to ${connections.size} database(s)`);

    // Setup and start MCP server
    const server = await setupServer();
    const transport = new StdioServerTransport();
    await server.connect(transport);

    logger.success("MongoDB MCP Server ready on stdio");
  } catch (error) {
    logger.error("Fatal error during startup:", error);
    // process.exit(1);
  }
}

// ============================================================================
// Graceful Shutdown
// ============================================================================

async function shutdown(signal: string): Promise<void> {
  logger.info(`Received ${signal}, shutting down gracefully...`);

  try {
    await disconnectAll();
    logger.success("All connections closed");
    process.exit(0);
  } catch (error) {
    logger.error("Error during shutdown:", error);
    process.exit(1);
  }
}

// Register shutdown handlers
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

// Handle uncaught errors
process.on("uncaughtException", (error) => {
  logger.error("Uncaught exception:", error);
  shutdown("UNCAUGHT_EXCEPTION");
});

process.on("unhandledRejection", (reason) => {
  logger.error("Unhandled rejection:", reason);
  shutdown("UNHANDLED_REJECTION");
});

// Start the server
main().catch(err => {
  console.error("[SERVER ERROR]", err);
});

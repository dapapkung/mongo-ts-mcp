import { MongoClient, type Db } from "mongodb";
import { readFile } from "node:fs/promises";

import path from "path";
import { fileURLToPath } from "url";
import logger from "./logger";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ============================================================================
// Types
// ============================================================================

interface ConnectionConfig {
  uri: string;
  database: string;
  username?: string;
  password?: string;
  description: string;
  options?: {
    maxPoolSize?: number;
    minPoolSize?: number;
    maxIdleTimeMS?: number;
  };
}

interface Config {
  connections: Record<string, ConnectionConfig>;
}

interface Connection {
  client: MongoClient;
  db: Db;
  info: ConnectionConfig;
}

const connections = new Map<string, Connection>();

// ============================================================================
// Configuration Management
// ============================================================================

async function loadConfig(): Promise<Config> {
  try {
    const configPath = path.join(__dirname, "../config.json");
    const configFile = await readFile(configPath, "utf-8");
    const config = JSON.parse(configFile) as Config;

    // Validate config
    if (!config.connections || typeof config.connections !== "object") {
      throw new Error("Invalid config: missing 'connections' object");
    }

    // Process environment variables in config
    return processEnvVariables(config);
  } catch (error) {
    logger.error("Failed to load config:", error);
    throw error;
  }
}

function processEnvVariables(config: Config): Config {
  const processed = { ...config };

  for (const [name, conn] of Object.entries(processed.connections)) {
    processed.connections[name] = {
      ...conn,
      uri: replaceEnvVars(conn.uri),
      database: replaceEnvVars(conn.database),
      ...(conn.username ? { username: replaceEnvVars(conn.username) } : {}),
      ...(conn.password ? { password: replaceEnvVars(conn.password) } : {}),
    };
  }

  return processed;
}

function replaceEnvVars(value: string): string {
  return value.replace(/\$\{([^}]+)\}/g, (_, key) => process.env[key] ?? "");
}

// ============================================================================
// Database Connection Management
// ============================================================================

async function connectDB(
  name: string,
  config: ConnectionConfig
): Promise<void> {
  try {
    let uri = config.uri;

    // Add credentials to URI if provided
    if (config.username && config.password) {
      const url = new URL(uri);
      url.username = encodeURIComponent(config.username);
      url.password = encodeURIComponent(config.password);
      uri = url.toString();
    }

    const clientOptions = {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 10000,
      maxPoolSize: config.options?.maxPoolSize ?? 10,
      minPoolSize: config.options?.minPoolSize ?? 2,
      maxIdleTimeMS: config.options?.maxIdleTimeMS ?? 30000,
    };

    const client = new MongoClient(uri, clientOptions);
    await client.connect();

    // Verify connection with ping
    const db = client.db(config.database);
    await db.command({ ping: 1 });

    connections.set(name, { client, db, info: config });
    logger.success(`Connected to ${name}: ${config.database}`);
  } catch (error) {
    logger.error(`Failed to connect to ${name}:`, error);
    throw error;
  }
}

async function disconnectAll(): Promise<void> {
  const closePromises = Array.from(connections.entries()).map(
    async ([name, conn]) => {
      try {
        await conn.client.close();
        logger.info(`Closed connection: ${name}`);
      } catch (error) {
        logger.error(`Error closing ${name}:`, error);
      }
    }
  );

  await Promise.all(closePromises);
  connections.clear();
}

function getConnection(name: string): Connection {
  const conn = connections.get(name);
  if (!conn) {
    throw new Error(
      `Connection '${name}' not found. Available: ${Array.from(connections.keys()).join(", ")}`
    );
  }
  return conn;
}

export {
  connections,

  loadConfig,
  connectDB,
  disconnectAll,
  getConnection,
};
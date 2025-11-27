import {
  type Tool,
  type CallToolResult,
} from "@modelcontextprotocol/sdk/types.js";
import { connections, getConnection } from "./connection";

interface ToolArguments {
  connection: string;
  collection?: string;
  filter?: string;
  limit?: number;
  sort?: string;
  pipeline?: string;
  sample_size?: number;
  documents?: string;
  update?: string;
  multi?: boolean;
}

// ============================================================================
// Tool Handlers
// ============================================================================

async function handleListConnections(): Promise<CallToolResult> {
  const connList = Array.from(connections.entries()).map(([name, conn]) => ({
    name,
    database: conn.info.database,
    description: conn.info.description,
    status: "connected",
    poolSize: conn.info.options?.maxPoolSize ?? 10,
  }));

  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(connList, null, 2),
      },
    ],
  };
}

async function handleListCollections(
  args: ToolArguments
): Promise<CallToolResult> {
  const conn = getConnection(args.connection);
  const collections = await conn.db.listCollections().toArray();

  const collectionInfo = await Promise.all(
    collections.map(async (coll) => {
      const stats = await conn.db
        .collection(coll.name)
        .estimatedDocumentCount();
      return {
        name: coll.name,
        type: coll.type,
        estimatedCount: stats,
      };
    })
  );

  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(collectionInfo, null, 2),
      },
    ],
  };
}

async function handleCountDocuments(
  args: ToolArguments
): Promise<CallToolResult> {
  if (!args.collection) {
    throw new Error("collection parameter is required");
  }

  const conn = getConnection(args.connection);
  const filter = args.filter ? JSON.parse(args.filter) : {};
  const count = await conn.db.collection(args.collection).countDocuments(filter);

  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            connection: args.connection,
            collection: args.collection,
            filter,
            count,
          },
          null,
          2
        ),
      },
    ],
  };
}

async function handleFindDocuments(
  args: ToolArguments
): Promise<CallToolResult> {
  if (!args.collection) {
    throw new Error("collection parameter is required");
  }

  const conn = getConnection(args.connection);
  const filter = args.filter ? JSON.parse(args.filter) : {};
  const limit = args.limit ?? 10;
  const sort = args.sort ? JSON.parse(args.sort) : {};

  const documents = await conn.db
    .collection(args.collection)
    .find(filter)
    .sort(sort)
    .limit(limit)
    .toArray();

  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            connection: args.connection,
            collection: args.collection,
            filter,
            sort,
            limit,
            count: documents.length,
            documents,
          },
          null,
          2
        ),
      },
    ],
  };
}

async function handleAggregate(args: ToolArguments): Promise<CallToolResult> {
  if (!args.collection || !args.pipeline) {
    throw new Error("collection and pipeline parameters are required");
  }

  const conn = getConnection(args.connection);
  const pipeline = JSON.parse(args.pipeline);

  if (!Array.isArray(pipeline)) {
    throw new Error("pipeline must be a JSON array");
  }

  const results = await conn.db
    .collection(args.collection)
    .aggregate(pipeline)
    .toArray();

  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            connection: args.connection,
            collection: args.collection,
            pipelineStages: pipeline.length,
            resultCount: results.length,
            results,
          },
          null,
          2
        ),
      },
    ],
  };
}

async function handleAnalyzeSchema(
  args: ToolArguments
): Promise<CallToolResult> {
  if (!args.collection) {
    throw new Error("collection parameter is required");
  }

  const conn = getConnection(args.connection);
  const sampleSize = args.sample_size ?? 100;

  // Get total count first
  const totalCount = await conn.db
    .collection(args.collection)
    .estimatedDocumentCount();

  // Sample documents
  const samples = await conn.db
    .collection(args.collection)
    .aggregate([{ $sample: { size: Math.min(sampleSize, totalCount) } }])
    .toArray();

  // Analyze schema with type detection
  const schema = new Map<
    string,
    { type: Set<string>; examples: unknown[]; count: number; nullCount: number }
  >();

  for (const doc of samples) {
    for (const [key, value] of Object.entries(doc)) {
      if (!schema.has(key)) {
        schema.set(key, {
          type: new Set(),
          examples: [],
          count: 0,
          nullCount: 0,
        });
      }

      const field = schema.get(key)!;
      field.count++;

      if (value === null || value === undefined) {
        field.nullCount++;
      } else {
        const type = Array.isArray(value)
          ? "array"
          : value instanceof Date
            ? "date"
            : typeof value;

        field.type.add(type);

        if (field.examples.length < 3) {
          field.examples.push(value);
        }
      }
    }
  }

  // Convert schema to serializable format
  const schemaObject = Object.fromEntries(
    Array.from(schema.entries()).map(([key, value]) => [
      key,
      {
        types: Array.from(value.type),
        examples: value.examples,
        frequency: `${((value.count / samples.length) * 100).toFixed(1)}%`,
        nullFrequency: `${((value.nullCount / samples.length) * 100).toFixed(1)}%`,
      },
    ])
  );

  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            connection: args.connection,
            collection: args.collection,
            totalDocuments: totalCount,
            sampleSize: samples.length,
            totalFields: schema.size,
            schema: schemaObject,
          },
          null,
          2
        ),
      },
    ],
  };
}

async function handleInsertDocuments(
  args: ToolArguments
): Promise<CallToolResult> {
  if (!args.collection || !args.documents) {
    throw new Error("collection and documents parameters are required");
  }

  const conn = getConnection(args.connection);
  const documents = JSON.parse(args.documents);
  const docsArray = Array.isArray(documents) ? documents : [documents];

  const result = await conn.db
    .collection(args.collection)
    .insertMany(docsArray);

  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            connection: args.connection,
            collection: args.collection,
            insertedCount: result.insertedCount,
            insertedIds: result.insertedIds,
          },
          null,
          2
        ),
      },
    ],
  };
}

async function handleUpdateDocuments(
  args: ToolArguments
): Promise<CallToolResult> {
  if (!args.collection || !args.filter || !args.update) {
    throw new Error("collection, filter, and update parameters are required");
  }

  const conn = getConnection(args.connection);
  const filter = JSON.parse(args.filter);
  const update = JSON.parse(args.update);
  const multi = args.multi ?? true;

  const result = multi
    ? await conn.db.collection(args.collection).updateMany(filter, update)
    : await conn.db.collection(args.collection).updateOne(filter, update);

  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            connection: args.connection,
            collection: args.collection,
            matchedCount: result.matchedCount,
            modifiedCount: result.modifiedCount,
            upsertedId: result.upsertedId,
            upsertedCount: result.upsertedCount,
          },
          null,
          2
        ),
      },
    ],
  };
}

async function handleDeleteDocuments(
  args: ToolArguments
): Promise<CallToolResult> {
  if (!args.collection || !args.filter) {
    throw new Error("collection and filter parameters are required");
  }

  const conn = getConnection(args.connection);
  const filter = JSON.parse(args.filter);
  const multi = args.multi ?? true;

  const result = multi
    ? await conn.db.collection(args.collection).deleteMany(filter)
    : await conn.db.collection(args.collection).deleteOne(filter);

  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            connection: args.connection,
            collection: args.collection,
            deletedCount: result.deletedCount,
          },
          null,
          2
        ),
      },
    ],
  };
}

async function handleGetIndexes(args: ToolArguments): Promise<CallToolResult> {
  if (!args.collection) {
    throw new Error("collection parameter is required");
  }

  const conn = getConnection(args.connection);
  const indexes = await conn.db.collection(args.collection).indexes();

  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            connection: args.connection,
            collection: args.collection,
            indexes,
          },
          null,
          2
        ),
      },
    ],
  };
}

async function handleGetStats(args: ToolArguments): Promise<CallToolResult> {
  if (!args.collection) {
    throw new Error("collection parameter is required");
  }

  const conn = getConnection(args.connection);
  const stats = await conn.db.command({ collStats: args.collection });

  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            connection: args.connection,
            collection: args.collection,
            stats: {
              count: stats.count,
              size: stats.size,
              avgObjSize: stats.avgObjSize,
              storageSize: stats.storageSize,
              totalIndexSize: stats.totalIndexSize,
              indexSizes: stats.indexSizes,
            },
          },
          null,
          2
        ),
      },
    ],
  };
}

// ============================================================================
// Tool Definitions
// ============================================================================

const toolsOperation: Tool[] = [
  {
    name: "list_connections",
    description: "List all available MongoDB connections with their status",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "list_collections",
    description:
      "List all collections in a database with estimated document counts",
    inputSchema: {
      type: "object",
      properties: {
        connection: {
          type: "string",
          description: "Connection name (e.g., production, staging, analytics)",
        },
      },
      required: ["connection"],
    },
  },
  {
    name: "count_documents",
    description: "Count documents matching a filter in a collection",
    inputSchema: {
      type: "object",
      properties: {
        connection: {
          type: "string",
          description: "Connection name",
        },
        collection: {
          type: "string",
          description: "Collection name",
        },
        filter: {
          type: "string",
          description:
            'MongoDB filter as JSON string (e.g., \'{"status": "active"}\')',
          default: "{}",
        },
      },
      required: ["connection", "collection"],
    },
  },
  {
    name: "find_documents",
    description: "Find documents with filter, sort, and limit options",
    inputSchema: {
      type: "object",
      properties: {
        connection: {
          type: "string",
          description: "Connection name",
        },
        collection: {
          type: "string",
          description: "Collection name",
        },
        filter: {
          type: "string",
          description:
            'MongoDB filter as JSON string (e.g., \'{"age": {"$gt": 18}}\')',
          default: "{}",
        },
        limit: {
          type: "number",
          description: "Maximum number of documents to return",
          default: 10,
        },
        sort: {
          type: "string",
          description:
            'Sort options as JSON string (e.g., \'{"createdAt": -1}\')',
          default: "{}",
        },
      },
      required: ["connection", "collection"],
    },
  },
  {
    name: "aggregate",
    description: "Execute a MongoDB aggregation pipeline",
    inputSchema: {
      type: "object",
      properties: {
        connection: {
          type: "string",
          description: "Connection name",
        },
        collection: {
          type: "string",
          description: "Collection name",
        },
        pipeline: {
          type: "string",
          description:
            'Aggregation pipeline as JSON array (e.g., \'[{"$match": {"status": "active"}}, {"$group": {"_id": "$category", "count": {"$sum": 1}}}]\')',
        },
      },
      required: ["connection", "collection", "pipeline"],
    },
  },
  {
    name: "analyze_schema",
    description:
      "Analyze collection schema by sampling documents and detecting field types",
    inputSchema: {
      type: "object",
      properties: {
        connection: {
          type: "string",
          description: "Connection name",
        },
        collection: {
          type: "string",
          description: "Collection name",
        },
        sample_size: {
          type: "number",
          description: "Number of documents to sample for schema analysis",
          default: 100,
        },
      },
      required: ["connection", "collection"],
    },
  },
  {
    name: "insert_documents",
    description: "Insert one or more documents into a collection",
    inputSchema: {
      type: "object",
      properties: {
        connection: {
          type: "string",
          description: "Connection name",
        },
        collection: {
          type: "string",
          description: "Collection name",
        },
        documents: {
          type: "string",
          description:
            'Document(s) to insert as JSON string (e.g., \'{"name": "John", "age": 30}\' or \'[{...}, {...}]\')',
        },
      },
      required: ["connection", "collection", "documents"],
    },
  },
  {
    name: "update_documents",
    description: "Update documents matching a filter",
    inputSchema: {
      type: "object",
      properties: {
        connection: {
          type: "string",
          description: "Connection name",
        },
        collection: {
          type: "string",
          description: "Collection name",
        },
        filter: {
          type: "string",
          description:
            'Filter to match documents (e.g., \'{"status": "pending"}\')',
        },
        update: {
          type: "string",
          description:
            'Update operation (e.g., \'{"$set": {"status": "completed"}}\')',
        },
        multi: {
          type: "boolean",
          description:
            "Update multiple documents (true) or just one (false)",
          default: true,
        },
      },
      required: ["connection", "collection", "filter", "update"],
    },
  },
  {
    name: "delete_documents",
    description: "Delete documents matching a filter",
    inputSchema: {
      type: "object",
      properties: {
        connection: {
          type: "string",
          description: "Connection name",
        },
        collection: {
          type: "string",
          description: "Collection name",
        },
        filter: {
          type: "string",
          description:
            'Filter to match documents (e.g., \'{"status": "deleted"}\')',
        },
        multi: {
          type: "boolean",
          description:
            "Delete multiple documents (true) or just one (false)",
          default: true,
        },
      },
      required: ["connection", "collection", "filter"],
    },
  },
  {
    name: "get_indexes",
    description: "Get all indexes for a collection",
    inputSchema: {
      type: "object",
      properties: {
        connection: {
          type: "string",
          description: "Connection name",
        },
        collection: {
          type: "string",
          description: "Collection name",
        },
      },
      required: ["connection", "collection"],
    },
  },
  {
    name: "get_stats",
    description: "Get statistics about a collection (size, count, indexes)",
    inputSchema: {
      type: "object",
      properties: {
        connection: {
          type: "string",
          description: "Connection name",
        },
        collection: {
          type: "string",
          description: "Collection name",
        },
      },
      required: ["connection", "collection"],
    },
  },
];

// ============================================================================
// Tool Router
// ============================================================================

async function handleToolCall(
  name: string,
  args: ToolArguments
): Promise<CallToolResult> {
  const handlers: Record<string, (args: ToolArguments) => Promise<CallToolResult>> = {
    list_connections: handleListConnections,
    list_collections: handleListCollections,
    count_documents: handleCountDocuments,
    find_documents: handleFindDocuments,
    aggregate: handleAggregate,
    analyze_schema: handleAnalyzeSchema,
    insert_documents: handleInsertDocuments,
    update_documents: handleUpdateDocuments,
    delete_documents: handleDeleteDocuments,
    get_indexes: handleGetIndexes,
    get_stats: handleGetStats,
  };

  const handler = handlers[name];
  if (!handler) {
    throw new Error(
      `Unknown tool: ${name}. Available: ${Object.keys(handlers).join(", ")}`
    );
  }

  return handler(args);
}

export {
    type ToolArguments,

    toolsOperation,
    
    handleToolCall,
}
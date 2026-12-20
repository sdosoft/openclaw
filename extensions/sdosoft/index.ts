import { definePluginEntry, type OpenClawPluginApi } from "openclaw/plugin-sdk/plugin-entry";
import { textResult } from "openclaw/plugin-sdk/tool-results";
import { Type } from "typebox";
import { resolveSdoSoftConfig } from "./src/config.js";
import { DigitalBrainClient } from "./src/digital-brain-client.js";

const knowledgeListSchema = Type.Object({}, { additionalProperties: false });
const knowledgeSearchSchema = Type.Object(
  {
    knowledgeBaseId: Type.Integer({
      minimum: 1,
      description: "Sidu AI knowledge base ID.",
    }),
    query: Type.String({
      minLength: 1,
      maxLength: 1000,
      description: "Question or keywords to search for.",
    }),
    topK: Type.Optional(
      Type.Integer({
        minimum: 1,
        maximum: 20,
        default: 3,
        description: "Maximum number of matching chunks.",
      }),
    ),
    threshold: Type.Optional(
      Type.Number({
        minimum: 0,
        maximum: 1,
        default: 0.35,
        description: "Minimum similarity score from 0 to 1.",
      }),
    ),
    semanticHighlight: Type.Optional(
      Type.Boolean({
        default: false,
        description: "Ask Digital Brain to highlight semantic matches.",
      }),
    ),
  },
  { additionalProperties: false },
);
const serviceSessionsSchema = Type.Object(
  {
    status: Type.Optional(
      Type.Union([Type.Literal("active"), Type.Literal("closed")], {
        description: "Optional customer-service session status.",
      }),
    ),
  },
  { additionalProperties: false },
);
const serviceHistorySchema = Type.Object(
  {
    sessionUuid: Type.String({
      minLength: 36,
      maxLength: 64,
      pattern: "^[0-9a-fA-F-]{36,64}$",
      description: "Sidu AI customer-service session UUID.",
    }),
  },
  { additionalProperties: false },
);

function createClient(api: OpenClawPluginApi): DigitalBrainClient {
  const config = resolveSdoSoftConfig(api.pluginConfig, api.config);
  return new DigitalBrainClient({
    baseUrl: config.baseUrl,
    accessToken: config.accessToken,
    timeoutMs: config.timeoutSeconds * 1000,
  });
}

async function externalResult(value: unknown) {
  const { wrapExternalContent } = await import("openclaw/plugin-sdk/security-runtime");
  return textResult(
    wrapExternalContent(JSON.stringify(value), { source: "api", includeWarning: false }),
    value,
  );
}

function readInputRecord(value: unknown, toolLabel: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Provide an object for ${toolLabel}.`);
  }
  return value as Record<string, unknown>;
}

function registerTools(api: OpenClawPluginApi): void {
  api.registerTool(
    {
      contextVersion: 2,
      create: (context) => ({
        name: "sdosoft_knowledge_list",
        label: "List Sidu AI knowledge bases",
        description:
          "List Sidu AI knowledge bases available to the configured Digital Brain account.",
        parameters: knowledgeListSchema,
        async execute(_toolCallId, _input, signal) {
          context.assertInvocationCurrent();
          signal?.throwIfAborted();
          return externalResult(await createClient(api).listKnowledgeBases(signal));
        },
      }),
    },
    { name: "sdosoft_knowledge_list", workspaceAccess: false },
  );
  api.registerTool(
    {
      contextVersion: 2,
      create: (context) => ({
        name: "sdosoft_knowledge_search",
        label: "Search Sidu AI knowledge",
        description:
          "Search one Sidu AI knowledge base through Digital Brain. Returns the service-owned relevance results and source metadata.",
        parameters: knowledgeSearchSchema,
        async execute(_toolCallId, rawInput, signal) {
          context.assertInvocationCurrent();
          signal?.throwIfAborted();
          const input = readInputRecord(rawInput, "sdosoft_knowledge_search");
          const knowledgeBaseId = input.knowledgeBaseId;
          const query = input.query;
          if (!Number.isInteger(knowledgeBaseId) || (knowledgeBaseId as number) < 1) {
            throw new Error("Provide a positive Sidu AI knowledge base ID.");
          }
          if (typeof query !== "string" || !query.trim() || query.length > 1000) {
            throw new Error("Provide a Sidu AI knowledge search query from 1 to 1000 characters.");
          }
          return externalResult(
            await createClient(api).searchKnowledgeBase(
              knowledgeBaseId as number,
              {
                query: query.trim(),
                ...(typeof input.topK === "number" ? { topK: input.topK } : {}),
                ...(typeof input.threshold === "number" ? { threshold: input.threshold } : {}),
                ...(typeof input.semanticHighlight === "boolean"
                  ? { semanticHighlight: input.semanticHighlight }
                  : {}),
              },
              signal,
            ),
          );
        },
      }),
    },
    { name: "sdosoft_knowledge_search", workspaceAccess: false },
  );
  api.registerTool(
    {
      contextVersion: 2,
      create: (context) => ({
        name: "sdosoft_service_sessions",
        label: "List Sidu AI service sessions",
        description:
          "List Sidu AI customer-service sessions visible to the configured Digital Brain account.",
        parameters: serviceSessionsSchema,
        async execute(_toolCallId, rawInput, signal) {
          context.assertInvocationCurrent();
          signal?.throwIfAborted();
          const input = readInputRecord(rawInput, "sdosoft_service_sessions");
          const status =
            input.status === "active" || input.status === "closed" ? input.status : undefined;
          return externalResult(await createClient(api).listServiceSessions(status, signal));
        },
      }),
    },
    { name: "sdosoft_service_sessions", workspaceAccess: false },
  );
  api.registerTool(
    {
      contextVersion: 2,
      create: (context) => ({
        name: "sdosoft_service_history",
        label: "Read Sidu AI service history",
        description:
          "Read chat history for one Sidu AI customer-service session visible to the configured account.",
        parameters: serviceHistorySchema,
        async execute(_toolCallId, rawInput, signal) {
          context.assertInvocationCurrent();
          signal?.throwIfAborted();
          const input = readInputRecord(rawInput, "sdosoft_service_history");
          if (typeof input.sessionUuid !== "string") {
            throw new Error("Provide a Sidu AI customer-service session UUID.");
          }
          return externalResult(
            await createClient(api).getServiceHistory(input.sessionUuid, signal),
          );
        },
      }),
    },
    { name: "sdosoft_service_history", workspaceAccess: false },
  );
}

export default definePluginEntry({
  id: "sdosoft",
  name: "Sidu AI",
  description: "Sidu AI Digital Brain knowledge and customer-service tools",
  register: registerTools,
});

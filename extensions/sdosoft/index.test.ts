import assert from "node:assert/strict";
import type { OpenClawPluginApi } from "openclaw/plugin-sdk/plugin-entry";
import { createTestPluginApi } from "openclaw/plugin-sdk/plugin-test-api";
import { expect, it, vi } from "vitest";
import plugin from "./index.js";

function register() {
  const registerTool = vi.fn<OpenClawPluginApi["registerTool"]>();
  const api = createTestPluginApi({
    id: "sdosoft",
    pluginConfig: {
      baseUrl: "https://digital-brain.example.test",
      accessToken: "test-token",
    },
    registerTool,
  });
  plugin.register?.(api);
  return { api, registerTool };
}

it("registers the four read-only Sidu AI tools", () => {
  const { registerTool } = register();
  expect(
    registerTool.mock.calls.map((call) => {
      const metadata = call[1];
      assert(metadata && typeof metadata === "object");
      return metadata.name;
    }),
  ).toEqual([
    "sdosoft_knowledge_list",
    "sdosoft_knowledge_search",
    "sdosoft_service_sessions",
    "sdosoft_service_history",
  ]);
});

it("requires a search query and positive knowledge base ID", async () => {
  const { registerTool } = register();
  const factory = registerTool.mock.calls[1]?.[0];
  assert(factory && "create" in factory, "expected tool factory");
  const tool = factory.create({
    assertInvocationCurrent: vi.fn(),
  } as never);
  assert(tool && !Array.isArray(tool));

  await expect(tool.execute("bad-id", { knowledgeBaseId: 0, query: "help" })).rejects.toThrow(
    "positive Sidu AI knowledge base ID",
  );
  await expect(tool.execute("bad-query", { knowledgeBaseId: 1, query: " " })).rejects.toThrow(
    "1 to 1000 characters",
  );
});

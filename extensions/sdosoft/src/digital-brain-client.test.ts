import assert from "node:assert/strict";
import { describe, expect, it, vi } from "vitest";
import { DigitalBrainClient } from "./digital-brain-client.js";

function jsonResponse(body: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
    ...init,
  });
}

function requestUrl(value: RequestInfo | URL): string {
  if (typeof value === "string") {
    return value;
  }
  if (value instanceof URL) {
    return value.toString();
  }
  return value.url;
}

describe("DigitalBrainClient", () => {
  it("searches a tenant-scoped knowledge base with bearer auth", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ results: [{ content: "Safe result" }] }));
    const client = new DigitalBrainClient({
      baseUrl: "https://digital-brain.example.test/",
      accessToken: "test-token",
      timeoutMs: 5_000,
      fetchImpl,
    });

    await client.searchKnowledgeBase(7, {
      query: "deployment",
      topK: 5,
      threshold: 0.4,
      semanticHighlight: true,
    });

    const [url, init] = fetchImpl.mock.calls[0]!;
    assert(init, "expected fetch options");
    expect(requestUrl(url)).toBe("https://digital-brain.example.test/api/v1/kb/7/search");
    expect(init).toMatchObject({
      method: "POST",
      headers: {
        Authorization: "Bearer test-token",
        "Content-Type": "application/json",
      },
      redirect: "error",
    });
    assert(typeof init.body === "string", "expected JSON request body");
    expect(JSON.parse(init.body)).toEqual({
      query: "deployment",
      top_k: 5,
      threshold: 0.4,
      enable_semantic_highlight: true,
    });
  });

  it("encodes service-session identifiers and optional status", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async () => jsonResponse([]));
    const client = new DigitalBrainClient({
      baseUrl: "http://localhost:8002",
      accessToken: "test-token",
      timeoutMs: 5_000,
      fetchImpl,
    });

    await client.listServiceSessions("active");
    await client.getServiceHistory("session/with slash");

    expect(requestUrl(fetchImpl.mock.calls[0]![0])).toBe(
      "http://localhost:8002/api/v1/service-chat/sessions?status=active",
    );
    expect(requestUrl(fetchImpl.mock.calls[1]![0])).toBe(
      "http://localhost:8002/api/v1/service-chat/history/session%2Fwith%20slash",
    );
  });

  it("reports bounded service errors without returning raw non-JSON bodies", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ detail: "No access to this knowledge base." }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const client = new DigitalBrainClient({
      baseUrl: "https://digital-brain.example.test",
      accessToken: "test-token",
      timeoutMs: 5_000,
      fetchImpl,
    });

    await expect(client.listKnowledgeBases()).rejects.toThrow(
      "Sidu AI Digital Brain returned 404: No access to this knowledge base.",
    );
  });
});

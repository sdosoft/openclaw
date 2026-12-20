const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_ERROR_CHARS = 500;

export type DigitalBrainClientOptions = {
  baseUrl: string;
  accessToken: string;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
};

export type KnowledgeSearchInput = {
  query: string;
  topK?: number;
  threshold?: number;
  semanticHighlight?: boolean;
};

export class DigitalBrainHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "DigitalBrainHttpError";
  }
}

function combineSignals(
  signal: AbortSignal | undefined,
  timeoutMs: number,
): {
  signal: AbortSignal;
  dispose: () => void;
} {
  const controller = new AbortController();
  const abort = (reason?: unknown) => controller.abort(reason);
  const onAbort = () => abort(signal?.reason);
  signal?.addEventListener("abort", onAbort, { once: true });
  if (signal?.aborted) {
    abort(signal.reason);
  }
  const timer = setTimeout(() => abort(new Error("Sidu AI request timed out.")), timeoutMs);
  timer.unref?.();
  return {
    signal: controller.signal,
    dispose: () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    },
  };
}

async function readResponseText(response: Response): Promise<string> {
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_RESPONSE_BYTES) {
    throw new Error("The Sidu AI response exceeded the 2 MB limit.");
  }
  const buffer = new Uint8Array(await response.arrayBuffer());
  if (buffer.byteLength > MAX_RESPONSE_BYTES) {
    throw new Error("The Sidu AI response exceeded the 2 MB limit.");
  }
  return new TextDecoder().decode(buffer);
}

function readErrorDetail(text: string, fallback: string): string {
  let detail = fallback;
  try {
    const payload = JSON.parse(text) as Record<string, unknown>;
    if (typeof payload.detail === "string") {
      detail = payload.detail;
    } else if (typeof payload.message === "string") {
      detail = payload.message;
    }
  } catch {
    if (text.trim()) {
      detail = text.trim();
    }
  }
  return detail.slice(0, MAX_ERROR_CHARS);
}

export class DigitalBrainClient {
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: DigitalBrainClientOptions) {
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  async listKnowledgeBases(signal?: AbortSignal): Promise<unknown> {
    return this.request("/api/v1/kb", { method: "GET" }, signal);
  }

  async searchKnowledgeBase(
    knowledgeBaseId: number,
    input: KnowledgeSearchInput,
    signal?: AbortSignal,
  ): Promise<unknown> {
    return this.request(
      `/api/v1/kb/${encodeURIComponent(String(knowledgeBaseId))}/search`,
      {
        method: "POST",
        body: JSON.stringify({
          query: input.query,
          top_k: input.topK ?? 3,
          threshold: input.threshold ?? 0.35,
          enable_semantic_highlight: input.semanticHighlight ?? false,
        }),
      },
      signal,
    );
  }

  async listServiceSessions(status?: "active" | "closed", signal?: AbortSignal): Promise<unknown> {
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    return this.request(`/api/v1/service-chat/sessions${query}`, { method: "GET" }, signal);
  }

  async getServiceHistory(sessionUuid: string, signal?: AbortSignal): Promise<unknown> {
    return this.request(
      `/api/v1/service-chat/history/${encodeURIComponent(sessionUuid)}`,
      { method: "GET" },
      signal,
    );
  }

  private async request(
    path: string,
    init: Omit<RequestInit, "signal" | "headers"> & { headers?: Record<string, string> },
    signal?: AbortSignal,
  ): Promise<unknown> {
    const endpoint = new URL(path, `${this.options.baseUrl}/`);
    const combined = combineSignals(signal, this.options.timeoutMs);
    try {
      const response = await this.fetchImpl(endpoint, {
        ...init,
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${this.options.accessToken}`,
          ...(init.body ? { "Content-Type": "application/json" } : {}),
          ...init.headers,
        },
        redirect: "error",
        signal: combined.signal,
      });
      const text = await readResponseText(response);
      if (!response.ok) {
        const detail = readErrorDetail(text, response.statusText || "Request failed.");
        throw new DigitalBrainHttpError(
          `Sidu AI Digital Brain returned ${response.status}: ${detail}`,
          response.status,
        );
      }
      try {
        return text ? JSON.parse(text) : null;
      } catch {
        throw new Error("Sidu AI Digital Brain returned invalid JSON.");
      }
    } finally {
      combined.dispose();
    }
  }
}

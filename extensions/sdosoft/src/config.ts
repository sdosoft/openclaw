import type { OpenClawConfig } from "openclaw/plugin-sdk/config-contracts";
import { normalizeSecretInput } from "openclaw/plugin-sdk/secret-input";
import { resolveReadOnlyEnvSecretRef } from "openclaw/plugin-sdk/secret-ref-readonly";

export const SDOSOFT_ACCESS_TOKEN_ENV = "SDOSOFT_ACCESS_TOKEN";
export const SDOSOFT_BASE_URL_ENV = "SDOSOFT_API_BASE_URL";
export const DEFAULT_SDOSOFT_TIMEOUT_SECONDS = 30;

export type SdoSoftConfig = {
  baseUrl: string;
  accessToken: string;
  timeoutSeconds: number;
};

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function readBaseUrl(pluginConfig: Record<string, unknown>): string {
  const configured = typeof pluginConfig.baseUrl === "string" ? pluginConfig.baseUrl.trim() : "";
  const value = configured || process.env[SDOSOFT_BASE_URL_ENV]?.trim() || "";
  if (!value) {
    throw new Error(
      `Set the Sidu AI Digital Brain base URL in the plugin config or ${SDOSOFT_BASE_URL_ENV}.`,
    );
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("The Sidu AI Digital Brain base URL must be a valid HTTP or HTTPS URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("The Sidu AI Digital Brain base URL must use HTTP or HTTPS.");
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error(
      "The Sidu AI Digital Brain base URL cannot contain credentials, a query, or a fragment.",
    );
  }
  return url.toString().replace(/\/+$/u, "");
}

function readAccessToken(pluginConfig: Record<string, unknown>, cfg: OpenClawConfig): string {
  const resolved = resolveReadOnlyEnvSecretRef({
    value: pluginConfig.accessToken,
    path: "plugins.entries.sdosoft.config.accessToken",
    cfg,
    expectedEnvId: SDOSOFT_ACCESS_TOKEN_ENV,
    normalizeValue: normalizeSecretInput,
  });
  const value =
    resolved.status === "available"
      ? resolved.value
      : resolved.status === "missing"
        ? normalizeSecretInput(process.env[SDOSOFT_ACCESS_TOKEN_ENV])
        : undefined;
  if (!value) {
    if (resolved.status === "blocked") {
      throw new Error(
        "The Sidu AI access token SecretRef cannot be resolved in this runtime. Configure an environment SecretRef.",
      );
    }
    throw new Error(
      `Set the Sidu AI access token in the plugin config or ${SDOSOFT_ACCESS_TOKEN_ENV}.`,
    );
  }
  return value;
}

function readTimeoutSeconds(pluginConfig: Record<string, unknown>): number {
  const value = pluginConfig.timeoutSeconds;
  if (value === undefined) {
    return DEFAULT_SDOSOFT_TIMEOUT_SECONDS;
  }
  if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > 120) {
    throw new Error("The Sidu AI request timeout must be an integer from 1 to 120 seconds.");
  }
  return value as number;
}

export function resolveSdoSoftConfig(pluginConfig: unknown, cfg: OpenClawConfig): SdoSoftConfig {
  const config = asRecord(pluginConfig) ?? {};
  return {
    baseUrl: readBaseUrl(config),
    accessToken: readAccessToken(config, cfg),
    timeoutSeconds: readTimeoutSeconds(config),
  };
}

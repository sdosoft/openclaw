# Sidu AI plugin

This plugin connects OpenClaw to an existing Sidu AI Digital Brain service without moving its data or business rules into OpenClaw.

## Configure

Set `plugins.entries.sdosoft.enabled` and provide `baseUrl` plus `accessToken`.
Use a SecretRef for production credentials. Direct environment variables are also supported:

```json
{
  "plugins": {
    "entries": {
      "sdosoft": {
        "enabled": true,
        "config": {
          "baseUrl": "https://api.sdosoft.com",
          "accessToken": {
            "source": "env",
            "provider": "default",
            "id": "SDOSOFT_ACCESS_TOKEN"
          },
          "timeoutSeconds": 30
        }
      }
    }
  }
}
```

`SDOSOFT_API_BASE_URL` can replace `baseUrl`. `SDOSOFT_ACCESS_TOKEN` can replace `accessToken`.

## Available tools

- `sdosoft_knowledge_list` lists knowledge bases available to the configured account.
- `sdosoft_knowledge_search` searches one knowledge base and returns service-owned source data.
- `sdosoft_service_sessions` lists visible customer-service sessions.
- `sdosoft_service_history` reads chat history for one visible customer-service session.

The configured token determines the tenant and user scope. Configure a dedicated, read-only Digital Brain account until OpenClaw requester-to-tenant mapping is added.

## Safety boundaries

The plugin sends only read requests in its first version. It bounds responses to 2 MB, uses request timeouts, disables redirects, and wraps service results as external content.

Keep Digital Brain private credentials, tenant databases, certificates, and `.env` files outside this repository.

## Build a Sidu AI image

Build the Sidu AI plugin with the full OpenClaw runtime so the core output and
workspace dependencies come from the same revision:

```powershell
docker build `
  --build-arg OPENCLAW_EXTENSIONS=sdosoft `
  -t ghcr.io/sdosoft/openclaw:0.1.0 `
  .
```

For local validation on a host that cannot access Docker Hub but already has the
official GHCR runtime, build the complete workspace outputs and use the
compatibility overlay:

```powershell
corepack pnpm build
docker build -f Dockerfile.sdosoft -t ghcr.io/sdosoft/openclaw:0.1.0 .
```

The overlay synchronizes both the core `dist` and `@openclaw/ai` package output
and fails the image build if their exports do not match. Do not copy only
`dist`; OpenClaw core and its `@openclaw/ai` workspace package must remain
version-aligned.

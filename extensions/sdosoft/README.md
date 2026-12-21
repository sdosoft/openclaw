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

## Build a local Sidu AI image

When Docker Hub is unavailable but the official GHCR runtime is already pulled,
build the fork's JavaScript first and layer only the generated `dist` directory
onto the official runtime:

```powershell
corepack pnpm build
docker pull ghcr.io/openclaw/openclaw:latest
docker build -f Dockerfile.sdosoft -t ghcr.io/sdosoft/openclaw:0.1.0 .
```

This image uses the official runtime's Node.js dependencies and replaces its
`/app/dist` with the locally built fork output. It is intended for local
validation. CI or release builds should use the full OpenClaw Dockerfile from a
runner that can access the pinned Docker Hub base images.

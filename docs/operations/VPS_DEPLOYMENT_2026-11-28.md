# VPS deployment evidence — 2026-11-28

## Commits pushed

Repository: `https://github.com/BROCKUGANDA/Terrafield-Atlas.git`  
Branch: `flagship/terrafield-transformation`

| Commit | Purpose |
|---|---|
| `d32169ace2` | Domain implementation, hardening, audit and test evidence |
| `69fa921380` | VPS Traefik routing overlay |
| `e7cf6a5382` | Install `libexpat1` in raster runtime image |
| `fd25d65607` | Isolate TerraField PostgreSQL/Redis DNS from Coolify services |
| `982af5d202` | Use one identical Traefik backend config for both web replicas |

## Deployment

- Host: `135.181.83.101` (SSH alias `hetzner-hermes`)
- Application directory: `/opt/terrafield-atlas`
- Services: PostgreSQL/PostGIS, Redis, migrate, two web replicas, worker, scheduler, outbox, raster service, Prometheus and Grafana
- Edge: existing Coolify Traefik container, HTTP router for `Host(terrafieldatlas.us)`; Cloudflare terminates public TLS
- Secrets: fresh `NEXTAUTH_SECRET`, `POSTGRES_PASSWORD`, `WEBHOOK_ENCRYPTION_KEY` and Grafana password generated on the VPS; local SQLite `.env` was not copied
- Compose files: `compose.yaml`, `compose.enterprise.yml`, `compose.vps.yml`

## Verification

| Check | Result |
|---|---|
| `docker compose config` | Pass |
| Migration container | Exit code 0 |
| All container health checks | Healthy |
| Origin `Host: terrafieldatlas.us` `/` | HTTP 200 |
| Origin `/api/v1/healthz` | HTTP 200, `status: ok` |
| Origin OpenAPI document | 26 documented path families |
| Origin public community API | HTTP 200 |
| Raster health | Healthy after `libexpat1` fix |
| External `https://terrafieldatlas.us/healthz` | HTTP 200 from a different/older origin |

## Incidents fixed during deployment

1. Raster container failed on `libexpat.so.1`; the image now installs `libexpat1`.
2. Web containers shared Coolify's network and resolved `redis`/`postgres` to Coolify services (`NOAUTH` and DB auth errors); TerraField-private aliases `terrafield-redis` and `terrafield-postgres` now force correct DNS.
3. Two web replicas published different Traefik backend configurations, causing "service defined multiple times" and `503 no available server`; identical shared labels fixed the backend.
4. Traefik ACME failed because Cloudflare currently serves the public domain from another origin; the origin now uses an HTTP router suitable for Cloudflare TLS termination.

## Outstanding DNS/origin issue

`terrafieldatlas.us` resolves through Cloudflare and currently serves a different, older TerraField process (health response PID/uptime does not match this VPS). The new VPS origin is verified working with the correct `Host` header, but public traffic will not reach it until the Cloudflare DNS origin/CNAME or A record is pointed to this VPS. No Cloudflare credentials were available to make that change.

## Rollback

The previous deployment was not available on this host. Rollback options:

1. Redeploy the previous image/commit with the same three compose overlays.
2. Remove the `compose.vps.yml` overlay and restore a local Caddy listener if ports 80/443 are freed.
3. Restore PostgreSQL with `deploy/restore-drill.sh` procedures if a schema rollback is required; no destructive database rollback was performed.

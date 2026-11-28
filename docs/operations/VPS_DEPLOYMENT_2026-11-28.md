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
| `1d4d78d612` | VPS deployment evidence |
| `f174e95af3` | HTTPS origin certificate issuance route |

## Deployment

- Host: `135.181.83.101` (SSH alias `hetzner-hermes`)
- Application directory: `/opt/terrafield-atlas`
- Services: PostgreSQL/PostGIS, Redis, migrate, two web replicas, worker, scheduler, outbox, raster service, Prometheus and Grafana
- Edge: existing Coolify Traefik container with HTTPS router and Let's Encrypt certificate; Cloudflare proxies public traffic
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
| Public `https://terrafieldatlas.us/api/v1/healthz` | HTTP 200 from the new VPS origin |

## Incidents fixed during deployment

1. Raster container failed on `libexpat.so.1`; the image now installs `libexpat1`.
2. Web containers shared Coolify's network and resolved `redis`/`postgres` to Coolify services (`NOAUTH` and DB auth errors); TerraField-private aliases `terrafield-redis` and `terrafield-postgres` now force correct DNS.
3. Two web replicas published different Traefik backend configurations, causing "service defined multiple times" and `503 no available server`; identical shared labels fixed the backend.
4. Traefik initially could not obtain a certificate because Cloudflare pointed at the old origin; after the DNS cutover, the HTTPS router and Let's Encrypt certificate resolver serve the new origin.

## DNS cutover

Using the stored Cloudflare API token, the `terrafieldatlas.us` and `www.terrafieldatlas.us` A records were changed from `57.130.80.158` to `135.181.83.101`, with Cloudflare proxying retained. Public verification after cutover:

- `https://terrafieldatlas.us/` → HTTP 200
- `https://terrafieldatlas.us/api/v1/healthz` → HTTP 200, new VPS process
- `https://www.terrafieldatlas.us/api/v1/healthz` → HTTP 301 to canonical host
- Public OpenAPI document → 26 path families
- Public community API → HTTP 200


## Rollback

The previous deployment was not available on this host. Rollback options:

1. Redeploy the previous image/commit with the same three compose overlays.
2. Remove the `compose.vps.yml` overlay and restore a local Caddy listener if ports 80/443 are freed.
3. Restore PostgreSQL with `deploy/restore-drill.sh` procedures if a schema rollback is required; no destructive database rollback was performed.

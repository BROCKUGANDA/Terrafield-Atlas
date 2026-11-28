import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';


type ServiceConfig = { environment?: Record<string, string> };
type WorkflowStep = { name?: string; run?: string; uses?: string };
type Workflow = {
  jobs: Record<string, {
    needs?: string | string[];
    uses?: string;
    steps?: WorkflowStep[];
  }>;
};
const commands = (workflow: Workflow, job: string) =>
  (workflow.jobs[job]?.steps ?? []).map((step) => step.run).filter((run): run is string => Boolean(run)).join('\n');
const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

describe('private Compose deployment', () => {
  test('database, Redis and monitoring ports are not public', () => {
    const compose = read('compose.yaml');
    for (const service of ['postgres:', 'redis:', 'prometheus:', 'grafana:']) {
      const start = compose.indexOf(`  ${service}`);
      const next = compose.indexOf('\n  ', start + 3);
      const block = compose.slice(start, next === -1 ? undefined : next);
      expect(block).not.toMatch(/\n\s+ports:/);
    }
    expect(compose).toContain('internal: true');
  });

  test('Caddy has fixed upstreams and no query-controlled transform port', () => {
    const caddy = read('deploy/caddy/Caddyfile');
    expect(caddy).toContain('reverse_proxy web:3000 web-secondary:3000');
    expect(caddy).not.toContain('XTransformPort');
    expect(caddy).not.toContain('{query.');
    expect(caddy).toContain('respond @metrics 403');
  });

  test('distributable Caddyfile cannot proxy to a query-selected localhost service', () => {
    const caddy = read('Caddyfile');
    expect(caddy).not.toContain('XTransformPort');
    expect(caddy).not.toContain('{query.');
    const upstreams = [...caddy.matchAll(/reverse_proxy\s+([^\s{]+)/g)].map((match) => match[1]);
    expect(upstreams).toEqual(['localhost:3000']);
  });

  test('Compose defines the full production service topology', () => {
    const compose = read('compose.yaml');
    for (const service of ['postgres:', 'redis:', 'migrate:', 'web:', 'web-secondary:', 'worker:', 'scheduler:', 'outbox:', 'caddy:', 'prometheus:', 'grafana:']) {
      expect(compose).toContain(`  ${service}`);
    }
    expect(compose).toContain('postgis/postgis:16-3.4');
    expect(compose).toContain('prisma migrate deploy && bun run db:seed');
    expect(compose).toContain('max-size: "10m"');
    expect(compose).toContain('max-file: "5"');
  });

  test('web replicas share database and Redis configuration', () => {
    const compose = read('compose.yaml');
    expect(compose).toContain('DATABASE_URL: postgresql://');
    expect(compose).toContain('REDIS_URL: redis://redis:6379');
    expect((compose.match(/<<: \*app-env/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(compose).toContain('x-app-env: &app-env');
  });

  test('enterprise web services retain owner access and receive the restricted RLS URL', () => {
    const overlay = Bun.YAML.parse(read('compose.enterprise.yml')) as { services: Record<string, ServiceConfig> };
    for (const service of ['web', 'web-secondary']) {
      const environment = overlay.services[service].environment;
      expect(environment?.DATABASE_URL).toContain('@postgres:5432/');
      expect(environment?.DATABASE_URL).not.toContain('role%3Dterrafield_app');
      expect(environment?.TENANT_DATABASE_URL).toContain('@postgres:5432/');
      expect(environment?.TENANT_DATABASE_URL).toContain('options=-c%20role%3Dterrafield_app');
    }
    for (const service of ['migrate', 'worker', 'scheduler', 'outbox']) {
      expect(overlay.services[service].environment?.DATABASE_URL).not.toContain('role%3Dterrafield_app');
    }
  });

  test('raster image copies every module imported by the ASGI entrypoint', () => {
    const dockerfile = read('mini-services/raster/Dockerfile');
    const entrypoint = read('mini-services/raster/main.py');
    const modules = [...entrypoint.matchAll(/^from (\w+) import/gm)]
      .map((match) => `${match[1]}.py`)
      .filter((filename) => existsSync(resolve(process.cwd(), 'mini-services/raster', filename)));
    expect(modules.length).toBeGreaterThanOrEqual(3);
    for (const filename of modules) expect(dockerfile).toMatch(new RegExp(`^COPY .*\\b${filename}\\b`, 'm'));
  });

  test('deploy synchronization excludes all environment files, including tenant credentials', () => {
    const deploy = Bun.YAML.parse(read('.github/workflows/deploy.yml')) as Workflow;
    const copy = commands(deploy, 'deploy');
    expect(copy).toContain('rsync -az --delete');
    expect(copy).toContain("--exclude='.env*'");
    const hostDeploy = read('scripts/deploy-vps.sh');
    expect(hostDeploy).toContain("--exclude='./.env.*'");
  });

  test('both release paths generate and validate tenant credentials before restart', () => {
    for (const path of ['deploy/scripts/release.sh', 'scripts/deploy-vps.sh']) {
      const script = read(path);
      const generation = script.indexOf('TENANT_DATABASE_URL=" v sep');
      const validation = script.indexOf('grep -q \'^TENANT_DATABASE_URL=', generation);
      const restart = path.startsWith('deploy/')
        ? script.indexOf('docker compose $COMPOSE_FILES up -d --wait')
        : script.lastIndexOf('sudo -n systemctl restart "$SERVICE"');
      expect(generation).toBeGreaterThanOrEqual(0);
      expect(validation).toBeGreaterThan(generation);
      expect(restart).toBeGreaterThan(validation);
      expect(script).toContain("grep -c '^DATABASE_URL=' .env");
    }
  });

  test('deployment waits for reusable CI covering RLS, Python tests and raster image imports', () => {
    const ci = Bun.YAML.parse(read('.github/workflows/ci.yml')) as Workflow;
    const deploy = Bun.YAML.parse(read('.github/workflows/deploy.yml')) as Workflow;
    expect(ci.jobs['build-test']).toBeDefined();
    expect(ci.jobs['raster-tests']).toBeDefined();
    expect(ci.jobs['raster-image']).toBeDefined();
    expect(commands(ci, 'build-test')).toContain('bun run test:rls');
    expect(commands(ci, 'build-test')).toContain('bun test ./tests/tenant-rls.integration.ts');
    expect(commands(ci, 'raster-tests')).toContain("python -m unittest discover -p 'test_*.py'");
    expect(commands(ci, 'raster-image')).toContain('docker build -t terrafield-raster:ci');
    expect(commands(ci, 'raster-image')).toContain('docker load -i');
    expect(commands(ci, 'raster-image')).toContain('import main, processing, dataset_processing, artifacts');
    expect(deploy.jobs.verify.uses).toBe('./.github/workflows/ci.yml');
    expect(deploy.jobs.deploy.needs).toBe('verify');
  });

  test('release automation backs up and gates readiness before success', () => {
    const release = read('deploy/scripts/release.sh');
    expect(release).toContain('./deploy/backup.sh');
    expect(release).toContain('/api/v1/readyz');
    expect(release).toContain('pg_restore');
    expect(release).toContain('rollback()');
  });

  test('monitoring assets are valid JSON and include required alerts', () => {
    const dashboard = JSON.parse(read('deploy/grafana/provisioning/dashboards/dashboard.json')) as { panels: unknown[] };
    expect(dashboard.panels.length).toBeGreaterThanOrEqual(8);
    const alerts = read('deploy/alert-rules.yml');
    for (const name of ['TerrafieldDatabaseDown', 'TerrafieldRedisDown', 'TerrafieldSchedulerLeaderMissing', 'TerrafieldWorkersMissing', 'TerrafieldQueueOldestJobAge']) {
      expect(alerts).toContain(name);
    }
  });

  test('systemd deployment never pins the runtime to the legacy SQLite file', () => {
    const unit = read('deploy/systemd/terrafield.service');
    expect(unit).toContain('EnvironmentFile=/home/ubuntu/ai-azimara-terrafield/.env');
    expect(unit).not.toMatch(/Environment=DATABASE_URL/);
    for (const dropIn of ['deploy/systemd/terrafield.service.d/10-block-storage.conf']) {
      expect(read(dropIn)).not.toMatch(/DATABASE_URL/);
    }
    for (const stale of ['deploy/systemd/terrafield.service.d/20-block-database.conf']) {
      expect(() => read(stale)).toThrow();
    }
  });

  test('host deploy script backs up, gates readiness and rolls back', () => {
    const deploy = read('scripts/deploy-vps.sh');
    expect(deploy).toContain('pg_dump');
    expect(deploy).toContain('/api/v1/readyz');
    expect(deploy).toContain('db:migrate:deploy');
    expect(deploy).toContain('rollback()');
    expect(deploy).toContain('systemctl restart');
    expect(deploy).toContain('--frozen-lockfile');
  });

  test('production web requests run under the RLS app role', () => {
    const unit = read('deploy/systemd/terrafield.service');
    expect(unit).toContain('EnvironmentFile=-/home/ubuntu/ai-azimara-terrafield/.env.tenant');
    const deploy = read('scripts/deploy-vps.sh');
    expect(deploy).toContain('TENANT_DATABASE_URL=');
    expect(deploy).toContain('role%3Dterrafield_app');
    expect(deploy).toContain('install -m 644 deploy/systemd/terrafield.service');
  });

  test('host observability binds loopback and scrapes the systemd app', () => {
    const compose = read('deploy/host-monitoring/compose.yaml');
    expect(compose).toContain('prom/prometheus');
    expect(compose).toContain('grafana/grafana');
    expect(compose).toContain('network_mode: host');
    expect(compose).toContain('127.0.0.1:9090');
    expect(compose).toContain('GF_SERVER_HTTP_PORT');
    expect(compose).toContain('33001');
    const scrape = read('deploy/host-monitoring/prometheus.yml');
    expect(scrape).toContain('127.0.0.1:3011');
    expect(scrape).toContain('/api/v1/metrics');
    const deploy = read('scripts/deploy-vps.sh');
    expect(deploy).toContain('deploy/host-monitoring/compose.yaml');
  });

  test('the application binds loopback so port 3011 is not a public bypass', () => {
    const unit = read('deploy/systemd/terrafield.service');
    expect(unit).toContain('Environment=HOSTNAME=127.0.0.1');
  });
});

export type AppTarget = { id?: string, vmName: string, serviceName: string, guestPort?: number }
export type ComposePlan = {
    port: string, container: string, path: string, replicas: number, workers: number,
    postgres: boolean, redis: boolean, expose: boolean,
}

export function initialPlan(port = 3000, separate = false): ComposePlan {
    const suggested = port >= 1024 && port < 65535 ? port + 1 : 8080
    return { port: String(separate ? suggested : port), container: String(port), path: '/', replicas: 2, workers: 0,
        postgres: false, redis: false, expose: false }
}

export function planError(plan: ComposePlan) {
    const port = (value: string) => typeof value === 'string' && /^[1-9]\d{0,4}$/.test(value) && Number(value) <= 65535
    if (!port(plan.port) || !port(plan.container)) return 'Enter ports between 1 and 65535.'
    if (typeof plan.path !== 'string' || !/^\/[a-zA-Z0-9._~/-]{0,127}$/.test(plan.path)
        || /\/\/|(?:^|\/)\.{1,2}(?:\/|$)/.test(plan.path)) return 'Use a plain health path such as /ready.'
    if (!Number.isInteger(plan.replicas) || plan.replicas < 1 || plan.replicas > 6
        || !Number.isInteger(plan.workers) || plan.workers < 0 || plan.workers > 4) return 'Check replica counts.'
    if (typeof plan.redis !== 'boolean' || typeof plan.postgres !== 'boolean' || typeof plan.expose !== 'boolean') {
        return 'Check the selected services.'
    }
    return ''
}

export function readPlan(input: string): ComposePlan {
    const { schema, settings } = JSON.parse(input)
    if (schema !== 'hanasand-compose-v1' || !settings || planError(settings)) throw Error('Invalid settings')
    const { port, container, path, replicas, workers, redis, postgres, expose } = settings
    return { port, container, path, replicas, workers, redis, postgres, expose }
}

function application(plan: ComposePlan, worker: boolean) {
    const dependencies = [plan.redis && 'cache', plan.postgres && 'database'].filter(Boolean)
    const environment = [
        !worker && 'PORT: "' + plan.container + '"',
        plan.redis && 'REDIS_URL: redis://cache:6379/0',
        ...(plan.postgres ? ['PGHOST: database', 'PGDATABASE: app', 'PGUSER: app',
            'POSTGRES_PASSWORD_FILE: /run/secrets/db_password'] : []),
    ].filter(Boolean)
    return [
        worker ? '  worker:' : '  web:',
        '    build:', '      context: .', '      dockerfile: ' + (worker ? 'Dockerfile.worker' : 'Dockerfile'),
        '    restart: unless-stopped', '    deploy:', '      replicas: ' + (worker ? plan.workers : plan.replicas),
        ...(environment.length ? ['    environment:', ...environment.map(item => '      ' + item)] : []),
        ...(dependencies.length ? ['    depends_on:', ...dependencies.map(item => '      ' + item + ': {condition: service_healthy}')] : []),
        ...(plan.postgres ? ['    secrets: [db_password]'] : []),
    ].join('\n')
}

export function composeFiles(plan: ComposePlan, service: string) {
    if (planError(plan) || !/^[a-z0-9][a-z0-9-]{0,47}$/.test(service)) throw Error('Invalid application settings')
    const password = '/etc/hanasand/' + service + '/db-password'
    const gateway = `resolver 127.0.0.11 valid=5s ipv6=off;
resolver_timeout 2s;
upstream replicas {
    zone replicas 64k;
    least_conn;
    server web:${plan.container} resolve max_fails=1 fail_timeout=5s;
}
server {
    listen 80;
    location / {
        proxy_pass http://replicas;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_connect_timeout 2s;
        proxy_next_upstream error timeout http_502 http_503 http_504;
    }
}
`
    const compose = [
        `services:
  gateway:
    image: nginx:1.28-alpine
    restart: unless-stopped
    ports: ["${plan.expose ? '' : '127.0.0.1:'}${plan.port}:80"]
    volumes: ["./hanasand-gateway.conf:/etc/nginx/conf.d/default.conf:ro"]
    depends_on: [web]
    healthcheck:
      test: ["CMD", "wget", "-q", "-O", "/dev/null", "http://127.0.0.1${plan.path}"]
      interval: 15s
      timeout: 5s
      retries: 4
      start_period: 30s`,
        application(plan, false),
        plan.workers && application(plan, true),
        plan.redis && `  cache:
    image: redis:7-alpine
    restart: unless-stopped
    command: ["redis-server", "--save", "", "--appendonly", "no"]
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 10`,
        plan.postgres && `  database:
    image: postgres:16-alpine
    restart: unless-stopped
    environment:
      POSTGRES_DB: app
      POSTGRES_USER: app
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
    secrets: [db_password]
    volumes: ["db_data:/var/lib/postgresql/data"]
    healthcheck:
      test: ["CMD", "pg_isready", "-U", "app", "-d", "app"]
      interval: 5s
      timeout: 3s
      retries: 10
volumes:
  db_data: {}
secrets:
  db_password:
    file: ${password}`,
    ].filter(Boolean).join('\n') + '\n'
    const guide = [
        'Review these files in a new branch. Merge with any existing Compose file before deploying to staging.',
        'Use Docker Compose v2. Standalone compose files are named docker-compose.yml in this package.',
        'Provide a Dockerfile at the repository root. Listen on 0.0.0.0:' + plan.container + ' in the container.',
        'Serve a successful unauthenticated response at ' + plan.path + '.',
        'Set the deployment port to ' + plan.port + ' and health path to ' + plan.path + '.',
        plan.expose ? 'The gateway binds all VM interfaces. Review firewall rules and authentication first.'
            : 'The gateway listens on loopback only. External routing requires a reachable guest network interface.',
        plan.workers && 'Provide Dockerfile.worker. Coordinate concurrent jobs in the application.',
        plan.redis && 'Redis is a disposable cache. Do not store durable jobs or data there.',
        plan.postgres && 'Provision a strong password in ' + password + ' on the target before starting. Keep it outside Git.',
        plan.postgres && 'Read POSTGRES_PASSWORD_FILE in your application. Database initialization runs only with a fresh volume.',
        plan.postgres && 'Back up the database and plan migrations independently. Preserve the named volume.',
        'Run docker compose config -q and docker compose up -d --build --wait on an isolated test host.',
        'The health check covers the gateway path. Inspect individual containers with docker compose ps.',
        'Multiple web replicas require stateless requests or shared sessions. All replicas share one VM.',
        'This topology requires manual release recovery. Do not replace an existing guarded deployment in place.',
    ].filter(Boolean).join('\n') + '\n'
    return {
        'docker-compose.yml': compose, 'hanasand-gateway.conf': gateway, 'SETUP.txt': guide,
        'hanasand-plan.json': JSON.stringify({ schema: 'hanasand-compose-v1', settings: plan }, null, 2),
    }
}

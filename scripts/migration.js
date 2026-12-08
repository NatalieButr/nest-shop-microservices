#!/usr/bin/env node
// TypeORM migration CLI for one service:
//   npm run migration -- <service> <command> [Name]
//   commands: generate <Name> | create <Name> | run | revert | show | check
// Runs the TypeORM CLI on TypeScript sources (ts-node + tsconfig paths for @app/common), env from .env.
const { spawnSync } = require('child_process');
const path = require('path');

const SERVICES = ['users', 'orders', 'payments', 'notifications'];
const [service, command, name] = process.argv.slice(2);

function fail(message) {
  console.error(
    `${message}\nUsage: npm run migration -- <${SERVICES.join('|')}> <generate|create|run|revert|show|check> [Name]`,
  );
  process.exit(1);
}

if (!SERVICES.includes(service)) fail(`Unknown service: ${service ?? '(none)'}`);

const root = path.resolve(__dirname, '..');
const dataSource = `apps/${service}/src/database/data-source.ts`;
const migrationsDir = `apps/${service}/src/database/migrations`;

const needsName = (cmd) => {
  if (!name || !/^[A-Z][A-Za-z0-9]*$/.test(name))
    fail(`${cmd} needs a PascalCase name, e.g. AddOrdersUserIdIndex`);
  return `${migrationsDir}/${name}`;
};

const args = {
  generate: () => ['migration:generate', needsName('generate'), '-d', dataSource, '--pretty'],
  create: () => ['migration:create', needsName('create')],
  run: () => ['migration:run', '-d', dataSource],
  revert: () => ['migration:revert', '-d', dataSource],
  show: () => ['migration:show', '-d', dataSource],
  // Exits with 1 if entities and the database schema differ (a migration is missing). For CI.
  check: () => ['migration:generate', `${migrationsDir}/Check`, '-d', dataSource, '--check'],
}[command];

if (!args) fail(`Unknown command: ${command ?? '(none)'}`);

const result = spawnSync(
  process.execPath,
  [
    '--env-file-if-exists=.env',
    '-r',
    'ts-node/register',
    '-r',
    'tsconfig-paths/register',
    require.resolve('typeorm/cli.js'),
    ...args(),
  ],
  { cwd: root, stdio: 'inherit' },
);
process.exit(result.status ?? 1);

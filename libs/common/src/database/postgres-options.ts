type Class = abstract new (...args: never[]) => unknown;

/** Everything a service's database needs: shared by the Nest app (TypeOrmModule) and the migration CLI (data-source.ts). */
export interface ServiceDatabase {
  /** Env variable with the database name, e.g. USERS_DB. */
  nameEnv: string;
  defaultName: string;
  entities: Class[];
  /** Explicit classes, not a glob: webpack bundles each app into one main.js, so there are no files to glob. */
  migrations: Class[];
}

type EnvReader = (key: string) => string | undefined;

/**
 * Schema is owned by migrations only: synchronize is always off.
 * Migrations run on startup unless DB_MIGRATIONS_RUN=false (e.g. in production, where they run as a
 * separate deploy step so several replicas don't migrate at the same time).
 */
export function postgresOptions(env: EnvReader, db: ServiceDatabase) {
  const required = (key: string) => {
    const value = env(key);
    if (!value) throw new Error(`${key} is not set`);
    return value;
  };

  return {
    type: 'postgres' as const,
    host: env('POSTGRES_HOST') ?? 'localhost',
    port: Number(env('POSTGRES_PORT') ?? 5432),
    username: required('POSTGRES_USER'),
    password: required('POSTGRES_PASSWORD'),
    database: env(db.nameEnv) ?? db.defaultName,
    entities: db.entities,
    migrations: db.migrations,
    synchronize: false,
    migrationsRun: (env('DB_MIGRATIONS_RUN') ?? 'true') !== 'false',
    // Each migration in its own transaction: a failed one doesn't roll back the ones before it.
    migrationsTransactionMode: 'each' as const,
  };
}

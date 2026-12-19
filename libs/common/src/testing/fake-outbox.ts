/* Test helper (imported only by *.spec.ts): an in-memory OutboxService with real transaction semantics. */

type Target = abstract new (...args: never[]) => unknown;

/** Minimal shape of the in-memory repositories the specs already use. */
interface FakeRepository {
  rows: unknown[] | Map<unknown, unknown>;
  save: (entity: never) => Promise<unknown>;
  create?: (data: never) => unknown;
  insert?: (entity: never) => Promise<unknown>;
  update?: (where: never, changes: never) => Promise<unknown>;
  find?: (options?: never) => Promise<unknown>;
  findBy?: (where: never) => Promise<unknown>;
  findOne?: (options: never) => Promise<unknown>;
  findOneBy?: (where: never) => Promise<unknown>;
}

const READS = ['find', 'findBy', 'findOne', 'findOneBy'] as const;

export interface StoredEvent {
  event: string;
  data: unknown;
}

/**
 * - `transaction(work)` gives `work` a `tx` with `manager` (save, insert, update, create, find,
 *   findBy, findOne, findOneBy and getRepository, routed to the registered fake repositories)
 *   and `publish` (stages an event).
 * - On success staged events go to `stored` and writes to `writes`.
 * - On failure the registered repositories are restored (rows and their fields) and nothing is stored:
 *   like a rollback.
 */
export class FakeOutbox {
  /** Events committed to the outbox, in order. */
  stored: StoredEvent[] = [];
  /** Entities written through tx.manager in committed transactions. */
  writes: Array<{ target: Target; entity: unknown }> = [];

  private readonly repositories = new Map<Target, FakeRepository>();
  private publishError: Error | null = null;

  register(target: Target, repository: FakeRepository): this {
    this.repositories.set(target, repository);
    return this;
  }

  /** The next tx.publish throws, e.g. to check that the business write is rolled back with it. */
  failNextPublish(error = new Error('outbox insert failed')): void {
    this.publishError = error;
  }

  storedEvents(event: string): unknown[] {
    return this.stored.filter((stored) => stored.event === event).map((stored) => stored.data);
  }

  writesOf(target: Target): unknown[] {
    return this.writes.filter((write) => write.target === target).map((write) => write.entity);
  }

  transaction = jest.fn(async <R>(work: (tx: unknown) => Promise<R>): Promise<R> => {
    const snapshots = [...this.repositories.values()].map((repo) => ({
      repo,
      rows: copy(repo.rows),
    }));
    const staged: StoredEvent[] = [];
    const stagedWrites: Array<{ target: Target; entity: unknown }> = [];

    const repoFor = (target: Target): FakeRepository => {
      const repo = this.repositories.get(target);
      if (!repo)
        throw new Error(`FakeOutbox: no fake repository registered for ${target?.name ?? target}`);
      return repo;
    };
    const targetOf = (args: unknown[]): [Target, unknown] => {
      if (args.length === 2) return [args[0] as Target, args[1]];
      if (this.repositories.size === 1) return [[...this.repositories.keys()][0], args[0]];
      throw new Error('FakeOutbox: pass the entity class, e.g. tx.manager.save(Order, data)');
    };
    const write =
      (method: 'save' | 'insert') =>
      async (...args: unknown[]) => {
        const [target, entity] = targetOf(args);
        const repo = repoFor(target);
        const fn = (method === 'insert' && repo.insert) || repo.save;
        const result = await fn(entity as never);
        stagedWrites.push({ target, entity: method === 'save' ? result : entity });
        return result;
      };

    const read =
      (method: (typeof READS)[number]) =>
      (target: Target, ...args: unknown[]) => {
        const fn = repoFor(target)[method];
        if (!fn) throw new Error(`FakeOutbox: the fake repository has no ${method}()`);
        return (fn as (...a: unknown[]) => Promise<unknown>)(...args);
      };
    const update = async (target: Target, where: unknown, changes: unknown) => {
      const repo = repoFor(target);
      if (!repo.update) throw new Error('FakeOutbox: the fake repository has no update()');
      const result = await repo.update(where as never, changes as never);
      stagedWrites.push({ target, entity: { ...(where as object), ...(changes as object) } });
      return result;
    };

    const manager = {
      save: write('save'),
      insert: write('insert'),
      update,
      ...Object.fromEntries(READS.map((method) => [method, read(method)])),
      create: (target: Target, data: unknown) =>
        repoFor(target).create?.(data as never) ?? { ...(data as object) },
      getRepository: (target: Target) =>
        new Proxy(repoFor(target), {
          get: (repo, prop) =>
            prop === 'save' || prop === 'insert'
              ? (entity: unknown) => write(prop)(target, entity)
              : prop === 'update'
                ? (where: unknown, changes: unknown) => update(target, where, changes)
                : (repo as unknown as Record<string | symbol, unknown>)[prop],
        }),
    };

    const tx = {
      manager,
      publish: async (event: string, data: unknown) => {
        if (this.publishError) {
          const error = this.publishError;
          this.publishError = null;
          throw error;
        }
        staged.push({ event, data });
      },
    };

    try {
      const result = await work(tx);
      this.stored.push(...staged);
      this.writes.push(...stagedWrites);
      return result;
    } catch (error) {
      snapshots.forEach(({ repo, rows }) => restore(repo, rows));
      throw error;
    }
  });
}

type Snapshot = Array<[key: unknown, row: unknown, fields: Record<string, unknown> | undefined]>;

/** Rows and their own fields: an update mutates row objects in place, a rollback must undo that. */
function copy(rows: FakeRepository['rows']): Snapshot {
  const entries: Array<[unknown, unknown]> =
    rows instanceof Map ? [...rows.entries()] : rows.map((row, index) => [index, row]);
  return entries.map(([key, row]) => [
    key,
    row,
    row && typeof row === 'object' ? { ...(row as Record<string, unknown>) } : undefined,
  ]);
}

function restore(repo: FakeRepository, snapshot: Snapshot) {
  for (const [, row, fields] of snapshot) {
    if (!fields) continue;
    const target = row as Record<string, unknown>;
    Object.keys(target).forEach((key) => delete target[key]);
    Object.assign(target, fields);
  }
  if (repo.rows instanceof Map) {
    repo.rows.clear();
    snapshot.forEach(([key, row]) => (repo.rows as Map<unknown, unknown>).set(key, row));
  } else {
    repo.rows.splice(0, repo.rows.length, ...snapshot.map(([, row]) => row));
  }
}

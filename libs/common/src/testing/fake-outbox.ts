/* Test helper (imported only by *.spec.ts): an in-memory OutboxService with real transaction semantics. */

type Target = abstract new (...args: never[]) => unknown;

/** Minimal shape of the in-memory repositories the specs already use. */
interface FakeRepository {
  rows: unknown[] | Map<unknown, unknown>;
  save: (entity: never) => Promise<unknown>;
  create?: (data: never) => unknown;
  insert?: (entity: never) => Promise<unknown>;
}

export interface StoredEvent {
  event: string;
  data: unknown;
}

/**
 * - `transaction(work)` gives `work` a `tx` with `manager` (save/insert/create/getRepository routed to the
 *   registered fake repositories) and `publish` (stages an event).
 * - On success staged events go to `stored` and writes to `writes`.
 * - On failure the registered repositories are restored and nothing is stored: like a rollback.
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

    const manager = {
      save: write('save'),
      insert: write('insert'),
      create: (target: Target, data: unknown) =>
        repoFor(target).create?.(data as never) ?? { ...(data as object) },
      getRepository: (target: Target) =>
        new Proxy(repoFor(target), {
          get: (repo, prop) =>
            prop === 'save' || prop === 'insert'
              ? (entity: unknown) => write(prop)(target, entity)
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

function copy(rows: FakeRepository['rows']) {
  return rows instanceof Map ? new Map(rows) : [...rows];
}

function restore(repo: FakeRepository, rows: FakeRepository['rows']) {
  if (repo.rows instanceof Map && rows instanceof Map) {
    repo.rows.clear();
    rows.forEach((value, key) => (repo.rows as Map<unknown, unknown>).set(key, value));
  } else if (Array.isArray(repo.rows) && Array.isArray(rows)) {
    repo.rows.splice(0, repo.rows.length, ...rows);
  }
}

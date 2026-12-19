import { createSeedDb, seedPastOrder, type StubDb } from './seed';

export type StorageLike = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem?(key: string): Promise<void>;
};

const DB_KEY = 'tc.stub.db.v1';

export type StubStore = {
  db: StubDb;
  nextId(prefix: string): string;
  persist(): Promise<void>;
  reset(): Promise<void>;
};

const memory = new Map<string, string>();

const memoryStorage: StorageLike = {
  async getItem(key) {
    return memory.get(key) ?? null;
  },
  async setItem(key, value) {
    memory.set(key, value);
  },
  async removeItem(key) {
    memory.delete(key);
  },
};

export async function createStubStore(storage?: StorageLike): Promise<StubStore> {
  const backing = storage ?? memoryStorage;
  let db: StubDb | null = null;
  try {
    const raw = await backing.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StubDb;
      if (parsed && parsed.version === 1) db = parsed;
    }
  } catch {
    db = null;
  }
  if (!db) {
    db = createSeedDb();
    seedPastOrder(db);
    try {
      await backing.setItem(DB_KEY, JSON.stringify(db));
    } catch {
      // persistence is best-effort in the stub
    }
  }
  const active = db;

  const store: StubStore = {
    db: active,
    nextId(prefix: string) {
      active.seq += 1;
      return `${prefix}-${active.seq}`;
    },
    async persist() {
      try {
        await backing.setItem(DB_KEY, JSON.stringify(active));
      } catch {
        // ignore storage failures; state stays in memory
      }
    },
    async reset() {
      const fresh = createSeedDb();
      seedPastOrder(fresh);
      Object.assign(active, fresh);
      await store.persist();
    },
  };
  return store;
}

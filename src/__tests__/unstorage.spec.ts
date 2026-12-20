import { createStorage } from "unstorage";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type UnstorageInstance, UnstorageStore } from "../stores/unstorage";
import type { HonoConfigType } from "../types";

const minute = 60 * 1000;

describe("unstorage store test", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("returns undefined (not null) when a key does not exist in unstorage", async () => {
    const store = new UnstorageStore({ storage: createStorage() });
    store.init({ windowMs: minute } as HonoConfigType);

    const record = await store.get("missing-key");
    expect(record).toBeUndefined();
  });

  it("revives resetTime as a Date when unstorage returns a parsed object", async () => {
    const store = new UnstorageStore({ storage: createStorage() });
    store.init({ windowMs: minute } as HonoConfigType);

    await store.increment("client-1");
    const record = await store.get("client-1");

    expect(record).toMatchObject({
      totalHits: 1,
      resetTime: expect.any(Date),
    });
    expect(record?.resetTime).toBeInstanceOf(Date);
    expect(Number.isNaN(record?.resetTime?.getTime())).toBe(false);
  });

  it("revives resetTime as a Date when storage returns a raw JSON string", async () => {
    const backing = new Map<string, string>();
    const rawStorage: UnstorageInstance = {
      get: async (key) => backing.get(key) ?? null,
      set: async (key, value) => {
        backing.set(key, String(value));
      },
      remove: async (key) => {
        backing.delete(key);
      },
    };

    const store = new UnstorageStore({ storage: rawStorage });
    store.init({ windowMs: minute } as HonoConfigType);

    expect(await store.get("missing-key")).toBeUndefined();

    await store.increment("client-2");
    const record = await store.get("client-2");

    expect(record).toMatchObject({
      totalHits: 1,
      resetTime: expect.any(Date),
    });
    expect(record?.resetTime).toBeInstanceOf(Date);
  });

  it("increments, decrements without going below zero, resets, and expires after windowMs", async () => {
    const store = new UnstorageStore({ storage: createStorage() });
    store.init({ windowMs: 100 } as HonoConfigType);

    const first = await store.increment("client-3");
    expect(first.totalHits).toBe(1);

    const second = await store.increment("client-3");
    expect(second.totalHits).toBe(2);

    await store.decrement("client-3");
    expect((await store.get("client-3"))?.totalHits).toBe(1);

    await store.decrement("client-3");
    await store.decrement("client-3");
    expect((await store.get("client-3"))?.totalHits).toBe(0);

    vi.advanceTimersByTime(150);
    const afterExpiry = await store.increment("client-3");
    expect(afterExpiry.totalHits).toBe(1);

    await store.resetKey("client-3");
    expect(await store.get("client-3")).toBeUndefined();
  });
});

import { describe, it, expect, vi, afterEach } from "vitest";
import { revalidatePaths, revalidateForWalls, revalidateAround, onRevalidateFailed } from "./revalidate";

afterEach(() => vi.unstubAllGlobals());

function stubFetch(impl: () => Promise<Partial<Response>>) {
  vi.stubGlobal("fetch", vi.fn(impl));
  vi.spyOn(console, "warn").mockImplementation(() => {});
}

describe("revalidatePaths", () => {
  it("tells listeners when the website refuses the refresh", async () => {
    stubFetch(async () => ({ ok: false, status: 502 }));
    const listener = vi.fn();
    const off = onRevalidateFailed(listener);
    try {
      await revalidatePaths(["/"]);
    } finally {
      off();
    }
    expect(listener).toHaveBeenCalledOnce();
  });

  it("tells listeners when the request cannot be sent", async () => {
    stubFetch(async () => {
      throw new TypeError("network down");
    });
    const listener = vi.fn();
    const off = onRevalidateFailed(listener);
    try {
      await revalidatePaths(["/"]);
    } finally {
      off();
    }
    expect(listener).toHaveBeenCalledOnce();
  });

  it("stays quiet when the refresh succeeds", async () => {
    stubFetch(async () => ({ ok: true, status: 200 }));
    const listener = vi.fn();
    const off = onRevalidateFailed(listener);
    try {
      await revalidatePaths(["/"]);
    } finally {
      off();
    }
    expect(listener).not.toHaveBeenCalled();
  });
  it("sends a long list in chunks of 50 paths", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({ ok: true, status: 200 }) as Partial<Response>);
    vi.stubGlobal("fetch", fetchMock);
    const paths = Array.from({ length: 120 }, (_, n) => `/gallery/piece-${n}/`);
    await revalidatePaths(paths);
    const sent = fetchMock.mock.calls.map(([, init]) => JSON.parse(init?.body as string).paths as string[]);
    expect(sent.map((p) => p.length)).toEqual([50, 50, 20]);
    expect(sent.flat()).toEqual(paths);
  });

  it("reports one failure when any chunk is refused, and still sends the rest", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 502 })
      .mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const listener = vi.fn();
    const off = onRevalidateFailed(listener);
    try {
      await revalidatePaths(Array.from({ length: 120 }, (_, n) => `/p-${n}/`));
    } finally {
      off();
    }
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(listener).toHaveBeenCalledOnce();
  });
});

describe("revalidatePaths chunks", () => {
  it("sends the chunks one after another", async () => {
    let running = 0;
    let peak = 0;
    const fetchMock = vi.fn(async () => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      return { ok: true, status: 200 } as Partial<Response>;
    });
    vi.stubGlobal("fetch", fetchMock);
    await revalidatePaths(Array.from({ length: 120 }, (_, n) => `/p-${n}/`));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(peak).toBe(1);
  });
});

describe("revalidateAround", () => {
  const sent = (fetchMock: ReturnType<typeof vi.fn>): string[] =>
    fetchMock.mock.calls.flatMap((c) => JSON.parse((c[1] as RequestInit).body as string).paths);

  it("refreshes the old wall of a category that the save hid", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200 }) as Partial<Response>);
    vi.stubGlobal("fetch", fetchMock);
    const lists = [["/", "/gallery/", "/photographs/", "/photographs/fog/"], ["/", "/gallery/"]];
    await revalidateAround(async () => lists.shift()!, async () => "saved");
    expect(sent(fetchMock)).toEqual(expect.arrayContaining(["/photographs/", "/photographs/fog/", "/gallery/"]));
    expect(new Set(sent(fetchMock)).size).toBe(sent(fetchMock).length);
  });

  it("refreshes nothing when the save fails", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      revalidateAround(async () => ["/"], async () => { throw new Error("nope"); }),
    ).rejects.toThrow("nope");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports failure when the list cannot be read after the save", async () => {
    vi.stubGlobal("fetch", vi.fn());
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const listener = vi.fn();
    const off = onRevalidateFailed(listener);
    const calls = [async () => ["/"], async () => { throw new Error("offline"); }];
    try {
      await revalidateAround(() => calls.shift()!(), async () => "saved");
    } finally {
      off();
    }
    expect(listener).toHaveBeenCalledOnce();
  });
});

describe("revalidateForWalls", () => {
  it("waits for a still-loading wall list, then refreshes every wall", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({ ok: true, status: 200 }) as Partial<Response>);
    vi.stubGlobal("fetch", fetchMock);
    let resolveWalls!: (walls: string[]) => void;
    const loading = new Promise<string[]>((resolve) => (resolveWalls = resolve));
    const done = revalidateForWalls(() => loading, (walls) => ["/", ...walls]);
    expect(fetchMock).not.toHaveBeenCalled();
    resolveWalls(["/gallery/", "/photographs/"]);
    await done;
    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string).paths).toEqual(["/", "/gallery/", "/photographs/"]);
  });

  it("reports failure and sends nothing when the walls cannot be loaded", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const listener = vi.fn();
    const off = onRevalidateFailed(listener);
    try {
      await revalidateForWalls(async () => { throw new Error("offline"); }, (walls) => walls);
    } finally {
      off();
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(listener).toHaveBeenCalledOnce();
  });
});

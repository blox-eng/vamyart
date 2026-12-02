import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextApiRequest, NextApiResponse } from "next";
import handler from "../pages/api/revalidate";

beforeEach(() => {
  process.env.REVALIDATION_SECRET = "s3cret";
});

function call(paths: string[], revalidate: (path: string) => Promise<void>) {
  const req = { method: "POST", headers: { "x-revalidate-secret": "s3cret" }, query: { secret: "s3cret", paths: paths.join(",") } };
  const res = { revalidate, status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
  return handler(req as unknown as NextApiRequest, res as unknown as NextApiResponse).then(() => res);
}

describe("api/revalidate", () => {
  it("revalidates at most 3 paths at a time", async () => {
    let running = 0;
    let peak = 0;
    const revalidate = vi.fn(async () => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
    });
    const paths = Array.from({ length: 10 }, (_, n) => `/p-${n}/`);
    const res = await call(paths, revalidate);
    expect(revalidate).toHaveBeenCalledTimes(10);
    expect(peak).toBe(3);
    expect(res.json).toHaveBeenCalledWith({ revalidated: true, paths });
  });

  it("still attempts every path and reports a failure", async () => {
    const revalidate = vi.fn(async (path: string) => {
      if (path === "/b/") throw new Error("pooler dropped");
    });
    const res = await call(["/a/", "/b/", "/c/", "/d/"], revalidate);
    expect(revalidate).toHaveBeenCalledTimes(4);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: "Revalidation failed", detail: "Error: pooler dropped" });
  });
});

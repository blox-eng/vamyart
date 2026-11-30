import { describe, it, expect, vi } from "vitest";
import { isStaleRun, requestCritique } from "./critique-run";

const read = {
  answer: "The shadows are too warm.",
  swatchNames: ["deep blue night", "ochre glow"],
  colour: "c",
  value: "v",
  composition: "k",
};

function fakeFetch(body: unknown, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

const input = {
  apiKey: "key",
  model: "google/gemini-3.8-flash",
  imageUrl: "https://signed.example/photo.jpg",
  prompt: "what's off about the shadows?",
  swatches: [{ hex: "#1f2b7a", area: 0.6 }, { hex: "#c4963d", area: 0.4 }],
};

describe("requestCritique", () => {
  it("sends the image, prompt and measured palette with a strict JSON schema", async () => {
    const fetchImpl = fakeFetch({ choices: [{ message: { content: JSON.stringify(read) } }], usage: { cost: 0.0012 } });
    await requestCritique({ ...input, fetchImpl });

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer key");
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe("google/gemini-3.8-flash");
    expect(body).not.toHaveProperty("temperature");
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.provider.require_parameters).toBe(true);
    const user = body.messages.find((m: { role: string }) => m.role === "user");
    expect(JSON.stringify(user.content)).toContain("https://signed.example/photo.jpg");
    expect(JSON.stringify(user.content)).toContain("what's off about the shadows?");
    expect(JSON.stringify(user.content)).toContain("#1f2b7a 60%");
  });

  it("adds the measurements to the message when given", async () => {
    const fetchImpl = fakeFetch({ choices: [{ message: { content: JSON.stringify(read) } }] });
    await requestCritique({ ...input, measurements: "Value: low key.", fetchImpl });
    const body = JSON.parse((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(JSON.stringify(body.messages[1].content)).toContain("Measurements:\\nValue: low key.");
  });

  it("returns the parsed read and the reported cost", async () => {
    const fetchImpl = fakeFetch({ choices: [{ message: { content: JSON.stringify(read) } }], usage: { cost: 0.0012 } });
    expect(await requestCritique({ ...input, fetchImpl })).toEqual({ read, costUsd: 0.0012 });
  });

  it("keeps a paid read when the model returns the wrong number of swatch names", async () => {
    const few = fakeFetch({ choices: [{ message: { content: JSON.stringify({ ...read, swatchNames: ["only one"] }) } }] });
    expect((await requestCritique({ ...input, fetchImpl: few })).read.swatchNames).toEqual(["only one", ""]);
    const many = fakeFetch({ choices: [{ message: { content: JSON.stringify({ ...read, swatchNames: ["a", "b", "c"] }) } }] });
    expect((await requestCritique({ ...input, fetchImpl: many })).read.swatchNames).toEqual(["a", "b"]);
  });

  it("cleans swatch names to what the palette editor can save", async () => {
    const long = "x".repeat(200);
    const messy = fakeFetch({ choices: [{ message: { content: JSON.stringify({ ...read, swatchNames: [`  ${long}  `, 42] }) } }] });
    const { read: cleaned } = await requestCritique({ ...input, fetchImpl: messy });
    expect(cleaned.swatchNames).toEqual(["x".repeat(80), ""]);
  });

  it("surfaces non-JSON provider errors", async () => {
    const fetchImpl = vi.fn(async () => new Response("<html>Bad Gateway</html>", { status: 502, statusText: "Bad Gateway" }));
    await expect(requestCritique({ ...input, fetchImpl })).rejects.toThrow(/502.*Bad Gateway/);
  });

  it("accepts JSON wrapped in a markdown fence", async () => {
    const fetchImpl = fakeFetch({ choices: [{ message: { content: "```json\n" + JSON.stringify(read) + "\n```" } }] });
    expect((await requestCritique({ ...input, fetchImpl })).read).toEqual(read);
  });

  it("says plainly when the model returns no usable JSON", async () => {
    await expect(requestCritique({ ...input, fetchImpl: fakeFetch({ choices: [] }) })).rejects.toThrow(/no reply/);
    const prose = fakeFetch({ choices: [{ message: { content: "Lovely painting!" } }] });
    await expect(requestCritique({ ...input, fetchImpl: prose })).rejects.toThrow(/not valid JSON.*Lovely painting/);
    const partial = fakeFetch({ choices: [{ message: { content: JSON.stringify({ ...read, colour: undefined }) } }] });
    await expect(requestCritique({ ...input, fetchImpl: partial })).rejects.toThrow(/missing colour/);
  });

  it("surfaces provider errors", async () => {
    const fetchImpl = fakeFetch({ error: { message: "model not found" } }, 404);
    await expect(requestCritique({ ...input, fetchImpl })).rejects.toThrow(/404.*model not found/);
  });
});

describe("isStaleRun", () => {
  const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);

  it("gives up on a run the function never picked up after two minutes", () => {
    expect(isStaleRun({ status: "queued", updatedAt: ago(3) })).toBe(true);
    expect(isStaleRun({ status: "queued", updatedAt: ago(1) })).toBe(false);
  });

  it("gives a running run the function's 15-minute ceiling", () => {
    expect(isStaleRun({ status: "running", updatedAt: ago(3) })).toBe(false);
    expect(isStaleRun({ status: "running", updatedAt: ago(17) })).toBe(true);
  });

  it("never calls a finished run stale", () => {
    expect(isStaleRun({ status: "done", updatedAt: ago(600) })).toBe(false);
    expect(isStaleRun({ status: "failed", updatedAt: ago(600) })).toBe(false);
  });
});

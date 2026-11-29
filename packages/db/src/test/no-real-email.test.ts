import { describe, it, expect, vi } from "vitest";
import { Resend } from "resend";

describe("test setup", () => {
  it("replaces Resend, so no db test can send real email (#67)", async () => {
    expect(vi.isMockFunction(Resend)).toBe(true);
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const res = await new Resend(process.env.RESEND_API_KEY).emails.send({
      from: "test@example.com",
      to: "nobody@example.com",
      subject: "never sent",
      text: "never sent",
    });
    expect(res).toEqual({ data: { id: "test-email" }, error: null });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

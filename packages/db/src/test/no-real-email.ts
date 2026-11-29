import { vi } from "vitest";

// Tests load .env.local, so the real Resend key is present. Without this,
// any test that reaches a router or service which emails sends real mail:
// Maeve got "New inquiry: Aurora" from contacts.test.ts (#67).
// A test file's own vi.mock("resend") still overrides this one.
vi.mock("resend", () => ({
  Resend: vi.fn().mockImplementation(() => ({
    emails: { send: vi.fn().mockResolvedValue({ data: { id: "test-email" }, error: null }) },
  })),
}));

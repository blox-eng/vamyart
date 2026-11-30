import { describe, it, expect } from "vitest";
import { studioUserId } from "./studio-access";

const artist = { id: "11111111-1111-1111-1111-111111111111" };
const stranger = { id: "22222222-2222-2222-2222-222222222222" };

describe("studioUserId", () => {
  it("refuses a signed-in user who is not on the studio list", () => {
    expect(studioUserId(stranger, artist.id)).toBeNull();
  });

  it("refuses everyone when the studio list is not set", () => {
    expect(studioUserId(artist, undefined)).toBeNull();
    expect(studioUserId(artist, " , ")).toBeNull();
  });

  it("refuses a visitor with no session", () => {
    expect(studioUserId(null, artist.id)).toBeNull();
  });

  it("lets in each user on the list", () => {
    const list = ` ${stranger.id} ,${artist.id} `;
    expect(studioUserId(artist, list)).toBe(artist.id);
    expect(studioUserId(stranger, list)).toBe(stranger.id);
  });
});

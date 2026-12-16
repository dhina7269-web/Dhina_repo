import { describe, expect, it } from "vitest";
import { createLimiter } from "./rateLimit";
import { imageKey } from "../products/publish";

describe("two-factor code limit", () => {
  it("blocks a login after 5 wrong codes, across tickets, until the window ends", () => {
    const limit = createLimiter(5, 15 * 60_000);
    const t0 = 1_000_000;
    for (let i = 0; i < 4; i++) limit.fail("7", t0);
    expect(limit.blockedFor("7", t0)).toBe(0);
    limit.fail("7", t0);
    expect(limit.blockedFor("7", t0)).toBe(15 * 60_000);
    expect(limit.blockedFor("8", t0)).toBe(0);
    expect(limit.blockedFor("7", t0 + 15 * 60_000)).toBe(0);
  });
});

describe("imageKey", () => {
  it("maps any image reference to its stored file name", () => {
    expect(imageKey("/images/1700000000000-abc.webp")).toBe("1700000000000-abc.webp");
    expect(imageKey("photo.jpg")).toBe("photo.webp");
    expect(imageKey("a.b.png")).toBe("a.b.webp");
  });
});

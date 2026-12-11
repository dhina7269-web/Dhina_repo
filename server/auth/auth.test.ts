import { describe, expect, it } from "vitest";
import { hashPassword, passwordProblem, verifyPassword } from "./password";
import { createLimiter } from "./rateLimit";

describe("password hashing", () => {
  it("verifies the right password and rejects a wrong one", async () => {
    const hash = await hashPassword("correct horse 42");
    expect(hash.startsWith("scrypt$32768$8$1$")).toBe(true);
    expect(hash).not.toContain("correct horse 42");
    expect(await verifyPassword("correct horse 42", hash)).toBe(true);
    expect(await verifyPassword("correct horse 43", hash)).toBe(false);
  });

  it("salts every hash differently", async () => {
    expect(await hashPassword("same-password-1")).not.toBe(await hashPassword("same-password-1"));
  });

  it("rejects malformed stored hashes", async () => {
    expect(await verifyPassword("anything", "")).toBe(false);
    expect(await verifyPassword("anything", "bcrypt$abc")).toBe(false);
  });

  it("enforces the password rules", () => {
    expect(passwordProblem("short1")).not.toBeNull();
    expect(passwordProblem("onlyletterslong")).not.toBeNull();
    expect(passwordProblem("1234567890")).not.toBeNull();
    expect(passwordProblem("letters and 123")).toBeNull();
  });
});

describe("sign-in limiter", () => {
  it("blocks after the limit and frees the key after the window", () => {
    const limit = createLimiter(3, 1000);
    const t = 1_000_000;
    for (let i = 0; i < 3; i++) {
      expect(limit.blockedFor("a", t)).toBe(0);
      limit.fail("a", t);
    }
    expect(limit.blockedFor("a", t)).toBeGreaterThan(0);
    expect(limit.blockedFor("b", t)).toBe(0);
    expect(limit.blockedFor("a", t + 1001)).toBe(0);
  });

  it("reset clears the count after a successful sign-in", () => {
    const limit = createLimiter(2, 1000);
    limit.fail("a", 0);
    limit.reset("a");
    limit.fail("a", 0);
    expect(limit.blockedFor("a", 0)).toBe(0);
  });
});

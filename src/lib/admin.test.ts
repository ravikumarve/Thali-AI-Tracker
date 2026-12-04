import { describe, expect, it } from "bun:test";

import { isAdminUser, parseAdminEmails } from "./admin";

describe("parseAdminEmails", () => {
  it("splits, trims and lowercases the allow-list", () => {
    expect(parseAdminEmails("Chef@Thali.ai, ops@thali.ai ,")).toEqual([
      "chef@thali.ai",
      "ops@thali.ai",
    ]);
  });

  it("is empty when the variable is unset", () => {
    expect(parseAdminEmails(undefined)).toEqual([]);
    expect(parseAdminEmails("")).toEqual([]);
  });
});

describe("isAdminUser", () => {
  it("lets a listed email in, regardless of case", () => {
    expect(
      isAdminUser({ email: "CHEF@thali.ai" }, ["chef@thali.ai"]),
    ).toBe(true);
  });

  it("keeps everyone else out", () => {
    expect(isAdminUser({ email: "guest@thali.ai" }, ["chef@thali.ai"])).toBe(
      false,
    );
    expect(isAdminUser({ email: null }, ["chef@thali.ai"])).toBe(false);
    expect(isAdminUser(null, [])).toBe(false);
  });

  it("honours the role field as a second route", () => {
    expect(isAdminUser({ email: "owner@thali.ai", role: "admin" }, [])).toBe(
      true,
    );
    expect(isAdminUser({ email: "owner@thali.ai", role: "user" }, [])).toBe(
      false,
    );
  });

  it("defaults to nobody when nothing is configured", () => {
    expect(isAdminUser({ email: "a@b.c", role: "user" }, [])).toBe(false);
  });
});

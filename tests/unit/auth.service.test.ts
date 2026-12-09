import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { login } from "@/modules/auth/service";
import { makeUser, resetDb } from "./helpers";

describe("auth service: login", () => {
  beforeEach(resetDb);
  afterAll(() => prisma.$disconnect());

  it("returns the user DTO without passwordHash for valid credentials", async () => {
    const u = await makeUser({ role: "ADMIN" });
    const dto = await login({ email: u.email, password: "test-password" });
    expect(dto).toEqual({ id: u.id, email: u.email, name: u.name, role: "ADMIN" });
    expect(JSON.stringify(dto)).not.toContain("passwordHash");
  });

  it("rejects a wrong password, unknown email and an inactive user with the same generic error", async () => {
    const active = await makeUser();
    const inactive = await makeUser({ isActive: false });
    const attempts = [
      login({ email: active.email, password: "wrong-password" }),
      login({ email: "nobody@flowboard.test", password: "test-password" }),
      login({ email: inactive.email, password: "test-password" }),
    ];
    for (const p of attempts) {
      const err = await p.catch((e) => e);
      expect(err).toBeInstanceOf(AppError);
      expect(err).toMatchObject({ status: 401, code: "INVALID_CREDENTIALS", message: "Invalid email or password" });
    }
  });
});

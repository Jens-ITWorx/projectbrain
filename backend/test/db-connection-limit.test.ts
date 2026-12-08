import { describe, expect, it } from "vitest";
import { withConnectionLimit } from "../src/db/prisma.js";

describe("Prisma connection pool cap", () => {
  it("adds a default connection_limit", () => {
    expect(withConnectionLimit("postgresql://u:p@db:5432/pb?schema=public", undefined)).toBe("postgresql://u:p@db:5432/pb?schema=public&connection_limit=10");
  });
  it("honours PROJECTBRAIN_DB_CONNECTION_LIMIT", () => {
    expect(withConnectionLimit("postgresql://u:p@db:5432/pb", "4")).toBe("postgresql://u:p@db:5432/pb?connection_limit=4");
  });
  it("keeps an explicit connection_limit and ignores invalid input", () => {
    expect(withConnectionLimit("postgresql://u:p@db/pb?connection_limit=25", "4")).toBe("postgresql://u:p@db/pb?connection_limit=25");
    expect(withConnectionLimit("postgresql://u:p@db/pb", "abc")).toBe("postgresql://u:p@db/pb?connection_limit=10");
    expect(withConnectionLimit(undefined)).toBeUndefined();
  });
});

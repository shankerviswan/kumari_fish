import { databaseName } from "./db.ts";

const protectedDatabases = new Set(["kumari", "kumari_poc"]);

export function assertSafeResetTarget(connectionString: string): void {
  const name = databaseName(connectionString);
  if (protectedDatabases.has(name)) {
    throw new Error(`Refusing to reset protected database ${name}.`);
  }
  if (name !== "kumari_test") {
    throw new Error(`Resets are only allowed against kumari_test (got ${name}).`);
  }
}

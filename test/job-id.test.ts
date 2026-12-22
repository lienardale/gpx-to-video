import { nanoid } from "nanoid";
import { expect, it } from "vitest";
import { isJobId } from "@/lib/paths";
import { readStatus } from "@/lib/status";

it("accepts the ids the app makes", () => {
  for (let i = 0; i < 100; i++) expect(isJobId(nanoid(12))).toBe(true);
});

it.each(["..", "../other", "a/b", "a\\b", "", "a.b", "x".repeat(65)])("refuses %j", async (id) => {
  expect(isJobId(id)).toBe(false);
  expect(await readStatus(id)).toBeNull();
});

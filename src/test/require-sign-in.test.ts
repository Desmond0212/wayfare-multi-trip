import { describe, expect, it } from "vitest";
import { loadErrorText } from "@/components/RequireSignIn";
import { HttpError } from "@/lib/api-client";

describe("loadErrorText", () => {
  it("names a missing database instead of blaming the connection", () => {
    expect(loadErrorText(new HttpError(503, "database-not-set-up")).title).toBe(
      "Wayfare isn't set up yet",
    );
  });
  it("explains the daily limit", () => {
    expect(loadErrorText(new HttpError(503, "daily-limit")).detail).toMatch(/00:00 UTC/);
  });
  it("blames the connection only for network failures", () => {
    expect(loadErrorText(new TypeError("Failed to fetch")).title).toBe("Can't reach Wayfare");
    expect(loadErrorText(new HttpError(500, "server-error")).title).toBe("Wayfare hit a problem");
  });
});

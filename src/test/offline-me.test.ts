import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchMe, type Me } from "@/lib/api-client";
import { clearTripCopies } from "@/lib/trip-store";

const person = (id: string) => ({ user: { id, name: id }, prefs: {} }) as unknown as Me;
let answer: () => Promise<Response>;

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(() => answer()),
  );
});
afterEach(() => vi.unstubAllGlobals());

const online = (me: Me) => async () => Response.json(me);
const offline = async () => Promise.reject(new TypeError("Failed to fetch"));

describe("who is signed in", () => {
  it("is remembered without a connection", async () => {
    answer = offline;
    await expect(fetchMe()).rejects.toThrow("Failed to fetch");
    answer = online(person("mei"));
    await fetchMe();
    answer = offline;
    expect((await fetchMe())?.user.id).toBe("mei");
  });

  it("is forgotten once the server says the session ended", async () => {
    answer = online(person("mei"));
    await fetchMe();
    answer = async () => Response.json({ error: "signed-out" }, { status: 401 });
    expect(await fetchMe()).toBeNull();
    answer = offline;
    await expect(fetchMe()).rejects.toThrow("Failed to fetch");
  });

  it("is still known when the server has a problem, so saved cards stay in reach", async () => {
    const paused = async () => Response.json({ error: "daily-limit" }, { status: 503 });
    answer = paused;
    await expect(fetchMe()).rejects.toMatchObject({ code: "daily-limit" });
    answer = online(person("mei"));
    await fetchMe();
    answer = paused;
    expect((await fetchMe())?.user.id).toBe("mei");
  });

  it("clears what a second tab put back after signing out", async () => {
    answer = online(person("mei"));
    await fetchMe();
    clearTripCopies();
    expect(localStorage.getItem("wayfare:me")).toBeNull();
    localStorage.setItem("wayfare:arrival-cards:t1", "[]");
    answer = online(person("alex"));
    await fetchMe();
    expect(localStorage.getItem("wayfare:arrival-cards:t1")).toBeNull();
  });

  it("clears the last person's saved data when someone else signs in", async () => {
    answer = online(person("mei"));
    await fetchMe();
    localStorage.setItem("wayfare:traveller-details:mei", "passport");
    localStorage.setItem("other-app", "kept");
    await fetchMe();
    expect(localStorage.getItem("wayfare:traveller-details:mei")).toBe("passport");
    // Her session runs out, then Alex signs in on the same phone.
    answer = async () => Response.json({ error: "signed-out" }, { status: 401 });
    await fetchMe();
    answer = online(person("alex"));
    await fetchMe();
    expect(localStorage.getItem("wayfare:traveller-details:mei")).toBeNull();
    expect(localStorage.getItem("other-app")).toBe("kept");
  });
});

import { describe, expect, it } from "vitest";
import type { Stay } from "@/lib/arrival-cards";
import { ARRIVAL_FORMS } from "@/lib/arrival-form-data";
import { PERMITS } from "@/lib/permit-data";
import { applyWhen, permitStatus, permitTiming, type Permit } from "@/lib/permits";

const permit: Permit = {
  countryCode: "KR",
  name: "a K-ETA",
  label: "K-ETA",
  url: "https://www.k-eta.go.kr/",
  who: "Everyone.",
  applyDaysBefore: 30,
  when: "Early.",
  cost: "KRW 10,000",
  youGet: "An approval.",
  prepare: ["Passport"],
};
const stays: Stay[] = [{ arrive: "2027-05-10", leave: "2027-05-15" }];
const say = (p: Permit, today: string, trip?: Parameters<typeof permitTiming>[3]) =>
  applyWhen(p, permitTiming(p, trip === undefined ? stays : [], today, trip), today);

describe("when to apply", () => {
  it("counts back from the arrival, and hurries once that day has passed", () => {
    expect(say(permit, "2027-04-10")).toBe("Apply by Sat, 10 Apr 2027");
    expect(say(permit, "2027-04-11")).toBe("Apply now: you arrive on Mon, 10 May 2027");
    expect(say(permit, "2027-05-10")).toBe("You arrive today, and you need a K-ETA");
    expect(permitTiming(permit, stays, "2027-05-11")).toEqual({ state: "past" });
  });

  it("waits until applications open", () => {
    const p: Permit = {
      ...permit,
      applyDaysBefore: 7,
      earliest: { daysBefore: 30, why: "opens" },
    };
    expect(say(p, "2027-04-09")).toBe(
      "Applications open Sat, 10 Apr 2027. Apply by Mon, 3 May 2027.",
    );
    expect(say(p, "2027-04-10")).toBe("Apply by Mon, 3 May 2027");
  });

  it("says to wait when a permit taken now would expire before the trip", () => {
    const p: Permit = { ...permit, earliest: { daysBefore: 85, why: "expires" } };
    expect(say(p, "2027-02-13")).toBe(
      "Don't apply before Sun, 14 Feb 2027: the K-ETA could expire before you arrive. Apply by Sat, 10 Apr 2027.",
    );
    expect(say(p, "2027-02-14")).toBe("Apply by Sat, 10 Apr 2027");
    const single: Permit = {
      ...p,
      earliest: { ...p.earliest!, how: "for a single-entry visa", oneVisit: true },
    };
    expect(say(single, "2027-02-13")).toMatch(/^Don't apply for a single-entry visa before Sun/);
    // Going twice takes the longer visa, which there's no need to wait for.
    const twice = [...stays, { arrive: "2027-06-20", leave: null }];
    expect(permitTiming(single, twice, "2027-02-13").state).toBe("open");
    expect(permitTiming(p, twice, "2027-02-13").state).toBe("early");
  });

  it("names the government's last day, then says it's too late", () => {
    const p: Permit = {
      ...permit,
      applyDaysBefore: 14,
      closes: { daysBefore: 4, text: "Too late." },
    };
    expect(say(p, "2027-04-27")).toBe("Apply now: the last day is Thu, 6 May 2027");
    expect(say(p, "2027-05-06")).toBe("Apply now: the last day is Thu, 6 May 2027");
    expect(say(p, "2027-05-07")).toBe("Too late.");
  });

  it("offers the border instead when the visa is sold there", () => {
    const p: Permit = {
      ...permit,
      onArrival: { url: "https://example.gov/form", button: "Fill in the form" },
    };
    expect(say(p, "2027-04-10")).toBe("Apply by Sat, 10 Apr 2027, or get it when you arrive");
    expect(say(p, "2027-04-11")).toBe("Get it when you arrive on Mon, 10 May 2027");
  });

  it("counts from the trip's start for a country without a day, and stops when the trip is over", () => {
    const trip = { startDate: "2027-05-01", endDate: "2027-05-20" };
    expect(say(permit, "2027-04-01", trip)).toBe(
      "Apply by Thu, 1 Apr 2027. Counted from the start of your trip.",
    );
    expect(say(permit, "2027-04-02", trip)).toBe("Apply now: your trip starts on Sat, 1 May 2027");
    expect(say(permit, "2027-05-02", trip)).toBe("Apply before you travel");
    expect(permitTiming(permit, [], "2027-05-21", trip)).toEqual({ state: "past" });
    expect(say(permit, "2027-01-01", null)).toBe("Apply before you travel");
  });

  it("knows it's too soon, but never that it's too late, from the trip's start alone", () => {
    const trip = { startDate: "2027-05-10", endDate: "2027-06-20" };
    const p: Permit = {
      ...permit,
      earliest: { daysBefore: 85, why: "opens" },
      closes: { daysBefore: 4, text: "Too late." },
    };
    expect(say(p, "2027-02-13", trip)).toBe(
      "Applications open Sun, 14 Feb 2027. Apply by Sat, 10 Apr 2027. Counted from the start of your trip.",
    );
    expect(say(p, "2027-05-09", trip)).toBe("Apply now: your trip starts on Mon, 10 May 2027");
  });

  it("looks at the next visit when the trip goes there twice", () => {
    const twice = [...stays, { arrive: "2027-06-20", leave: null }];
    expect(permitTiming(permit, twice, "2027-05-12")).toMatchObject({ arrival: "2027-06-20" });
  });
});

describe("the checklist line", () => {
  const task = "K-ETA for South Korea";
  const line = (fields: object) =>
    ({ id: "a", ownerUserId: "me-id", label: task, done: false, ...fields }) as never;

  const status = (list: never[], who = "me-id", p = permit, at = stays, today = "2027-04-01") =>
    permitStatus(p, at, today, null, list, who);

  it("is the person's own, and one tick is enough", () => {
    const list = [line({}), line({ id: "b", done: true }), line({ id: "c", ownerUserId: null })];
    expect(status(list)).toMatchObject({ task, done: true, items: [{ id: "a" }, { id: "b" }] });
    expect(status(list, "someone-else")).toMatchObject({ done: false, items: [] });
  });

  it("isn't the one they wrote for somebody else", () => {
    const mum = line({ id: "mum", label: `${task} (Mum)`, done: true });
    expect(status([line({}), mum])).toMatchObject({ done: false, items: [{ id: "a" }] });
    expect(status([mum])).toMatchObject({ done: false, items: [] });
  });

  it("covers every visit, unless each entry needs its own", () => {
    const twice = [...stays, { arrive: "2027-06-20", leave: null }];
    const first = line({ done: true });
    const second = line({ id: "b", label: `${task} (visit 2)`, done: true });
    const each = { ...permit, perEntry: true };
    expect(status([first], "me-id", permit, twice).done).toBe(true);
    // The next one comes up as soon as this one is done, not once the first visit has begun.
    expect(status([], "me-id", each, twice)).toMatchObject({ task, entry: 1 });
    expect(status([first], "me-id", each, twice)).toMatchObject({
      task: `${task} (visit 2)`,
      entry: 2,
      done: false,
      timing: { state: "open", arrival: "2027-06-20" },
    });
    expect(status([first, second], "me-id", each, twice)).toMatchObject({ entry: 2, done: true });
    // Once there, a first visit that was never ticked is history.
    expect(status([], "me-id", each, twice, "2027-05-12")).toMatchObject({ entry: 2 });
    expect(status([], "me-id", each, twice, "2027-07-01").timing.state).toBe("past");
  });
});

describe("the permits' data", () => {
  it.each(Object.entries(PERMITS))("%s is complete and has a checked guide", (code, p) => {
    expect(p.countryCode).toBe(code);
    const urls = [p.url, p.onArrival?.url, ...(p.links ?? []).map((l) => l.url)];
    for (const url of urls.filter((u) => u !== undefined)) expect(url).toMatch(/^https:\/\//);
    if (p.app) {
      expect(p.app.ios).toMatch(/^https:\/\/apps\.apple\.com\/my\/app\//);
      expect(p.app.android).toMatch(/^https:\/\/play\.google\.com\/store\/apps\/details\?id=/);
    }
    expect(p.applyDaysBefore).toBeGreaterThan(0);
    if (p.earliest) expect(p.earliest.daysBefore).toBeGreaterThan(p.applyDaysBefore);
    if (p.closes) expect(p.closes.daysBefore).toBeLessThan(p.applyDaysBefore);
    if (p.perEntry) expect(p.twice).toBeTruthy();
    expect(p.name.toLowerCase()).toContain(p.label.toLowerCase());
    expect(p.prepare.length).toBeGreaterThan(0);
    expect(ARRIVAL_FORMS[code], "its sources are in the guide").toBeTruthy();
  });

  it("doesn't send people for a permit that would run out before they arrive", () => {
    // Three months can be 89 days (Sri Lanka), a single-entry Saudi visa lasts 90, and
    // Australia's ETA a year.
    for (const [code, days] of [
      ["LK", 89],
      ["SA", 90],
      ["AU", 365],
    ] as const)
      expect(PERMITS[code]?.earliest?.daysBefore).toBeLessThan(days);
  });
});

import { describe, expect, it } from "vitest";
import {
  adminsLine,
  groupLine,
  isMarkedMain,
  mainAdmin,
  mayManage,
  nextMainAdmin,
  sortMembers,
} from "@/lib/members";
import { member } from "@/test/plan-fixtures";

const people = ["Mei Tan", "Sam Lee", "Ana", "Noor", "Kai"].map((name, i) =>
  member(`u${i}`, name, "editor"),
);
const me = member("me", "Desmond Wong", "owner");

describe("groupLine", () => {
  it("names people by first name, with you last", () => {
    expect(groupLine([me], "me")).toBe("Just you");
    expect(groupLine([me, people[0]!], "me")).toBe("Mei and you");
    expect(groupLine([people[0]!, me, people[1]!], "me")).toBe("Mei, Sam and you");
  });
  it("uses whole names for people with the same first one", () => {
    const [a, b] = ["Muhammad Firdaus", "Muhammad Hafiz"].map((n, i) =>
      member(`m${i}`, n, "editor"),
    );
    expect(groupLine([a!, b!, people[0]!, me], "me")).toBe(
      "Muhammad Firdaus, Muhammad Hafiz, Mei and you",
    );
  });
  it("counts the rest of a big group", () => {
    expect(groupLine([me, ...people.slice(0, 4)], "me")).toBe("Mei, Sam, Ana, 1 other and you");
    expect(groupLine([me, ...people], "me")).toBe("Mei, Sam, Ana, 2 others and you");
  });
  it("counts right when it only has the first few people, also without you among them", () => {
    expect(groupLine(people, "me", 9)).toBe("Mei, Sam, Ana, 5 others and you");
    expect(groupLine([me, people[0]!], "me", 4)).toBe("Mei, 2 others and you");
  });
});

describe("sortMembers", () => {
  it("puts the owner first, then editors, then viewers, by name", () => {
    const list = [
      member("1", "Zed", "viewer"),
      member("2", "Mei", "editor"),
      member("3", "Ana", "editor"),
      member("4", "Olive", "owner"),
    ];
    expect(sortMembers(list).map((m) => m.name)).toEqual(["Olive", "Ana", "Mei", "Zed"]);
    expect(list[0]!.name).toBe("Zed");
  });
  it("puts the main admin before the others", () => {
    expect(sortMembers(group).map((m) => m.name)).toEqual(["Olive", "Ana", "Mei", "Zed"]);
  });
});

const ana = { ...member("ana", "Ana", "owner"), joinedAt: 3 };
const olive = { ...member("olive", "Olive", "owner"), mainAdmin: true, joinedAt: 2 };
const mei = { ...member("mei", "Mei", "editor"), joinedAt: 1 };
const zed = { ...member("zed", "Zed", "viewer"), joinedAt: 4 };
const group = [mei, olive, ana, zed];

describe("a group with several admins", () => {
  it("knows the main one, and who comes next", () => {
    expect(mainAdmin(group)).toBe(olive);
    expect(nextMainAdmin(group)).toBe(ana);
    expect(isMarkedMain(group, olive)).toBe(true);
    expect(isMarkedMain(group, ana)).toBe(false);
  });
  it("calls a lone admin simply the admin, also in a copy saved before", () => {
    const { mainAdmin: _, ...before } = olive;
    expect(mainAdmin([mei, before])).toBe(before);
    expect(nextMainAdmin([mei, before])).toBeUndefined();
    expect(isMarkedMain([mei, before], before)).toBe(false);
  });
  it("lets admins manage the others, and only the main one the admins", () => {
    const nothing = { access: false, admin: false, remove: false };
    expect(mayManage(group, "olive", ana)).toEqual({ access: false, admin: true, remove: true });
    expect(mayManage(group, "olive", mei)).toEqual({ access: true, admin: true, remove: true });
    expect(mayManage(group, "ana", mei)).toEqual({ access: true, admin: false, remove: true });
    expect(mayManage(group, "ana", olive)).toEqual(nothing);
    for (const person of [olive, ana, mei, zed]) {
      expect(mayManage(group, "mei", person)).toEqual(nothing);
      expect(mayManage(group, person.userId, person)).toEqual(nothing);
    }
  });
  it("names the admins while they are few", () => {
    expect(adminsLine([olive, mei])).toBe("Only the group's admin, Olive,");
    expect(adminsLine(group)).toBe("Only the group's admins, Olive and Ana,");
    expect(adminsLine([])).toBe("Only the group's admin");
    const more = ["Kai", "Noor"].map((name) => member(name, name, "owner"));
    expect(adminsLine([...group, ...more])).toBe("Only the group's admins");
  });
});

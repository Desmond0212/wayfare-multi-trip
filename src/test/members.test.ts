import { describe, expect, it } from "vitest";
import { groupLine, sortMembers } from "@/lib/members";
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
});

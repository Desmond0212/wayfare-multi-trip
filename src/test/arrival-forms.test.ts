import { describe, expect, it } from "vitest";
import { ARRIVAL_CHECKED, ARRIVAL_FORMS } from "@/lib/arrival-form-data";
import {
  formatDate,
  keptAnswer,
  sampleAnswer,
  typedDate,
  writtenAnswer,
  type ArrivalForm,
  type FormField,
} from "@/lib/arrival-forms";
import { isIsoDate } from "@/lib/model";

describe("dates", () => {
  it("reads day/month/year however it's typed, and only real days", () => {
    expect(typedDate("9/3/1994")).toBe("1994-03-09");
    expect(typedDate(" 09-03-1994 ")).toBe("1994-03-09");
    expect(typedDate("09031994")).toBe("1994-03-09");
    expect(typedDate("31/02/1994")).toBeNull();
    expect(typedDate("3/1994")).toBeNull();
    expect(typedDate("09/03/94")).toBeNull();
  });

  it("writes a date the way the form does", () => {
    expect(formatDate("1994-03-09")).toBe("09/03/1994");
    expect(formatDate("1994-03-09", "YYYY/MM/DD")).toBe("1994/03/09");
    expect(formatDate("1994-03-09", "DD MMM YYYY")).toBe("09 Mar 1994");
    expect(formatDate("1994-03-09", "MM/DD/YYYY")).toBe("03/09/1994");
  });
});

describe("how an answer goes on the form", () => {
  const form = { countryCode: "TH" };
  const written = (field: Partial<FormField>, kept: string) =>
    writtenAnswer(
      form,
      { id: "x", label: "x", section: "x", ...field },
      { [field.detail!]: kept },
      { [field.detail!]: kept },
    );

  it("writes a country the form's way", () => {
    expect(written({ detail: "nationality" }, "MY")).toBe("MALAYSIA");
    expect(written({ detail: "nationality", sample: "MALAYSIAN" }, "MY")).toBe("MALAYSIAN");
    expect(written({ detail: "nationality", sample: "MALAYSIAN" }, "SG")).toBe("SINGAPORE");
  });

  it("drops what a letters-only box refuses", () => {
    const name = { detail: "fullName", write: "letters" } as const;
    expect(written(name, "RAVI A/L KUMAR")).toBe("RAVI AL KUMAR");
    expect(written(name, "TAN WEI MING @ ALI")).toBe("TAN WEI MING ALI");
    expect(written(name, "NUR AISYAH BINTI AHMAD")).toBe("NUR AISYAH BINTI AHMAD");
  });

  it("splits off Malaysia's code and first 0, and leaves other numbers alone", () => {
    const phone = { detail: "phone", write: "phone" } as const;
    expect(written(phone, "012-345 6789")).toBe("123456789");
    expect(written(phone, "+60 12-345 6789")).toBe("123456789");
    expect(written(phone, "60123456789")).toBe("123456789");
    expect(written(phone, "+6011-2345 6789")).toBe("1123456789");
    expect(written(phone, "+65 9123 4567")).toBe("+65 9123 4567");
  });

  it("writes an identity card number without its dashes", () => {
    const id = { detail: "identityCard", write: "digits" } as const;
    expect(written(id, "940309-00-0000")).toBe("940309000000");
  });

  it("writes a whole phone number without spaces, with or without the plus", () => {
    const plus = { detail: "phone", write: "phonePlus" } as const;
    const digits = { detail: "phone", write: "phoneDigits" } as const;
    for (const typed of ["012-345 6789", "+60 12-345 6789"]) {
      expect(written(plus, typed)).toBe("+60123456789");
      expect(written(digits, typed)).toBe("60123456789");
    }
    expect(written(plus, "+65 9123 4567")).toBe("+6591234567");
  });

  it("reads a Malaysian number however it was typed", () => {
    const plus = { detail: "phone", write: "phonePlus" } as const;
    for (const typed of ["12-345 6789", "123456789", "0060 12 345 6789", "+60 012-345 6789"])
      expect(written(plus, typed), typed).toBe("+60123456789");
    for (const typed of ["011-2345 6789", "11-2345 6789", "+60 011-2345 6789"])
      expect(written(plus, typed), typed).toBe("+601123456789");
  });

  it("doesn't take someone else's number for a Malaysian one", () => {
    const phone: FormField = {
      id: "p",
      label: "p",
      section: "s",
      detail: "phone",
      write: "phonePlus",
    };
    const british = { nationality: "GB", phone: "07700 900123" };
    expect(writtenAnswer(form, phone, british, {})).toBe("07700900123");
  });

  it("writes a Japanese hotel's number the local way", () => {
    const phone = { detail: "stayPhone", write: "phoneJapan" } as const;
    for (const typed of ["+81 3-3344-0111", "+81 (0)3 3344 0111", "03-3344-0111"])
      expect(written(phone, typed), typed).toBe("0333440111");
  });

  it("drops symbols a plain box refuses, and keeps the ones it takes", () => {
    const plain = { detail: "stayName", write: "plain" } as const;
    expect(written(plain, "D'HOTEL (XIMENDING) & SPA")).toBe("DHOTEL XIMENDING AND SPA");
    expect(written(plain, "ST. MARY-ANN, 2")).toBe("ST. MARY-ANN, 2");
  });

  it("writes a whole flight number without a space, and leaves plates alone", () => {
    const flight = { detail: "flightIn" } as const;
    expect(written(flight, "mh 603")).toBe("MH603");
    expect(written(flight, "D7 505")).toBe("D7505");
    expect(written(flight, "QAA 1234")).toBe("QAA 1234");
    expect(written(flight, "1234")).toBe("1234");
  });

  it("takes the digits of a flight number", () => {
    const flight = { detail: "flightIn", write: "flight" } as const;
    expect(written(flight, "MH603")).toBe("603");
    expect(written(flight, "ak 6112")).toBe("6112");
    expect(written(flight, "D7 505")).toBe("505");
    expect(written(flight, "BUS")).toBe("BUS");
  });

  it("only presets answers for a Malaysian passport", () => {
    const field = { id: "f", label: "f", section: "s", perPerson: true, preset: "-" };
    expect(keptAnswer(form, field, {}, {})).toBe("-");
    expect(keptAnswer(form, field, { nationality: "SG" }, {})).toBe("");
    expect(keptAnswer(form, field, { "own:TH:f": "LEE" }, {})).toBe("LEE");
    // Another country's form splits names its own way.
    expect(keptAnswer({ countryCode: "JP" }, field, { "own:TH:f": "LEE" }, {})).toBe("-");
  });
});

describe("the countries' data", () => {
  const forms = Object.entries(ARRIVAL_FORMS);

  it("has one file per country, named after it", () => {
    const files = import.meta.glob<Record<string, ArrivalForm>>("../lib/arrival-countries/*.ts", {
      eager: true,
    });
    const named = Object.entries(files).map(([path, file]) => {
      const code = path.split("/").pop()!.replace(".ts", "");
      expect(file[code]?.countryCode, path).toBe(code);
      return code;
    });
    expect(named.length).toBeGreaterThan(30);
    expect(Object.keys(ARRIVAL_FORMS).sort()).toEqual(named.sort());
  });

  it("has a real checked date", () => expect(isIsoDate(ARRIVAL_CHECKED)).toBe(true));

  it.each(forms)("%s is complete and sourced", (code, form) => {
    expect(form.countryCode).toBe(code);
    expect(form.sources.length).toBeGreaterThan(0);
    for (const { url } of form.sources) expect(url).toMatch(/^https?:\/\//);
    if (form.also) expect(form.also.url).toMatch(/^https:\/\//);
    if (form.need === "required" || form.need === "optional") {
      expect(form.name).toBeTruthy();
      expect(form.url).toMatch(/^https:\/\//);
      expect(form.fee).toBeTruthy();
      expect(form.window).toBeTruthy();
      expect(form.opensDaysBefore).not.toBeUndefined();
    }
    if (form.need === "required") expect(form.fields?.length).toBeGreaterThan(0);
    if (form.need === "other") expect(form.other).toBeTruthy();
    const ids = (form.fields ?? []).map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(forms)("%s's sample answers every question it can", (_code, form) => {
    for (const field of form.fields ?? [])
      if (!field.optional && !field.when)
        expect(sampleAnswer(form, field) || field.answer, field.label).toBeTruthy();
  });

  it.each(forms)(
    "%s only uses details the app knows, and never keeps declarations",
    (_code, form) => {
      for (const field of form.fields ?? []) {
        if (field.kind) expect(field.detail ?? field.preset, field.label).toBeUndefined();
        if (field.detail === "fullName") expect(field.preset, field.label).toBeUndefined();
      }
    },
  );

  it.each(forms)("%s offers its own suggestions as choices", (_code, form) => {
    for (const field of form.fields ?? [])
      for (const value of [field.preset, field.sample])
        if (field.options && value) expect(field.options, field.label).toContain(value);
  });
});

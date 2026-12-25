import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import type { ArrivalForm } from "@/lib/arrival-forms";
import type { ArrivalCard } from "@/lib/model";
import type { Permit } from "@/lib/permits";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    params: _p,
    ...rest
  }: {
    children: ReactNode;
    to: string;
    params?: unknown;
  }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

const forms = vi.hoisted(() => ({}) as Record<string, ArrivalForm>);
const { permits } = vi.hoisted(() => ({ permits: {} as Record<string, Permit> }));
vi.mock("@/lib/permit-data", () => ({ PERMITS: permits }));
Object.assign(permits, {
  AU: {
    countryCode: "AU",
    name: "an ETA",
    label: "ETA",
    url: "https://example.gov.au/eta",
    who: "Everyone.",
    applyDaysBefore: 7,
    when: "It takes a week.",
    cost: "AUD 20",
    youGet: "An ETA for one year.",
    prepare: ["Your passport"],
  },
} satisfies Record<string, Permit>);
vi.mock("@/lib/arrival-form-data", () => ({ ARRIVAL_CHECKED: "2026-12-25", ARRIVAL_FORMS: forms }));

Object.assign(forms, {
  TH: {
    countryCode: "TH",
    need: "required",
    name: "Test card",
    url: "https://tdac.immigration.go.th/",
    summary: "Everyone needs it.",
    opensDaysBefore: 3,
    fee: "Free",
    dateFormat: "YYYY/MM/DD",
    fields: [
      { id: "name", label: "Full Name", section: "Personal", detail: "fullName" },
      { id: "passport", label: "Passport No.", section: "Personal", detail: "passportNumber" },
      { id: "born", label: "Date of Birth", section: "Personal", detail: "birthDate" },
      { id: "nationality", label: "Nationality", section: "Personal", detail: "nationality" },
      {
        id: "purpose",
        label: "Purpose of Travel",
        section: "Trip",
        options: ["HOLIDAY", "BUSINESS"],
        answer: "HOLIDAY",
        meaning: "Why you're going.",
      },
      { id: "arrive", label: "Date of Arrival", section: "Trip", detail: "arriveDate" },
      {
        id: "fever",
        label: "Any fever?",
        section: "Health",
        kind: "declaration",
        answer: "The truth",
      },
      { id: "family", label: "Family Name", section: "Name", perPerson: true, preset: "-" },
      { id: "hotel", label: "Hotel", section: "Stay", detail: "stayName" },
      { id: "address", label: "Address", section: "Stay", detail: "stayAddress" },
      { id: "flight", label: "Flight No.", section: "Flight", detail: "flightIn", write: "flight" },
    ],
    sampleStay: { arriveDate: "2027-05-01" },
    sources: [{ label: "Thai Immigration", url: "https://www.immigration.go.th/" }],
  },
  VN: {
    countryCode: "VN",
    need: "none",
    name: null,
    url: null,
    summary: "No card.",
    sources: [{ label: "Vietnam", url: "https://example.gov.vn/" }],
  },
  AU: {
    countryCode: "AU",
    need: "permit",
    name: null,
    url: null,
    summary: "Get an ETA.",
    fields: [{ id: "address", label: "Address", section: "Stay", detail: "stayAddress" }],
    sources: [{ label: "Australia", url: "https://example.gov.au/" }],
  },
} satisfies Record<string, ArrivalForm>);

const { ArrivalScreen } = await import("@/components/arrival/ArrivalScreen");
const { TripProvider } = await import("@/components/trip/TripContext");
type Search = import("@/components/arrival/ArrivalScreen").ArrivalSearch;

const destination = (id: string, countryCode: string, position: number) => ({
  id,
  countryCode,
  position,
  city: null,
});
const card = (fields: Partial<ArrivalCard>): ArrivalCard => ({
  id: "11111111-1111-4111-8111-111111111111",
  userId: "u-mei",
  countryCode: "TH",
  traveller: "Mei Tan",
  reference: "TH-123",
  arrivalDate: "2027-05-01",
  mime: null,
  size: 0,
  shared: false,
  createdAt: 1,
  ...fields,
});

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
let wide = false;
const widthListeners = new Set<() => void>();
function setWide(next: boolean) {
  wide = next;
  widthListeners.forEach((listener) => listener());
}
let failing: (method: string) => boolean = () => false;
let calls: { url: string; method: string; body: unknown }[] = [];
let cards: ArrivalCard[] = [];
const addChecklistItem = vi.fn(() => "new-item");
const updateChecklistItem = vi.fn();
const removeChecklistItem = vi.fn();

const TWO_COUNTRIES = [
  { date: "2027-05-01", destinationId: "d-th" },
  { date: "2027-05-04", destinationId: "d-vn" },
];
const THAILAND_TWICE = [...TWO_COUNTRIES, { date: "2027-05-20", destinationId: "d-th" }];

function show(
  search: Search = {},
  {
    checklist = [] as unknown[],
    days = TWO_COUNTRIES,
    client = newClient(),
    /** Adds a stop there, with these places to stay. */
    hotelCountry = "",
    hotels = [] as { id: string; name: string; address: string | null }[],
  } = {},
) {
  const value = {
    tripId: "t1",
    trip: {
      trip: { id: "t1", title: "Trip", startDate: "2027-05-01", endDate: "2027-05-06" },
      destinations: [
        destination("d-th", "TH", 1),
        destination("d-vn", "VN", 2),
        destination("d-xx", "BT", 3),
        ...(hotelCountry ? [destination(`d-${hotelCountry.toLowerCase()}`, hotelCountry, 4)] : []),
      ],
      days,
      places: [
        {
          id: "p-hotel",
          name: "Test Hotel",
          address: "1 Test Road",
          phone: null,
          category: "stay",
          destinationId: "d-th",
        },
        {
          id: "p-guesthouse",
          name: "Guesthouse",
          address: null,
          phone: null,
          category: "stay",
          destinationId: "d-th",
        },
        ...hotels.map((hotel) => ({
          ...hotel,
          phone: null,
          category: "stay",
          destinationId: `d-${hotelCountry.toLowerCase()}`,
        })),
      ],
      members: [{ userId: "u-alex", name: "Alex" }],
      checklist,
    },
    actions: { addChecklistItem, updateChecklistItem, removeChecklistItem },
    me: { user: { id: "u-mei", name: "Mei" }, prefs: {} },
  };
  function Harness() {
    const [current, setCurrent] = useState(search);
    return <ArrivalScreen search={current} onSearch={setCurrent} />;
  }
  return render(
    <QueryClientProvider client={client}>
      <TripProvider value={value as never}>
        <Harness />
      </TripProvider>
    </QueryClientProvider>,
  );
}

const countryRow = (name: RegExp) =>
  within(screen.getByRole("navigation", { name: "Countries on this trip" })).getByRole("button", {
    name,
  });

beforeEach(() => {
  localStorage.clear();
  calls = [];
  cards = [];
  wide = false;
  failing = () => false;
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        get matches() {
          return query.includes("640") && wide;
        },
        media: query,
        addEventListener: (_: string, listener: () => void) => widthListeners.add(listener),
        removeEventListener: (_: string, listener: () => void) => widthListeners.delete(listener),
      }) as unknown as MediaQueryList,
  );
  addChecklistItem.mockClear();
  updateChecklistItem.mockClear();
  removeChecklistItem.mockClear();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-04-20T10:00:00") });
  // The switch measures itself inside a form; jsdom has nothing to measure with.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      calls.push({ url, method, body: init.body });
      if (failing(method)) throw new TypeError("Failed to fetch");
      if (method === "PUT") {
        const changes = JSON.parse(init.body as string) as object;
        cards = cards.map((c) => (url.endsWith(c.id) ? { ...c, ...changes } : c));
        return Response.json({ card: cards.find((c) => url.endsWith(c.id)) });
      }
      if (method === "POST") {
        cards = [...cards, card({ id: "22222222-2222-4222-8222-222222222222", shared: true })];
        return Response.json({ card: cards.at(-1) });
      }
      return Response.json({ cards });
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the list of countries", () => {
  it("says what each country needs, in arrival order", async () => {
    show();
    const rows = within(
      screen.getByRole("navigation", { name: "Countries on this trip" }),
    ).getAllByRole("button");
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringMatching(/Thailand.*Arriving Sat, 1 May 2027.*Opens Wed, 28 Apr 2027/),
      expect.stringMatching(/Vietnam.*No card needed/),
      expect.stringMatching(/Bhutan.*Not checked yet/),
    ]);
  });

  it("stops asking for a permit once the visit is over", async () => {
    const days = [{ date: "2027-05-01", destinationId: "d-au" }];
    const { unmount } = show({}, { days, hotelCountry: "AU" });
    expect(screen.getByRole("button", { name: /Australia/ })).toHaveTextContent(/ETA needed/);
    unmount();
    vi.setSystemTime(new Date("2027-06-01T10:00:00"));
    show({}, { days, hotelCountry: "AU" });
    const over = screen.getByRole("button", { name: /Australia/ });
    expect(over).toHaveTextContent(/Already visited/);
    expect(over).not.toHaveTextContent(/needed/);
  });

  it("never offers a link for a country that hasn't been checked", () => {
    show({ country: "BT" });
    expect(screen.getByText(/We haven't checked what Bhutan asks for/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /official/ })).toBeNull();
  });
});

describe("a country's form", () => {
  it("links to the official form with its address in view", () => {
    show({ country: "TH" });
    const link = screen.getByRole("link", { name: /Open the official form/ });
    expect(link).toHaveAttribute("href", "https://tdac.immigration.go.th/");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByText("tdac.immigration.go.th")).toBeInTheDocument();
    expect(screen.getByText(/Opens Wed, 28 Apr 2027 for your arrival/)).toBeInTheDocument();
  });

  it("keeps typed details on the device and never sends them", async () => {
    show({ country: "TH" });
    fireEvent.change(screen.getByLabelText("Passport No."), { target: { value: "K7654321" } });
    fireEvent.change(screen.getByLabelText("Date of Birth"), { target: { value: "9/3/1994" } });
    fireEvent.change(screen.getByLabelText("Purpose of Travel"), { target: { value: "HOLIDAY" } });

    const saved = localStorage.getItem("wayfare:traveller-details:u-mei") ?? "";
    expect(saved).toContain("K7654321");
    expect(saved).toContain("1994-03-09");
    expect(saved).toContain("own:purpose");
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    expect(calls.every((c) => c.method === "GET" && !c.url.includes("K7654321"))).toBe(true);
  });

  it("copies an answer the way the form writes it", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    show({ country: "TH" });
    expect(screen.queryByRole("button", { name: "Copy Date of Birth" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Date of Birth"), { target: { value: "09031994" } });
    fireEvent.click(screen.getByRole("button", { name: "Copy Date of Birth" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("1994/03/09"));
    // The arrival date comes from the trip until another is picked.
    fireEvent.click(screen.getByRole("button", { name: "Copy Date of Arrival" }));
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith("2027/05/01"));
  });

  it("explains health questions but gives nowhere to answer them", () => {
    show({ country: "TH" });
    expect(screen.getByText("Any fever?")).toBeInTheDocument();
    expect(screen.queryByLabelText("Any fever?")).toBeNull();
    expect(screen.getByText(/Wayfare doesn't keep it/)).toBeInTheDocument();
  });

  it("keeps each person's details apart", () => {
    show({ country: "TH" });
    fireEvent.change(screen.getByLabelText("Passport No."), { target: { value: "AAA" } });
    fireEvent.click(screen.getByRole("button", { name: "Add someone" }));
    expect(screen.getByLabelText("Passport No.")).toHaveValue("");
    fireEvent.change(screen.getByLabelText("Passport No."), { target: { value: "BBB" } });
    expect(screen.getByLabelText("Passport No.")).toHaveValue("BBB");
    const people = JSON.parse(localStorage.getItem("wayfare:traveller-details:u-mei")!) as {
      travellers: { passportNumber: string }[];
    };
    expect(people.travellers.map((t) => t.passportNumber)).toEqual(["AAA", "BBB"]);

    // Names are split differently by each form, so the answer is this person's and this form's.
    fireEvent.change(screen.getByLabelText("Family Name"), { target: { value: "LEE" } });
    fireEvent.click(screen.getByRole("button", { name: "Person 1" }));
    expect(screen.getByLabelText("Family Name")).toHaveValue("-");
  });

  it("stays on the same person through the sample and turning the phone", () => {
    show({ country: "TH" });
    fireEvent.change(screen.getByLabelText("Passport No."), { target: { value: "AAA" } });
    fireEvent.click(screen.getByRole("button", { name: "Add someone" }));
    fireEvent.change(screen.getByLabelText("Passport No."), { target: { value: "BBB" } });
    fireEvent.click(screen.getByRole("button", { name: "Malaysian sample" }));
    fireEvent.click(screen.getByRole("button", { name: "My answers" }));
    expect(screen.getByLabelText("Passport No.")).toHaveValue("BBB");
    act(() => setWide(true));
    expect(screen.getByLabelText("Passport No.")).toHaveValue("BBB");
  });

  it("leaves nothing of a forgotten person on screen", async () => {
    show({ country: "TH" });
    fireEvent.change(screen.getByLabelText("Date of Birth"), { target: { value: "09/03/1994" } });
    fireEvent.click(screen.getByRole("button", { name: /^Forget/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Forget details" }));
    await waitFor(() => expect(screen.getByLabelText("Date of Birth")).toHaveValue(""));
  });

  it("drops the last hotel's address when another is picked", () => {
    show({ country: "TH" });
    fireEvent.click(screen.getByRole("button", { name: "Use Test Hotel" }));
    expect(screen.getByLabelText("Address")).toHaveValue("1 Test Road");
    fireEvent.click(screen.getByRole("button", { name: "Use Guesthouse" }));
    expect(screen.getByLabelText("Hotel")).toHaveValue("Guesthouse");
    expect(screen.getByLabelText("Address")).toHaveValue("");
  });

  it("puts the hotel's name in the address when the form has no box for it", () => {
    show(
      { country: "AU" },
      { hotels: [{ id: "p-au", name: "Harbour Inn", address: "1 Test Road" }], hotelCountry: "AU" },
    );
    fireEvent.click(screen.getByRole("button", { name: "Use Harbour Inn" }));
    expect(screen.getByLabelText("Address")).toHaveValue("Harbour Inn, 1 Test Road");
  });

  it("keeps an answer empty after it was cleared", async () => {
    const { unmount } = show({ country: "TH" });
    fireEvent.change(screen.getByLabelText("Family Name"), { target: { value: "" } });
    unmount();
    // Another tab's write makes the next read come from storage.
    const key = Object.keys(localStorage).find((k) => k.startsWith("wayfare:traveller-details"))!;
    localStorage.setItem(key, `${localStorage.getItem(key)} `);
    show({ country: "TH" });
    expect(screen.getByLabelText("Family Name")).toHaveValue("");
  });

  it("starts a second visit with its own flight", () => {
    const { unmount } = show({ country: "TH" }, { days: THAILAND_TWICE });
    fireEvent.change(screen.getByLabelText("Flight No."), { target: { value: "AK882" } });
    expect(screen.getByText("On the form: airline AK, then number 882")).toBeInTheDocument();
    unmount();
    vi.setSystemTime(new Date("2027-05-18T10:00:00"));
    show({ country: "TH" }, { days: THAILAND_TWICE });
    expect(screen.getByText(/Open now for your arrival on Thu, 20 May 2027/)).toBeInTheDocument();
    expect(screen.getByLabelText("Flight No.")).toHaveValue("");
  });

  it("warns when the passport isn't Malaysian", () => {
    show({ country: "TH" });
    expect(screen.queryByText(/written for a Malaysian passport/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Nationality"), { target: { value: "SG" } });
    expect(screen.getByText(/written for a Malaysian passport/)).toBeInTheDocument();
  });

  it("shows the sample without touching the person's answers", () => {
    show({ country: "TH" });
    fireEvent.click(screen.getByRole("button", { name: "Malaysian sample" }));
    expect(screen.getByText("A12345678")).toBeInTheDocument();
    expect(screen.getByText("1994/03/09")).toBeInTheDocument();
    expect(screen.getByText("MALAYSIA")).toBeInTheDocument();
    expect(screen.queryByLabelText("Passport No.")).toBeNull();
    expect(localStorage.getItem("wayfare:traveller-details:u-mei")).toBeNull();
  });

  it("puts a dated reminder on the person's own checklist, once", () => {
    const { unmount } = show({ country: "TH" });
    fireEvent.click(screen.getByRole("button", { name: "Add to my checklist" }));
    expect(addChecklistItem).toHaveBeenCalledWith("Thailand arrival card (from Wed, 28 Apr 2027)", {
      personal: true,
    });
    unmount();
    show(
      { country: "TH" },
      { checklist: [{ ownerUserId: "u-mei", label: "Thailand arrival card (from …)" }] },
    );
    expect(screen.getByText("On your checklist")).toBeInTheDocument();
    cleanup();
    show(
      { country: "TH" },
      { checklist: [{ ownerUserId: "u-mei", label: "Thailand arrival card", done: true }] },
    );
    expect(screen.getByRole("button", { name: "Add to my checklist" })).toBeInTheDocument();
  });
});

describe("a permit to get first", () => {
  const days = [{ date: "2027-05-01", destinationId: "d-au" }];
  const item = (fields: object) => ({
    id: "c1",
    ownerUserId: "u-mei",
    label: "ETA for Australia",
    done: false,
    ...fields,
  });

  it("says when to apply and opens the government's page", () => {
    show({ country: "AU" }, { days, hotelCountry: "AU" });
    expect(screen.getByText("Apply by Sat, 24 Apr 2027")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Apply for an ETA/ })).toHaveAttribute(
      "href",
      "https://example.gov.au/eta",
    );
    expect(screen.getByText("example.gov.au")).toBeInTheDocument();
  });

  it("is ticked off on the person's own checklist", () => {
    show({ country: "AU" }, { days, hotelCountry: "AU" });
    fireEvent.click(screen.getByRole("button", { name: "Mark as done" }));
    expect(addChecklistItem).toHaveBeenCalledWith("ETA for Australia", {
      personal: true,
      category: "Documents",
      done: true,
    });
  });

  it("ticks the line that's already on the checklist rather than adding another", () => {
    show({ country: "AU" }, { days, hotelCountry: "AU", checklist: [item({})] });
    expect(screen.queryByRole("button", { name: "Add to my checklist" })).toBeNull();
    addChecklistItem.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Mark as done" }));
    expect(updateChecklistItem).toHaveBeenCalledWith("c1", { done: true });
    expect(addChecklistItem).not.toHaveBeenCalled();
  });

  it("isn't done because someone else's is", () => {
    const theirs = item({ ownerUserId: null, done: true });
    const { unmount } = show({}, { days, hotelCountry: "AU", checklist: [theirs] });
    expect(screen.getByRole("button", { name: /Australia/ })).toHaveTextContent(/ETA needed/);
    unmount();
    show({}, { days, hotelCountry: "AU", checklist: [item({ done: true })] });
    expect(screen.getByRole("button", { name: /Australia/ })).toHaveTextContent(/ETA done/);
  });

  it("can be put on the checklist for later", () => {
    show({ country: "AU" }, { days, hotelCountry: "AU" });
    fireEvent.click(screen.getByRole("button", { name: "Add to my checklist" }));
    expect(addChecklistItem).toHaveBeenCalledWith(
      "ETA for Australia",
      expect.objectContaining({ personal: true, done: false }),
    );
    expect(screen.getByRole("button", { name: "Mark as done" })).toHaveFocus();
  });

  it("can be undone, once by a double tap too", () => {
    show({ country: "AU" }, { days, hotelCountry: "AU", checklist: [item({ done: true })] });
    expect(screen.getByText("You marked this as done")).toBeInTheDocument();
    expect(screen.queryByText(/^Apply by/)).toBeNull();
    const button = screen.getByRole("button", { name: "Not done yet" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(updateChecklistItem).toHaveBeenCalledTimes(1);
    expect(updateChecklistItem).toHaveBeenCalledWith("c1", { done: false });
  });

  it("goes back to how it was on Undo", () => {
    const said = vi.spyOn(toast, "success");
    const undo = () =>
      (said.mock.lastCall![1]!.action as unknown as { onClick: () => void }).onClick();
    const { unmount } = show({ country: "AU" }, { days, hotelCountry: "AU" });
    fireEvent.click(screen.getByRole("button", { name: "Mark as done" }));
    undo();
    expect(removeChecklistItem).toHaveBeenCalledWith("new-item");
    unmount();
    show({ country: "AU" }, { days, hotelCountry: "AU", checklist: [item({})] });
    fireEvent.click(screen.getByRole("button", { name: "Mark as done" }));
    undo();
    expect(updateChecklistItem).toHaveBeenLastCalledWith("c1", { done: false });
    expect(removeChecklistItem).toHaveBeenCalledTimes(1);
  });

  it("is listed next to the arrival card's own status, not instead of it", async () => {
    permits["TH"] = { ...permits["AU"]!, countryCode: "TH", name: "a pass", label: "Pass" };
    try {
      vi.setSystemTime(new Date("2027-04-30T10:00:00"));
      const { unmount } = show();
      expect(countryRow(/Thailand/)).toHaveTextContent(/Pass needed.*Open now/);
      unmount();
      cards = [card({})];
      show();
      await waitFor(() =>
        expect(countryRow(/Thailand/)).toHaveTextContent(/Pass needed.*Card saved/),
      );
    } finally {
      delete permits["TH"];
    }
  });

  it("is offered on arrival too when the country sells it there", () => {
    const there = { url: "https://example.gov/form", button: "Fill in the form" };
    permits["TH"] = { ...permits["AU"]!, countryCode: "TH", label: "Visa", onArrival: there };
    try {
      show();
      expect(countryRow(/Thailand/)).toHaveTextContent(/Visa: before you go or on arrival/);
    } finally {
      delete permits["TH"];
    }
  });

  it("warns when the trip enters the country more than once", () => {
    const usual = permits["AU"]!;
    permits["AU"] = { ...usual, twice: "Each visit needs its own." };
    const back = [
      ...days,
      { date: "2027-05-04", destinationId: "d-th" },
      { date: "2027-05-08", destinationId: "d-au" },
    ];
    try {
      const { unmount } = show({ country: "AU" }, { days, hotelCountry: "AU" });
      expect(screen.queryByText("Each visit needs its own.")).toBeNull();
      unmount();
      show({ country: "AU" }, { days: back, hotelCountry: "AU" });
      expect(screen.getByText("Each visit needs its own.")).toBeInTheDocument();
    } finally {
      permits["AU"] = usual;
    }
  });

  it("doesn't use the trip's dates for a country that isn't on it", () => {
    show({ country: "AU" });
    expect(screen.getByText("Apply before you travel")).toBeInTheDocument();
  });

  it("unticks every line it was ticked on", () => {
    const two = [item({ done: true }), item({ id: "c2", done: true })];
    show({ country: "AU" }, { days, hotelCountry: "AU", checklist: two });
    fireEvent.click(screen.getByRole("button", { name: "Not done yet" }));
    expect(updateChecklistItem.mock.calls).toEqual([
      ["c1", { done: false }],
      ["c2", { done: false }],
    ]);
  });

  it("isn't asked for once the trip is over, even for a country without a day", async () => {
    vi.setSystemTime(new Date("2027-06-10T10:00:00"));
    const { unmount } = show({}, { hotelCountry: "AU" });
    expect(screen.getByRole("button", { name: /Australia/ })).toHaveTextContent(/Trip is over/);
    expect(screen.queryByText(/ETA needed/)).toBeNull();
    unmount();
    const page = show({ country: "AU" }, { hotelCountry: "AU" });
    expect(screen.queryByText(/^Apply (by|now|before)/)).toBeNull();
    page.unmount();
    cards = [card({ countryCode: "AU" })];
    show({}, { hotelCountry: "AU" });
    await waitFor(() => expect(countryRow(/Australia/)).toHaveTextContent(/Card saved/));
  });
});

describe("finished cards", () => {
  it("won't save an empty card, then saves a reference number", async () => {
    show({ country: "TH" });
    fireEvent.click(screen.getByRole("button", { name: "Save a card" }));
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.click(dialog.getByRole("button", { name: "Save card" }));
    expect(dialog.getByRole("alert")).toHaveTextContent(/Add the QR code or PDF/);

    fireEvent.change(dialog.getByLabelText("Reference number"), { target: { value: "TH-9" } });
    expect(dialog.getByRole("switch")).not.toBeChecked();
    fireEvent.click(dialog.getByRole("button", { name: "Save card" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    const form = calls.find((c) => c.method === "POST")!.body as FormData;
    expect(Object.fromEntries(form)).toEqual({
      country: "TH",
      traveller: "Mei",
      reference: "TH-9",
      arrivalDate: "2027-05-01",
      shared: "0",
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("lets only the person who saved a card share or delete it", async () => {
    cards = [
      card({}),
      card({
        id: "33333333-3333-4333-8333-333333333333",
        userId: "u-alex",
        traveller: "Alex Lee",
        shared: true,
      }),
    ];
    show({ country: "TH" });
    fireEvent.click(await screen.findByRole("button", { name: /Mei Tan.*Only you/ }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("switch"));
    await waitFor(() =>
      expect(calls.find((c) => c.method === "PUT")).toMatchObject({
        url: "/api/trips/t1/arrival-cards/11111111-1111-4111-8111-111111111111",
        body: JSON.stringify({ shared: true }),
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    fireEvent.click(await screen.findByRole("button", { name: /Alex Lee.*Shared with you/ }));
    const theirs = within(screen.getByRole("dialog"));
    expect(theirs.getByText(/Shared by Alex/)).toBeInTheDocument();
    expect(theirs.queryByRole("switch")).toBeNull();
    expect(theirs.queryByRole("button", { name: /Delete/ })).toBeNull();
    expect(theirs.getByRole("button", { name: /Send to someone/ })).toBeInTheDocument();
  });

  const row = async (name: RegExp) =>
    within(screen.getByRole("navigation", { name: "Countries on this trip" })).findByRole(
      "button",
      { name },
    );

  it("don't tick off a country for someone else's card, or for an earlier visit", async () => {
    cards = [card({ userId: "u-alex", shared: true })];
    const { unmount } = show();
    const thailand = await row(/Thailand.*1 shared with you/);
    expect(thailand).toHaveTextContent(/Opens Wed, 28 Apr 2027/);
    expect(thailand).not.toHaveTextContent(/saved/);
    unmount();

    cards = [card({ arrivalDate: "2027-05-01" })];
    const again = show({}, { days: THAILAND_TWICE });
    expect(await row(/Thailand.*Card saved/)).toBeInTheDocument();
    again.unmount();
    vi.setSystemTime(new Date("2027-05-18T10:00:00"));
    show({}, { days: THAILAND_TWICE });
    expect(await row(/Thailand.*20 May 2027.*Open now/)).toBeInTheDocument();
  });

  it("never put the name typed for the form into a card, which is sent to Wayfare", () => {
    show({ country: "TH" });
    fireEvent.change(screen.getByLabelText("Full Name"), {
      target: { value: "MEI TAN SECRET NAME" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save a card" }));
    expect(screen.getByLabelText("Whose card is it?")).toHaveValue("Mei");
  });

  it("don't guess whose card it is when several people travel", () => {
    show({ country: "TH" });
    fireEvent.change(screen.getByLabelText("Passport No."), { target: { value: "AAA" } });
    fireEvent.click(screen.getByRole("button", { name: "Add someone" }));
    fireEvent.change(screen.getByLabelText("Passport No."), { target: { value: "BBB" } });
    fireEvent.click(screen.getByRole("button", { name: "Save a card" }));
    expect(screen.getByLabelText("Whose card is it?")).toHaveValue("");
  });

  it("keep a half-filled form through turning the phone, and stay open while saving", async () => {
    show({ country: "TH" });
    fireEvent.click(screen.getByRole("button", { name: "Save a card" }));
    fireEvent.change(screen.getByLabelText("Reference number"), { target: { value: "TH-9" } });
    act(() => setWide(true));
    expect(screen.getByLabelText("Reference number")).toHaveValue("TH-9");

    failing = (method) => method === "POST";
    fireEvent.click(screen.getByRole("button", { name: "Save card" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/You're offline/);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("show the new state of sharing even when the refresh after it fails", async () => {
    cards = [card({})];
    show({ country: "TH" });
    fireEvent.click(await screen.findByRole("button", { name: /Mei Tan.*Only you/ }));
    failing = (method) => method === "GET";
    const toggle = within(screen.getByRole("dialog")).getByRole("switch");
    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).toBeChecked());
  });

  it("say so when they can't be loaded, on a country's page too", async () => {
    failing = () => true;
    show({ country: "TH" });
    expect(await screen.findByRole("alert", {}, { timeout: 4000 })).toHaveTextContent(
      /saved cards aren't on this device yet/,
    );
  });
});

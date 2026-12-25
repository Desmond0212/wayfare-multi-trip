import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CitySearch } from "@/components/wizard/pickers";
import { HttpError } from "@/lib/api-client";

vi.mock("@/lib/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-client")>();
  return { ...actual, geoSearch: vi.fn() };
});
const api = await import("@/lib/api-client");
const geoSearch = vi.mocked(api.geoSearch);

const HANOI = {
  ref: "R1904638",
  name: "Hanoi",
  displayName: "Hanoi, Vietnam",
  category: "other" as const,
  osmType: "boundary=administrative",
  lat: 21.03,
  lng: 105.85,
  address: null,
  city: "Hanoi",
  countryCode: "VN",
  openingHours: null,
  website: null,
  phone: null,
  wikidata: null,
  cuisine: null,
};

beforeEach(() => {
  geoSearch.mockReset();
});

describe("city search", () => {
  it("searches only when asked, never while typing", async () => {
    geoSearch.mockResolvedValue({ results: [HANOI], source: "openstreetmap" });
    const onPick = vi.fn();
    render(<CitySearch countryCode="VN" onPick={onPick} />);
    const box = screen.getByPlaceholderText("Add a city in Vietnam");
    fireEvent.change(box, { target: { value: "Ha" } });
    fireEvent.change(box, { target: { value: "Hanoi" } });
    await new Promise((r) => setTimeout(r, 400));
    expect(geoSearch).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(geoSearch).toHaveBeenCalledWith({ q: "Hanoi", countries: ["VN"], kind: "city" });
    fireEvent.click(await screen.findByRole("button", { name: /Hanoi/ }));
    expect(onPick).toHaveBeenCalledWith({
      city: "Hanoi",
      lat: 21.03,
      lng: 105.85,
      osmRef: "R1904638",
    });
  });

  it("never keeps a Geoapify id as the city's map id, and credits Geoapify", async () => {
    geoSearch.mockResolvedValue({
      results: [{ ...HANOI, ref: "G:51f0aa" }],
      source: "geoapify",
    });
    const onPick = vi.fn();
    render(<CitySearch countryCode="VN" onPick={onPick} />);
    fireEvent.change(screen.getByPlaceholderText("Add a city in Vietnam"), {
      target: { value: "Hanoi" },
    });
    fireEvent.submit(screen.getByPlaceholderText("Add a city in Vietnam"));
    expect(await screen.findByRole("link", { name: /Geoapify/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Hanoi/ }));
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ osmRef: null }));
  });

  it("says when the map search is busy", async () => {
    geoSearch.mockImplementation(() => Promise.reject(new HttpError(503, "lookup-busy")));
    render(<CitySearch countryCode="VN" onPick={() => {}} />);
    fireEvent.change(screen.getByPlaceholderText("Add a city in Vietnam"), {
      target: { value: "Hue" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText(/free map search is busy/)).toBeInTheDocument();
  });

  it("drops an old query's results when the text changes", async () => {
    let answer: (value: { results: (typeof HANOI)[]; source: "openstreetmap" }) => void = () => {};
    geoSearch.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    render(<CitySearch countryCode="VN" onPick={() => {}} />);
    const box = screen.getByPlaceholderText("Add a city in Vietnam");
    fireEvent.change(box, { target: { value: "Hanoi" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.change(box, { target: { value: "Hue" } });
    answer({ results: [HANOI], source: "openstreetmap" });
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("button", { name: /Hanoi/ })).not.toBeInTheDocument();
  });

  it("says when the map search isn't answering at all", async () => {
    geoSearch.mockImplementation(() => Promise.reject(new HttpError(503, "lookup-blocked")));
    render(<CitySearch countryCode="VN" onPick={() => {}} />);
    fireEvent.change(screen.getByPlaceholderText("Add a city in Vietnam"), {
      target: { value: "Hue" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText(/isn't answering Wayfare/)).toBeInTheDocument();
  });

  it("doesn't offer a Geoapify city again once picked", async () => {
    geoSearch.mockResolvedValue({ results: [{ ...HANOI, ref: "G:51f0aa" }], source: "geoapify" });
    render(<CitySearch countryCode="VN" onPick={() => {}} />);
    const box = screen.getByPlaceholderText("Add a city in Vietnam");
    fireEvent.change(box, { target: { value: "Hanoi" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.click(await screen.findByRole("button", { name: /Hanoi/ }));
    fireEvent.change(box, { target: { value: "Hanoi" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText(/No city found/)).toBeInTheDocument();
  });
});

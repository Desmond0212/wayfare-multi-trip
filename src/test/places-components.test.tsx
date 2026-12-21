import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AddPlaceDialog,
  destinationFor,
  lookupErrorMessage,
  placeFromCandidates,
} from "@/components/places/AddPlaceDialog";
import { PlaceDetails } from "@/components/places/PlaceDetails";
import { HttpError, type PlaceCandidate } from "@/lib/api-client";
import { DESTINATION, makePlace, renderInTrip } from "./places-fixtures";

vi.mock("@/lib/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-client")>();
  return { ...actual, geoResolve: vi.fn(), geoLookup: vi.fn(), uploadPhoto: vi.fn() };
});
const api = await import("@/lib/api-client");
const geoResolve = vi.mocked(api.geoResolve);
const geoLookup = vi.mocked(api.geoLookup);

function candidate(overrides: Partial<PlaceCandidate> = {}): PlaceCandidate {
  return {
    ref: "N1",
    name: "Bánh Mì Huỳnh Hoa",
    displayName: "Bánh Mì Huỳnh Hoa, 26 Lê Thị Riêng, Ho Chi Minh City",
    category: "food",
    osmType: "node",
    lat: 10.771,
    lng: 106.692,
    address: "26 Lê Thị Riêng, District 1",
    city: "Ho Chi Minh City",
    countryCode: "vn",
    openingHours: null,
    website: null,
    phone: null,
    wikidata: null,
    cuisine: "sandwich",
    ...overrides,
  };
}

beforeEach(() => {
  geoResolve.mockReset();
  geoLookup.mockReset();
});

describe("PlaceDetails", () => {
  const place = makePlace({
    lat: 10.771,
    lng: 106.692,
    address: "26 Lê Thị Riêng",
    provider: "osm",
    providerRef: "N1",
  });

  it("shows unknown facts as not verified and never invents them", () => {
    renderInTrip(<PlaceDetails place={place} />, { places: [place] });
    expect(screen.getByText("26 Lê Thị Riêng")).toBeInTheDocument();
    expect(screen.getByText("Not yet verified")).toBeInTheDocument(); // hours
    expect(screen.queryByText("Rating")).not.toBeInTheDocument();
    expect(screen.getByText(/© OpenStreetMap contributors/)).toBeInTheDocument();
    expect(screen.getByText("Book a Grab")).toBeInTheDocument();
    const walk = screen.getByText("Walk there").closest("a")!;
    expect(walk).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("hides every edit control from viewers", () => {
    renderInTrip(<PlaceDetails place={place} />, { places: [place], canEdit: false });
    expect(screen.queryByRole("button", { name: /edit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /delete place/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /mark visited/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /add to plan/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /photo/i })).not.toBeInTheDocument();
  });

  it("lets editors mark it visited and edit facts as a traveller", () => {
    const { actions } = renderInTrip(<PlaceDetails place={place} />, { places: [place] });
    fireEvent.click(screen.getByRole("button", { name: /mark visited/i }));
    expect(actions.toggleVisited).toHaveBeenCalledWith("p1");
    fireEvent.click(screen.getByRole("button", { name: /^edit$/i }));
    fireEvent.change(screen.getByLabelText("Opening hours"), {
      target: { value: "Mo-Su 06:00-21:00" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(actions.updatePlace).toHaveBeenCalledWith(
      "p1",
      expect.objectContaining({ openingHours: "Mo-Su 06:00-21:00", factsSource: "traveller" }),
    );
  });
});

describe("AddPlaceDialog", () => {
  it("looks a name up, previews it and saves it with its source", async () => {
    geoResolve.mockResolvedValue({
      understood: { from: "text", name: "banh mi huynh hoa", lat: null, lng: null },
      candidates: [candidate(), candidate({ ref: "N2", name: "Other Bánh Mì", address: null })],
    });
    geoLookup.mockResolvedValue({
      candidate: candidate({ openingHours: "Mo-Su 14:30-23:00" }),
      image: {
        url: "https://upload.wikimedia.org/x.jpg",
        credit: "Jane",
        licence: "CC BY-SA 4.0",
        sourceUrl: "https://commons.wikimedia.org/x",
      },
    });
    const onAdded = vi.fn();
    const { actions } = renderInTrip(
      <AddPlaceDialog
        open
        onOpenChange={() => {}}
        defaultDestinationId="dest-1"
        onAdded={onAdded}
      />,
    );
    fireEvent.change(screen.getByLabelText("Link or place name"), {
      target: { value: "banh mi huynh hoa" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Find it" }));
    await screen.findByText("Other Bánh Mì");
    expect(geoResolve).toHaveBeenCalledWith(
      expect.objectContaining({
        input: "banh mi huynh hoa",
        countryCodes: ["vn"],
        near: { lat: 10.776, lng: 106.7 },
      }),
    );
    fireEvent.click(screen.getAllByRole("checkbox")[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByText("Mo-Su 14:30-23:00");
    fireEvent.click(screen.getByRole("button", { name: "Save place" }));
    expect(actions.addPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Bánh Mì Huỳnh Hoa",
        provider: "osm",
        providerRef: "N1",
        factsSource: "openstreetmap",
        openingHours: "Mo-Su 14:30-23:00",
        imageCredit: "Jane",
        destinationId: "dest-1",
        sourceUrl: null,
        branches: [],
      }),
    );
    expect(onAdded).toHaveBeenCalledWith("new-place");
  });

  it("explains a busy lookup and offers manual entry", async () => {
    geoResolve.mockRejectedValue(new HttpError(503, "lookup-busy"));
    const { actions } = renderInTrip(
      <AddPlaceDialog
        open
        onOpenChange={() => {}}
        defaultDestinationId="dest-1"
        onAdded={() => {}}
      />,
    );
    fireEvent.change(screen.getByLabelText("Link or place name"), {
      target: { value: "Secret Garden" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Find it" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/busy/);
    fireEvent.click(screen.getByRole("button", { name: /enter it myself/i }));
    await waitFor(() => expect(screen.getByLabelText("Name")).toHaveValue("Secret Garden"));
    fireEvent.click(screen.getByRole("button", { name: "Save place" }));
    expect(actions.addPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Secret Garden",
        provider: "manual",
        factsSource: "traveller",
        lat: null,
      }),
    );
  });
});

describe("add-place helpers", () => {
  it("saves several picks as one place with branches", () => {
    const fields = placeFromCandidates(
      [candidate(), candidate({ ref: "N2", name: "Branch 2", lat: 10.8, lng: 106.71 })],
      {
        image: null,
        category: "food",
        note: "",
        destinationId: "dest-1",
        input: "https://maps.app.goo.gl/abc",
        today: "2027-01-02",
      },
    );
    expect(fields.branches).toHaveLength(2);
    expect(fields.branches[1]).toMatchObject({ name: "Branch 2", providerRef: "N2", lat: 10.8 });
    expect(fields.address).toBeNull();
    expect(fields.sourceUrl).toBe("https://maps.app.goo.gl/abc");
    expect(fields.fetchedOn).toBe("2027-01-02");
  });

  it("picks the destination in the candidate's country", () => {
    const tokyo = { ...DESTINATION, id: "dest-2", countryCode: "JP", lat: 35.68, lng: 139.76 };
    expect(destinationFor(candidate(), [tokyo, DESTINATION])).toBe("dest-1");
  });

  it("words errors kindly", () => {
    expect(lookupErrorMessage(new TypeError("fetch failed"))).toMatch(/offline/);
    expect(lookupErrorMessage(new HttpError(400, "bad-link"))).toMatch(/link/);
  });
});

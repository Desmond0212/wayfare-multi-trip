import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AddPlaceDialog } from "@/components/places/AddPlaceDialog";
import { PlaceForm, emptyPlaceValues } from "@/components/places/PlaceForm";
import { HttpError, type PlaceCandidate } from "@/lib/api-client";
import { DESTINATION, renderInTrip } from "./places-fixtures";

// Leaflet can't draw in jsdom. The stand-in shows what the map was told and can be "tapped".
vi.mock("@/components/map/LazyTripMap", () => ({
  LazyTripMap: () => null,
  LazyPinPickerMap: (props: {
    pin: { lat: number; lng: number } | null;
    start: { lat: number; lng: number } | null;
    focus: { coords: { lat: number; lng: number }; zoom: number } | null;
    onPick: (coords: { lat: number; lng: number }) => void;
  }) => (
    <div
      data-testid="pin-map"
      data-start={props.start ? `${props.start.lat},${props.start.lng}` : ""}
      data-focus={props.focus ? `${props.focus.coords.lat},${props.focus.coords.lng}` : ""}
      data-pin={props.pin ? `${props.pin.lat},${props.pin.lng}` : ""}
    >
      <button type="button" onClick={() => props.onPick({ lat: 10.773106, lng: 106.700912 })}>
        Tap the map
      </button>
    </div>
  ),
}));

vi.mock("@/lib/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-client")>();
  return { ...actual, geoSearch: vi.fn(), geoResolve: vi.fn(), geoLookup: vi.fn() };
});
vi.mock("@/lib/device-location", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/device-location")>();
  return { ...actual, requestDeviceLocation: vi.fn(), getDeviceLocation: vi.fn() };
});

const api = await import("@/lib/api-client");
const geoSearch = vi.mocked(api.geoSearch);
const geoResolve = vi.mocked(api.geoResolve);
const device = await import("@/lib/device-location");
const requestDeviceLocation = vi.mocked(device.requestDeviceLocation);
const getDeviceLocation = vi.mocked(device.getDeviceLocation);

function street(overrides: Partial<PlaceCandidate> = {}): PlaceCandidate {
  return {
    ref: "W10",
    name: "Lê Thánh Tôn",
    displayName: "Lê Thánh Tôn, Bến Nghé, Ho Chi Minh City",
    category: "other",
    osmType: "way",
    lat: 10.7765,
    lng: 106.7032,
    address: null,
    city: "Ho Chi Minh City",
    countryCode: "VN",
    openingHours: null,
    website: null,
    phone: null,
    wikidata: null,
    cuisine: null,
    ...overrides,
  };
}

function renderForm(initial = {}, openMap = false) {
  const onSubmit = vi.fn();
  render(
    <PlaceForm
      initial={{ ...emptyPlaceValues("dest-1"), name: "Whose Studio", ...initial }}
      destinations={[DESTINATION]}
      submitLabel="Save place"
      onSubmit={onSubmit}
      onCancel={() => {}}
      openMap={openMap}
    />,
  );
  return onSubmit;
}

beforeEach(() => {
  geoSearch.mockReset();
  geoResolve.mockReset();
  requestDeviceLocation.mockReset();
  getDeviceLocation.mockReset();
});

describe("Map pin in the place form", () => {
  it("opens on the city's centre and saves the spot the traveller taps", () => {
    const onSubmit = renderForm();
    expect(screen.getByText(/No pin yet/)).toBeInTheDocument();
    expect(screen.queryByTestId("pin-map")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Set on the map" }));
    expect(screen.getByTestId("pin-map")).toHaveAttribute("data-start", "10.776,106.7");
    fireEvent.click(screen.getByRole("button", { name: "Tap the map" }));
    expect(screen.getByText("Pinned at 10.77311, 106.70091")).toBeInTheDocument();
    expect(screen.getByTestId("pin-map")).toHaveAttribute("data-pin", "10.773106,106.700912");

    fireEvent.click(screen.getByRole("button", { name: "Save place" }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Whose Studio", lat: 10.773106, lng: 106.700912 }),
    );
  });

  it("removes the pin", () => {
    const onSubmit = renderForm({ lat: 10.7731, lng: 106.7009 });
    expect(screen.getByText("Pinned at 10.77310, 106.70090")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Move the pin" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove pin" }));
    expect(screen.getByText(/No pin yet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save place" }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ lat: null, lng: null }));
  });

  it("still takes typed coordinates", () => {
    const onSubmit = renderForm();
    fireEvent.change(screen.getByLabelText("Latitude"), { target: { value: "10.5" } });
    fireEvent.change(screen.getByLabelText("Longitude"), { target: { value: "106.5" } });
    expect(screen.getByText("Pinned at 10.50000, 106.50000")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save place" }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ lat: 10.5, lng: 106.5 }));
  });

  it("searching a street moves the map there but never sets the pin by itself", async () => {
    geoSearch.mockResolvedValue({ results: [street()], source: "openstreetmap" });
    const onSubmit = renderForm({}, true);
    const box = screen.getByLabelText("Search a street or landmark nearby");
    fireEvent.change(box, { target: { value: "Le Thanh Ton" } });
    // Enter searches; it must not send the place form.
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onSubmit).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(geoSearch).toHaveBeenCalledWith({
        q: "Le Thanh Ton",
        kind: "place",
        countries: ["VN"],
        near: { lat: 10.776, lng: 106.7 },
      }),
    );
    fireEvent.click(await screen.findByRole("button", { name: /Lê Thánh Tôn/ }));
    expect(screen.getByTestId("pin-map")).toHaveAttribute("data-focus", "10.7765,106.7032");
    expect(screen.getByTestId("pin-map")).toHaveAttribute("data-pin", "");
    expect(screen.getByText(/Tap the map where the place is/)).toBeInTheDocument();
    expect(screen.getByText(/No pin yet/)).toBeInTheDocument();
  });

  it("lists a street once, and only the nearby ones when some are near", async () => {
    geoSearch.mockResolvedValue({
      results: [
        street({ ref: "W1" }),
        street({ ref: "W2" }),
        street({
          ref: "W3",
          displayName: "Lê Thánh Tôn, Tân An",
          lat: 10.53,
          lng: 106.41,
        }),
      ],
      source: "openstreetmap",
    });
    renderForm({}, true);
    fireEvent.change(screen.getByLabelText("Search a street or landmark nearby"), {
      target: { value: "Le Thanh Ton" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    const list = await screen.findByRole("list", { name: "Places to move the map to" });
    expect(within(list).getAllByRole("button")).toHaveLength(1);
    expect(within(list).queryByText(/Tân An/)).not.toBeInTheDocument();
  });

  it("credits Geoapify when it answered the street search", async () => {
    geoSearch.mockResolvedValue({ results: [street({ ref: "G:abc" })], source: "geoapify" });
    renderForm({}, true);
    fireEvent.change(screen.getByLabelText("Search a street or landmark nearby"), {
      target: { value: "Le Thanh Ton" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByRole("link", { name: /Geoapify/ })).toBeInTheDocument();
  });

  it("says so when the search is busy or finds nothing", async () => {
    geoSearch.mockRejectedValueOnce(new HttpError(503, "lookup-busy"));
    renderForm({}, true);
    const box = screen.getByLabelText("Search a street or landmark nearby");
    fireEvent.change(box, { target: { value: "Le Thanh Ton" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText(/search is busy/)).toBeInTheDocument();

    geoSearch.mockResolvedValueOnce({ results: [], source: "openstreetmap" });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText(/Nothing found by that name/)).toBeInTheDocument();
  });

  it("pins where the traveller is standing, from a fresh and precise fix", async () => {
    requestDeviceLocation.mockResolvedValue({ lat: 10.7801, lng: 106.6992 });
    getDeviceLocation.mockReturnValue({
      coords: { lat: 10.7801, lng: 106.6992 },
      accuracy: 12,
      anchor: null,
      status: "ok",
    });
    const onSubmit = renderForm({}, true);
    fireEvent.click(screen.getByRole("button", { name: /pin where I am/ }));
    expect(requestDeviceLocation).toHaveBeenCalledWith({ fresh: true });
    expect(await screen.findByText("Pinned at 10.78010, 106.69920")).toBeInTheDocument();
    expect(screen.getByTestId("pin-map")).toHaveAttribute("data-focus", "10.7801,106.6992");
    fireEvent.click(screen.getByRole("button", { name: "Save place" }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ lat: 10.7801, lng: 106.6992 }));
  });

  it("explains when location is turned off", async () => {
    requestDeviceLocation.mockResolvedValue(null);
    getDeviceLocation.mockReturnValue({
      coords: null,
      accuracy: null,
      anchor: null,
      status: "denied",
    });
    renderForm({}, true);
    fireEvent.click(screen.getByRole("button", { name: /pin where I am/ }));
    expect(await screen.findByText(/Location is off for this site/)).toBeInTheDocument();
    expect(screen.getByText(/No pin yet/)).toBeInTheDocument();
  });
});

describe("Map pin review fixes", () => {
  it("a rough phone fix only moves the map; the traveller taps the spot", async () => {
    requestDeviceLocation.mockResolvedValue({ lat: 10.7801, lng: 106.6992 });
    getDeviceLocation.mockReturnValue({
      coords: { lat: 10.7801, lng: 106.6992 },
      accuracy: 900,
      anchor: null,
      status: "ok",
    });
    renderForm({}, true);
    fireEvent.click(screen.getByRole("button", { name: /pin where I am/ }));
    expect(await screen.findByText(/only accurate to about 900 m/)).toBeInTheDocument();
    expect(screen.getByTestId("pin-map")).toHaveAttribute("data-focus", "10.7801,106.6992");
    expect(screen.getByText(/No pin yet/)).toBeInTheDocument();
  });

  it("a slow position never overwrites a pin the traveller set by hand meanwhile", async () => {
    let arrive: (coords: { lat: number; lng: number }) => void = () => {};
    requestDeviceLocation.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    getDeviceLocation.mockReturnValue({
      coords: { lat: 10.7801, lng: 106.6992 },
      accuracy: 5,
      anchor: null,
      status: "ok",
    });
    const onSubmit = renderForm({}, true);
    fireEvent.click(screen.getByRole("button", { name: /pin where I am/ }));
    fireEvent.click(screen.getByRole("button", { name: "Tap the map" }));
    arrive({ lat: 10.7801, lng: 106.6992 });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.getByText("Pinned at 10.77311, 106.70091")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save place" }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ lat: 10.773106, lng: 106.700912 }),
    );
  });

  it("never sends the pin (maybe where the traveller stands) with a street search", async () => {
    geoSearch.mockResolvedValue({ results: [street()], source: "openstreetmap" });
    renderForm({ lat: 10.8, lng: 106.65 }, true);
    fireEvent.change(screen.getByLabelText("Search a street or landmark nearby"), {
      target: { value: "Le Thanh Ton" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() =>
      expect(geoSearch).toHaveBeenCalledWith(
        expect.objectContaining({ near: { lat: 10.776, lng: 106.7 } }),
      ),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("1 place found");
  });

  it("keeps crediting Geoapify while its result is shown on the map", async () => {
    geoSearch.mockResolvedValue({ results: [street({ ref: "G:abc" })], source: "geoapify" });
    renderForm({}, true);
    fireEvent.change(screen.getByLabelText("Search a street or landmark nearby"), {
      target: { value: "Le Thanh Ton" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.click(await screen.findByRole("button", { name: /Lê Thánh Tôn/ }));
    expect(screen.getByText(/Showing Lê Thánh Tôn/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Geoapify/ })).toBeInTheDocument();
  });

  it("reopening the map starts at the pin, not an old search", async () => {
    geoSearch.mockResolvedValue({ results: [street()], source: "openstreetmap" });
    renderForm({}, true);
    fireEvent.change(screen.getByLabelText("Search a street or landmark nearby"), {
      target: { value: "Le Thanh Ton" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.click(await screen.findByRole("button", { name: /Lê Thánh Tôn/ }));
    fireEvent.click(screen.getByRole("button", { name: "Tap the map" }));
    fireEvent.click(screen.getByRole("button", { name: "Hide the map" }));
    fireEvent.click(screen.getByRole("button", { name: "Move the pin" }));
    expect(screen.getByTestId("pin-map")).toHaveAttribute("data-focus", "");
    expect(screen.getByTestId("pin-map")).toHaveAttribute("data-pin", "10.773106,106.700912");
  });

  it("announces a removed pin and keeps keyboard focus on the map button", () => {
    renderForm({ lat: 10.7731, lng: 106.7009 });
    fireEvent.click(screen.getByRole("button", { name: "Remove pin" }));
    expect(screen.getByRole("status")).toHaveTextContent("Pin removed.");
    expect(screen.getByRole("button", { name: "Set on the map" })).toHaveFocus();
  });
});

describe("Adding a place the free map doesn't know", () => {
  it("opens the map straight away so the traveller can pin it", async () => {
    geoResolve.mockResolvedValue({
      understood: { from: "google-link", name: "Whose Studio", lat: null, lng: null, exact: false },
      candidates: [],
      source: "openstreetmap",
    });
    const { actions } = renderInTrip(
      <AddPlaceDialog
        open
        onOpenChange={() => {}}
        defaultDestinationId="dest-1"
        onAdded={() => {}}
      />,
    );
    fireEvent.change(screen.getByLabelText("Link or place name"), {
      target: { value: "https://share.google/abc" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Find it" }));
    expect(await screen.findByText(/drop its pin on the map/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add “Whose Studio” myself" }));
    expect(await screen.findByTestId("pin-map")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tap the map" }));
    fireEvent.click(screen.getByRole("button", { name: "Save place" }));
    expect(actions.addPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Whose Studio",
        lat: 10.773106,
        lng: 106.700912,
        sourceUrl: "https://share.google/abc",
        provider: "manual",
        factsSource: "traveller",
        coordinatesApproximate: false,
      }),
    );
  });

  it("opens the map where the link pointed, but only a tap sets the pin", async () => {
    geoResolve.mockResolvedValue({
      understood: {
        from: "google-link",
        name: "Whose Studio",
        lat: 10.7712,
        lng: 106.7041,
        exact: true,
      },
      candidates: [],
      source: "openstreetmap",
    });
    const { actions } = renderInTrip(
      <AddPlaceDialog
        open
        onOpenChange={() => {}}
        defaultDestinationId="dest-1"
        onAdded={() => {}}
      />,
    );
    fireEvent.change(screen.getByLabelText("Link or place name"), {
      target: { value: "https://maps.app.goo.gl/abc" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Find it" }));
    fireEvent.click(await screen.findByRole("button", { name: "Add “Whose Studio” myself" }));
    const map = await screen.findByTestId("pin-map");
    expect(map).toHaveAttribute("data-focus", "10.7712,106.7041");
    expect(map).toHaveAttribute("data-pin", "");
    expect(screen.getByText(/opens where your link points/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save place" }));
    expect(actions.addPlace).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Whose Studio", lat: null, lng: null }),
    );
  });

  it("typed coordinates that found nothing become the pin", async () => {
    geoResolve.mockResolvedValue({
      understood: { from: "text", name: null, lat: 10.7712, lng: 106.7041, exact: true },
      candidates: [],
      source: "openstreetmap",
    });
    renderInTrip(
      <AddPlaceDialog
        open
        onOpenChange={() => {}}
        defaultDestinationId="dest-1"
        onAdded={() => {}}
      />,
    );
    fireEvent.change(screen.getByLabelText("Link or place name"), {
      target: { value: "10.7712, 106.7041" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Find it" }));
    fireEvent.click(await screen.findByRole("button", { name: "Add it myself" }));
    expect(await screen.findByText("Pinned at 10.77120, 106.70410")).toBeInTheDocument();
    expect(screen.queryByTestId("pin-map")).not.toBeInTheDocument();
  });

  it("a link that only shows a map area opens the map there, less zoomed in", async () => {
    geoResolve.mockResolvedValue({
      understood: {
        from: "google-link",
        name: "Whose Studio",
        lat: 10.7712,
        lng: 106.7041,
        exact: false,
      },
      candidates: [],
      source: "openstreetmap",
    });
    renderInTrip(
      <AddPlaceDialog
        open
        onOpenChange={() => {}}
        defaultDestinationId="dest-1"
        onAdded={() => {}}
      />,
    );
    fireEvent.change(screen.getByLabelText("Link or place name"), {
      target: { value: "https://www.google.com/maps/@10.7712,106.7041,15z" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Find it" }));
    fireEvent.click(await screen.findByRole("button", { name: "Add “Whose Studio” myself" }));
    expect(await screen.findByTestId("pin-map")).toHaveAttribute("data-focus", "10.7712,106.7041");
    expect(screen.getByText(/around where your link's map was looking/)).toBeInTheDocument();
  });
});

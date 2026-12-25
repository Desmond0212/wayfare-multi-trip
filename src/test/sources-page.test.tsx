import { cleanup, render, screen } from "@testing-library/react";
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MoreScreen } from "@/components/more/MoreScreen";
import { countryName } from "@/lib/countries";
import { STORMS, ZONES } from "@/lib/season-data";
import { Route } from "@/routes/sources";
import { renderInTrip, snapshot } from "./plan-fixtures";

afterEach(cleanup);

describe("Weather sources", () => {
  it("credits everything the weather card shows", async () => {
    const rootRoute = createRootRoute();
    const page = createRoute({
      getParentRoute: () => rootRoute,
      path: "/sources",
      component: Route.options.component!,
    });
    const router = createRouter({
      routeTree: rootRoute.addChildren([page]),
      history: createMemoryHistory({ initialEntries: ["/sources"] }),
    });
    render(<RouterProvider router={router as never} />);
    expect(await screen.findByRole("heading", { name: "Weather sources" })).toBeVisible();
    // Not by role: on a page this long that takes seconds.
    const links = (part: Element) =>
      [...part.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(links(document.body)).toEqual(
      expect.arrayContaining([
        "https://open-meteo.com/",
        "https://creativecommons.org/licenses/by/4.0/",
        "https://worldweather.wmo.int/",
        "https://data.gov.tw/license",
      ]),
    );
    // Word for word: Taiwan's licence asks for this statement.
    expect(document.body).toHaveTextContent(
      "Central Weather Administration, 2024, Monthly average - Ground station data (C-B0027-001)",
    );
    expect(document.body.textContent!.replaceAll("(opens in a new tab)", "")).toContain(
      "The Open Data is made available to the public under the Open Government Data License, User can make use of it when complying to the condition and obligation of its terms.",
    );
    // Under each country: one line per page, with every area and storm season it covers.
    const all = [
      ...ZONES.map((z) => ({ code: z.country, covers: z.area, source: z.source })),
      ...STORMS.flatMap((s) =>
        s.countries.map((code) => ({ code, covers: s.name.toLowerCase(), source: s.source })),
      ),
    ];
    for (const code of new Set(all.map((a) => a.code))) {
      const listed = all.filter((a) => a.code === code && a.source);
      if (!listed.length) continue;
      const part = screen.getByText(countryName(code), { selector: "dt" }).parentElement!;
      expect(links(part).toSorted()).toEqual(
        [...new Set(listed.map((a) => a.source!.url))].toSorted(),
      );
      for (const { covers } of listed) expect(part).toHaveTextContent(covers);
    }
    const taiwan = screen.getByText("Taiwan", { selector: "dt" }).parentElement!;
    expect(taiwan).toHaveTextContent("Keelung, Jiufen and Yilan");
    expect(taiwan).toHaveTextContent("typhoon season");
  });

  it("can be reached from a trip's More tab", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    const { element } = renderInTrip(
      () => (
        <QueryClientProvider client={new QueryClient()}>
          <MoreScreen />
        </QueryClientProvider>
      ),
      snapshot(),
    );
    render(element);
    expect(await screen.findByRole("link", { name: "see every source" })).toHaveAttribute(
      "href",
      "/sources",
    );
    vi.unstubAllGlobals();
  });
});

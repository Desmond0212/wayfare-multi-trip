import { render, screen, within } from "@testing-library/react";
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { STORMS, ZONES } from "@/lib/season-data";
import { Route } from "@/routes/sources";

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
    const links = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(links).toEqual(
      expect.arrayContaining([
        "https://open-meteo.com/",
        "https://creativecommons.org/licenses/by/4.0/",
        "https://worldweather.wmo.int/",
        "https://data.gov.tw/license",
      ]),
    );
    for (const { source } of [...ZONES, ...STORMS]) if (source) expect(links).toContain(source.url);
    // One line per page, with every area it covers.
    const taiwan = screen.getByText("Taiwan", { selector: "dt" }).parentElement!;
    expect(within(taiwan).getAllByRole("link").length).toBe(
      new Set(
        [
          ...ZONES.filter((z) => z.country === "TW"),
          ...STORMS.filter((s) => s.countries.includes("TW")),
        ].flatMap((z) => z.source?.url ?? []),
      ).size,
    );
    expect(taiwan).toHaveTextContent("Keelung, Jiufen and Yilan");
    expect(taiwan).toHaveTextContent("typhoon season");
  });
});

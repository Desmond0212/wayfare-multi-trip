import { createFileRoute } from "@tanstack/react-router";
import { ArrivalScreen, type ArrivalSearch } from "@/components/arrival/ArrivalScreen";
import { isCountryCode } from "@/lib/model";

export const Route = createFileRoute("/trips/$tripId/arrival")({
  validateSearch: (search: Record<string, unknown>): ArrivalSearch => ({
    ...(isCountryCode(search["country"]) && { country: search["country"] }),
    ...(search["view"] === "sample" && { view: "sample" as const }),
  }),
  head: () => ({ meta: [{ title: "Arrival cards · Wayfare" }] }),
  component: ArrivalCardsScreen,
});

function ArrivalCardsScreen() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <ArrivalScreen
      search={search}
      onSearch={(next, replace = false) => void navigate({ search: next, replace })}
    />
  );
}

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChecklistView, type ChecklistTab } from "@/components/checklist/ChecklistView";
import { PageHeader } from "@/components/more/ui";
import { useTrip } from "@/components/trip/TripContext";

export const Route = createFileRoute("/trips/$tripId/checklist")({
  validateSearch: (search: Record<string, unknown>): { list?: "mine" } =>
    search["list"] === "mine" ? { list: "mine" } : {},
  head: () => ({ meta: [{ title: "Checklist · Wayfare" }] }),
  component: ChecklistScreen,
});

function ChecklistScreen() {
  const { tripId, trip, actions, me } = useTrip();
  const { list } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const tab: ChecklistTab = list === "mine" ? "mine" : "shared";

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Checklist" subtitle={trip.trip?.title} back={{ tripId, label: "More" }} />
      <div className="mt-4 px-5">
        <ChecklistView
          items={trip.checklist}
          myUserId={me.user.id}
          canEdit={trip.canEdit}
          actions={actions}
          tab={tab}
          onTab={(next) =>
            void navigate({ search: next === "mine" ? { list: "mine" } : {}, replace: true })
          }
        />
      </div>
    </div>
  );
}

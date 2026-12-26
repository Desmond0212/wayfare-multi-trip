import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ChecklistView, type ChecklistTab } from "@/components/checklist/ChecklistView";
import { WhatToBring } from "@/components/checklist/WhatToBring";
import { localToday } from "@/components/home/home-utils";
import { PageHeader } from "@/components/more/ui";
import { MembersOnly } from "@/components/trip/GuestParts";
import { useTrip } from "@/components/trip/TripContext";

export const Route = createFileRoute("/trips/$tripId/checklist")({
  validateSearch: (search: Record<string, unknown>): { list?: "mine" } =>
    search["list"] === "mine" ? { list: "mine" } : {},
  head: () => ({ meta: [{ title: "Checklist · Wayfare" }] }),
  component: () => (
    <MembersOnly>
      <ChecklistScreen />
    </MembersOnly>
  ),
});

function ChecklistScreen() {
  const { tripId, trip, actions, me } = useTrip();
  const { list } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const tab: ChecklistTab = list === "mine" ? "mine" : "shared";
  const show = (next: ChecklistTab, resetScroll: boolean) =>
    void navigate({ search: next === "mine" ? { list: "mine" } : {}, replace: true, resetScroll });
  // "Today" depends on the device's clock and zone, so it is read after mount.
  const [today, setToday] = useState("");
  useEffect(() => setToday(localToday()), []);

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Checklist" subtitle={trip.trip?.title} back={{ tripId, label: "More" }} />
      <div className="mt-4 space-y-4 px-5">
        {today && <WhatToBring today={today} onAdded={() => show("mine", true)} />}
        <ChecklistView
          items={trip.checklist}
          myUserId={me.user.id}
          canEdit={trip.canEdit}
          actions={actions}
          tab={tab}
          // The tabs are some way down: going back to the top would take them from under a finger.
          onTab={(next) => show(next, false)}
        />
      </div>
    </div>
  );
}

import { CloudOff, Loader2, PauseCircle, TriangleAlert } from "lucide-react";
import { useTrip } from "@/components/trip/TripContext";
import { getTripStore } from "@/lib/trip-store";

function timeOf(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/** One quiet line about saving; says nothing when everything is in step. */
export function SyncStatus() {
  const { trip, tripId } = useTrip();
  if (trip.status === "synced" || trip.status === "loading") return null;

  let icon = <Loader2 className="size-3.5 animate-spin" aria-hidden />;
  let text = "Saving…";
  let tone = "text-muted-foreground";
  if (trip.status === "offline") {
    icon = <CloudOff className="size-3.5" aria-hidden />;
    text = trip.pendingCount
      ? `Offline · ${trip.pendingCount} change${trip.pendingCount === 1 ? "" : "s"} will be sent when you're back online`
      : "Offline · showing the copy saved on this device";
  } else if (trip.status === "paused") {
    icon = <PauseCircle className="size-3.5" aria-hidden />;
    text = `Sync paused until ${trip.pausedUntil ? timeOf(trip.pausedUntil) : "tomorrow"} (free daily limit reached).${trip.guest ? "" : " Your changes are kept on this device."}`;
    tone = "text-clay";
  } else if (trip.status === "error") {
    icon = <TriangleAlert className="size-3.5" aria-hidden />;
    text = trip.errorMessage ?? "Something didn't save.";
    tone = "text-destructive";
  }
  return (
    <p role="status" className={`flex items-start gap-1.5 px-5 py-2 text-xs ${tone}`}>
      <span className="mt-0.5">{icon}</span>
      <span className="flex-1">{text}</span>
      {trip.status === "error" && (
        <button className="font-semibold underline" onClick={() => getTripStore(tripId).refresh()}>
          Reload
        </button>
      )}
    </p>
  );
}

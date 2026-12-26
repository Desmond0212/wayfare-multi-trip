import { useNavigate } from "@tanstack/react-router";
import { Copy, Eye, Loader2 } from "lucide-react";
import { useState } from "react";
import { useTrip } from "@/components/trip/TripContext";
import { copyTrip } from "@/lib/api-client";
import { mainAdmin } from "@/lib/members";

export function ViewerBanner() {
  const { trip, tripId } = useTrip();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (trip.canEdit) return null;
  const admin = mainAdmin(trip.members)?.name ?? "the group's admin";

  async function copy() {
    setBusy(true);
    setError(null);
    try {
      const { id } = await copyTrip(tripId);
      await navigate({ to: "/trips/$tripId", params: { tripId: id } });
    } catch {
      setError("Couldn't copy the trip. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl bg-clay-soft p-4 text-sm text-clay" aria-label="View only">
      <p className="flex items-center gap-2 font-semibold">
        <Eye className="size-4 shrink-0" aria-hidden /> View only · ask {admin} for edit access
      </p>
      <button
        onClick={() => void copy()}
        disabled={busy}
        className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-clay px-4 font-semibold text-clay-foreground disabled:opacity-60"
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <Copy className="size-4" aria-hidden />
        )}
        Copy this trip to my own
      </button>
      {error && (
        <p role="alert" className="mt-2 text-xs">
          {error}
        </p>
      )}
    </section>
  );
}

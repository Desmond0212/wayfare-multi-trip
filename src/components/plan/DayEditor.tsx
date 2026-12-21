import { useEffect, useState } from "react";
import { useTrip } from "@/components/trip/TripContext";
import { DateField } from "@/components/DatePicker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { Day } from "@/lib/model";

/** Edit a day's date, city and label, or remove it. */
export function DayEditor({
  day,
  onClose,
  onRemoved,
}: {
  day: Day | null;
  onClose: () => void;
  onRemoved: () => void;
}) {
  const { trip, actions } = useTrip();
  const [date, setDate] = useState("");
  const [destinationId, setDestinationId] = useState("");
  const [label, setLabel] = useState("");
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!day) return;
    setDate(day.date ?? "");
    setDestinationId(day.destinationId ?? "");
    setLabel(day.label ?? "");
    setConfirming(false);
  }, [day]);

  const stopCount = day ? trip.stops.filter((s) => s.dayId === day.id).length : 0;

  return (
    <Sheet open={!!day} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[90svh] max-w-xl overflow-y-auto rounded-t-3xl pb-safe"
      >
        <SheetHeader>
          <SheetTitle>Edit day</SheetTitle>
          <SheetDescription>
            Date, city and an optional name such as &quot;Arrival&quot;.
          </SheetDescription>
        </SheetHeader>
        <form
          className="mt-4 space-y-4 px-4 pb-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (!day) return;
            actions.updateDay(day.id, {
              date: date || null,
              destinationId: destinationId || null,
              label: label.trim() || null,
            });
            onClose();
          }}
        >
          <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="day-date">Date</Label>
              <DateField
                id="day-date"
                value={date || null}
                title="Date of this day"
                onChange={(next) => setDate(next ?? "")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="day-city">City</Label>
              <select
                id="day-city"
                value={destinationId}
                onChange={(e) => setDestinationId(e.target.value)}
                className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm"
              >
                <option value="">Not set</option>
                {trip.destinations.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.city ?? d.countryCode}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="day-label">Name (optional)</Label>
            <Input
              id="day-label"
              value={label}
              maxLength={80}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Arrival, Day trip to Nara…"
              className="h-11"
            />
          </div>
          <button
            type="submit"
            className="h-11 w-full rounded-xl bg-primary font-semibold text-primary-foreground"
          >
            Save
          </button>
          {confirming ? (
            <div className="rounded-xl border border-destructive/40 p-3 text-sm">
              <p>
                Remove this day
                {stopCount ? ` and its ${stopCount} stop${stopCount === 1 ? "" : "s"}` : ""}? The
                places stay in the trip.
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  className="h-11 flex-1 rounded-xl border border-border bg-card font-semibold"
                >
                  Keep it
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (day) actions.removeDay(day.id);
                    onRemoved();
                  }}
                  className="h-11 flex-1 rounded-xl bg-destructive font-semibold text-destructive-foreground"
                >
                  Remove day
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="h-11 w-full rounded-xl font-semibold text-destructive"
            >
              Remove this day
            </button>
          )}
        </form>
      </SheetContent>
    </Sheet>
  );
}

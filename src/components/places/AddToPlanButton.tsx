import { CalendarPlus, Check } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useTrip } from "@/components/trip/TripContext";
import type { Day, Destination, Place } from "@/lib/model";
import { formatIsoDate } from "@/lib/places";
import { cn } from "@/lib/utils";

export function dayTitle(day: Day, index: number, destinations: Destination[]): string {
  const city = destinations.find((d) => d.id === day.destinationId)?.city;
  const parts = [day.label ?? `Day ${index + 1}`];
  if (day.date) parts.push(formatIsoDate(day.date));
  if (city) parts.push(city);
  return parts.join(" · ");
}

/** "+ Plan": pick a day and the place is added as that day's last stop. Editors only. */
export function AddToPlanButton({ place, compact = false }: { place: Place; compact?: boolean }) {
  const { trip, actions } = useTrip();
  const [open, setOpen] = useState(false);
  if (!trip.canEdit) return null;
  const plannedDays = new Set(trip.stops.filter((s) => s.placeId === place.id).map((s) => s.dayId));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "inline-flex items-center justify-center gap-1.5 rounded-full font-semibold",
            compact
              ? "min-h-9 bg-accent px-3 text-xs text-accent-foreground"
              : "min-h-11 border border-border bg-card px-4 text-sm",
          )}
        >
          <CalendarPlus className="size-4" aria-hidden />
          {compact ? "Plan" : "Add to plan"}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-72 flex-col rounded-2xl p-2">
        <p className="px-2 pb-1 pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Add {place.name} to…
        </p>
        {trip.days.length === 0 ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">
            This trip has no days yet. Add days in Plan.
          </p>
        ) : (
          <ul className="max-h-72 min-h-0 overflow-y-auto">
            {trip.days.map((day, index) => (
              <li key={day.id}>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-2 text-left text-sm hover:bg-accent"
                  onClick={() => {
                    actions.addStop(day.id, { placeId: place.id });
                    setOpen(false);
                    toast.success(`Added to ${day.label ?? `Day ${index + 1}`}`);
                  }}
                >
                  <span className="min-w-0 truncate">
                    {dayTitle(day, index, trip.destinations)}
                  </span>
                  {plannedDays.has(day.id) && (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs text-primary">
                      <Check className="size-3.5" aria-hidden /> planned
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

import { Link } from "@tanstack/react-router";
import { ArrowRight, CalendarDays, MapPin, StickyNote } from "lucide-react";
import { useTrip } from "@/components/trip/TripContext";
import { nextUp } from "@/components/home/home-utils";
import { dayTitles, SLOT_LABELS } from "@/components/plan/plan-utils";
import { CATEGORY_META } from "@/lib/places";

export function NextUp({ today }: { today: string }) {
  const { trip, tripId } = useTrip();
  const next = nextUp(trip.days, trip.stops, today);
  const visited = trip.places.filter((p) => p.visited).length;
  const stats = [
    { label: "Places", value: trip.places.length },
    { label: "Days", value: trip.days.length },
    { label: "Visited", value: visited },
  ];

  let body;
  if (!next) {
    body = (
      <p className="text-sm text-muted-foreground">
        {trip.days.length === 0 ? "No days planned yet." : "Everything planned is done."}
      </p>
    );
  } else {
    const index = trip.days.findIndex((d) => d.id === next.day.id);
    const titles = dayTitles(next.day, index, trip.destinations);
    const place = next.stop.placeId
      ? trip.places.find((p) => p.id === next.stop.placeId)
      : undefined;
    const Icon = place ? (CATEGORY_META[place.category]?.icon ?? MapPin) : StickyNote;
    const meta = [next.stop.time, next.stop.slot ? SLOT_LABELS[next.stop.slot] : null]
      .filter(Boolean)
      .join(" · ");
    body = (
      <Link
        to="/trips/$tripId/plan"
        params={{ tripId }}
        search={{ day: next.day.id }}
        className="flex min-h-11 items-center gap-3 rounded-2xl bg-secondary/60 p-3"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
          <Icon className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">
            {place?.name ?? next.stop.text ?? (next.stop.placeId ? "Removed place" : "Note")}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {titles.heading}
            {meta && ` · ${meta}`}
          </span>
        </span>
        <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    );
  }

  return (
    <section
      className="rounded-2xl border border-border bg-card p-4 shadow-card"
      aria-labelledby="next-up"
    >
      <div className="flex items-center justify-between">
        <h2 id="next-up" className="flex items-center gap-2 font-display text-lg font-semibold">
          <CalendarDays className="size-4 text-primary" aria-hidden /> Next up
        </h2>
        <Link
          to="/trips/$tripId/plan"
          params={{ tripId }}
          className="-mr-2 flex min-h-11 items-center px-2 text-sm font-semibold text-primary"
        >
          Open plan
        </Link>
      </div>
      <div className="mt-2">{body}</div>
      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col-reverse rounded-xl bg-background px-2 py-2.5">
            <dt className="mt-1 text-xs text-muted-foreground">{s.label}</dt>
            <dd className="font-display text-2xl font-semibold leading-none">{s.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

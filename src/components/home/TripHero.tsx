import { Link } from "@tanstack/react-router";
import { Settings, Share2 } from "lucide-react";
import { useTrip } from "@/components/trip/TripContext";
import { TripGroup } from "@/components/trip/TripGroup";
import { countdown } from "@/components/home/home-utils";
import { countryName, flagEmoji } from "@/lib/countries";
import { formatIsoDate } from "@/lib/places";

export function TripHero({ today }: { today: string }) {
  const { trip, tripId } = useTrip();
  const info = trip.trip;
  const countries = [...new Set(trip.destinations.map((d) => d.countryCode))];
  const places = trip.destinations
    .map((d) => d.city ?? countryName(d.countryCode))
    .filter((v, i, all) => all.indexOf(v) === i);
  const when = countdown(info?.startDate ?? null, info?.endDate ?? null, today);
  const dates =
    info?.startDate && info.endDate && info.endDate !== info.startDate
      ? `${formatIsoDate(info.startDate)} – ${formatIsoDate(info.endDate)}`
      : info?.startDate
        ? formatIsoDate(info.startDate)
        : "No dates yet";

  return (
    <section
      className="relative overflow-hidden rounded-3xl bg-[image:var(--gradient-trip)] p-5 text-hero-foreground shadow-card"
      aria-label="Trip"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-2xl leading-none" aria-label={countries.map(countryName).join(", ")}>
          {countries.map((c) => (
            <span key={c} aria-hidden className="mr-1">
              {flagEmoji(c)}
            </span>
          ))}
        </p>
        <div className="-mr-2 -mt-2 flex">
          {trip.myRole === "owner" || trip.canEdit ? (
            <Link
              to="/trips/$tripId/share"
              params={{ tripId }}
              aria-label="Share trip"
              className="grid size-11 place-items-center rounded-full hover:bg-white/10"
            >
              <Share2 className="size-5" aria-hidden />
            </Link>
          ) : null}
          {!trip.guest && (
            <Link
              to="/trips/$tripId/settings"
              params={{ tripId }}
              aria-label="Trip settings"
              className="grid size-11 place-items-center rounded-full hover:bg-white/10"
            >
              <Settings className="size-5" aria-hidden />
            </Link>
          )}
        </div>
      </div>
      <h1 className="mt-3 break-words font-display text-3xl font-semibold leading-tight tracking-tight">
        {info?.title ?? "Trip"}
      </h1>
      <p className="mt-1 text-sm opacity-90">
        {places.join(" · ")}
        {places.length > 0 && " · "}
        {dates}
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {when && (
          <span className="rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold backdrop-blur">
            {when}
          </span>
        )}
        <TripGroup />
      </div>
    </section>
  );
}

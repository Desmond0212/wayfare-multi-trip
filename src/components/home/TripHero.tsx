import { Link } from "@tanstack/react-router";
import { Settings, Share2 } from "lucide-react";
import { UserAvatar } from "@/components/UserAvatar";
import { useTrip } from "@/components/trip/TripContext";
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
  const shown = trip.members.slice(0, 5);

  return (
    <section
      className="relative overflow-hidden rounded-3xl bg-[linear-gradient(140deg,var(--primary)_0%,oklch(0.42_0.07_160)_55%,var(--clay)_130%)] p-5 text-hero-foreground shadow-card"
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
          <Link
            to="/trips/$tripId/settings"
            params={{ tripId }}
            aria-label="Trip settings"
            className="grid size-11 place-items-center rounded-full hover:bg-white/10"
          >
            <Settings className="size-5" aria-hidden />
          </Link>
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
        {shown.length > 0 && (
          <Link
            to="/trips/$tripId/share"
            params={{ tripId }}
            className="flex min-h-11 items-center"
            aria-label={`${trip.members.length} member${trip.members.length === 1 ? "" : "s"}`}
          >
            <span className="flex -space-x-2">
              {shown.map((m) => (
                <UserAvatar
                  key={m.userId}
                  name={m.name}
                  url={m.avatarUrl ?? null}
                  className="size-8 ring-2 ring-primary"
                />
              ))}
            </span>
            {trip.members.length > shown.length && (
              <span className="ml-2 text-xs font-semibold">
                +{trip.members.length - shown.length}
              </span>
            )}
          </Link>
        )}
      </div>
    </section>
  );
}

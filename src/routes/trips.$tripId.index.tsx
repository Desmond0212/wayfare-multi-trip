import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PermitReminders } from "@/components/arrival/PermitCard";
import { EssentialsCard } from "@/components/home/EssentialsCard";
import { NextUp } from "@/components/home/NextUp";
import { TripHero } from "@/components/home/TripHero";
import { ViewerBanner } from "@/components/home/ViewerBanner";
import { localToday } from "@/components/home/home-utils";
import { GuestBanner } from "@/components/trip/GuestParts";
import { useTrip } from "@/components/trip/TripContext";
import { WeatherCard } from "@/components/weather/WeatherCard";
import { tripCurrencyFor } from "@/lib/countries";

export const Route = createFileRoute("/trips/$tripId/")({
  component: TripHome,
});

function TripHome() {
  const { trip, me } = useTrip();
  // "Today" depends on the device's clock and zone, so it is read after mount.
  const [today, setToday] = useState("");
  useEffect(() => setToday(localToday()), []);
  const countries = [...new Set(trip.destinations.map((d) => d.countryCode))];

  return (
    <div className="px-4 pb-6 pt-[calc(1rem+var(--safe-top))] sm:px-6">
      <div className="fold-split grid gap-4 sm:grid-cols-2 sm:gap-6">
        <div className="min-w-0 space-y-4">
          <TripHero today={today} />
          {trip.guest ? <GuestBanner /> : <ViewerBanner />}
          {today && !trip.guest && <PermitReminders today={today} />}
          {today && <NextUp today={today} />}
          {today && <WeatherCard today={today} />}
        </div>
        <div className="min-w-0 space-y-4">
          {countries.length === 0 && !trip.guest && (
            <p className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">
              Add a destination in trip settings to see money, plugs and emergency numbers.
            </p>
          )}
          {countries.map((code) => (
            <EssentialsCard
              key={code}
              countryCode={code}
              homeCurrency={me.prefs.homeCurrency}
              currency={tripCurrencyFor(trip.trip?.currencies, code)}
              canEdit={trip.canEdit}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

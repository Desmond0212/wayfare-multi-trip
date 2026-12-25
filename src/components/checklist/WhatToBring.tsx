/**
 * What to bring for the weather on the trip's dates, above the lists it can be added to. One list
 * for all places together. What's on a list already isn't suggested, nor what was once added from
 * here: whoever deletes it doesn't want it.
 */
import { Check, ChevronDown, Luggage, Plus } from "lucide-react";
import { useId, useRef, useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { useTrip } from "@/components/trip/TripContext";
import { WeatherCredit } from "@/components/weather/DayWeather";
import { usePlacesWeather } from "@/components/weather/use-weather";
import { readBring, saveBring, type BringMemory } from "@/lib/bring-memory";
import { savedNormals } from "@/lib/climate";
import { countryName } from "@/lib/countries";
import { packingFor, packingForTrip, type TripPackingItem } from "@/lib/packing";
import { stayWeather } from "@/lib/stay-weather";
import { cn } from "@/lib/utils";
import { placeStays, savedForecast, savedText } from "@/lib/weather";

/** Its place in a row of things that come in one after the other (src/weather-motion.css). */
const turn = (index: number) => ({ "--wx-i": index }) as CSSProperties;

export function WhatToBring({ today, onAdded }: { today: string; onAdded: () => void }) {
  const { trip, tripId, actions, me } = useTrip();
  const panel = useId();
  const stays = placeStays(trip.trip, trip.destinations, trip.days).flatMap((stay) => {
    const { countryCode, city, lat, lng } = stay.destination;
    if (stay.to < today || lat === null || lng === null) return [];
    return [{ stay, name: city ?? countryName(countryCode), spot: { countryCode, lat, lng } }];
  });
  const weatherOf = usePlacesWeather(stays.map((s) => s.spot));
  // Unfolding by itself seconds later would push the lists away from under a finger, so it only
  // starts open when this device has the weather already.
  const [early] = useState(
    () =>
      stays.length > 0 &&
      stays.every(({ spot: { lat, lng } }) => savedForecast(lat, lng) && savedNormals(lat, lng)),
  );
  const [memory, setMemory] = useState(() => readBring(tripId));
  const remember = (next: BringMemory) => {
    setMemory(next);
    saveBring(tripId, next);
  };
  const open = memory.open ?? early;
  // The button goes away once used, so its focus moves on to the line that replaces it.
  const used = useRef(false);

  const items = packingForTrip(
    stays.map(({ stay, name, spot }) => {
      const { days, covered, months, rainy, storms } = stayWeather(
        stay,
        spot,
        today,
        weatherOf(spot),
      );
      const storm = storms[0]?.name.toLowerCase() ?? null;
      return {
        name,
        items: packingFor({ forecast: days, covered, months, rainy, storms: storm }),
      };
    }),
  );
  const waiting = !stays.every((s) => weatherOf(s.spot).ready);
  if (!stays.length) return null;

  // On a list this person sees, whoever added it.
  const listed = trip.checklist
    .filter((i) => i.ownerUserId === null || i.ownerUserId === me.user.id || i.ownerUserId === "me")
    .map((i) => i.label.trim().toLowerCase());
  const done = new Set([...listed, ...memory.taken]);
  const missing = items.filter((i) => !done.has(i.label.toLowerCase()));
  const things = `${missing.length} thing${missing.length === 1 ? "" : "s"}`;
  const known = stays.some((s) => weatherOf(s.spot).forecast ?? weatherOf(s.spot).normals);
  const oldest = stays
    .flatMap((s) => (weatherOf(s.spot).asked && weatherOf(s.spot).forecast) || [])
    .toSorted((a, b) => a.fetchedAt - b.fetchedAt)[0];
  const age = oldest && savedText(oldest);

  const addAll = () => {
    used.current = true;
    for (const item of missing)
      actions.addChecklistItem(item.label, { personal: true, category: item.category });
    remember({
      ...memory,
      taken: [...new Set([...memory.taken, ...missing.map((i) => i.label.toLowerCase())])],
    });
    toast.success(`Added ${things} to your own list`);
    onAdded();
  };

  const title = (
    <span className="flex items-center gap-2 font-display text-lg font-semibold leading-tight">
      <Luggage className="size-4 shrink-0 text-primary" aria-hidden /> What to bring
    </span>
  );
  return (
    <section
      aria-label="What to bring"
      className="rounded-2xl border border-border bg-card px-4 py-2 shadow-card"
    >
      {!waiting && missing.length > 0 ? (
        <>
          <h2>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={panel}
              onClick={() => remember({ ...memory, open: !open })}
              className="flex min-h-16 w-full items-center gap-3 text-left"
            >
              <span className="min-w-0 flex-1">
                {title}
                <span className="block text-sm text-muted-foreground">
                  {things} for the weather on your dates
                </span>
              </span>
              <ChevronDown
                className={cn(
                  "size-4 shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:duration-300",
                  open && "rotate-180",
                )}
                aria-hidden
              />
            </button>
          </h2>
          <div id={panel} hidden={!open}>
            {open && (
              <>
                <ul className="space-y-2.5 pt-1 text-sm">
                  {missing.map((item, index) => (
                    <li key={item.label} className="wx-rise" style={turn(index)}>
                      <span className="block font-semibold">{item.label}</span>
                      <span className="block break-words text-xs text-muted-foreground">
                        {reasonText(item, stays.length > 1)}
                      </span>
                    </li>
                  ))}
                </ul>
                {age && (
                  <p className="mt-2.5 text-xs text-muted-foreground">
                    From a forecast {age.charAt(0).toLowerCase() + age.slice(1)}.
                  </p>
                )}
                <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">
                  <button
                    type="button"
                    onClick={addAll}
                    className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary"
                  >
                    <Plus className="size-4" aria-hidden /> Add to my list
                  </button>
                  {/* The reasons quote the forecast. */}
                  <WeatherCredit />
                </div>
              </>
            )}
          </div>
        </>
      ) : (
        // As tall as the button above, so the lists stay where they are.
        <div className="flex min-h-16 flex-col justify-center">
          <h2>{title}</h2>
          {waiting || !known ? (
            <p className="text-sm text-muted-foreground">
              {waiting
                ? "Checking the weather on your dates…"
                : "The weather couldn't be loaded. It will try again."}
            </p>
          ) : (
            <p
              ref={(line) => {
                if (!line || !used.current) return;
                used.current = false;
                line.focus({ preventScroll: true });
              }}
              tabIndex={-1}
              className="flex items-start gap-1.5 text-sm text-muted-foreground outline-none"
            >
              <Check className="wx-pop mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              Nothing else to add for the weather on your dates.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

/** "Days reach 34° (Hanoi, Da Nang) · It drops to 5° (Tokyo)". One place needs no name. */
function reasonText({ reasons }: TripPackingItem, several: boolean): string {
  return reasons
    .map(({ why, places }) => (several ? `${why} (${places.join(", ")})` : why))
    .join(" · ");
}

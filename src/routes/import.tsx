import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { FileUp } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader, primaryButton, secondaryButton, Section } from "@/components/more/ui";
import { RequireSignIn } from "@/components/RequireSignIn";
import { createTrip } from "@/lib/api-client";
import { buildSaigonImport, parseSaigonBackup, type SaigonImport } from "@/lib/saigon-import";
import { getTripStore } from "@/lib/trip-store";
import { formatDateRange } from "@/lib/trips";

export const Route = createFileRoute("/import")({
  head: () => ({ meta: [{ title: "Import a trip · Wayfare" }] }),
  component: () => <RequireSignIn>{() => <ImportScreen />}</RequireSignIn>,
});

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function ImportScreen() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [result, setResult] = useState<SaigonImport | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function choose(file: File | undefined) {
    setResult(null);
    setProblem(null);
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setProblem("That file is too big to be a Saigon app backup.");
      return;
    }
    const parsed = parseSaigonBackup(await file.text());
    if (!parsed.ok) {
      setProblem(parsed.reason);
      return;
    }
    setResult(buildSaigonImport(parsed.data));
  }

  async function create() {
    if (!result) return;
    setBusy(true);
    try {
      const { id } = await createTrip(result.bundle);
      const prefs: { starred: string[]; walkLimitKm?: number } = { starred: result.starred };
      if (result.walkLimitKm !== null) prefs.walkLimitKm = result.walkLimitKm;
      await getTripStore(id).setPrefs(prefs);
      await queryClient.invalidateQueries({ queryKey: ["trips"] });
      toast.success("Trip imported");
      await navigate({ to: "/trips/$tripId", params: { tripId: id } });
    } catch {
      toast.error("Couldn't import the trip. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <PageHeader
        title="Import from the Saigon app"
        subtitle="Bring your Saigon trip, with its places, plan and packing list, into Wayfare."
        back={{ href: "/", label: "Your trips" }}
      />
      <div className="mt-4 space-y-4 px-5">
        <Section title="1. Make a backup">
          <p className="text-sm text-muted-foreground">
            In the Saigon travel companion app, open More → Back up this device and tap Export
            backup.
          </p>
        </Section>
        <Section title="2. Choose the file">
          <label htmlFor="import-file" className={`${secondaryButton} w-full cursor-pointer`}>
            <FileUp className="size-4" aria-hidden /> Choose backup file
          </label>
          <input
            id="import-file"
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => void choose(e.target.files?.[0])}
          />
          {problem && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {problem}
            </p>
          )}
        </Section>
        {result && (
          <Section title="3. Check and import">
            <p className="font-display text-xl font-semibold">{result.bundle.title}</p>
            <p className="text-sm text-muted-foreground">
              🇻🇳 Ho Chi Minh City ·{" "}
              {formatDateRange(result.bundle.startDate, result.bundle.endDate)}
            </p>
            <ul className="mt-3 space-y-1 text-sm">
              <li>{plural(result.counts.places, "place")}</li>
              <li>
                {plural(result.counts.days, "day")} with {plural(result.counts.stops, "plan item")}
              </li>
              <li>{plural(result.counts.checklist, "packing item")}</li>
              <li>{plural(result.starred.length, "starred place")} (only you see these)</li>
              {result.counts.skippedStops > 0 && (
                <li className="text-muted-foreground">
                  {plural(result.counts.skippedStops, "plan item")} pointed at places that no longer
                  exist and will be left out.
                </li>
              )}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              The dates start on the Saigon trip&apos;s first day. Change them in trip settings.
            </p>
            <button
              type="button"
              className={`${primaryButton} mt-4 w-full`}
              disabled={busy}
              onClick={() => void create()}
            >
              {busy ? "Importing…" : "Import as a new trip"}
            </button>
          </Section>
        )}
      </div>
    </div>
  );
}

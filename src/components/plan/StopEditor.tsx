import { useEffect, useState } from "react";
import { useTrip } from "@/components/trip/TripContext";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { SLOTS, type Slot, type Stop } from "@/lib/model";
import { SLOT_LABELS } from "@/components/plan/plan-utils";

/** Edit a stop's time, slot, notes (and the text of a note stop). */
export function StopEditor({ stop, onClose }: { stop: Stop | null; onClose: () => void }) {
  const { trip, actions } = useTrip();
  const [time, setTime] = useState("");
  const [slot, setSlot] = useState<Slot | "">("");
  const [notes, setNotes] = useState("");
  const [text, setText] = useState("");

  useEffect(() => {
    if (!stop) return;
    setTime(stop.time ?? "");
    setSlot(stop.slot ?? "");
    setNotes(stop.notes ?? "");
    setText(stop.text ?? "");
  }, [stop]);

  const place = stop?.placeId ? trip.places.find((p) => p.id === stop.placeId) : undefined;
  const isNote = stop?.kind === "note";

  function save() {
    if (!stop) return;
    const fields: Parameters<typeof actions.updateStop>[1] = {
      time: time || null,
      slot: slot || null,
      notes: notes.trim() || null,
    };
    if (isNote) fields.text = text.trim() || "Note";
    actions.updateStop(stop.id, fields);
    onClose();
  }

  return (
    <Sheet open={!!stop} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[90svh] max-w-xl overflow-y-auto rounded-t-3xl pb-safe"
      >
        <SheetHeader>
          <SheetTitle>{isNote ? "Edit note" : `Edit ${place?.name ?? "stop"}`}</SheetTitle>
          <SheetDescription>Changes are saved for everyone on this trip.</SheetDescription>
        </SheetHeader>
        <form
          className="mt-4 space-y-4 px-4 pb-6"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          {isNote && (
            <div className="space-y-1.5">
              <Label htmlFor="stop-text">Note</Label>
              <Input
                id="stop-text"
                value={text}
                maxLength={300}
                onChange={(e) => setText(e.target.value)}
              />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="stop-time">Time</Label>
              <Input
                id="stop-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="h-11"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stop-slot">What for</Label>
              <select
                id="stop-slot"
                value={slot}
                onChange={(e) => setSlot(e.target.value as Slot | "")}
                className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm"
              >
                <option value="">—</option>
                {SLOTS.map((s) => (
                  <option key={s} value={s}>
                    {SLOT_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="stop-notes">Notes</Label>
            <Textarea
              id="stop-notes"
              value={notes}
              maxLength={2000}
              rows={4}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Tickets, opening times, who's booking…"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-11 flex-1 rounded-xl border border-border bg-card font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-11 flex-1 rounded-xl bg-primary font-semibold text-primary-foreground"
            >
              Save
            </button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

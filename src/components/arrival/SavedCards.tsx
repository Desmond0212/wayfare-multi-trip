/** Saved arrival cards: keep the QR code or PDF, show it at the counter, share it. */
import { useQuery } from "@tanstack/react-query";
import { FileText, Loader2, QrCode, Send, Trash2, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CopyButton } from "@/components/arrival/AnswerSheet";
import { DateField } from "@/components/DatePicker";
import {
  ConfirmButton,
  dangerButton,
  Field,
  inputClass,
  primaryButton,
  secondaryButton,
} from "@/components/more/ui";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { HttpError } from "@/lib/api-client";
import { cardFile, cardFileName, useCardActions } from "@/lib/arrival-cards";
import { longDate } from "@/lib/calendar";
import { countryName, flagEmoji } from "@/lib/countries";
import type { ArrivalCard, Member } from "@/lib/model";
import { PhotoError, resizePhoto } from "@/lib/photo-resize";
import { cn } from "@/lib/utils";

/** The server's limit for one card. */
const MAX_FILE_BYTES = 1_400_000;
/** Bigger and sharper than trip photos, so a QR code in a long screenshot still scans. */
const CARD_IMAGE = { maxSide: 2600, target: 400 * 1024, hardLimit: 1_200_000 };

const dialogClass =
  "max-h-[calc(100dvh-2rem-var(--bar-top))] w-[calc(var(--page-width)-2rem)] max-w-lg overflow-y-auto rounded-2xl p-5";

export function cardErrorMessage(error: unknown): string {
  if (error instanceof PhotoError) return error.message;
  if (error instanceof HttpError) {
    if (error.code === "card-too-large")
      return "That file is too big. Save a screenshot of the QR code instead.";
    if (error.code === "not-a-card-file") return "Use a screenshot, a photo or a PDF.";
    if (error.code === "too-many-cards")
      return "You've saved the most cards one trip can hold. Delete an old one first.";
    if (error.code === "photos-not-set-up")
      return "Files can't be saved on this site yet. Save the reference number on its own.";
    if (error.code === "daily-limit")
      return "The free daily limit is reached. Try again after midnight UTC.";
  }
  if (error instanceof TypeError) return "You're offline. Save the card once you're connected.";
  return "The card couldn't be saved. Please try again.";
}

// ---------- the list ----------

export function CardList({
  cards,
  myUserId,
  onOpen,
  withCountry = false,
}: {
  cards: ArrivalCard[];
  myUserId: string;
  onOpen: (card: ArrivalCard) => void;
  withCountry?: boolean;
}) {
  return (
    <ul className="space-y-2">
      {cards.map((card) => (
        <li key={card.id}>
          <button
            type="button"
            onClick={() => onOpen(card)}
            className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-border bg-card px-3 py-2.5 text-left hover:bg-secondary"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
              {card.mime === "application/pdf" ? (
                <FileText className="size-5" aria-hidden />
              ) : (
                <QrCode className="size-5" aria-hidden />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{card.traveller}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {[
                  withCountry && `${flagEmoji(card.countryCode)} ${countryName(card.countryCode)}`,
                  card.arrivalDate && longDate(card.arrivalDate),
                  card.userId !== myUserId
                    ? "Shared with you"
                    : card.shared
                      ? "Shared"
                      : "Only you",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

// ---------- one card ----------

export function CardViewer({
  tripId,
  card,
  myUserId,
  members,
  onClose,
}: {
  tripId: string;
  card: ArrivalCard | null;
  myUserId: string;
  members: Member[];
  onClose: () => void;
}) {
  return (
    <Dialog open={card !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={dialogClass}>
        {card && (
          <CardDetails
            key={card.id}
            tripId={tripId}
            card={card}
            mine={card.userId === myUserId}
            savedBy={members.find((m) => m.userId === card.userId)?.name ?? "A traveller"}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function CardDetails({
  tripId,
  card,
  mine,
  savedBy,
  onClose,
}: {
  tripId: string;
  card: ArrivalCard;
  mine: boolean;
  savedBy: string;
  onClose: () => void;
}) {
  const actions = useCardActions(tripId);
  const [sharing, setSharing] = useState(false);
  const file = useQuery({
    queryKey: ["arrival-card-file", card.id],
    queryFn: () => cardFile(tripId, card),
    enabled: card.mime !== null,
    staleTime: Infinity,
    // Passport details: gone from memory as soon as the card is closed.
    gcTime: 0,
    retry: 1,
    networkMode: "always",
  });
  const url = useObjectUrl(file.data);
  const place = countryName(card.countryCode);
  const isPdf = card.mime === "application/pdf";

  async function send() {
    const text = `${place} arrival card for ${card.traveller}${card.reference ? `. Reference: ${card.reference}` : ""}`;
    const attachment = file.data
      ? new File([file.data], cardFileName(card), { type: file.data.type })
      : null;
    const message: ShareData = attachment ? { files: [attachment], text } : { text };
    try {
      if (navigator.canShare?.(message)) return await navigator.share(message);
      if (attachment && url) {
        const link = document.createElement("a");
        link.href = url;
        link.download = attachment.name;
        link.click();
        toast.success("Downloaded. Send the file from your downloads.");
      } else {
        await navigator.clipboard.writeText(text);
        toast.success("Copied. Paste it into a message.");
      }
    } catch (error) {
      // Closing the share sheet isn't a failure.
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast.error("Couldn't send the card from this browser.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="pr-8">
        <DialogTitle className="text-lg leading-snug">{card.traveller}</DialogTitle>
        <DialogDescription className="mt-1">
          {flagEmoji(card.countryCode)} {place}
          {card.arrivalDate && ` · ${longDate(card.arrivalDate)}`}
          {!mine && ` · Shared by ${savedBy}`}
        </DialogDescription>
      </div>

      {card.mime &&
        (file.isPending ? (
          <p className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Opening…
          </p>
        ) : file.isError || !url ? (
          <p className="rounded-xl bg-muted p-4 text-sm">
            This card's file isn't on this device yet. Connect to the internet and open it once;
            after that it opens without a signal.
          </p>
        ) : isPdf ? (
          <div>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(secondaryButton, "w-full")}
            >
              <FileText className="size-4" aria-hidden /> Open the PDF
            </a>
            <p className="mt-1.5 text-xs text-muted-foreground">
              If nothing opens, tap Send and save it to your phone's files. A screenshot of the QR
              code, saved as its own card, always opens here.
            </p>
          </div>
        ) : (
          // White behind the code, so scanners read it in dark mode too.
          <div className="rounded-xl bg-white p-2">
            <img
              src={url}
              alt={`Arrival card for ${card.traveller}`}
              className="mx-auto h-auto max-w-full"
            />
          </div>
        ))}

      {card.reference && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-muted px-3 py-1">
          <p className="min-w-0 py-2">
            <span className="block text-xs text-muted-foreground">Reference number</span>
            <span className="block text-lg font-semibold break-all">{card.reference}</span>
          </p>
          <CopyButton text={card.reference} label="reference number" />
        </div>
      )}

      <button
        type="button"
        onClick={() => void send()}
        disabled={card.mime !== null && file.isPending}
        className={cn(primaryButton, "w-full")}
      >
        <Send className="size-4" aria-hidden /> Send to someone
      </button>
      <p className="-mt-2 text-xs text-muted-foreground">
        An arrival card shows passport details. Send it only to people you trust.
      </p>

      {mine && (
        <>
          <label className="flex min-h-14 items-center justify-between gap-4 rounded-xl border border-border px-3 py-2">
            <span className="text-sm">
              <span className="block font-semibold">Show to everyone on this trip</span>
              <span className="block text-xs text-muted-foreground">
                Including anyone who joins later. Turn it off any time.
              </span>
            </span>
            <Switch
              checked={card.shared}
              disabled={sharing}
              onCheckedChange={async (shared) => {
                setSharing(true);
                try {
                  await actions.setShared(card.id, shared);
                } catch {
                  toast.error("Couldn't change that. Check your connection and try again.");
                } finally {
                  setSharing(false);
                }
              }}
            />
          </label>
          <ConfirmButton
            className={cn(dangerButton, "w-full")}
            title="Delete this saved card?"
            description="It goes from Wayfare for you and anyone you shared it with. The form you sent to the government isn't changed."
            confirmLabel="Delete card"
            onConfirm={async () => {
              try {
                await actions.remove(card.id);
              } catch {
                toast.error("Couldn't delete the card. Check your connection and try again.");
                return;
              }
              toast.success("Card deleted");
              onClose();
            }}
          >
            <Trash2 className="size-4" aria-hidden /> Delete card
          </ConfirmButton>
        </>
      )}
    </div>
  );
}

function useObjectUrl(blob: Blob | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return;
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => {
      URL.revokeObjectURL(next);
      setUrl(null);
    };
  }, [blob]);
  return url;
}

// ---------- saving one ----------

export function SaveCardDialog({
  open,
  onOpenChange,
  ...rest
}: SaveCardProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  // Closing while it uploads would hide a failure, so the dialog waits for the answer.
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className={dialogClass}>
        {open && (
          <SaveCardForm {...rest} busy={busy} onBusy={setBusy} onDone={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

interface SaveCardProps {
  tripId: string;
  countryCode: string;
  /** The account's own name, or empty when the card could be anyone's. */
  traveller: string;
  arrivalDate: string | null;
}

function SaveCardForm({
  tripId,
  countryCode,
  traveller,
  arrivalDate,
  busy,
  onBusy: setBusy,
  onDone,
}: SaveCardProps & { busy: boolean; onBusy: (busy: boolean) => void; onDone: () => void }) {
  const actions = useCardActions(tripId);
  const [name, setName] = useState(traveller);
  const [date, setDate] = useState(arrivalDate);
  const [reference, setReference] = useState("");
  const [shared, setShared] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function save() {
    if (!file && !reference.trim())
      return setProblem("Add the QR code or PDF, or type the reference number.");
    if (!name.trim()) return setProblem("Type whose card this is.");
    setBusy(true);
    setProblem(null);
    try {
      let upload: Blob | null = file;
      // Shrinking also drops the photo's location data.
      if (file?.type.startsWith("image/")) upload = (await resizePhoto(file, CARD_IMAGE)).blob;
      if (upload && upload.size > MAX_FILE_BYTES) throw new HttpError(413, "card-too-large");
      const { offline } = await actions.add({
        countryCode,
        traveller: name.trim(),
        reference: reference.trim(),
        arrivalDate: date,
        shared,
        file: upload,
      });
      toast.success(
        offline
          ? "Card saved. It opens without a signal on this device."
          : "Card saved. This browser can't keep a copy, so it needs a signal to open.",
      );
      onDone();
    } catch (error) {
      setProblem(cardErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="pr-8">
        <DialogTitle>Save a card for {countryName(countryCode)}</DialogTitle>
        <DialogDescription className="mt-1">
          After you send the official form, keep what it gives you here.
        </DialogDescription>
      </div>
      <Field
        label="QR code or PDF"
        htmlFor="card-file"
        hint="A screenshot of the QR code works best: it opens fastest at the counter."
      >
        <label
          className={cn(
            secondaryButton,
            "w-full cursor-pointer focus-within:outline-2 focus-within:outline-ring",
          )}
        >
          <Upload className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{file ? file.name : "Choose a file"}</span>
          <input
            id="card-file"
            type="file"
            accept="image/*,application/pdf"
            className="sr-only"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setProblem(null);
            }}
          />
        </label>
      </Field>
      <Field label="Reference number" htmlFor="card-reference" hint="If the form gave you one.">
        <input
          id="card-reference"
          value={reference}
          maxLength={80}
          autoComplete="off"
          onChange={(event) => setReference(event.target.value)}
          className={inputClass}
        />
      </Field>
      <Field label="Whose card is it?" htmlFor="card-traveller">
        <input
          id="card-traveller"
          value={name}
          maxLength={120}
          autoComplete="off"
          onChange={(event) => setName(event.target.value)}
          aria-describedby="card-traveller-hint"
          className={inputClass}
        />
        <p id="card-traveller-hint" className="mt-1 text-xs text-muted-foreground">
          A first name is enough. It's saved with the card.
        </p>
      </Field>
      <Field label="Arrival date" htmlFor="card-date">
        <DateField id="card-date" value={date} onChange={setDate} title="Arrival date" />
      </Field>
      <label className="flex min-h-14 items-center justify-between gap-4 rounded-xl border border-border px-3 py-2">
        <span className="text-sm">
          <span className="block font-semibold">Show to everyone on this trip</span>
          <span className="block text-xs text-muted-foreground">
            Off means only you see it. A card shows passport details.
          </span>
        </span>
        <Switch checked={shared} onCheckedChange={setShared} />
      </label>
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
      <button type="submit" disabled={busy} className={cn(primaryButton, "w-full")}>
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {busy ? "Saving…" : "Save card"}
      </button>
    </form>
  );
}

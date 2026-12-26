/** Small shared building blocks for the wizard, More, Share, Settings and Checklist screens. */
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

export const inputClass =
  "h-11 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 disabled:opacity-60 sm:text-sm";

export const primaryButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50";
export const secondaryButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-semibold text-foreground disabled:opacity-50";
export const dangerButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-destructive/40 bg-card px-5 text-sm font-semibold text-destructive disabled:opacity-50";

/** Page title with an optional back link (to a trip screen). */
export function PageHeader({
  title,
  subtitle,
  back,
}: {
  title: string;
  subtitle?: ReactNode;
  back?: { tripId: string; label: string } | { href: "/"; label: string };
}) {
  return (
    <header className="px-5 pt-[calc(1rem+var(--safe-top))]">
      {back &&
        ("tripId" in back ? (
          <Link
            to="/trips/$tripId/more"
            params={{ tripId: back.tripId }}
            className="-ml-2 inline-flex min-h-11 items-center gap-1 px-2 text-sm font-medium text-muted-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden /> {back.label}
          </Link>
        ) : (
          <Link
            to="/"
            className="-ml-2 inline-flex min-h-11 items-center gap-1 px-2 text-sm font-medium text-muted-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden /> {back.label}
          </Link>
        ))}
      <h1 className="font-display text-3xl font-semibold tracking-tight">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
    </header>
  );
}

export function Section({
  title,
  description,
  children,
  className,
  id,
}: {
  title?: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      aria-labelledby={id}
      // Takes the keyboard when the button it was on goes away (see ConfirmButton).
      tabIndex={-1}
      className={cn(
        "rounded-2xl border border-border bg-card p-4 shadow-card outline-none",
        className,
      )}
    >
      {title && (
        // The margin keeps a heading that is linked to clear of the phone's clock.
        <h2 id={id} className="scroll-mt-[calc(var(--safe-top)+2rem)] text-base font-semibold">
          {title}
        </h2>
      )}
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      <div className={title || description ? "mt-3" : ""}>{children}</div>
    </section>
  );
}

export function Field({
  label,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  htmlFor: string;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-semibold">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/**
 * A button that asks before doing something hard to undo.
 * `onConfirm` may be async; the dialog stays open (busy) until it finishes.
 */
export function ConfirmButton({
  children,
  label,
  title,
  description,
  confirmLabel,
  onConfirm,
  className,
  destructive = true,
  disabled,
}: {
  children: ReactNode;
  /** Names a button that is only a picture. */
  label?: string;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  onConfirm: () => void | Promise<void>;
  className?: string;
  destructive?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  // Where the keyboard goes back to: the button, or the sheet or card it was in when it went.
  const button = useRef<HTMLButtonElement>(null);
  const around = useRef<HTMLElement | null>(null);
  return (
    <>
      <button
        ref={button}
        type="button"
        className={className}
        disabled={disabled}
        aria-label={label}
        onClick={() => {
          around.current =
            button.current?.closest<HTMLElement>("[role=dialog], section[tabindex]") ?? null;
          setOpen(true);
        }}
      >
        {children}
      </button>
      <AlertDialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <AlertDialogContent
          className="max-h-[calc(var(--page-height)-2rem)] max-w-[calc(var(--page-width)-2rem)] overflow-y-auto rounded-2xl sm:max-w-md"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            (button.current ?? around.current)?.focus({ preventScroll: true });
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              className={
                destructive
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : ""
              }
              onClick={async (event) => {
                event.preventDefault();
                setBusy(true);
                try {
                  await onConfirm();
                  setOpen(false);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Plain-words description of each role, used on Share and Join. */
export const ROLE_EXPLAINED = {
  owner:
    "Runs the group: can change everything, and add and remove people. The main admin also chooses the admins and can delete the trip.",
  editor: "Can change the plan, places and lists, and add comments.",
  viewer:
    "Sees everything, changes nothing. Can still comment, keep a personal list and copy the trip.",
} as const;

function roleLabel(role: "owner" | "editor" | "viewer"): string {
  return role === "owner" ? "Admin" : role === "editor" ? "Can edit" : "Can view";
}

export function RoleChip({
  role,
  main = false,
}: {
  role: "owner" | "editor" | "viewer";
  /** Of several admins, the one who chooses the others. */
  main?: boolean;
}) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2.5 py-0.5 text-[0.7rem] font-bold",
        role === "owner" && "bg-accent text-accent-foreground",
        role === "editor" && "bg-clay-soft text-clay",
        role === "viewer" && "bg-muted text-muted-foreground",
      )}
    >
      {main ? "Main admin" : roleLabel(role)}
    </span>
  );
}

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Link2 } from "lucide-react";
import { useState } from "react";
import { inputClass, primaryButton } from "@/components/more/ui";
import { RequireSignIn } from "@/components/RequireSignIn";
import { tokenFromInput } from "@/lib/invite-links";

export const Route = createFileRoute("/invites")({
  head: () => ({ meta: [{ title: "Invites · Wayfare" }] }),
  component: () => <RequireSignIn>{() => <Invites />}</RequireSignIn>,
});

function Invites() {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [problem, setProblem] = useState(false);

  return (
    <div className="mx-auto max-w-lg px-5 pt-[calc(1.25rem+env(safe-area-inset-top))]">
      <h1 className="font-display text-3xl font-semibold tracking-tight">Invites</h1>
      <div className="mt-6 rounded-2xl border border-dashed border-border px-6 py-8 text-center">
        <Link2 className="mx-auto size-8 text-muted-foreground" aria-hidden />
        <p className="mt-3 font-display text-xl font-semibold">Got a trip link?</p>
        <p className="mx-auto mt-2 max-w-xs text-sm text-muted-foreground">
          Friends invite you by sending a trip link. Open it on this phone, or paste it below.
        </p>
      </div>
      <form
        className="mt-5 space-y-3 rounded-2xl border border-border bg-card p-4 shadow-card"
        onSubmit={(e) => {
          e.preventDefault();
          const token = tokenFromInput(text);
          if (!token) {
            setProblem(true);
            return;
          }
          void navigate({ to: "/join/$token", params: { token } });
        }}
      >
        <label htmlFor="invite-link" className="block text-sm font-semibold">
          Invite link or code
        </label>
        <input
          id="invite-link"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setProblem(false);
          }}
          placeholder="https://…/join/…"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className={inputClass}
          aria-invalid={problem || undefined}
          aria-describedby={problem ? "invite-problem" : undefined}
        />
        {problem && (
          <p id="invite-problem" role="alert" className="text-sm text-destructive">
            That doesn&apos;t look like a Wayfare invite link.
          </p>
        )}
        <button type="submit" className={`${primaryButton} w-full`} disabled={!text.trim()}>
          Open invite
        </button>
      </form>
    </div>
  );
}

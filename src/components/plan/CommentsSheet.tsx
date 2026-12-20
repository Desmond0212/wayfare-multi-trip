import { Send, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTrip } from "@/components/trip/TripContext";
import { UserAvatar } from "@/components/UserAvatar";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import type { Stop } from "@/lib/model";

function when(ms: number): string {
  return new Date(ms).toLocaleString([], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Comments on one stop. Everyone on the trip, viewers too, can comment. */
export function CommentsSheet({
  stop,
  title,
  onClose,
}: {
  stop: Stop | null;
  title: string;
  onClose: () => void;
}) {
  const { trip, actions, me } = useTrip();
  const [body, setBody] = useState("");
  const comments = stop ? trip.comments.filter((c) => c.stopId === stop.id) : [];
  const isOwner = trip.myRole === "owner";

  return (
    <Sheet open={!!stop} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="bottom"
        className="mx-auto flex max-h-[90svh] max-w-xl flex-col rounded-t-3xl pb-safe"
      >
        <SheetHeader>
          <SheetTitle>Comments · {title}</SheetTitle>
          <SheetDescription>Everyone on this trip can read these.</SheetDescription>
        </SheetHeader>
        <ul className="mt-3 min-h-0 flex-1 space-y-3 overflow-y-auto px-4">
          {comments.length === 0 && (
            <li className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
              No comments yet. Ask the group or leave a tip.
            </li>
          )}
          {comments.map((comment) => {
            const author = trip.members.find((m) => m.userId === comment.userId);
            const mine = comment.userId === me.user.id;
            const name = mine ? "You" : (author?.name ?? "Former member");
            return (
              <li key={comment.id} className="flex gap-3">
                <UserAvatar
                  name={author?.name ?? name}
                  url={author?.avatarUrl ?? null}
                  className="size-8 text-[0.65rem]"
                />
                <div className="min-w-0 flex-1 rounded-2xl bg-secondary px-3 py-2">
                  <p className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">{name}</span>
                    <span>{when(comment.createdAt)}</span>
                  </p>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{comment.body}</p>
                </div>
                {(mine || isOwner) && (
                  <button
                    aria-label="Delete comment"
                    onClick={() => actions.removeComment(comment.id)}
                    className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <form
          className="flex items-end gap-2 border-t border-border px-4 py-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!stop || !body.trim()) return;
            actions.addComment({ stopId: stop.id }, body.trim());
            setBody("");
          }}
        >
          <label className="min-w-0 flex-1">
            <span className="sr-only">Write a comment</span>
            <Textarea
              value={body}
              maxLength={1000}
              rows={2}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write a comment"
              className="min-h-11"
            />
          </label>
          <button
            type="submit"
            aria-label="Send comment"
            disabled={!body.trim()}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"
          >
            <Send className="size-4" aria-hidden />
          </button>
        </form>
      </SheetContent>
    </Sheet>
  );
}

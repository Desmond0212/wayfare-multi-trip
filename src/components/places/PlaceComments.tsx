import { Send, Trash2 } from "lucide-react";
import { useKept } from "@/components/places/KeepTyping";
import { UserAvatar } from "@/components/UserAvatar";
import { useTrip } from "@/components/trip/TripContext";

function when(ms: number): string {
  return new Date(ms).toLocaleString([], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Comments on a place. Everyone on the trip, viewers included, can comment. */
export function PlaceComments({ placeId }: { placeId: string }) {
  const { trip, actions, me } = useTrip();
  const [text, setText] = useKept("comment", "");
  const comments = trip.comments.filter((c) => c.placeId === placeId);
  const member = (id: string) => trip.members.find((m) => m.userId === id);

  return (
    <section aria-labelledby={`comments-${placeId}`}>
      <h3 id={`comments-${placeId}`} className="text-sm font-semibold">
        Comments{" "}
        {comments.length > 0 && <span className="text-muted-foreground">({comments.length})</span>}
      </h3>
      <ul className="mt-2 space-y-3">
        {comments.map((comment) => {
          const author = member(comment.userId);
          const mine = comment.userId === me.user.id;
          return (
            <li key={comment.id} className="flex gap-2.5">
              <UserAvatar
                name={author?.name ?? "?"}
                url={author?.avatarUrl ?? null}
                className="size-8 text-[0.65rem]"
              />
              <div className="min-w-0 flex-1 rounded-2xl bg-muted px-3 py-2">
                <p className="text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    {mine ? "You" : (author?.name ?? "Former member")}
                  </span>{" "}
                  · {when(comment.createdAt)}
                </p>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{comment.body}</p>
              </div>
              {(mine || trip.myRole === "owner") && (
                <button
                  type="button"
                  aria-label="Delete comment"
                  onClick={() => actions.removeComment(comment.id)}
                  className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <form
        className="mt-3 flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const body = text.trim();
          if (!body) return;
          actions.addComment({ placeId }, body.slice(0, 1000));
          setText("");
        }}
      >
        <label className="min-w-0 flex-1">
          <span className="sr-only">Write a comment</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={1}
            maxLength={1000}
            placeholder="Add a comment…"
            className="block max-h-32 min-h-11 w-full resize-y rounded-2xl border border-input bg-card px-3 py-2.5 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
        <button
          type="submit"
          disabled={!text.trim()}
          aria-label="Send comment"
          className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"
        >
          <Send className="size-4" aria-hidden />
        </button>
      </form>
    </section>
  );
}

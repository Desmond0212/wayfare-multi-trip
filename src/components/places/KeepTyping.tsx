/**
 * Keeps what somebody is typing about a place when the phone is opened, closed or turned.
 *
 * The details then move from the sheet to the side pane or back, which starts them afresh. So the
 * screen holds the unsaved text here, above that switch. It's let go once they open another place,
 * close this one, save or cancel.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

type Values = Map<string, unknown>;
type TextField = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const Kept = createContext<Values | null>(null);

/** Goes around both the sheet and the pane. `of` is the open place. */
export function KeepTyping({ of, children }: { of: string | null; children: ReactNode }) {
  const [kept, setKept] = useState(() => ({ of, values: new Map() as Values }));
  if (kept.of !== of) setKept({ of, values: new Map() });
  return <Kept.Provider value={kept.values}>{children}</Kept.Provider>;
}

/** `useState` that picks up where it left off inside <KeepTyping>. Elsewhere it's just `useState`. */
export function useKept<T>(name: string, initial: T) {
  const values = useContext(Kept);
  const [value, setValue] = useState<T>(() =>
    values?.has(name) ? (values.get(name) as T) : initial,
  );
  useEffect(() => {
    values?.set(name, value);
  }, [values, name, value]);
  return [value, setValue] as const;
}

/** Lets go of everything whose name starts with this, so the next time starts clean. */
export function useForget() {
  const values = useContext(Kept);
  return useCallback(
    (start: string) => {
      for (const name of [...(values?.keys() ?? [])])
        if (name.startsWith(start)) values?.delete(name);
    },
    [values],
  );
}

/** What scrolls the fields: the sheet, or the pane beside the list. */
function scrollerOf(box: HTMLElement): HTMLElement | null {
  let at = box.parentElement;
  while (at && !/auto|scroll/.test(getComputedStyle(at).overflowY)) at = at.parentElement;
  return at;
}

/** Where they were in the fields: the one being typed in, or else the first one in sight. */
type Spot = { index: number; top: number; typing?: { cursor: number | null } };

/** Goes around the fields. The one being typed in is found again, with the cursor where it was. */
export function KeepField({ children }: { children: ReactNode }) {
  const values = useContext(Kept);
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const around = box.current;
    if (!values || !around) return;
    const scroller = scrollerOf(around);
    const fields = () => [...around.querySelectorAll<TextField>("input, textarea, select")];
    const topOf = (field: Element) =>
      scroller ? field.getBoundingClientRect().top - scroller.getBoundingClientRect().top : 0;

    let spot = values.get("field") as Spot | undefined;
    const field = spot && fields()[spot.index];
    if (field && spot?.typing) {
      const { cursor } = spot.typing;
      field.focus({ preventScroll: true });
      // Only text fields have a cursor to put back.
      if (cursor !== null && "setSelectionRange" in field) field.setSelectionRange(cursor, cursor);
      field.scrollIntoView?.({ block: "center" });
      // Where it is from now on, in case they stop typing and then turn the phone.
      spot = { index: spot.index, top: topOf(field) };
    } else {
      // A sheet puts the cursor in its first control. For a form that's the name, all selected:
      // one key would replace it. The box takes the focus instead.
      const first = around.querySelector("a, button, input, textarea, select");
      if (first?.matches("input, textarea, select") && around.closest("[role=dialog]"))
        around.focus({ preventScroll: true });
      if (scroller && field) scroller.scrollTop += topOf(field) - spot!.top;
    }

    // Noted as they scroll: once the phone is opened, the old sheet has already been laid out for
    // the new size and another field is at its top. Waiting for the frame leaves that one out.
    let at = scroller?.scrollTop;
    let frame = 0;
    const note = () => {
      if (!scroller || scroller.scrollTop === at) return;
      at = scroller.scrollTop;
      const all = fields();
      const index = all.findIndex((f) => topOf(f) >= 0 && topOf(f) < scroller.clientHeight);
      spot = index < 0 ? undefined : { index, top: topOf(all[index]!) };
    };
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(note);
    };
    scroller?.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      scroller?.removeEventListener("scroll", onScroll);
      const index = fields().findIndex((f) => f === document.activeElement);
      const left = fields()[index];
      if (left) {
        const cursor = "selectionStart" in left ? left.selectionStart : null;
        values.set("field", { index, top: 0, typing: { cursor } } satisfies Spot);
      } else if (spot) values.set("field", { index: spot.index, top: spot.top } satisfies Spot);
      else values.delete("field");
    };
  }, [values]);

  return (
    <div ref={box} tabIndex={-1} className="outline-none">
      {children}
    </div>
  );
}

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
type Spot = { index: number; typing: boolean; cursor: number | null; top: number };

/** Goes around the fields. The one being typed in is found again, with the cursor where it was. */
export function KeepField({ children }: { children: ReactNode }) {
  const values = useContext(Kept);
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const around = box.current;
    if (!values || !around) return;
    const fields = () => [...around.querySelectorAll<TextField>("input, textarea, select")];
    const topIn = (field: Element, scroller: Element) =>
      field.getBoundingClientRect().top - scroller.getBoundingClientRect().top;

    const spot = values.get("field") as Spot | undefined;
    const field = spot && fields()[spot.index];
    if (field && spot.typing) {
      field.focus({ preventScroll: true });
      // Only text fields have a cursor to put back.
      if (spot.cursor !== null && "setSelectionRange" in field)
        field.setSelectionRange(spot.cursor, spot.cursor);
      field.scrollIntoView?.({ block: "center" });
    } else {
      // A sheet puts the cursor in its first control. For a form that's the name, all selected:
      // one key would replace it. The box takes the focus instead.
      const first = around.querySelector("a, button, input, textarea, select");
      if (first?.matches("input, textarea, select") && around.closest("[role=dialog]"))
        around.focus({ preventScroll: true });
      const scroller = field && scrollerOf(around);
      if (scroller) scroller.scrollTop += topIn(field, scroller) - spot.top;
    }

    return () => {
      const all = fields();
      const typing = all.findIndex((f) => f === document.activeElement);
      const scroller = scrollerOf(around);
      const inSight = (f: Element) => {
        const top = scroller ? topIn(f, scroller) : -1;
        return top >= 0 && top < scroller!.clientHeight;
      };
      const index = typing >= 0 ? typing : all.findIndex(inSight);
      const left = all[index];
      if (!left) return void values.delete("field");
      values.set("field", {
        index,
        typing: typing >= 0,
        cursor: "selectionStart" in left ? left.selectionStart : null,
        top: scroller ? topIn(left, scroller) : 0,
      } satisfies Spot);
    };
  }, [values]);

  return (
    <div ref={box} tabIndex={-1} className="outline-none">
      {children}
    </div>
  );
}

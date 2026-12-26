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

/** Goes around the fields. The one being typed in is found again, with the cursor where it was. */
export function KeepField({ children }: { children: ReactNode }) {
  const values = useContext(Kept);
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const around = box.current;
    if (!values || !around) return;
    const fields = () => [...around.querySelectorAll<TextField>("input, textarea, select")];
    const last = values.get("field") as { index: number; cursor: number | null } | undefined;
    const field = last && fields()[last.index];
    if (field) {
      field.focus({ preventScroll: true });
      // Only text fields have a cursor to put back.
      if (last.cursor !== null && "setSelectionRange" in field)
        field.setSelectionRange(last.cursor, last.cursor);
      field.scrollIntoView?.({ block: "center" });
    }
    return () => {
      const index = fields().findIndex((f) => f === document.activeElement);
      const left = fields()[index];
      if (left)
        values.set("field", {
          index,
          cursor: "selectionStart" in left ? left.selectionStart : null,
        });
      else values.delete("field");
    };
  }, [values]);

  return <div ref={box}>{children}</div>;
}

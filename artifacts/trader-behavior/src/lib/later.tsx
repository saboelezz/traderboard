import { createContext, Suspense, useContext, useLayoutEffect, useState, type ComponentType, type ReactNode } from "react";

const Sign = createContext<ReactNode>(null);
/** Around parts that load later: what stands in their place until they have come. */
export const Meanwhile = ({ show = null, children }: { show?: ReactNode; children: ReactNode }) => <Sign.Provider value={show}><Suspense fallback={show}>{children}</Suspense></Sign.Provider>;

/** Until the device has a line again. */
const online = () => new Promise<void>(go => window.addEventListener("online", () => go(), { once: true }));

/**
 * A part of the site that loads when it is first drawn. React's own `lazy` does the same, but once the waiting sign stands it keeps it for
 * at least 0.3 s, even if the file comes a moment later. Here the part is drawn as soon as it is there, on a fast line at once.
 */
export function later<P extends object = {}>(load: () => Promise<{ default: ComponentType<P> }>): ComponentType<P> {
  let Here: ComponentType<P> | undefined, coming: Promise<void> | undefined;
  // Nothing comes when a new version of the site is about to load (main.tsx): the sign stays until then. Without a line it stays until the
  // line is back, and the part is asked for again. Any other failure is passed on.
  const again = () => { coming = undefined; return bring(); };
  const bring = (): Promise<void> => (coming ??= load().then(m => (m ? void (Here = m.default) : new Promise<void>(() => {})), err => {
    if (!navigator.onLine) return online().then(again);
    coming = undefined;
    throw err;
  }));
  return function Later(props: P) {
    const [, draw] = useState({}), missing = !Here, sign = useContext(Sign);
    if (missing) bring().catch(() => { /* passed on below */ });
    useLayoutEffect(() => {
      if (!missing) return;
      let gone = false;
      bring().then(() => { if (!gone) draw({}); }, err => { if (!gone) draw(() => { throw err; }); });
      return () => { gone = true; };
    }, [missing]);
    return Here ? <Here {...props} /> : sign;
  };
}

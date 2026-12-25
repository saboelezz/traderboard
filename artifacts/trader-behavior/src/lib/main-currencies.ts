import { useSyncExternalStore } from "react";
import { placed, threeOf, type CurCode } from "./currencies.ts";

/** The three currencies in the menu at the top. The customer chooses them in Settings; they are kept on this device. */
const KEY = "tb_main_cur";
let main = (() => { try { return threeOf(localStorage.getItem(KEY)); } catch { return threeOf(null); /* private mode */ } })();
const watchers = new Set<() => void>();
export const useMainCurrencies = (): CurCode[] => useSyncExternalStore(f => { watchers.add(f); return () => { watchers.delete(f); }; }, () => main);
export function setMainCurrency(place: number, code: CurCode): void {
  main = placed(main, place, code);
  try { localStorage.setItem(KEY, main.join(",")); } catch { /* private mode */ }
  watchers.forEach(f => f());
}

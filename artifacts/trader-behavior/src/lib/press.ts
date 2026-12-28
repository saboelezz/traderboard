import type { MouseEvent } from "react";

export const OWN = "a,button,input,select,textarea,label,summary,[role=dialog]";
/**
 * A whole row or card opens what it is about: `<tr {...press(() => go("/trade/7"))}>`. Its own links, buttons and
 * fields keep doing their own thing, and marking text with the mouse opens nothing. It always holds a link to the
 * same place as well, for the keyboard.
 */
export const press = (go: () => void) => ({
  "data-press": "",
  onClick: (e: MouseEvent<HTMLElement>) => {
    const at = e.target as Element;
    // What a pop-up inside it is asked reaches here too, though it stands elsewhere on the page.
    if (!e.currentTarget.contains(at) || at.closest(OWN) || window.getSelection()?.toString()) return;
    go();
  },
});

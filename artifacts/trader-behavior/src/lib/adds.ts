/** Whether a click adds to what is chosen: with Ctrl, ⌘ or Shift held, and always by touch, where there is no such key. */
export const adds = (e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) => e.ctrlKey || e.metaKey || e.shiftKey || matchMedia("(hover: none)").matches;

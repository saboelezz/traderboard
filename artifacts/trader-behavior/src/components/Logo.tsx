import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * The TraderBoard logo: a rook standing on a chessboard. Trading is a game of moves, and this is
 * the board where you study yours. The same drawing is in public/favicon.svg, public/logo.svg and
 * public/icons. The page colours are `brand` and `brand-cream` in index.css.
 */
const ROOK = "M9.7 5.7h2.55v2.2h2.47V5.7h2.56v2.2h2.47V5.7h2.55v4.35l-1.55 1.4h-9.5L9.7 10.05zM11.87 12.65h8.26l.88 6.75c.1.75.35 1.3.75 1.9l.54.9v.3H9.7v-.3l.54-.9c.4-.6.65-1.15.75-1.9zM9.1 23.7h13.8l.8.7v2.05H8.3V24.4z";
/** The light squares of a 4 by 4 board. */
const SQUARES = "M0 0h8v8h-8zM16 0h8v8h-8zM8 8h8v8h-8zM24 8h8v8h-8zM0 16h8v8h-8zM16 16h8v8h-8zM8 24h8v8h-8zM24 24h8v8h-8z";
/** The name drawn as two shapes, thick "Trader" and light "Board" (Smooch Sans, SIL Open Font License), so it needs no extra font.
 * The T is drawn as the rook itself (crown, collar and foot), so the name and the mark belong together. */
const TRADER = "M0.2 -3h7.7V5.5h6.4V-3h7.7V5.5h6.4V-3H36.1V13L31.6 17.2H4.7L.2 13ZM8.2 21H28.1V25.6H25L26 58Q26.4 61.5 29.5 63.6V70H6.8V63.6Q9.9 61.5 10.3 58L11.3 25.6H8.2ZM37.6 70V23H48.2L49.5 27.9Q50.9 25.1 53.6 23.6Q56.2 22.2 58.5 22.2Q61.3 22.2 62.8 22.4Q64.3 22.7 65 23.2L64.4 34.5Q63.4 34.2 61.6 33.9Q59.7 33.7 57.4 33.7Q54.9 33.7 52.9 35.2Q50.8 36.7 50.6 40.1V70ZM79.7 70Q75.6 70 73.8 68.7Q72 67.4 71.5 64.5Q71 61.5 71 56.8V35Q71 31.1 72.1 28.4Q73.2 25.8 75.8 24.4Q78.4 23 82.9 23H104.5V70H91.5V33.4H87Q85.8 33.4 85.2 33.8Q84.5 34.2 84.3 35Q84 35.8 84 37.2V55.3Q84 57.3 84.3 58.2Q84.6 59.1 85.2 59.4Q85.9 59.6 87.1 59.6H90L88.7 70ZM122.9 70Q119 70 116.9 69.2Q114.7 68.3 113.9 65.7Q113.1 63.1 113.1 58V34.1Q113.1 30.2 114.4 27.8Q115.7 25.4 118.4 24.2Q121 23 125 23H133.6V7.3H146.6V70ZM133.6 59.6V33.4H129.2Q127.5 33.4 126.8 34.1Q126.1 34.9 126.1 36.8V55.6Q126.1 58.4 126.9 59Q127.6 59.6 129.4 59.6ZM171.5 70.5Q164.6 70.5 161 68.9Q157.4 67.3 156.1 64.5Q154.8 61.7 154.8 58.3V34.6Q154.8 31.1 156.1 28.3Q157.4 25.6 161 24Q164.6 22.4 171.7 22.4Q177.8 22.4 181.5 23.9Q185.1 25.4 186.7 28.1Q188.3 30.8 188.3 34.4V42.9L175.3 43.8V36.8Q175.3 35.4 174.6 33.9Q173.8 32.4 171.6 32.4Q169.3 32.4 168.6 33.9Q167.8 35.4 167.8 36.8V55.8Q167.8 57.2 168.6 58.5Q169.3 59.9 171.4 59.9Q173.8 59.9 174.6 58.5Q175.3 57.2 175.3 55.6V53.1L188.3 52.2V58.3Q188.3 61.9 186.7 64.7Q185.1 67.4 181.5 69Q177.8 70.5 171.5 70.5ZM156.3 49V42.2H188.3V49ZM196.5 70V23H207.1L208.4 27.9Q209.8 25.1 212.5 23.6Q215.1 22.2 217.4 22.2Q220.2 22.2 221.7 22.4Q223.2 22.7 223.9 23.2L223.3 34.5Q222.3 34.2 220.5 33.9Q218.6 33.7 216.3 33.7Q213.8 33.7 211.8 35.2Q209.7 36.7 209.5 40.1V70Z";
const BOARD_WORD = "M232.8 70V8H249Q253.2 8 255.7 8.8Q258.1 9.6 259.1 11.8Q260.2 14 260.2 18.2V23.7Q260.2 27.2 259.1 29.7Q258 32.3 256.4 33.6Q254.7 35 253 35.3L253.1 35.4Q256 35.8 257.8 37.2Q259.5 38.7 260.3 40.9Q261.1 43.1 261.1 46.1V57.9Q261.1 62.4 260.2 65Q259.4 67.7 256.9 68.8Q254.4 70 249.7 70ZM238 65.9H248.2Q250.8 65.9 252.5 65.3Q254.2 64.8 255 63Q255.8 61.1 255.8 57.3V45.5Q255.8 41.3 253.2 39.5Q250.6 37.8 246.7 37.8H238ZM238 33.7H247.8Q249.5 33.7 251.2 32.8Q252.9 32 254 29.9Q255.1 27.8 255.1 23.9V20.3Q255.1 17.1 254.7 15.2Q254.3 13.4 252.8 12.6Q251.2 11.8 247.9 11.8H238ZM286.8 70.4Q281.2 70.4 278.3 68.8Q275.4 67.2 274.4 64.7Q273.4 62.2 273.4 59.7V33.2Q273.4 30.6 274.4 28.1Q275.4 25.7 278.5 24.1Q281.5 22.5 287.5 22.5Q293.2 22.5 296.2 24Q299.2 25.6 300.4 28Q301.5 30.5 301.5 33.2V58.5Q301.5 61.7 300.3 64.4Q299.1 67.1 296 68.8Q292.8 70.4 286.8 70.4ZM286.8 66.3Q291.5 66.3 294 64.3Q296.5 62.4 296.5 58.1V34Q296.5 30.2 294.1 28.3Q291.6 26.4 287.4 26.4Q283.3 26.4 280.9 28.3Q278.4 30.2 278.4 34V58.8Q278.4 62.6 280.8 64.5Q283.2 66.3 286.8 66.3ZM321.9 70Q318.4 70 316.8 69Q315.2 68 314.9 65.2Q314.6 62.5 314.6 57.3V32.3Q314.6 28.4 315.4 26.4Q316.2 24.4 318.5 23.7Q320.8 23 325.3 23H342.7V70H337.7V27.1H325Q322.2 27.1 321.1 27.8Q319.9 28.5 319.8 30.1Q319.6 31.8 319.6 34.7V58.5Q319.6 61.6 319.9 63.2Q320.2 64.8 321.2 65.3Q322.2 65.9 324.3 65.9H334.6L333.9 70ZM357.2 70V23H361.2L361.7 27.9Q363.3 25.3 366 23.8Q368.6 22.4 371.5 22.4Q373.9 22.4 375.2 22.7Q376.5 23 377.6 23.5L377.4 27.9Q376.1 27.4 374.7 27.1Q373.3 26.8 371.2 26.8Q368 26.8 365.7 28.4Q363.4 30.1 362.2 32.9V70ZM394.2 70Q391.1 70 389.4 69.3Q387.7 68.7 387.2 66.4Q386.6 64.1 386.6 59.4V32.1Q386.6 28.4 387.4 26.4Q388.2 24.4 390.4 23.7Q392.5 23 396.7 23H409.7V7.1H414.7V70ZM409.7 65.9V27.1H397.2Q393.7 27.1 392.7 28.1Q391.6 29.1 391.6 32.6V60.1Q391.6 63.9 392.6 64.9Q393.6 65.9 396.4 65.9Z";
/** The box around the name, and its shape: width over height. The crown stands above the other letters, by CROWN of the height. */
const NAME_BOX = "0 -4 417 75", NAME_SHAPE = 417 / 75, CROWN = 10 / 75;

/** The rook on its board. */
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={cn("shrink-0", className)} xmlns="http://www.w3.org/2000/svg">
      <clipPath id={id}><rect width="32" height="32" rx="7.5" /></clipPath>
      <g clipPath={`url(#${id})`}><rect width="32" height="32" fill="#15294F" /><path d={SQUARES} fill="#29457C" /></g>
      <path d={ROOK} fill="#F1EDE3" />
      {/* A thin edge, so the board stands out on a navy page too. */}
      <rect x=".4" y=".4" width="31.2" height="31.2" rx="7.1" fill="none" stroke="#ffffff" strokeOpacity=".22" strokeWidth=".8" />
    </svg>
  );
}

/** The same logo as one drawing, for reports saved as files. */
export const logoSvg = (ink: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -1 202 34" width="202" height="34" role="img" aria-label="TraderBoard"><clipPath id="tb-r"><rect width="32" height="32" rx="7.5"/></clipPath><g clip-path="url(#tb-r)"><rect width="32" height="32" fill="#15294F"/><path d="${SQUARES}" fill="#29457C"/></g><path d="${ROOK}" fill="#F1EDE3"/><svg x="41.6" y="-0.32" width="${28.8 * NAME_SHAPE}" height="28.8" viewBox="${NAME_BOX}"><path d="${TRADER + BOARD_WORD}" fill="${ink}"/></svg></svg>`;

/** The logo with the name beside it, in the text colour around it. */
export function Logo({ size = 28, className }: { size?: number; className?: string }) {
  const height = size * 0.9;
  return (
    <span className={cn("inline-flex shrink-0 items-center", className)} style={{ gap: size * 0.3 }} dir="ltr" role="img" aria-label="TraderBoard">
      <LogoMark size={size} />
      {/* The letters, not the crown, are centred on the mark. */}
      <svg height={height} width={height * NAME_SHAPE} viewBox={NAME_BOX} style={{ marginTop: -height * CROWN }} aria-hidden="true" className="shrink-0"><path d={TRADER + BOARD_WORD} fill="currentColor" /></svg>
    </span>
  );
}

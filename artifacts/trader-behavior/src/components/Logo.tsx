import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import goldRook from "@/assets/rook-board-gold.webp";
import boardRook from "@/assets/rook-board.webp";
import standingGold from "@/assets/rook-logo-gold.webp?inline";
import standing from "@/assets/rook-logo.webp?inline";
import ivoryRook from "@/assets/rook.webp";
import { cn } from "@/lib/utils";

/**
 * The TraderBoard logo: a rook standing on a chessboard. Trading is a game of moves, and this is
 * the board where you study yours. The rook is a picture of a 3D model: scripts/rook.mjs draws it, for here, for index.html
 * and for public/favicon.svg, public/logo.svg and public/icons. The page colours are `brand` and `brand-cream` in index.css.
 */
/** The outline of the rook as it stands before the visitor, for its shadow. */
export const ROOK = "M23.66 26.45L23.66 24.88Q23.66 24.33 23.1 24.22L22.56 24.16L22.56 23.91Q23.1 23.78 23.1 23.31Q23.1 22.81 22.44 22.74L22.04 22.68Q20.71 21.27 20.21 18.29Q19.93 16.09 19.96 13.89L20.27 13.8Q20.99 13.7 20.99 13.32Q20.99 12.95 20.36 12.85L20.36 12.63Q20.71 11.93 22.15 11.3L22.28 11.14L22.44 5.65L20.16 5.65L20.16 8.16L18.28 8.16L18.28 5.65L13.72 5.65L13.72 8.16L11.84 8.16L11.84 5.65L9.56 5.65L9.72 11.14L9.85 11.3Q11.29 11.93 11.64 12.63L11.64 12.85Q11.01 12.95 11.01 13.32Q11.01 13.7 11.73 13.8L12.04 13.89Q12.07 16.09 11.79 18.29Q11.29 21.27 9.96 22.68L9.56 22.74Q8.9 22.81 8.9 23.31Q8.9 23.78 9.44 23.91L9.44 24.16L8.9 24.22Q8.34 24.33 8.34 24.88L8.34 26.45z";
/** The light squares of a 4 by 4 board. */
const SQUARES = "M0 0h8v8h-8zM16 0h8v8h-8zM8 8h8v8h-8zM24 8h8v8h-8zM0 16h8v8h-8zM16 16h8v8h-8zM8 24h8v8h-8zM24 24h8v8h-8z";
/** The name drawn as two shapes, thick "Trader" and light "Board" (Philosopher, SIL Open Font License), so it needs no extra font. */
const TRADER = "M23.2 100V38.5H16.1Q10.8 38.5 7.7 41.1Q4.6 43.8 4.6 50.5H1.6V42Q1.6 40 2.3 38.1Q3 36.3 4.8 35.1Q6.7 34 10.1 34H57.1V38.5H36.2V100ZM60 100V66Q60 61.5 58.8 58.8Q57.6 56 53.1 56H52.1V53H62Q65.4 53 67.3 53.8Q69.3 54.7 70.4 56.7Q72.2 55.1 75.3 53.5Q78.5 52 83 52Q87.3 52 90.1 54Q91.8 55.2 92.7 56.9Q93.5 58.6 93.5 58.5L88.4 62.4Q87.7 61.5 86.6 60.5Q85.7 59.7 84.5 59.1Q83.2 58.5 81.5 58.5Q78.3 58.5 76.1 59.4Q73.9 60.3 72.6 61.6L72.8 63.1Q72.9 63.8 73 64.7Q73 65.5 73 66.4V100ZM113.7 101Q105.4 101 101.1 97.2Q96.7 93.5 96.7 87.5Q96.7 82.7 99 79.3Q101.2 76 107.1 74.2Q113 72.5 123.7 72.5H125.2Q125.2 63.5 122.7 60Q120.2 56.5 115.7 56.5Q112.3 56.5 109.6 58.2Q106.9 59.9 105.7 65.5H100.2Q100.2 62.9 100.6 60.2Q100.9 57.5 102.7 55.5Q104.5 53.5 108.7 52.8Q112.8 52 117.7 52Q127.5 52 132.9 57.2Q138.2 62.4 138.2 73V100H129.7L126.2 95.5H125.7Q125.2 96.3 124.5 97Q123.7 97.7 122.9 98.3Q121.5 99.4 119.2 100.2Q116.9 101 113.7 101ZM116.7 96Q119 96 120.6 95Q122.1 94 123.2 92.8Q124.5 91.4 125.2 89.5V77H123.7Q116.5 77 113.4 79.6Q110.2 82.2 110.2 87.5Q110.2 91.7 112 93.8Q113.7 96 116.7 96ZM168.1 101Q161.1 101 156.4 97.8Q151.8 94.5 149.4 88.9Q147.1 83.3 147.1 76.5Q147.1 69.6 149.4 64Q151.8 58.5 156.6 55.2Q161.4 52 168.6 52Q171 52 172.9 52.5Q174.9 53 176.3 53.5Q177.8 54.2 179.1 55V47Q179.1 42.5 177.9 39.8Q176.6 37 172.1 37H171.1V34H183.1Q188.4 34 190.2 36.8Q192.1 39.6 192.1 47V100H183.6L180.1 95.5H179.6Q179.1 96.3 178.4 97Q177.6 97.7 176.8 98.3Q175.4 99.4 173.2 100.2Q171.1 101 168.1 101ZM170.1 96.5Q172.4 96.5 174.1 95.5Q175.7 94.5 176.8 93.3Q177.5 92.6 178.1 91.8Q178.6 91 179.1 90V59.5Q178.1 58.7 176.7 58Q175.6 57.5 174.1 57Q172.5 56.5 170.6 56.5Q166.9 56.5 164.7 59.1Q162.5 61.7 161.6 66.2Q160.6 70.7 160.6 76.5Q160.6 82.2 161.5 86.8Q162.4 91.3 164.5 93.9Q166.6 96.5 170.1 96.5ZM224.8 101Q217.8 101 212.6 97.8Q207.4 94.6 204.6 89Q201.8 83.5 201.8 76.5Q201.8 68.5 204.7 63Q207.6 57.6 212.6 54.8Q217.6 52 223.8 52Q230 52 235 54.5Q240 57 242.9 61.5Q245.8 66 245.8 72Q245.8 73.1 245.8 74.2Q245.7 75.4 245.6 76.3L245.4 78.3H215.3Q215.3 88.2 218.4 92.3Q221.4 96.5 226.3 96.5Q231.5 96.5 234.8 94.1Q238 91.7 240.6 88.2L243.7 90.5Q242.3 92.7 240 95.2Q237.6 97.6 234 99.3Q230.3 101 224.8 101ZM215.3 73.8H232.3Q232.3 63.9 230 60.2Q227.6 56.5 223.8 56.5Q221.6 56.5 219.7 58.1Q217.7 59.7 216.5 63.4Q215.3 67.2 215.3 73.8ZM257 100V66Q257 61.5 255.8 58.8Q254.6 56 250.1 56H249.1V53H259Q262.4 53 264.4 53.8Q266.3 54.7 267.4 56.7Q269.2 55.1 272.4 53.5Q275.5 52 280 52Q284.3 52 287.1 54Q288.8 55.2 289.6 56.9Q290.5 58.6 290.5 58.5L285.4 62.4Q284.7 61.5 283.6 60.5Q282.7 59.7 281.5 59.1Q280.2 58.5 278.5 58.5Q275.3 58.5 273.1 59.4Q270.9 60.3 269.6 61.6L269.8 63.1Q269.9 63.8 270 64.7Q270 65.5 270 66.4V100Z";
const BOARD_WORD = "M302.6 100V46Q302.6 41.5 301.4 38.8Q300.1 36 295.6 36H293.6V34H319.6Q323.5 34 328.1 34.6Q332.8 35.2 337 37Q341.2 38.7 343.9 42.2Q346.6 45.7 346.6 51.5Q346.6 56 343.5 59.8Q340.4 63.7 333.6 66Q340.1 67 343.7 69.2Q347.3 71.5 348.7 74.7Q350.1 77.9 350.1 82Q350.1 87.6 347.6 91.2Q345.1 94.7 341.1 96.6Q337 98.5 332.1 99.2Q327.3 100 322.6 100ZM311.6 64.5H321.1Q325.1 64.5 328.8 63Q332.4 61.5 334.8 58.5Q337.1 55.5 337.1 51Q337.1 46.2 334.2 43.2Q331.4 40.2 327.2 38.8Q323.1 37.5 319.1 37.5Q317.2 37.5 315.1 37.8Q313.1 38.1 311.6 38.5ZM321.1 96.5Q330.2 96.5 335.1 92.9Q340.1 89.3 340.1 82.5Q340.1 75.7 335.3 72.1Q330.5 68.5 321.1 68.5H311.6V95.1Q316.4 96.5 321.1 96.5ZM380.7 101Q373.7 101 368.8 97.7Q363.9 94.4 361.3 88.8Q358.7 83.2 358.7 76.5Q358.7 69.7 361.3 64.2Q363.9 58.6 368.8 55.3Q373.7 52 380.7 52Q387.7 52 392.6 55.3Q397.5 58.6 400.1 64.2Q402.7 69.7 402.7 76.5Q402.7 83.2 400.1 88.8Q397.5 94.4 392.6 97.7Q387.7 101 380.7 101ZM380.7 97Q384.5 97 387.3 94.2Q390.1 91.5 391.6 86.8Q393.2 82.2 393.2 76.5Q393.2 70.7 391.6 66.1Q390.1 61.5 387.3 58.8Q384.5 56 380.7 56Q377 56 374.1 58.8Q371.3 61.5 369.8 66.1Q368.2 70.7 368.2 76.5Q368.2 82.2 369.8 86.8Q371.3 91.5 374.1 94.2Q377 97 380.7 97ZM425.6 101Q423.5 101 421 100.3Q418.6 99.7 416.3 98.1Q414 96.5 412.5 93.8Q411.1 91.1 411.1 87Q411.1 81.5 414.6 78.5Q418.2 75.5 424 74.2Q429.9 73 436.6 73H439.6Q439.6 66 438.2 62.3Q436.8 58.7 434.4 57.3Q432.1 56 429.1 56Q424.9 56 422 57.8Q419.2 59.6 418.1 64.5H413.6Q413.6 61.9 413.9 59.6Q414.2 57.4 416.1 55.5Q418 53.6 422.3 52.8Q426.6 52 431.1 52Q434.5 52 437.6 52.8Q440.8 53.6 443.2 55.8Q445.7 57.9 447.1 62Q448.6 66.2 448.6 73V100H443.6L440.1 95.5H439.6Q438.1 97.4 434.7 99.2Q431.3 101 425.6 101ZM430.1 96.5Q433.8 96.5 435.9 94.7Q438.1 92.8 439.6 90.5V77H436.6Q429.1 77 424.8 79.8Q420.6 82.5 420.6 87Q420.6 91.9 423.5 94.2Q426.4 96.5 430.1 96.5ZM463.3 100V65Q463.3 60.5 462.1 57.8Q460.8 55 456.3 55H455.3V53H463.3Q467.1 53 469.1 54.1Q471 55.2 471.8 57.5H472.3Q473.8 55.6 476.8 53.8Q479.8 52 484.3 52Q485.8 52 487.5 52.3Q489.2 52.7 490.3 53.5Q491.4 54.3 492.2 55.4Q493 56.5 493.8 58L489.8 61Q488.7 59.5 486.6 58.8Q484.4 58 481.8 58Q478.8 58 476.3 59.3Q473.8 60.7 472.3 63V100ZM516.8 101Q510.8 101 506.8 97.7Q502.8 94.4 500.8 88.8Q498.8 83.2 498.8 76.5Q498.8 69.7 500.9 64.2Q502.9 58.6 507.1 55.3Q511.3 52 517.8 52Q522 52 525 53Q528 53.9 530.3 55V46Q530.3 41.5 529.1 38.8Q527.8 36 523.3 36H521.3V34H530.3Q533.8 34 535.8 34.9Q537.7 35.8 538.5 38.4Q539.3 41 539.3 46V100H534.3L530.8 95.5H530.3Q528.7 97.4 525.8 99.2Q522.9 101 516.8 101ZM519.8 97Q524.4 97 526.5 95.1Q528.7 93.2 530.3 91V59Q528 57.9 525.5 57Q523.1 56 520.8 56Q516.3 56 513.6 58.8Q510.8 61.5 509.6 66.1Q508.3 70.7 508.3 76.5Q508.3 82.2 509.5 86.8Q510.7 91.5 513.2 94.2Q515.8 97 519.8 97Z";
/** The gold square that ends the name: the square a move lands on. */
const MOVE = "M551 85h15v15h-15z";
/** The box around the name, and its shape: width over height. */
const NAME_BOX = "0 33 566 69", NAME_SHAPE = 566 / 69;

/** Where the light is, along the name: 0 = the first letter, 1 = the square's own place at the end, below 0 = the rook. */
const along = (x: number) => (x - 7.5) / 551;
const ROOK_AT = -0.15;
/** Each letter by itself, with its middle: [shapes in the drawing, middle]. */
const LETTERS = (shapes => [[1, 29], [1, 73], [2, 117], [2, 170], [2, 224], [1, 270], [3, 322], [2, 381], [2, 430], [1, 474], [2, 519]].map(([n, x]) => ({ c: along(x), d: "M" + shapes.splice(0, n).join("M") })))((TRADER + BOARD_WORD).split("M").slice(1));

/** The rook on a slanted board, inside an SVG drawing: `width` across, the middle of its foot at x, y. It brings its own shadow, which falls to the right; `bare` leaves it out. */
export const Rook = ({ x = 0, y = 0, width, gold, bare }: { x?: number; y?: number; width: number; gold?: boolean; bare?: boolean }) => bare
  ? <image href={ivoryRook} x={x - width / 2} y={y - width * 1.3285} width={width} height={width * 1.5918} />
  : <image href={gold ? goldRook : boardRook} {...rookBox(x, y, width)} />;
export const rookBox = (x: number, y: number, width: number) => ({ x: x - width * 0.5769, y: y - width * 1.3293, width: width * 2.2115, height: width * 1.8812 });
export { boardRook };

/** Where the rook stands before the logo's board. */
const STANDS = { x: 8, y: 4, width: 16, height: 24 };

/** The rook on its board, with its shadow across the squares. */
export function LogoMark({ size = 28, className }: { size?: number | string; className?: string }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={cn("logo-piece logo-mark shrink-0", className)} style={{ "--c": ROOK_AT } as CSSProperties} xmlns="http://www.w3.org/2000/svg">
      <clipPath id={id}><rect width="32" height="32" rx="7.5" /></clipPath>
      <linearGradient id={`${id}f`} gradientUnits="userSpaceOnUse" x1="0" y1="26.4" x2="0" y2="5.7"><stop stopColor="#040a18" stopOpacity=".95" /><stop offset="1" stopColor="#040a18" stopOpacity=".45" /></linearGradient>
      <g clipPath={`url(#${id})`}><rect width="32" height="32" fill="#15294F" /><path d={SQUARES} fill="#29457C" /><path d={ROOK} fill={`url(#${id}f)`} className="logo-rook-fall" /></g>
      {/* The rook with the light on its left, over it the same rook with the light on its right, and over both the gold one. */}
      <g className="logo-rook"><image href={standing} {...STANDS} /><image href={standing} {...STANDS} transform="matrix(-1 0 0 1 32 0)" className="logo-rook-turned" /><image href={standingGold} {...STANDS} className="logo-rook-gold" /></g>
      {/* A thin edge, so the board stands out on a navy page too. */}
      <rect x=".4" y=".4" width="31.2" height="31.2" rx="7.1" fill="none" stroke="#ffffff" strokeOpacity=".22" strokeWidth=".8" />
    </svg>
  );
}

/** The same logo as one drawing, for reports saved as files. */
export const logoSvg = (ink: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -1 214 38" width="214" height="38" role="img" aria-label="TraderBoard Beta"><clipPath id="tb-r"><rect width="32" height="32" rx="7.5"/></clipPath><g clip-path="url(#tb-r)"><rect width="32" height="32" fill="#15294F"/><path d="${SQUARES}" fill="#29457C"/></g><image href="${standing}" x="8" y="4" width="16" height="24"/><svg x="41.6" y="5.6" width="${20.8 * NAME_SHAPE}" height="20.8" viewBox="${NAME_BOX}"><path d="${TRADER + BOARD_WORD}" fill="${ink}"/><path d="${MOVE}" fill="#96691A"/></svg><text x="${41.6 + 20.8 * NAME_SHAPE}" y="36.1" text-anchor="end" font-family="system-ui,sans-serif" font-weight="600" font-size="10" fill="#96691A">Beta</text></svg>`;

/** Where the light is: running by itself, under the mouse or finger (see `along`), or at rest. */
type Go = "run" | number | null;

const Name = ({ className, children }: { className?: string; children: (d: string) => ReactNode }) => (
  <svg viewBox={NAME_BOX} aria-hidden="true" className={cn("shrink-0 overflow-visible", className)} style={{ height: "1em", width: `${NAME_SHAPE}em` }}>
    {LETTERS.map(({ c, d }) => <g key={c} className="logo-piece" style={{ "--c": c } as CSSProperties}>{children(d)}</g>)}
  </svg>
);

/** The logo with the name beside it: letters in the text colour around it, then a gold square ("THE NAME" in index.css). On a light page add `logo-paper`.
    The square is the light: it goes with the mouse or the finger, and once a minute by itself. The rook and the letters it passes rise, and every shadow
    falls away from it. At rest it unfolds into "Beta", for as long as the site is a beta version. */
export function Logo({ size = 28, className }: { size?: number; className?: string }) {
  const [go, setGo] = useState<Go>(null), still = useRef(0), word = useRef<HTMLSpanElement>(null);
  const rest = (ms: number) => { clearTimeout(still.current); still.current = window.setTimeout(() => setGo(now => now === "run" ? now : null), ms); };
  const follow = (e: { clientX: number }) => {
    const box = word.current!.getBoundingClientRect();
    setGo(Math.min(1, Math.max(ROOK_AT, along((e.clientX - box.left) / box.width * 566))));
    rest(1500);
  };
  useEffect(() => {
    const run = () => setGo(now => now ?? "run"), first = setTimeout(run, 3000), every = setInterval(run, 60_000);
    // A finger hides what it touches, so sliding close by counts too, wherever the slide began.
    const slide = (e: TouchEvent) => {
      const finger = e.touches[0], box = word.current!.parentElement!.getBoundingClientRect();
      if (finger.clientX > box.left - 32 && finger.clientX < box.right + 32 && finger.clientY > box.top - 32 && finger.clientY < box.bottom + 32) follow(finger);
    };
    addEventListener("touchmove", slide, { passive: true });
    return () => { clearTimeout(first); clearInterval(every); clearTimeout(still.current); removeEventListener("touchmove", slide); };
  }, []);
  return (
    // 1em is the height of the rook's board here, and the height of the letters inside `logo-word`, so everything in index.css grows with it.
    <span className={cn("logo-name inline-flex shrink-0 items-center gap-[.3em]", className)} data-go={typeof go === "number" ? "follow" : go ?? undefined} style={{ fontSize: size, "--to": typeof go === "number" ? go : 1 } as CSSProperties} dir="ltr" role="img" aria-label="TraderBoard Beta"
      onPointerDown={follow} onPointerMove={follow} onPointerLeave={e => rest(e.pointerType === "mouse" ? 0 : 900)} onAnimationEnd={() => setGo(now => now === "run" ? null : now)}>
      <LogoMark size="1em" />
      <span ref={word} className="logo-word relative flex">
        <Name className="logo-fall absolute left-0 top-0">{d => <path d={d} />}</Name>
        <Name className="relative">{d => <><path d={d} className="logo-edge" /><path d={d} className="logo-face" /></>}</Name>
        <span className="logo-tag" aria-hidden="true"><span>Beta</span></span>
      </span>
    </span>
  );
}

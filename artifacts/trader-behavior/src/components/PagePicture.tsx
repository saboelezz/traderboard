import { useTheme } from "@/lib/theme-context";

/** Where the gold ring stands on each picture, in percent of it: left, top, width, height. */
const RING = { dashboard: [59.7, 39.8, 18.6, 57.9], review: [66, 37.9, 31.3, 41.8], calendar: [65.8, 25.3, 15.8, 14], result: [81.6, 31.8, 15.8, 15], library: [66, 76, 31.3, 17.7] } as const;
export type PictureOf = keyof typeof RING;

/** A page of the crypto example in a picture, light or dark as the visitor has it (public/landing: 1050 by 600 pixels of the page at double size),
    with a ring around what to look at. `near` looks closer at it, `onThere` says that the picture has come. Take the pictures again when those pages change. */
export function PagePicture({ id, alt, near, onThere }: { id: PictureOf; alt: string; near?: boolean; onThere?: () => void }) {
  const { theme } = useTheme(), [left, top, width, height] = RING[id];
  return (
    // On a phone the picture is wider than the screen and stands with the ring in view.
    <span dir="ltr" className="block overflow-hidden"><span className="block max-md:w-[190%] max-md:-translate-x-[47.3%]">
      <span className="relative block transition-transform duration-700 ease-out motion-reduce:transition-none" style={{ transformOrigin: `${left + width / 2}% ${top + height / 2}%`, transform: near ? "scale(1.75)" : undefined }}>
        <img src={`${import.meta.env.BASE_URL}landing/${id}${theme === "dark" ? "-dark" : ""}.webp`} alt={alt} width={2100} height={1200} loading="lazy" decoding="async" onLoad={onThere} className="block h-auto w-full max-w-none" />
        <span key={id} className="look-here" style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }} />
      </span>
    </span></span>
  );
}

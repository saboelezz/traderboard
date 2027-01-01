import { Globe } from "lucide-react";
import { locale, say } from "@/lib/say";

/** Flags in public/flags. Pictures, because Windows shows a flag sign as two letters. */
const FLAGS = new Set("ae ar be br ca ch cn de es eu fr gb hk jp kr mx no nz pt qa ru sa se sg tr tw us".split(" "));

/** A country's name in the reader's language; "eu" is the European Union. */
export const countryName = (code: string): string => { try { return new Intl.DisplayNames(locale(), { type: "region" }).of(code.toUpperCase()) ?? code; } catch { return code.toUpperCase(); } };

/** The flag of where something comes from, or a globe when that is no single country. */
export function Flag({ country }: { country: string }) {
  const name = country ? say("From: {country}", { country: countryName(country) }) : say("International");
  if (!FLAGS.has(country)) return <span title={name} className="inline-flex h-[18px] w-[27px] shrink-0 items-center justify-center rounded-[3px] bg-muted text-muted-foreground"><Globe role="img" aria-label={name} className="h-3.5 w-3.5" /></span>;
  return <img src={`${import.meta.env.BASE_URL}flags/${country}.svg`} alt={name} title={name} width={27} height={18} decoding="async" className="h-[18px] w-[27px] shrink-0 rounded-[3px] object-cover ring-1 ring-foreground/15" />;
}

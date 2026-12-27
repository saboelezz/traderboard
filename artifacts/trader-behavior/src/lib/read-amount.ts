/**
 * A number as people type it: Arabic digits, "٫" or a comma as the decimal mark, commas between
 * thousands. Empty text is null; text that is not a number is NaN.
 */
export function readAmount(raw: string): number | null {
  let s = raw.trim()
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".").replace(/[٬\s]/g, "");
  if (!s) return null;
  if (s.includes(".")) s = s.replace(/,/g, "");
  else if (/^-?\d+,\d{1,2}$|^-?\d+,\d{4,}$/.test(s)) s = s.replace(",", "."); // 1,5 or 0,00012
  else s = s.replace(/,/g, ""); // 1,000
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
}

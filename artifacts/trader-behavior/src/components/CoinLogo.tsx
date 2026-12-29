import { flagOf, pairOf } from "@/lib/forex";
import { cn } from "@/lib/utils";

/** Coins whose logo is in public/coins. Each was checked by eye: a wrong logo is worse than none. */
const LOGOS = new Set("1INCH AAVE ADA AKT ALGO ANKR APE APT AR ARB ASTR ATOM AVAX AXS BAT BCH BERA BLUR BNB BTC CAKE CELO CFX CHZ CKB COMP CRO CRV DAI DASH DGB DOGE DOT DYDX EGLD ENJ ENS EOS ETC ETH FDUSD FET FIL FLOW FTM GALA GLMR GMX GRT GT HBAR HOT HYPE ICP IMX INJ IOTA IOTX JASMY JUP KAIA KAS KAVA KCS KSM LDO LINEA LINK LTC LUNA LUNC MANA MANTA MATIC MEME MINA MKR MNT MOG MON MOVE NEAR NEO OM ONE ONT OP ORDI OSMO PAXG PENDLE PEOPLE PEPE PLUME POL POPCAT PYTH QNT ROSE RUNE RVN S SAND SCR SEI SHIB SKL SNX SOL STORJ STRK STX SUI SUSHI THETA TIA TON TRX UNI USDC USDT VET WAVES WBTC WLD XAI XAUT XDC XLM XMR XRP XTZ ZEC ZETA ZIL ZK ZRX".split(" "));

const QUOTES = ["USDT", "USDC", "FDUSD", "BUSD", "TUSD", "DAI", "USD", "EUR", "TRY", "BTC", "ETH", "BNB"];

/** The coin of a trade's symbol, or the whole currency pair ("EURUSD"): "BTCUSDT", "BTC/USDT", "BTC-USDT-SWAP" and "1000PEPEUSDT" give BTC, BTC, BTC and PEPE. Contracts with an end date ("XRPUSD_241227") and options give their coin. */
export function coinOf(symbol: string): string {
  if (pairOf(symbol)) return symbol.toUpperCase();
  const s = symbol.toUpperCase().replace(/[-_/:.\s]/g, "").replace(/(PERPETUAL|PERP|SWAP)$/, "").replace(/(?<=[A-Z])\d{6}(\d+[CP])?$/, "");
  if (LOGOS.has(s)) return s;
  const quote = QUOTES.find(q => s.endsWith(q) && s.length > q.length);
  const base = quote ? s.slice(0, -quote.length) : s;
  return LOGOS.has(base) ? base : base.replace(/^10{3,}(?=[A-Z])/, "");
}

const METAL: Record<string, [sign: string, colour: string]> = { XAU: ["Au", "#B98A1D"], XAG: ["Ag", "#7C8794"], XPT: ["Pt", "#5F7F8C"], XPD: ["Pd", "#8A6F5C"] };
/** One side of a currency pair: its flag, or a badge with its letters. */
function Money({ code, size, className }: { code: string; size: number; className: string }) {
  const flag = flagOf(code), [sign, colour] = METAL[code] ?? [code.slice(0, 2), "#4A5568"], shape = cn("absolute rounded-full ring-1 ring-background", className);
  return flag ? <img src={`${import.meta.env.BASE_URL}flags/${flag}.svg`} alt="" width={size} height={size} decoding="async" className={cn(shape, "max-w-none object-cover")} style={{ width: size, height: size }} />
    : <span className={cn(shape, "flex items-center justify-center font-bold text-white")} style={{ width: size, height: size, fontSize: size * 0.5, backgroundColor: colour }}>{sign}</span>;
}

/** A coin's logo, or a round badge with its first letter in a steady colour. `symbol` may be a coin or a pair. */
export function CoinLogo({ symbol, size = 20, className }: { symbol: string; size?: number; className?: string }) {
  const coin = coinOf(symbol), pair = pairOf(coin), flag = flagOf(coin);
  if (pair) return (
    <span aria-hidden className={cn("relative inline-block shrink-0 align-middle", className)} style={{ width: size, height: size }}>
      <Money code={pair[0]} size={size * 0.68} className="start-0 top-0" /><Money code={pair[1]} size={size * 0.56} className="bottom-0 end-0" />
    </span>
  );
  const shape = cn("inline-block max-w-none shrink-0 rounded-full align-middle ring-1 ring-foreground/10", className);
  if (flag || LOGOS.has(coin)) return <img src={import.meta.env.BASE_URL + (flag ? `flags/${flag}.svg` : `coins/${coin}.svg`)} alt="" width={size} height={size} loading="lazy" decoding="async" className={cn(shape, "object-cover")} style={{ width: size, height: size }} />;
  let h = 0;
  for (const c of coin) h = (h * 31 + c.charCodeAt(0)) % 360;
  return <span aria-hidden className={cn(shape, "inline-flex items-center justify-center font-bold text-white")} style={{ width: size, height: size, fontSize: size * 0.5, backgroundColor: `hsl(${h} 45% 36%)` }}>{coin.slice(0, 1)}</span>;
}

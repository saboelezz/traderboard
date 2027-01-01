import { SignedOut } from "@/components/SignedOut";
import { CoinLogo } from "@/components/CoinLogo";
import { Stage } from "@/components/HeroLight";
import { MetaTraderSteps } from "@/components/MetaTrader";
import { Button } from "@/components/ui/button";
import { enterExample } from "@/lib/example";
import { pairTitle } from "@/lib/forex";
import { say } from "@/lib/say";

/** Invented results, like everything in the example account. */
const PAIRS = [["EURUSD", "0.20", 214], ["XAUUSD", "0.06", 342], ["GBPUSD", "0.17", -96], ["USDJPY", "0.22", 128]] as const;

/** On "What you get": people who trade currencies and gold on MetaTrader are at home here too, and how they bring their trades. */
export function ForexWelcome() {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return (
    <Stage id="forex" mood="#1f9d78" className="py-20 sm:py-28">
      <div className="mx-auto grid w-full max-w-[84rem] items-center gap-14 px-5 sm:px-8 lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)] lg:gap-20">
        <div>
          <h2 className="max-w-[18ch] text-balance font-name text-4xl font-bold leading-[1.08] sm:text-5xl lg:text-6xl">{say("Forex trader? You’re at home here.")}</h2>
          <p className="mt-5 max-w-[52ch] text-lg leading-relaxed text-white/85">{say("Your currencies, gold and indices from MetaTrader 4 and 5, counted in lots. You get the same calendar, the same statement and the same friendly look at your habits.")}</p>
          <ul className="mt-9 divide-y divide-white/15 border-y border-white/15">
            {PAIRS.map(([symbol, lots, net]) => (
              <li key={symbol} className="flex min-h-[4.25rem] items-center gap-4">
                <CoinLogo symbol={symbol} size={34} />
                <span className="min-w-0 flex-1"><bdi className="block text-lg font-semibold leading-tight">{pairTitle(symbol)}</bdi><bdi dir="ltr" className="text-sm text-white/70">{say("{n} lots", { n: lots })}</bdi></span>
                <bdi dir="ltr" className={`whitespace-nowrap text-lg font-semibold tabular-nums ${net < 0 ? "text-red-400" : "text-emerald-400"}`}>{net < 0 && "−"}$ {Math.abs(net)}</bdi>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-white/70">{say("Example numbers. A loss carries a minus.")}</p>
        </div>
        <div className="min-w-0 rounded-3xl border border-white/20 p-5 min-[390px]:p-7 sm:p-10">
          <h3 className="font-name text-3xl font-bold leading-tight">{say("Three steps from MetaTrader to your board")}</h3>
          <MetaTraderSteps className="mt-6 text-lg" last={say("Bring the file here. You see your trades before anything is saved.")} />
          <div className="mt-8 flex flex-wrap gap-3">
            <Button className="min-h-12 px-7 max-sm:px-4 text-base" onClick={() => enterExample("mt")}>{say("See the MetaTrader example")}</Button>
            <SignedOut><Button asChild variant="outline" className="btn-clear min-h-12 px-7 text-base"><a href={`${base}/sign-up`}>{say("Join the list")}</a></Button></SignedOut>
          </div>
        </div>
      </div>
    </Stage>
  );
}

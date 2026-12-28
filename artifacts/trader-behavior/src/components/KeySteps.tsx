import { ExternalLink, Eye, Heart, KeyRound, LockKeyhole, Unlink, type LucideIcon } from "lucide-react";
import { useExchangeLinks } from "@/components/ExchangeLinks";
import { say } from "@/lib/say";

/**
 * How to make a key that can only read, for each exchange we connect to. Buttons and rights are in the exchange's own words.
 * Checked on the exchanges' help pages on 2026-12-24.
 */
export type Connected = "binance" | "bybit" | "okx" | "bitget" | "kucoin";
interface Way { name: string; page: string; help?: string; create: string; /** What to choose where the exchange offers several kinds of keys. */ kind?: string; right: string; passphrase?: boolean }
export const WAYS: Record<Connected, Way> = {
  binance: { name: "Binance", page: "https://www.binance.com/en/my/settings/api-management", help: "https://www.binance.com/en/support/faq/how-to-create-api-keys-on-binance-360002502072", create: "Create API", kind: "System generated", right: "Enable Reading" },
  bybit: { name: "Bybit", page: "https://www.bybit.com/app/user/api-management", help: "https://www.bybit.com/en/help-center/article/How-to-create-your-API-key", create: "Create New Key", kind: "System-generated API Keys", right: "Read-Only" },
  okx: { name: "OKX", page: "https://www.okx.com/account/my-api", help: "https://www.okx.com/help/api-faq", create: "Create API key", right: "Read", passphrase: true },
  bitget: { name: "Bitget", page: "https://www.bitget.com/account/newapi", help: "https://www.bitget.com/docs/uta/quick-start", create: "Create API key", kind: "System-generated API key", right: "Read-only", passphrase: true },
  kucoin: { name: "KuCoin", page: "https://www.kucoin.com/account/api", create: "Create API", kind: "API-Based Trading", right: "General", passphrase: true },
};
export const CONNECTED = Object.keys(WAYS) as Connected[];

/**
 * Said right above the two fields for the key. Each promise is something the code does: we only read (lib/exchange-fills.ts),
 * the key is locked before it is saved (lib/secret-box.ts) and disconnecting deletes it (routes/exchange-links.ts).
 */
export function KeyPromise({ exchange }: { exchange: Connected }) {
  const { name } = WAYS[exchange];
  const promises: [LucideIcon, string, string][] = [
    [Eye, say("We only read"), say("We never place a trade and never move your money. It stays on {name}, in your hands.", { name })],
    [LockKeyhole, say("Your key stays locked"), say("We encrypt it before we save it. After that, only its last four characters are ever shown, even to you.")],
    [KeyRound, say("Yours alone"), say("Only your own account shows your trades. We never sell your data and never use it for ads.")],
    [Unlink, say("You are always in charge"), say("Disconnect whenever you like and we delete your key. The trades you brought in stay with you.")],
  ];
  return (
    <section aria-labelledby="key-promise" data-testid="key-promise" className="space-y-4 rounded-xl border border-primary/30 bg-primary/5 p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Heart aria-hidden className="h-5 w-5" /></span>
        <div className="space-y-1">
          <h3 id="key-promise" className="font-semibold">{say("Your trades are your story, and we take loving care of it")}</h3>
          <p className="text-sm text-muted-foreground">{say("Thank you for trusting us. We use your key for one thing only: to show you your own trading, so you can see how you do and enjoy getting better.")}</p>
        </div>
      </div>
      <ul className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
        {promises.map(([Icon, title, text]) => (
          <li key={title} className="flex items-start gap-2.5">
            <Icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div className="space-y-0.5"><p className="text-sm font-medium">{title}</p><p className="text-xs leading-relaxed text-muted-foreground">{text}</p></div>
          </li>
        ))}
      </ul>
      <p className="text-xs">{/* In a new tab, so a key already pasted is not lost. */}<a href={`${import.meta.env.BASE_URL.replace(/\/$/, "")}/privacy`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">{say("Read our full privacy policy")}<ExternalLink aria-hidden className="h-3 w-3 shrink-0" /></a></p>
    </section>
  );
}

/** Reading alone shows every wallet's balance; the list of futures trades needs one more switch on Binance. */
function FuturesHelp({ address }: { address?: string | null }) {
  return (
    <div className="space-y-2 border-t border-border pt-3">
      <p className="font-medium text-foreground">{say("Binance futures")}</p>
      <p>{say("A reading key already shows your futures balance. To see each futures trade too, Binance asks for two more things:")}</p>
      <ol className="list-decimal space-y-1 ps-5">
        <li>{say("Limit the key to trusted IP addresses.")}{address && <> {say("Enter this one:")} <b className="text-foreground"><bdi dir="ltr">{address}</bdi></b></>}</li>
        <li>{say("Then switch on Enable Futures.")}</li>
      </ol>
      <p>{say("Such a key could also place futures orders. We never do, and it only works from the address you entered.")}</p>
    </div>
  );
}

export function KeySteps({ exchange }: { exchange: Connected }) {
  const { data } = useExchangeLinks(), way = WAYS[exchange], { name } = way;
  const steps = [
    say("Sign in to {name} on a computer and open the page for API keys.", { name }),
    say("Press “{button}” and give the key a name, such as TraderBoard.", { button: way.create }) + (way.kind ? ` ${say("If it asks for the kind of key, choose “{kind}”.", { kind: way.kind })}` : ""),
    way.passphrase && say("Choose a passphrase there and keep it. You enter the same one here."),
    say("Allow only “{right}”. Leave everything else off.", { right: way.right }) + (exchange === "bybit" ? ` ${say("Under it, tick orders, positions and wallet, so your trades and balance can be read.")}` : ""),
    say("Copy the key and the secret straight away, because the secret is shown only once. Paste both here."),
  ].filter(Boolean);
  return (
    <div className="space-y-3">
      <a href={way.page} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-md border border-primary/40 bg-primary/5 px-3 py-1.5 font-medium text-primary hover:bg-primary/10">
        {say("Open the key page on {name}", { name })}<ExternalLink className="h-3.5 w-3.5 shrink-0" />
      </a>
      <ol className="list-decimal space-y-2 ps-5" data-testid="key-steps">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
      {exchange === "binance" && <p>{say("Before it makes a key, Binance asks for two-step sign-in, an identity check and a first deposit of any amount.")}</p>}
      {exchange === "bybit" && <p>{say("Bybit makes keys only on its website, and a new account may have to wait 48 hours.")}</p>}
      {exchange !== "binance" && data?.address && <p>{say("Safer still: limit the key to this IP address, so it works from nowhere else:")} <b className="text-foreground"><bdi dir="ltr">{data.address}</bdi></b></p>}
      {way.help && <p><a href={way.help} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">{say("{name}'s own help page", { name })}<ExternalLink className="h-3 w-3 shrink-0" /></a></p>}
      {exchange === "binance" && <FuturesHelp address={data?.address} />}
    </div>
  );
}

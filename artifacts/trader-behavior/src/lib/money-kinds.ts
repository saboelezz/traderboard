import { say } from "@/lib/say";

/** What a payment, deposit or withdrawal was, in the words of the Money In & Out page. */
export const KINDS = {
  person: { name: () => say("People"), about: () => say("Binance Pay, to and from people") },
  business: { name: () => say("Businesses"), about: () => say("Binance Pay, to and from businesses") },
  pay: { name: () => say("Other Binance Pay"), about: () => say("Binance did not say who it was for") },
  p2p: { name: () => say("P2P deals"), about: () => say("Coins bought from or sold to others for cash") },
  bank: { name: () => say("Bank and card"), about: () => say("Bank transfers and card purchases") },
  crypto: { name: () => say("Crypto wallets"), about: () => say("To and from addresses outside the exchange") },
  internal: { name: () => say("Same exchange"), about: () => say("To and from other accounts on the same exchange") },
  gift: { name: () => say("Gifts"), about: () => say("Gifts and red packets") },
  refund: { name: () => say("Refunds"), about: () => say("Money given back to you") },
};
export type Kind = keyof typeof KINDS;
export const kindOf = (r: { via: string; info: { type?: string } }): Kind => {
  const t = r.info.type;
  if (r.via === "pay") return t === "business" || t === "person" || t === "gift" || t === "refund" ? t : "pay";
  return r.via === "p2p" ? "p2p" : r.via === "crypto" ? (t === "internal" ? "internal" : "crypto") : "bank";
};
const short = (a: string) => (a.length > 16 ? `${a.slice(0, 6)}…${a.slice(-5)}` : a);
/** With whom, or how: a name, an address or a way to pay. */
export const whoOf = (r: { info: { who?: string; address?: string; method?: string } }) => r.info.who ?? (r.info.address ? short(r.info.address) : r.info.method ?? "");

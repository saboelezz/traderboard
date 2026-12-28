import { pairTitle } from "./forex.ts";

/** The full names of well-known coins, for pages that don't expect the customer to know a ticker. Names are written the same in every language. */
const NAMES: Record<string, string> = {
  BTC: "Bitcoin", ETH: "Ethereum", BNB: "BNB", SOL: "Solana", XRP: "XRP", DOGE: "Dogecoin", ADA: "Cardano", TRX: "TRON", AVAX: "Avalanche", DOT: "Polkadot", LINK: "Chainlink", LTC: "Litecoin",
  BCH: "Bitcoin Cash", XLM: "Stellar", TON: "Toncoin", SHIB: "Shiba Inu", UNI: "Uniswap", ATOM: "Cosmos", ETC: "Ethereum Classic", XMR: "Monero", FIL: "Filecoin", APT: "Aptos", ARB: "Arbitrum",
  OP: "Optimism", NEAR: "NEAR Protocol", ICP: "Internet Computer", VET: "VeChain", HBAR: "Hedera", INJ: "Injective", AAVE: "Aave", MKR: "Maker", ALGO: "Algorand", SAND: "The Sandbox", MANA: "Decentraland",
  AXS: "Axie Infinity", FTM: "Fantom", S: "Sonic", EOS: "EOS", XTZ: "Tezos", THETA: "Theta Network", GRT: "The Graph", CRV: "Curve", LDO: "Lido DAO", SUI: "Sui", SEI: "Sei", TIA: "Celestia", PEPE: "Pepe",
  WLD: "Worldcoin", RUNE: "THORChain", ZEC: "Zcash", DASH: "Dash", CAKE: "PancakeSwap", GALA: "Gala", ENJ: "Enjin Coin", CHZ: "Chiliz", KAS: "Kaspa", MATIC: "Polygon", POL: "Polygon", HYPE: "Hyperliquid",
  PAXG: "PAX Gold", XAUT: "Tether Gold", USDT: "Tether", USDC: "USD Coin", FDUSD: "First Digital USD", DAI: "Dai", WBTC: "Wrapped Bitcoin", ENS: "Ethereum Name Service", IMX: "Immutable", STX: "Stacks",
};
/** "Bitcoin" for BTC, "EUR/USD" for EURUSD; a coin without a known name keeps its ticker. */
export const coinTitle = (coin: string): string => NAMES[coin] ?? pairTitle(coin) ?? coin;

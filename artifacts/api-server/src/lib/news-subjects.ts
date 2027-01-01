/** What can move the whole market, told from a headline in any of the site's languages. */
export type Subject = "rates" | "prices" | "jobs" | "trade" | "energy" | "budget" | "crypto" | "growth" | "markets";

/** In this order: a headline that names two takes the first. */
const SUBJECTS: [Subject, RegExp][] = [
  ["rates", /\bfomc\b|rate (cuts?|hikes?|decisions?|rises?|increases?|path)\b|(interest|policy|overnight cash|key|benchmark|official cash) rates?\b|\bOCR (increased|decreased|held|unchanged)|monetary policy|basis points|\b(fed|federal reserve|ecb|boj|central bank)(['’]s)? (chair|chief|governor|holds?|cuts?|raises?|hikes?|leaves?|signals?|minutes)|أسعار الفائدة|سعر الفائدة|الفيدرالي|السياسة النقدية|tipos? de interés|tasas? de interés|política monetaria|reserva federal|\bBCE\b|ключев\S+ ставк|процентн\S+ став|ФРС|денежно-кредитн|ЕЦБ|기준금리|금리|연준|통화정책|금융통화위원회|利率|降息|加息|美联储|美聯儲|货币政策|貨幣政策|faiz (karar|oran|indir|art[ıi])|politika faizi|para politikası|baz puan|taux (d['’]intérêt|directeurs?)|politique monétaire|(baisse|hausse) des taux|taxas? de juros|\bjuros\b|política monetária|\bselic\b|\bcopom\b/i],
  ["prices", /\binflation\b|\b(cpi|ppi|pce)\b|(consumer|producer) prices?\b|personal income and outlays|التضخم|أسعار المستهلك|inflación|\bIPC\b|precios de consumo|инфляц|потребительск\S+ цен|물가|인플레이션|通胀|通脹|居民消费价格|enflasyon|TÜFE|tüketici fiyat|prix à la consommation|inflação|\bIPCA\b|preços ao consumidor/i],
  ["jobs", /\bpayrolls?\b|jobs report|unemployment|jobless|employment situation|labou?r (market|force survey)|البطالة|سوق العمل|الوظائف الأمي?ريكية|desempleo|mercado laboral|nóminas no agrícolas|безработиц|рынк\S+ труда|실업|고용지표|비농업|失业率|失業率|非农|[iİ]şsizlik|tarım dışı istihdam|chômage|marché du travail|emploi américain|desemprego|mercado de trabalho/i],
  ["trade", /\btariffs?\b|trade (war|deal|truce|talks|agreement|pact)|section (301|232)\b|import dut(y|ies)|export controls?|reciprocal trade|adjusting imports|new sanctions|sanctions (on|against) (russia|iran|china|venezuela)|الرسوم الجمركية|حرب(ا|اً)? تجارية|الحرب التجارية|اتفاق(ا|اً)? تجاري|الاتفاق التجاري|arancel|guerra comercial|acuerdo comercial|пошлин|торгов\S+ (войн|сделк|соглашен)|관세(?!사)|무역협상|무역전쟁|关税|關稅|贸易战|貿易戰|贸易协议|gümrük (vergi|tarife)|ticaret (savaş|anlaşma|müzakere)|yeni yaptırım|droits de douane|guerre commerciale|accord commercial|tarifas? (de importação|dos EUA|de Trump|americanas?|comercia(l|is))|tarifaço|acordo comercial/i],
  ["energy", /\bopec\b|\boil (prices?|supply|output|exports?|embargo)|\bcrude\b|\bbrent\b|strait of hormuz|petroleum reserve|أسعار النفط|أوبك|خام برنت|مضيق هرمز|petróleo|\bopep\b|цен\S+ на нефть|нефт\S+ Brent|ОПЕК|국제유가|유가|원유|오펙|油价|油價|原油|欧佩克|petrol fiyat|brent petrol|ham petrol|hürmüz|pétrole|détroit d['’]ormuz|estreito de ormuz/i],
  ["budget", /debt (ceiling|limit)|government shutdown|(federal|budget) deficit|budget projections?|quarterly refunding|credit rating (cut|downgrade)|سقف الدين|الإغلاق الحكومي|techo de deuda|cierre del gobierno|потол\S+ (гос)?долга|шатдаун|부채한도|셧다운|债务上限|政府停摆|政府关门|borç tavanı|federal hükümet\S* kapan|plafond de la dette|paralysie budgétaire|teto da dívida|paralisação do governo/i],
  ["crypto", /\bbitcoin\b|\bbtc\b|\bether(eum)?\b|\bcrypto(currenc(y|ies)|s)?\b|\bcrypto[- ]assets?|stablecoins?|digital assets?|genius act|clarity act|بيتكوين|العملات المشفرة|العملات الرقمية|الأصول الرقمية|عملات مستقرة|العملات المستقرة|criptomoneda|criptoactivo|биткоин|биткойн|криптовалют|стейблкоин|비트코인|암호화폐|가상자산|스테이블코인|이더리움|比特币|比特幣|加密货币|加密貨幣|稳定币|穩定幣|虛擬資產|kripto ?(para|varlık)|sabit ?coin|cryptomonnaie|crypto-?actif|criptomoeda|criptoativo|\bcripto\b/i],
  ["growth", /\bgdp\b|gross domestic product|\brecession\b|economic growth|economy (grew|shrank|contracts?|grows?|expands?)|retail (and food services|sales)|الناتج المحلي|الركود|النمو الاقتصادي|\bPIB\b|recesión|crecimiento económico|ВВП|рецесси|경제성장률|경기침체|国内生产总值|經濟增長|经济增长|经济衰退|\bGSYH\b|resesyon|ekonomik büyüme|ekonomisi .{0,30}(büyüdü|küçüldü)|récession|croissance économique|recessão|crescimento econômico/i],
  ["markets", /wall street|stock markets?|\bstocks? (fall|slid|slump|tumbl|sink|plung|rall|surg|jump|rise|drop)\w*|nasdaq|s&p 500|dow jones|(treasury|bond) yields?|sell-?off|gold (prices?|hits|rises|falls|slips|jumps)\b|dollar (index|falls|rises|slips|weakens|strengthens)|bank (failure|collapse|run)\b|وول ستريت|الأسهم الأمي?ريكية|عوائد السندات|أسعار الذهب|bonos del tesoro|precio del oro|Уолл-стрит|фондов\S+ рын|цен\S+ на золото|뉴욕증시|나스닥|국채금리|금값|美股|纳斯达克|納斯達克|美债|美債|金价|金價|ABD (borsa|hisse|tahvil)|tahvil faiz|ons altın|altın fiyatları|dolar endeksi|marchés boursiers|bourse de new york|\bCAC 40\b|rendements? obligataires?|(cours|prix) de l['’]or\b|\bibovespa\b|bolsas? de (valores|nova york)|(preço do|\bo) ouro\b|dólar (sobe|cai|recua|avança|fecha)/i],
];

/** Reads like advice for savers, a list, or one person's story: it moves no market. */
const SMALL = /mortgage rates? (today|right now)|savings accounts?|credit cards?|\bcd rates|horoscope|recipe|quiz|how to |best (stocks?|deals?|ways?)|shot dead|obituary|podcast|crossword|\b(ex|former)[- ]central bank|discounted products|shoppers|in addition to decisions setting|reference documents?|statutory guidance|ne kadar( oldu)?\?|kaç (tl|lira)|canlı|son durum|emekli|maaş|mevduat|kredi kartı|konut kredisi|livret a\b|crédit immobilier|cartão de crédito|financiamento imobiliário|aposentad/i;
/** One case at a court or regulator, not a rule for everybody. */
const ONE_CASE = /charge[sd]?\b|sentence[sd]?\b|guilty|pleads?|indict|convict|default judgment|complaint|ponzi|scam|fraud|settle[sd]?\b|penalt|whistleblower|arrest|seiz(e|ure)|forfeit|hapis|hapse|vurgun|dolandır|tuzak|tutuklan|gözaltı|condamn|escroquer|condenad|prisão|golpe/i;

export function subjectOf(title: string): Subject | null {
  if (SMALL.test(title) || ONE_CASE.test(title)) return null;
  return SUBJECTS.find(([, found]) => found.test(title))?.[0] ?? null;
}

/** What a story is about in more detail; the site says it in a sentence or two where the source's own text can't be shown (news-about.ts). */
export type About = Subject | "fed" | "ecb" | "boj" | "yields" | "gold" | "dollar" | "pce" | "truce" | "sanctions" | "hormuz" | "stable" | "etf" | "hack" | "tokens";
const DETAIL: [About, Subject[], RegExp][] = [
  ["hack", ["crypto"], /\bhack|stolen|exploit(ed|er)|robad|взлом|похи[щт]|украл|해킹|탈취|黑客|被盗|被盜|اختراق|سرقة|مسروق|hacklen|çalın(dı|an)|siber saldırı|pirat(é|age)|dérobé|roubad|invasão hacker/i],
  ["stable", ["crypto"], /stablecoins?|genius act|عملات مستقرة|العملات المستقرة|criptomonedas? estable|стейблкоин|스테이블코인|稳定币|穩定幣|sabit ?coin/i],
  ["etf", ["crypto"], /\bETFs?\b|صناديق? المؤشرات|биржев\S+ фонд/i],
  ["tokens", ["crypto"], /tokeni[sz]|ترميز|токениз|토큰화|代币化|代幣化/i],
  ["ecb", ["rates"], /\becb\b|european central bank|\bBCE\b|ЕЦБ|المركزي الأوروبي|유럽중앙은행|欧洲央行|歐洲央行|Avrupa Merkez Bankası/i],
  ["boj", ["rates"], /bank of japan|\bboj\b|japan['’]?s? (central bank|rate)|بنك اليابان|المركزي الياباني|banco de japón|Банк\S* Японии|일본은행|日本央行|日本銀行|Japonya Merkez Bankası|banque du japon|banco do japão/i],
  ["fed", ["rates"], /\bfed\b|federal reserve|\bfomc\b|الفيدرالي|reserva federal|ФРС|연준|美联储|美聯儲|réserve fédérale/i],
  ["pce", ["prices"], /\bpce\b|personal income and outlays/i],
  ["sanctions", ["trade"], /sanctions|عقوبات|sanciones|санкци|제재|制裁|yaptırım|sanções/i],
  ["truce", ["trade"], /truce|trade (deals?|agreement|pact)|framework for an? agreement|agree(s|d)? (to|on)|هدنة|اتفاق|tregua|acuerdo|перемири|соглашен|сделк|휴전|합의|협정|休战|休戰|协议|協議|ateşkes|anlaşma|trêve|accord|trégua|acordo/i],
  ["hormuz", ["energy"], /hormuz|هرمز|ormuz|ормуз|호르무즈|霍尔木兹|荷姆茲|荷莫茲|hürmüz/i],
  ["gold", ["markets"], /\bgold\b|الذهب|\boro\b|золот|금값|金价|金價|altın|l['’]or\b|\bouro\b/i],
  ["yields", ["markets"], /yields?\b|عوائد|bonos|доходност|국채|美债|美債|tahvil|rendements?|títulos do tesouro/i],
  ["dollar", ["markets"], /\bdollar\b|الدولار|dólar|доллар|달러|美元|\bdolar/i],
];
export const aboutOf = (title: string, subject: Subject | null): About | null =>
  subject && (DETAIL.find(([, of, found]) => of.includes(subject) && found.test(title))?.[0] ?? subject);

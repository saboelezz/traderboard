import { Ban, AlertTriangle } from "lucide-react";
import { PlanCards } from "@/components/PlanCards";
import { useI18n } from "@/lib/i18n";
import { inWords, say } from "@/lib/say";

/**
 * The three plans (components/PlanCards.tsx). Payments are not built yet, so the page says
 * plainly that everything is free during the beta.
 */

interface Text {
  title: string;
  never: string; neverItems: string[];
  advice: string; storage: string;
}

const en: Text = {
  title: "Plans",
  never: "Never included",
  neverItems: ["Trading signals", "Advice to buy or sell"],
  advice: "TraderBoard describes your past trades. It is for education only and is not financial advice.",
  storage: "Your trades and notes are stored on TraderBoard's server. Other users cannot see them, but the people who run TraderBoard can access the database. If you ask us to keep an exchange up to date, its read-only key is stored encrypted until you disconnect. For a one-time import the key is not saved.",
};

const ar: Text = {
  title: "الباقات",
  never: "ما راح نضيفه أبدًا",
  neverItems: ["توصيات تداول", "نصائح بالشراء أو البيع"],
  advice: "يصف TraderBoard صفقاتك السابقة. هو للتعلّم فقط وليس نصيحة مالية.",
  storage: "تُحفظ صفقاتك وملاحظاتك على خادم TraderBoard. لا يستطيع المستخدمون الآخرون رؤيتها، لكن القائمين على TraderBoard يستطيعون الوصول إلى قاعدة البيانات. إذا طلبت تحديث منصة تلقائيًا، يُحفظ مفتاح القراءة فقط مشفّرًا إلى أن تلغي الربط. أما في الاستيراد لمرة واحدة فلا يُحفظ المفتاح.",
};

const zh: Text = {
  title: "方案",
  never: "永远不会提供",
  neverItems: ["交易信号", "买入或卖出建议"],
  advice: "TraderBoard 描述你过去的交易，仅供学习，不构成投资建议。",
  storage: "你的交易和笔记保存在 TraderBoard 的服务器上。其他用户看不到，但运营 TraderBoard 的人员可以访问数据库。如果你选择自动更新某个交易所，其只读密钥会加密保存，直到你断开连接；一次性导入时不会保存密钥。",
};

const ru: Text = {
  title: "Тарифы",
  never: "Не будет никогда",
  neverItems: ["Торговые сигналы", "Советы покупать или продавать"],
  advice: "TraderBoard описывает ваши прошлые сделки. Он только для обучения и не является финансовой рекомендацией.",
  storage: "Ваши сделки и заметки хранятся на сервере TraderBoard. Другие пользователи их не видят, но команда TraderBoard имеет доступ к базе данных. Если вы просите обновлять биржу автоматически, её ключ только для чтения хранится в зашифрованном виде, пока вы не отключите биржу. При разовом импорте ключ не сохраняется.",
};

const es: Text = {
  title: "Planes",
  never: "Nunca incluido",
  neverItems: ["Señales de trading", "Consejos de comprar o vender"],
  advice: "TraderBoard describe tus operaciones pasadas. Es solo educativo y no es asesoramiento financiero.",
  storage: "Tus operaciones y notas se guardan en el servidor de TraderBoard. Otros usuarios no pueden verlas, pero quienes gestionan TraderBoard pueden acceder a la base de datos. Si pides mantener un exchange al día, su clave de solo lectura se guarda cifrada hasta que lo desconectes. En una importación única, la clave no se guarda.",
};

const ko: Text = {
  title: "요금제",
  never: "절대 포함하지 않는 것",
  neverItems: ["매매 신호", "매수·매도 조언"],
  advice: "TraderBoard는 과거 거래를 설명합니다. 교육용일 뿐 투자 조언이 아닙니다.",
  storage: "거래와 메모는 TraderBoard 서버에 저장됩니다. 다른 사용자는 볼 수 없지만, TraderBoard 운영자는 데이터베이스에 접근할 수 있습니다. 거래소 자동 업데이트를 선택하면 읽기 전용 키를 연결을 끊을 때까지 암호화해 보관합니다. 한 번만 가져올 때는 키를 저장하지 않습니다.",
};

const tr: Text = {
  title: "Paketler",
  never: "Asla eklenmeyecekler",
  neverItems: ["Al-sat sinyalleri", "Alım veya satım tavsiyesi"],
  advice: "TraderBoard geçmiş işlemlerini anlatır. Yalnızca eğitim amaçlıdır, yatırım tavsiyesi değildir.",
  storage: "İşlemlerin ve notların TraderBoard'un sunucusunda saklanır. Diğer kullanıcılar bunları göremez, ancak TraderBoard'u yönetenler veritabanına erişebilir. Bir borsanın güncel tutulmasını istersen salt okunur anahtarı, bağlantıyı kesene kadar şifreli saklanır. Tek seferlik içe aktarmada anahtar kaydedilmez.",
};

const TEXT: Record<string, Text> = { en, ar, tr, zh, ru, es, ko };

export default function Plans() {
  const { lang } = useI18n();
  const tx = TEXT[lang] ?? inWords(en);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{tx.title}</h1>
        <p className="text-muted-foreground mt-1 max-w-4xl">{say("Everything is free during the beta, and no card is needed. These prices start later, and only if you choose a plan.")}</p>
      </div>

      <PlanCards />

        <div className="bg-card border border-border rounded-2xl p-5">
          <h2 className="text-sm font-semibold mb-3">{tx.never}</h2>
          <ul className="space-y-2">
            {tx.neverItems.map(item => (
              <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                <Ban className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

      <div className="space-y-2">
        {/* The news line must stay where buyers see it before paying: the European Central Bank's terms ask for it. */}
        {[tx.advice, tx.storage, say("News from official sources, such as the European Central Bank, is also free on their own websites.")].map(line => (
          <div key={line} className="flex items-start gap-2 p-3 rounded-xl border border-border text-xs text-muted-foreground">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
            <span>{line}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

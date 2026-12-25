import { CheckCircle, Ban, AlertTriangle } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { say } from "@/lib/say";

/**
 * The plan: one price, everything included. Payments are not built yet, so the page says
 * plainly that everything is free during early access.
 */

interface Text {
  title: string; subtitle: string;
  plan: string; price: string; per: string; early: string;
  included: string; groups: { title: string; items: string[] }[];
  never: string; neverItems: string[];
  advice: string; storage: string;
}

const en: Text = {
  title: "Plans",
  subtitle: "One plan. Everything included.",
  plan: "TraderBoard", price: "49", per: "SAR a month",
  early: "Paid plans have not started yet. While TraderBoard is in early access, everything below is free.",
  included: "What you get",
  groups: [
    { title: "Your money", items: [
      "Result after fees for today, this month or any dates you choose",
      "Monthly P&L: before fees, fees and after fees, by exchange and market",
      "Calendar, heatmaps, and results by coin and strategy",
      "Amounts in dollars, riyals and other currencies",
    ] },
    { title: "Your habits", items: [
      "Seven habits checked in your trades, and what each one cost you",
      "Behavior report based on published research",
      "Rule test: what your own trades would have made if you had kept a rule",
      "Daily notes on mood and sleep, set against your results",
    ] },
    { title: "Review and alerts", items: [
      "Review of any week, month, quarter or your own dates",
      "Phone alerts about your own habits",
    ] },
    { title: "Your data", items: [
      "Binance, Bybit, OKX, KuCoin and Bitget: by file or a read-only connection",
      "MetaTrader 4 and 5 reports, and trades added by hand",
      "Reports to export, save or print",
      "Delete your account and all your data at any time",
    ] },
  ],
  never: "Never included",
  neverItems: ["Trading signals", "Advice to buy or sell"],
  advice: "TraderBoard describes your past trades. It is for education only and is not financial advice.",
  storage: "Your trades and notes are stored on TraderBoard's server. Other users cannot see them, but the people who run TraderBoard can access the database. If you ask us to keep an exchange up to date, its read-only key is stored encrypted until you disconnect. For a one-time import the key is not saved.",
};

const ar: Text = {
  title: "الباقات",
  subtitle: "باقة وحدة، وكل شيء مشمول.",
  plan: "TraderBoard", price: "49", per: "ريالًا سعوديًا شهريًا",
  early: "الباقات المدفوعة ما بدأت بعد. خلال فترة الوصول المبكر كل اللي تحت مجاني.",
  included: "وش تحصل عليه",
  groups: [
    { title: "أموالك", items: [
      "النتيجة بعد الرسوم لليوم أو هذا الشهر أو أي تواريخ تختارها",
      "الربح والخسارة كل شهر: قبل الرسوم، والرسوم، وبعد الرسوم، حسب المنصة والسوق",
      "التقويم والخرائط الحرارية والنتائج حسب العملة والاستراتيجية",
      "المبالغ بالدولار أو الريال أو عملات أخرى",
    ] },
    { title: "عاداتك", items: [
      "فحص سبع عادات في صفقاتك، وكم كلّفتك كل واحدة",
      "تقرير سلوك مبني على أبحاث منشورة",
      "اختبار القواعد: كم كانت صفقاتك بتحقق لو التزمت بقاعدة",
      "ملاحظات يومية عن المزاج والنوم مقارنةً بنتائجك",
    ] },
    { title: "المراجعة والتنبيهات", items: [
      "مراجعة أي أسبوع أو شهر أو ربع سنة أو تواريخ تختارها",
      "تنبيهات على الجوال عن عاداتك أنت",
    ] },
    { title: "بياناتك", items: [
      "\u2066Binance\u2069 و\u2066Bybit\u2069 و\u2066OKX\u2069 و\u2066KuCoin\u2069 و\u2066Bitget\u2069: بملف أو باتصال للقراءة فقط",
      "تقارير \u2066MetaTrader 4\u2069 و\u20665\u2069، وصفقات تضيفها بنفسك",
      "تقارير للتصدير والحفظ والطباعة",
      "حذف حسابك وكل بياناتك في أي وقت",
    ] },
  ],
  never: "ما راح نضيفه أبدًا",
  neverItems: ["توصيات تداول", "نصائح بالشراء أو البيع"],
  advice: "يصف TraderBoard صفقاتك السابقة. هو للتعلّم فقط وليس نصيحة مالية.",
  storage: "تُحفظ صفقاتك وملاحظاتك على خادم TraderBoard. لا يستطيع المستخدمون الآخرون رؤيتها، لكن القائمين على TraderBoard يستطيعون الوصول إلى قاعدة البيانات. إذا طلبت تحديث منصة تلقائيًا، يُحفظ مفتاح القراءة فقط مشفّرًا إلى أن تلغي الربط. أما في الاستيراد لمرة واحدة فلا يُحفظ المفتاح.",
};

const zh: Text = {
  title: "方案",
  subtitle: "一个方案，包含全部功能。",
  plan: "TraderBoard", price: "49", per: "沙特里亚尔/月",
  early: "付费方案尚未开始。在抢先体验期间，以下所有功能均免费。",
  included: "包含内容",
  groups: [
    { title: "你的资金", items: [
      "今天、本月或任意日期的扣费后结果",
      "每月损益：扣费前、手续费、扣费后，按交易所和市场",
      "日历、热力图，以及按币种和策略的结果",
      "以美元、里亚尔及其他货币显示金额",
    ] },
    { title: "你的习惯", items: [
      "检查你交易中的七种习惯，以及每种让你损失了多少",
      "基于已发表研究的行为报告",
      "规则测试：如果遵守某条规则，你自己的交易会有什么结果",
      "每日心情和睡眠记录，与你的结果对照",
    ] },
    { title: "复盘与提醒", items: [
      "任意一周、一个月、一个季度或自选日期的复盘",
      "关于你自己习惯的手机提醒",
    ] },
    { title: "你的数据", items: [
      "Binance、Bybit、OKX、KuCoin 和 Bitget：上传文件或只读连接",
      "MetaTrader 4 和 5 报告，以及手动添加的交易",
      "可导出、保存或打印的报告",
      "随时删除你的账户和全部数据",
    ] },
  ],
  never: "永远不会提供",
  neverItems: ["交易信号", "买入或卖出建议"],
  advice: "TraderBoard 描述你过去的交易，仅供学习，不构成投资建议。",
  storage: "你的交易和笔记保存在 TraderBoard 的服务器上。其他用户看不到，但运营 TraderBoard 的人员可以访问数据库。如果你选择自动更新某个交易所，其只读密钥会加密保存，直到你断开连接；一次性导入时不会保存密钥。",
};

const ru: Text = {
  title: "Тарифы",
  subtitle: "Один тариф. Всё включено.",
  plan: "TraderBoard", price: "49", per: "SAR в месяц",
  early: "Платные тарифы ещё не начались. Пока TraderBoard в раннем доступе, всё ниже бесплатно.",
  included: "Что вы получаете",
  groups: [
    { title: "Ваши деньги", items: [
      "Результат после комиссий за сегодня, этот месяц или любые даты",
      "P&L по месяцам: до комиссий, комиссии и после, по биржам и рынкам",
      "Календарь, тепловые карты, результаты по монетам и стратегиям",
      "Суммы в долларах, риялах и других валютах",
    ] },
    { title: "Ваши привычки", items: [
      "Проверка семи привычек в ваших сделках и сколько стоила каждая",
      "Отчёт о поведении на основе опубликованных исследований",
      "Проверка правил: каким был бы результат, если бы вы соблюдали правило",
      "Ежедневные заметки о настроении и сне рядом с результатами",
    ] },
    { title: "Обзор и уведомления", items: [
      "Обзор любой недели, месяца, квартала или своих дат",
      "Уведомления на телефон о ваших привычках",
    ] },
    { title: "Ваши данные", items: [
      "Binance, Bybit, OKX, KuCoin и Bitget: файлом или подключением только для чтения",
      "Отчёты MetaTrader 4 и 5 и сделки, добавленные вручную",
      "Отчёты для экспорта, сохранения и печати",
      "Удаление аккаунта и всех данных в любой момент",
    ] },
  ],
  never: "Не будет никогда",
  neverItems: ["Торговые сигналы", "Советы покупать или продавать"],
  advice: "TraderBoard описывает ваши прошлые сделки. Он только для обучения и не является финансовой рекомендацией.",
  storage: "Ваши сделки и заметки хранятся на сервере TraderBoard. Другие пользователи их не видят, но команда TraderBoard имеет доступ к базе данных. Если вы просите обновлять биржу автоматически, её ключ только для чтения хранится в зашифрованном виде, пока вы не отключите биржу. При разовом импорте ключ не сохраняется.",
};

const es: Text = {
  title: "Planes",
  subtitle: "Un plan. Todo incluido.",
  plan: "TraderBoard", price: "49", per: "SAR al mes",
  early: "Los planes de pago aún no han empezado. Mientras TraderBoard esté en acceso anticipado, todo lo siguiente es gratis.",
  included: "Qué incluye",
  groups: [
    { title: "Tu dinero", items: [
      "Resultado después de comisiones de hoy, de este mes o de las fechas que elijas",
      "P&L mensual: antes de comisiones, comisiones y después, por exchange y mercado",
      "Calendario, mapas de calor y resultados por moneda y estrategia",
      "Importes en dólares, riyales y otras divisas",
    ] },
    { title: "Tus hábitos", items: [
      "Siete hábitos revisados en tus operaciones y lo que te costó cada uno",
      "Informe de comportamiento basado en estudios publicados",
      "Prueba de reglas: qué habrían dado tus operaciones si hubieras cumplido una regla",
      "Notas diarias de ánimo y sueño junto a tus resultados",
    ] },
    { title: "Revisión y alertas", items: [
      "Revisión de cualquier semana, mes, trimestre o fechas propias",
      "Alertas en el teléfono sobre tus propios hábitos",
    ] },
    { title: "Tus datos", items: [
      "Binance, Bybit, OKX, KuCoin y Bitget: con un archivo o una conexión de solo lectura",
      "Informes de MetaTrader 4 y 5, y operaciones añadidas a mano",
      "Informes para exportar, guardar o imprimir",
      "Borra tu cuenta y todos tus datos cuando quieras",
    ] },
  ],
  never: "Nunca incluido",
  neverItems: ["Señales de trading", "Consejos de comprar o vender"],
  advice: "TraderBoard describe tus operaciones pasadas. Es solo educativo y no es asesoramiento financiero.",
  storage: "Tus operaciones y notas se guardan en el servidor de TraderBoard. Otros usuarios no pueden verlas, pero quienes gestionan TraderBoard pueden acceder a la base de datos. Si pides mantener un exchange al día, su clave de solo lectura se guarda cifrada hasta que lo desconectes. En una importación única, la clave no se guarda.",
};

const ko: Text = {
  title: "요금제",
  subtitle: "요금제는 하나, 모든 기능 포함.",
  plan: "TraderBoard", price: "49", per: "SAR / 월",
  early: "유료 요금제는 아직 시작되지 않았습니다. 얼리 액세스 기간에는 아래 모든 기능이 무료입니다.",
  included: "포함된 기능",
  groups: [
    { title: "내 돈", items: [
      "오늘, 이번 달 또는 원하는 기간의 수수료 차감 후 결과",
      "월별 손익: 수수료 전, 수수료, 수수료 후를 거래소와 시장별로",
      "캘린더, 히트맵, 코인별·전략별 결과",
      "달러, 리얄 등 여러 통화로 금액 표시",
    ] },
    { title: "내 습관", items: [
      "내 거래에서 확인하는 일곱 가지 습관과 각각의 대가",
      "발표된 연구에 근거한 행동 보고서",
      "규칙 테스트: 규칙을 지켰다면 내 거래 결과가 어땠을지",
      "기분과 수면에 대한 일일 메모를 결과와 비교",
    ] },
    { title: "복기와 알림", items: [
      "원하는 주, 월, 분기, 기간의 복기",
      "내 습관에 대한 휴대폰 알림",
    ] },
    { title: "내 데이터", items: [
      "Binance, Bybit, OKX, KuCoin, Bitget: 파일 또는 읽기 전용 연결",
      "MetaTrader 4·5 보고서와 직접 추가한 거래",
      "내보내고 저장하고 인쇄할 수 있는 보고서",
      "언제든지 계정과 모든 데이터 삭제",
    ] },
  ],
  never: "절대 포함하지 않는 것",
  neverItems: ["매매 신호", "매수·매도 조언"],
  advice: "TraderBoard는 과거 거래를 설명합니다. 교육용일 뿐 투자 조언이 아닙니다.",
  storage: "거래와 메모는 TraderBoard 서버에 저장됩니다. 다른 사용자는 볼 수 없지만, TraderBoard 운영자는 데이터베이스에 접근할 수 있습니다. 거래소 자동 업데이트를 선택하면 읽기 전용 키를 연결을 끊을 때까지 암호화해 보관합니다. 한 번만 가져올 때는 키를 저장하지 않습니다.",
};

const tr: Text = {
  title: "Paketler",
  subtitle: "Tek paket. Her şey dahil.",
  plan: "TraderBoard", price: "49", per: "SAR / ay",
  early: "Ücretli paketler henüz başlamadı. TraderBoard erken erişimdeyken aşağıdaki her şey ücretsiz.",
  included: "Neler dahil",
  groups: [
    { title: "Paran", items: [
      "Bugün, bu ay veya seçtiğin tarihler için ücretler sonrası sonuç",
      "Aylık K/Z: ücretlerden önce, ücretler ve ücretlerden sonra; borsaya ve piyasaya göre",
      "Takvim, ısı haritaları, coin ve stratejiye göre sonuçlar",
      "Tutarlar dolar, lira, riyal ve diğer para birimlerinde",
    ] },
    { title: "Alışkanlıkların", items: [
      "İşlemlerinde kontrol edilen yedi alışkanlık ve her birinin sana maliyeti",
      "Yayımlanmış araştırmalara dayanan davranış raporu",
      "Kural testi: bir kurala uysaydın kendi işlemlerin ne kazandırırdı",
      "Sonuçlarınla karşılaştırılan günlük ruh hâli ve uyku notları",
    ] },
    { title: "Değerlendirme ve uyarılar", items: [
      "Herhangi bir haftanın, ayın, çeyreğin veya seçtiğin tarihlerin değerlendirmesi",
      "Kendi alışkanlıkların hakkında telefon uyarıları",
    ] },
    { title: "Verilerin", items: [
      "Binance, Bybit, OKX, KuCoin ve Bitget: dosyayla veya salt okunur bağlantıyla",
      "MetaTrader 4 ve 5 raporları, elle eklenen işlemler",
      "Dışa aktarılacak, kaydedilecek veya yazdırılacak raporlar",
      "Hesabını ve tüm verilerini istediğin zaman silme",
    ] },
  ],
  never: "Asla eklenmeyecekler",
  neverItems: ["Al-sat sinyalleri", "Alım veya satım tavsiyesi"],
  advice: "TraderBoard geçmiş işlemlerini anlatır. Yalnızca eğitim amaçlıdır, yatırım tavsiyesi değildir.",
  storage: "İşlemlerin ve notların TraderBoard'un sunucusunda saklanır. Diğer kullanıcılar bunları göremez, ancak TraderBoard'u yönetenler veritabanına erişebilir. Bir borsanın güncel tutulmasını istersen salt okunur anahtarı, bağlantıyı kesene kadar şifreli saklanır. Tek seferlik içe aktarmada anahtar kaydedilmez.",
};

const TEXT: Record<string, Text> = { en, ar, tr, zh, ru, es, ko };

export default function Plans() {
  const { lang } = useI18n();
  const tx = TEXT[lang] ?? en;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{tx.title}</h1>
        <p className="text-muted-foreground mt-1">{tx.subtitle}</p>
      </div>

      <div className="bg-card border-2 border-primary/40 rounded-2xl p-6 space-y-3">
        <div className="text-sm font-semibold text-muted-foreground" dir="ltr">{tx.plan}</div>
        <div className="flex items-baseline gap-2">
          <bdi dir="ltr" className="text-4xl font-black text-primary">{tx.price}</bdi>
          <span className="text-muted-foreground">{tx.per}</span>
        </div>
        <p className="text-sm rounded-lg bg-primary/5 border border-primary/20 px-3 py-2">{tx.early}</p>
      </div>

      <div className="bg-card border border-border rounded-2xl p-6">
        <h2 className="text-lg font-semibold mb-4">{tx.included}</h2>
        <div className="grid sm:grid-cols-2 gap-6">
          {tx.groups.map(g => (
            <div key={g.title}>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">{g.title}</h3>
              <ul className="space-y-2">
                {g.items.map(item => (
                  <li key={item} className="flex items-start gap-2 text-sm">
                    <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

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
        {[tx.advice, tx.storage, say("The official news in TraderBoard, such as that of the European Central Bank, is also free on the sources' own websites.")].map(line => (
          <div key={line} className="flex items-start gap-2 p-3 rounded-xl border border-border text-xs text-muted-foreground">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
            <span>{line}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

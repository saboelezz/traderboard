import { Link } from "wouter";
import { useI18n } from "@/lib/i18n";
import { contactEmail } from "@/lib/runtime-config";

/**
 * Privacy policy and terms. Written to match what the site actually does; have them reviewed by a
 * lawyer before launch. Arabic and English; the other languages show English.
 * Update UPDATED when the text changes.
 */
const UPDATED = "2026-12-18";

interface Doc { title: string; updated: string; contact: string; back: string; sections: [string, string[]][] }

const PRIVACY: Record<"en" | "ar", Doc> = {
  en: {
    title: "Privacy policy", updated: "Last updated", contact: "Questions or requests about your data: write to", back: "Back",
    sections: [
      ["What we collect", [
        "Your account: email address and name. Sign-in is handled by Clerk, our sign-in provider; we never see your password.",
        "Trading data you import or type in: dates, pairs, prices, amounts, fees and results.",
        "What you write: daily notes, mood, sleep and whether you kept to your plan.",
        "Settings: language, time zone and alert times.",
        "If you turn on phone alerts: the address your browser's push service gives us to deliver them.",
        "Technical records of requests and errors, kept to keep the service secure and working.",
      ]],
      ["What we never collect", [
        "Exchange passwords or exchange API keys. We never connect to your exchange account.",
        "Payment card details.",
      ]],
      ["Why we use it", [
        "Only to show you your own analytics, send the alerts you turn on, and keep the service secure.",
        "We do not sell your data, show advertising, or share your data with other customers.",
      ]],
      ["Who else handles it", [
        "Our hosting provider, which runs the servers and the database. Depending on its location, your data may be stored outside Saudi Arabia.",
        "Clerk, for sign-in.",
        "Browser push services (Google, Apple, Mozilla, Microsoft), which carry alert messages encrypted so that only your device can read them.",
      ]],
      ["How long we keep it", [
        "As long as you have an account. When you delete your account in Settings, your trades, notes, settings and alert data are deleted from our database straight away. Copies in our host's routine backups expire on their normal schedule.",
      ]],
      ["Your rights", [
        "Under Saudi Arabia's Personal Data Protection Law you may ask to see, correct or delete your data, and withdraw your consent. You can delete everything yourself in Settings, or write to us.",
      ]],
      ["Security", [
        "All connections are encrypted (HTTPS). Every account sees only its own data.",
      ]],
      ["Changes", [
        "If this policy changes, we will update it here and change the date above.",
      ]],
    ],
  },
  ar: {
    title: "سياسة الخصوصية", updated: "آخر تحديث", contact: "للأسئلة أو الطلبات المتعلقة ببياناتك، راسلنا على", back: "رجوع",
    sections: [
      ["ما الذي نجمعه", [
        "حسابك: البريد الإلكتروني والاسم. يتولى Clerk، مزوّد تسجيل الدخول لدينا، عملية الدخول؛ ولا نرى كلمة مرورك أبدًا.",
        "بيانات التداول التي تستوردها أو تكتبها: التواريخ والأزواج والأسعار والكميات والرسوم والنتائج.",
        "ما تكتبه: الملاحظات اليومية والمزاج والنوم وهل التزمت بخطتك.",
        "الإعدادات: اللغة والمنطقة الزمنية وأوقات التنبيهات.",
        "إذا فعّلت تنبيهات الهاتف: العنوان الذي تعطينا إياه خدمة الإشعارات في متصفحك لإيصالها.",
        "سجلات تقنية للطلبات والأخطاء، نحتفظ بها لحماية الخدمة واستمرار عملها.",
      ]],
      ["ما لا نجمعه أبدًا", [
        "كلمات مرور البورصات أو مفاتيح API الخاصة بها. لا نتصل بحسابك في البورصة أبدًا.",
        "بيانات بطاقات الدفع.",
      ]],
      ["لماذا نستخدمها", [
        "فقط لنعرض عليك تحليلاتك أنت، ونرسل التنبيهات التي تفعّلها، ونحمي الخدمة.",
        "لا نبيع بياناتك، ولا نعرض إعلانات، ولا نشارك بياناتك مع عملاء آخرين.",
      ]],
      ["من يتعامل معها أيضًا", [
        "مزوّد الاستضافة الذي يشغّل الخوادم وقاعدة البيانات. قد تُخزَّن بياناتك خارج المملكة العربية السعودية بحسب موقعه.",
        "Clerk، لتسجيل الدخول.",
        "خدمات الإشعارات في المتصفحات (Google وApple وMozilla وMicrosoft)، التي تنقل رسائل التنبيه مشفّرة بحيث لا يقرؤها إلا جهازك.",
      ]],
      ["مدة الاحتفاظ", [
        "طوال وجود حسابك. عند حذف حسابك من الإعدادات تُحذف صفقاتك وملاحظاتك وإعداداتك وبيانات التنبيهات من قاعدة بياناتنا فورًا. أما النسخ الموجودة في النسخ الاحتياطية الدورية لدى مزوّد الاستضافة فتنتهي وفق جدولها المعتاد.",
      ]],
      ["حقوقك", [
        "بموجب نظام حماية البيانات الشخصية في المملكة العربية السعودية يحق لك طلب الاطلاع على بياناتك أو تصحيحها أو حذفها، وسحب موافقتك. يمكنك حذف كل شيء بنفسك من الإعدادات، أو مراسلتنا.",
      ]],
      ["الأمان", [
        "جميع الاتصالات مشفّرة (HTTPS). ولا يرى كل حساب إلا بياناته.",
      ]],
      ["التغييرات", [
        "إذا تغيّرت هذه السياسة سنحدّثها هنا ونغيّر التاريخ أعلاه.",
      ]],
    ],
  },
};

const TERMS: Record<"en" | "ar", Doc> = {
  en: {
    title: "Terms of use", updated: "Last updated", contact: "Questions about these terms: write to", back: "Back",
    sections: [
      ["What TraderBoard is", [
        "TraderBoard analyses your own past trades to help you understand your habits and results.",
        "It is not investment, financial or psychological advice. It gives no signals to buy or sell. Past behaviour does not predict future results, and every trading decision is yours.",
        "The analysis is only as good as the data you provide.",
      ]],
      ["Your account", [
        "You must be at least 18 years old. Give accurate details and keep your sign-in safe.",
        "You may delete your account at any time in Settings.",
      ]],
      ["Your data", [
        "Your trading data stays yours. You allow us to store and process it only to provide the service to you, as described in the privacy policy.",
      ]],
      ["Fair use", [
        "Do not attack, overload or try to break into the service, copy it automatically, or upload other people's data without their permission.",
        "We may suspend accounts that break these terms.",
      ]],
      ["The service", [
        "We work to keep TraderBoard running and correct, but it is provided as it is, without a guarantee that it will always be available or free of errors. We may change or remove features.",
        "If paid plans are offered, the price and conditions will be shown before you pay.",
      ]],
      ["Responsibility", [
        "To the extent the law allows, we are not responsible for trading losses or for decisions made using the service.",
      ]],
      ["Law", [
        "These terms are governed by the laws of the Kingdom of Saudi Arabia.",
      ]],
    ],
  },
  ar: {
    title: "شروط الاستخدام", updated: "آخر تحديث", contact: "للأسئلة حول هذه الشروط، راسلنا على", back: "رجوع",
    sections: [
      ["ما هو TraderBoard", [
        "يحلّل TraderBoard صفقاتك السابقة أنت ليساعدك على فهم عاداتك ونتائجك.",
        "ليس نصيحة استثمارية أو مالية أو نفسية. ولا يقدّم إشارات للشراء أو البيع. السلوك السابق لا يتنبأ بالنتائج المستقبلية، وكل قرار تداول قرارك أنت.",
        "دقة التحليل بقدر دقة البيانات التي تقدّمها.",
      ]],
      ["حسابك", [
        "يجب ألا يقل عمرك عن 18 عامًا. قدّم بيانات صحيحة واحفظ وسيلة دخولك.",
        "يمكنك حذف حسابك في أي وقت من الإعدادات.",
      ]],
      ["بياناتك", [
        "بيانات تداولك تبقى ملكك. وتسمح لنا بتخزينها ومعالجتها فقط لتقديم الخدمة لك، كما توضح سياسة الخصوصية.",
      ]],
      ["الاستخدام العادل", [
        "لا تهاجم الخدمة أو تثقل عليها أو تحاول اختراقها، ولا تنسخها آليًا، ولا ترفع بيانات غيرك دون إذنه.",
        "يحق لنا إيقاف الحسابات المخالفة لهذه الشروط.",
      ]],
      ["الخدمة", [
        "نعمل على أن يبقى TraderBoard متاحًا وصحيحًا، لكنه يُقدَّم كما هو، دون ضمان أن يكون متاحًا دائمًا أو خاليًا من الأخطاء. وقد نغيّر الميزات أو نزيلها.",
        "إذا قُدّمت خطط مدفوعة فسيُعرض السعر والشروط قبل الدفع.",
      ]],
      ["المسؤولية", [
        "في الحدود التي يسمح بها النظام، لسنا مسؤولين عن خسائر التداول أو عن القرارات المتخذة باستخدام الخدمة.",
      ]],
      ["النظام الحاكم", [
        "تخضع هذه الشروط لأنظمة المملكة العربية السعودية.",
      ]],
    ],
  },
};

function LegalPage({ docs }: { docs: Record<"en" | "ar", Doc> }) {
  const { lang } = useI18n();
  const d = docs[lang === "ar" ? "ar" : "en"];
  return (
    <article lang={lang === "ar" ? "ar" : "en"} dir={lang === "ar" ? "rtl" : "ltr"} className="mx-auto max-w-3xl space-y-6 px-4 py-8 text-foreground">
      <header className="space-y-1">
        <Link href="/" className="text-sm text-primary hover:underline">{d.back}</Link>
        <h1 className="text-3xl font-bold tracking-tight">{d.title}</h1>
        <p className="text-sm text-muted-foreground">{d.updated}: <bdi dir="ltr">{UPDATED}</bdi></p>
      </header>
      {d.sections.map(([heading, paragraphs]) => (
        <section key={heading} className="space-y-2">
          <h2 className="text-lg font-semibold">{heading}</h2>
          {paragraphs.map(p => <p key={p} className="leading-relaxed text-muted-foreground">{p}</p>)}
        </section>
      ))}
      {contactEmail && (
        <p className="border-t border-border pt-4 text-sm">
          {d.contact} <a href={`mailto:${contactEmail}`} className="text-primary hover:underline"><bdi dir="ltr">{contactEmail}</bdi></a>
        </p>
      )}
    </article>
  );
}

export const Privacy = () => <LegalPage docs={PRIVACY} />;
export const Terms = () => <LegalPage docs={TERMS} />;

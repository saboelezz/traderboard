/**
 * Privacy policy and terms in every language of the site. Written to match what the site actually does; have them
 * reviewed by a lawyer before launch. When what the site does changes, change every language and UPDATED.
 */
import { COMPANY } from "@/lib/company";
import type { Lang } from "@/lib/i18n";

export const UPDATED = "2027-01-01";
export interface Doc { title: string; updated: string; contact: string; back: string; sections: [string, string[]][] }

export const PRIVACY: Record<Lang, Doc> = {
  en: {
    title: "Privacy policy", updated: "Last updated", contact: "Questions or requests about your data?", back: "Back",
    sections: [
      ["Welcome", [
        "Thank you for trusting TraderBoard with something as personal as your trading history. We value that trust and work to deserve it: we collect what the service needs, we explain it openly, and we leave the important choices to you.",
        "This policy describes, in plain words, what information reaches us, why we use it, who helps us look after it, how long it stays with us, and what you can ask of us at any time. We kindly invite you to read it, and to write to us if anything is unclear.",
      ]],
      ["Who we are", [
        `TraderBoard is a platform of ${COMPANY}. In this policy "we" and "us" mean that company, which decides how your data is used.`,
        "TraderBoard is meant for people aged 18 or older, as our terms of use explain.",
      ]],
      ["Your account and your trades", [
        "When you open an account, we receive your name and email address. Clerk, our sign-in provider, looks after sign-in, so we never see your password.",
        "TraderBoard opens by invitation. We keep the day you joined the list, the language you read in and, if you came with a code, whose invitation it was. When your place is ready, we write to your email address.",
        "To show you your own analysis, we keep the trading data you import or type in: dates, pairs, prices, amounts, fees and results.",
        "Numbers alone rarely tell the whole story, so you may also choose to add daily notes, your mood and sleep, whether you kept to your plan, tags on your trades, and the costs of your trading. Sharing these is entirely up to you.",
      ]],
      ["When you connect an exchange", [
        "Connecting an exchange is always your choice. If you do, you give us an API key, and we use it only to read your trades and, if you stay connected, what your trading account holds, your deposits, withdrawals and transfers, and what futures cost you. We never place orders or move money.",
        "If you ask us to keep your trades up to date, we store the key encrypted until you disconnect, and for such a connection we do not accept a key that can withdraw your money. We also save one balance a day and those money moves: the amount, the date and what the exchange shows about the other side, such as the name or nickname, account number, wallet address and payment method, but never an email address or phone number.",
        "If you prefer a one-time import, we save the trades themselves. The key, your balance and your money moves are not saved.",
        "If you upload a MetaTrader report, we save your account number, your trades, your deposits and withdrawals, and the balance of each day from it, so that your cash flow is complete.",
        "MetaTrader works without a key. If you put our add-on in your own MetaTrader, it sends us your account number, your trades, your deposits and withdrawals, and your balance, together with a personal code that can do nothing but add these to your account. We never ask for your MetaTrader password. Remove the add-on or disconnect whenever you like, and nothing more is sent.",
      ]],
      ["When you write to us", [
        "Your messages on the Feedback page are always welcome. We keep the message, the page you wrote it from and our answer. The people who run TraderBoard read them together with your name and email address, so that they can help you properly.",
        "You can also write to us without an account, on the Contact page. That message and the email address you give us arrive in our mailbox, which an email provider runs for us, and so does a copy of each message from the Feedback page. We use them only to help you, and delete them there whenever you ask.",
      ]],
      ["Our newsletter", [
        "If you would like our newsletter, leave your email address and confirm it through the link we send you. Only then does your address join our list, together with the language you read in and the day you confirmed. The list is kept in the same mailbox.",
        "We use these details only to send you the newsletter, whether you have an account or not. You can leave at any time: just answer one of our emails, and we will delete your address from the list.",
      ]],
      ["Settings, alerts and technical records", [
        "We remember your preferences so that you do not have to set them again: for example your language, currency, time zone and alert times, the reports you save, and the strategy and rules you choose.",
        "If you turn on phone alerts, your browser's push service gives us an address for delivering them. We keep that address for this purpose, together with a short record of the alerts already sent, so that none reaches you twice.",
        "Like most online services, ours also keeps technical records of requests and errors. They help us keep the service secure and working.",
      ]],
      ["Visits to our open pages", [
        "Some of our pages are open to everyone, before signing in. We take an interest in how they are used, so that they become clearer and more helpful. For this we count which pages are opened, where people click, how far they scroll, the website they came from, the type of device and browser, the language, and the approximate location (country and city).",
        "We count this on our own server, without cookies and without saving your internet address. The counting stops when you go to sign in, so what you do inside your account is never part of it.",
      ]],
      ["Cookies and your device", [
        "Clerk uses cookies to keep you signed in. We add two small ones of our own, which remember your currency and your time zone. Your browser also keeps a few of your choices on your own device, such as the language and the light or dark look. None of this is used for advertising.",
      ]],
      ["What we never ask for", [
        "We never collect your exchange password or your payment card details. If someone asks you for them in our name, please do not share them, and kindly let us know.",
      ]],
      ["How we use your data", [
        "We use your data only for a few clear purposes: to show you your own analysis, to send the alerts you turn on, to answer your messages, to send you our newsletter if you asked for it, to keep the service secure, and to see how the pages open to everyone are used.",
        "We do not sell your data, show advertising, or share your data with other customers.",
      ]],
      ["Those who help us", [
        "Like most services, TraderBoard relies on a few established providers, each for its own part of the work.",
        "Our hosting provider runs the servers and the database. Depending on its location, your data may be stored outside Saudi Arabia. Clerk looks after sign-in.",
        "The exchange you connect receives your key when we read your trades and balance from it. The push services of browsers (Google, Apple, Mozilla, Microsoft) carry the alert messages, encrypted so that only your device can read them.",
      ]],
      ["How long we keep it", [
        "We keep your data for as long as you have an account. When you disconnect an exchange, we delete its key, while the trades, balances and money moves already saved stay in your account.",
        "If you ever decide to leave, you can delete your account yourself in Settings. Your trades, expenses, notes, messages to us, settings, exchange keys, balances, money moves and alert data are then deleted from our database straight away, and we ask Clerk to delete your sign-in as well. Copies in our host's routine backups expire on their normal schedule.",
      ]],
      ["How we protect it", [
        "All connections are encrypted (HTTPS), the exchange keys we keep are stored encrypted, and every account sees only its own data.",
        "We would also like to be open with you: other customers cannot see your data, but the people who run TraderBoard can access the database, because looking after the service requires it.",
        "No online service can promise complete security, so we kindly ask for your help too: please keep your sign-in safe, and never give us a key that can withdraw money.",
      ]],
      ["Your rights", [
        "Under Saudi Arabia's Personal Data Protection Law you may ask to see, correct or delete your data, and withdraw your consent.",
        "You can delete everything yourself in Settings at any time. If you would rather write to us, we will be glad to help.",
      ]],
      ["Changes to this policy", [
        "As TraderBoard grows, we may need to refine this policy. When we do, we will update it here and change the date above, so that you always know which version you are reading. Thank you for taking the time to read it.",
      ]],
    ],
  },
  ar: {
    title: "سياسة الخصوصية", updated: "آخر تحديث", contact: "لديك سؤال أو طلب يتعلق ببياناتك؟", back: "رجوع",
    sections: [
      ["أهلًا بك", [
        "نشكرك على ثقتك في TraderBoard حين تضع بين أيدينا أمرًا خاصًا مثل سجل صفقاتك. ونحن نقدّر هذه الثقة ونعمل على أن نستحقها: نجمع ما تحتاج إليه الخدمة، ونشرحه بوضوح، ونترك لك القرارات المهمة.",
        "توضح هذه السياسة بلغة بسيطة ما يصلنا من معلومات، ولماذا نستخدمها، ومن يساعدنا في العناية بها، وكم تبقى لدينا، وما يمكنك أن تطلبه منا في أي وقت. ندعوك إلى قراءتها، ويسعدنا أن تراسلنا إذا كان فيها ما يحتاج إلى توضيح.",
      ]],
      ["من نحن", [
        `TraderBoard منصة تابعة لشركة ${COMPANY}. تعني «نحن» في هذه السياسة تلك الشركة، وهي التي تقرر كيف تُستخدم بياناتك.`,
        "منصة TraderBoard مخصّصة لمن أتمّوا 18 عامًا، كما توضح شروط الاستخدام.",
      ]],
      ["حسابك وصفقاتك", [
        "عند فتح حسابك يصلنا اسمك وبريدك الإلكتروني. ويتولى Clerk، مزوّد تسجيل الدخول لدينا، عملية الدخول، فلا نرى كلمة مرورك أبدًا.",
        "يفتح TraderBoard أبوابه بالدعوة. ونحتفظ بيوم انضمامك إلى القائمة، وباللغة التي تقرأ بها، وبصاحب الدعوة إذا دخلت برمز. وعندما يجهز مكانك نراسلك على بريدك الإلكتروني.",
        "ولكي نعرض عليك تحليلاتك أنت، نحفظ بيانات التداول التي تستوردها أو تكتبها: التواريخ والأزواج والأسعار والكميات والرسوم والنتائج.",
        "ولأن الأرقام وحدها نادرًا ما تروي القصة كاملة، يمكنك أيضًا أن تضيف ملاحظاتك اليومية، ومزاجك ونومك، وهل التزمت بخطتك، ووسومًا على صفقاتك، ومصاريف تداولك. ومشاركة ذلك متروكة لك تمامًا.",
      ]],
      ["عند ربط منصة تداول", [
        "ربط المنصة خيارك دائمًا. فإذا ربطتها أعطيتنا مفتاح API، ونستخدمه فقط لقراءة صفقاتك، وإذا بقيت مرتبطًا نقرأ أيضًا ما في حساب التداول لديك، وإيداعاتك وسحوباتك وتحويلاتك، وتكاليف العقود الآجلة. ولا ننفّذ أوامر ولا ننقل أموالًا أبدًا.",
        "وإذا طلبت تحديث صفقاتك تلقائيًا، نحفظ المفتاح مشفّرًا إلى أن تلغي الربط، ولا نقبل لهذا الربط مفتاحًا يسمح بسحب أموالك. ونحفظ كذلك رصيدًا واحدًا لكل يوم، وتلك الحركات المالية: المبلغ والتاريخ وما تعرضه المنصة عن الطرف الآخر، مثل الاسم أو الاسم المستعار ورقم الحساب وعنوان المحفظة وطريقة الدفع، ولا نحفظ أبدًا بريدًا إلكترونيًا أو رقم هاتف.",
        "أما إذا فضّلت الاستيراد لمرة واحدة، فنحفظ الصفقات نفسها، ولا نحفظ المفتاح ولا رصيدك ولا حركاتك المالية.",
        "وإذا رفعت تقرير MetaTrader، حفظنا منه رقم حسابك وصفقاتك وإيداعاتك وسحوباتك ورصيد كل يوم، لتكون تدفقاتك النقدية كاملة.",
        "أما MetaTrader فلا يحتاج إلى مفتاح. فإذا وضعت إضافتنا في MetaTrader لديك أرسلت إلينا رقم حسابك وصفقاتك وإيداعاتك وسحوباتك ورصيدك، مع رمز شخصي لا يفعل شيئًا سوى إضافة هذه البيانات إلى حسابك. ولا نطلب كلمة مرور MetaTrader أبدًا. ويمكنك إزالة الإضافة أو إلغاء الربط متى شئت، فلا يُرسل بعدها شيء.",
      ]],
      ["عندما تراسلنا", [
        "نرحّب دائمًا برسائلك في صفحة «رأيك». ونحفظ الرسالة، والصفحة التي كتبتها منها، وإجابتنا. ويقرؤها القائمون على TraderBoard مع اسمك وبريدك الإلكتروني، ليتمكنوا من مساعدتك على أفضل وجه.",
        "ويمكنك أيضًا أن تراسلنا من دون حساب، من صفحة «تواصل معنا». وتصل رسالتك، ومعها عنوان البريد الإلكتروني الذي تعطينا إياه، إلى صندوق بريدنا، الذي يشغّله لنا مزوّد خدمة بريد إلكتروني، وتصل إليه أيضًا نسخة من كل رسالة من صفحة «رأيك». ولا نستخدمها إلا لمساعدتك، ونحذفها منه متى طلبت ذلك.",
      ]],
      ["نشرتنا البريدية", [
        "إذا رغبت في نشرتنا البريدية، فاترك لنا عنوان بريدك الإلكتروني وأكّده من الرابط الذي نرسله إليك. وعندها فقط نضيف عنوانك إلى قائمتنا، ومعه اللغة التي تقرأ بها ويوم التأكيد. ونحفظ هذه القائمة في صندوق البريد نفسه.",
        "ولا نستخدم هذه البيانات إلا لإرسال النشرة إليك، سواء كان لديك حساب أم لا. ويمكنك إلغاء اشتراكك في أي وقت: يكفي أن ترد على أي رسالة منّا، فنحذف عنوانك من القائمة.",
      ]],
      ["الإعدادات والتنبيهات والسجلات التقنية", [
        "نتذكّر تفضيلاتك حتى لا تضطر إلى ضبطها من جديد، مثل اللغة والعملة والمنطقة الزمنية وأوقات التنبيهات، والتقارير التي تحفظها، والاستراتيجية والقواعد التي تختارها.",
        "وإذا فعّلت تنبيهات الجوال، تعطينا خدمة الإشعارات في متصفحك عنوانًا لإيصالها. نحتفظ بهذا العنوان لهذا الغرض، ومعه سجل قصير بالتنبيهات المرسلة، حتى لا يصلك التنبيه نفسه مرتين.",
        "وكمعظم الخدمات على الإنترنت، نحتفظ بسجلات تقنية للطلبات والأخطاء، تساعدنا على حماية الخدمة واستمرار عملها.",
      ]],
      ["زيارات الصفحات المفتوحة", [
        "بعض صفحاتنا مفتوحة للجميع قبل تسجيل الدخول. ونهتم بمعرفة كيف تُستخدم، لتصبح أوضح وأنفع. ولهذا نحصي الصفحات التي تُفتح، ومواضع النقر، ومقدار التمرير، والموقع الذي جاء منه الزائر، ونوع الجهاز والمتصفح، واللغة، والمكان التقريبي (الدولة والمدينة).",
        "نحصي ذلك على خادمنا الخاص، بلا ملفات تعريف ارتباط وبلا حفظ عنوانك على الإنترنت. ويتوقف الإحصاء عند انتقالك إلى تسجيل الدخول، فلا يشمل أبدًا ما تفعله داخل حسابك.",
      ]],
      ["ملفات تعريف الارتباط وجهازك", [
        "يستخدم Clerk ملفات تعريف الارتباط ليبقيك مسجّل الدخول. ونضيف نحن ملفين صغيرين يتذكران عملتك ومنطقتك الزمنية. كما يحفظ متصفحك بعض اختياراتك على جهازك أنت، مثل اللغة والمظهر الفاتح أو الداكن. ولا يُستخدم شيء من ذلك في الإعلانات.",
      ]],
      ["ما لا نطلبه أبدًا", [
        "لا نجمع أبدًا كلمة مرورك في منصة التداول ولا بيانات بطاقات الدفع. وإذا طلبها منك أحد باسمنا، فنرجو ألا تشاركها معه، وأن تتكرم بإبلاغنا.",
      ]],
      ["كيف نستخدم بياناتك", [
        "نستخدم بياناتك لأغراض قليلة وواضحة فقط: لنعرض عليك تحليلاتك أنت، ونرسل التنبيهات التي تفعّلها، ونجيب عن رسائلك، ونرسل إليك نشرتنا البريدية إن طلبتها، ونحمي الخدمة، ونعرف كيف تُستخدم الصفحات المفتوحة للجميع.",
        "لا نبيع بياناتك، ولا نعرض إعلانات، ولا نشارك بياناتك مع عملاء آخرين.",
      ]],
      ["من يساعدنا", [
        "كمعظم الخدمات، يعتمد TraderBoard على عدد قليل من الجهات المتخصصة، ولكل منها دورها في العمل.",
        "يشغّل مزوّد الاستضافة الخوادم وقاعدة البيانات، وقد تُخزَّن بياناتك خارج المملكة العربية السعودية بحسب موقعه. ويتولى Clerk تسجيل الدخول.",
        "وتستلم المنصة التي تربطها مفتاحك عندما نقرأ منها صفقاتك ورصيدك. أما خدمات الإشعارات في المتصفحات (Google وApple وMozilla وMicrosoft) فتنقل رسائل التنبيه مشفّرة بحيث لا يقرؤها إلا جهازك.",
      ]],
      ["مدة الاحتفاظ", [
        "نحتفظ ببياناتك طوال وجود حسابك. وعندما تلغي ربط منصة نحذف مفتاحها، وتبقى في حسابك الصفقات والأرصدة والحركات المالية التي حُفظت من قبل.",
        "وإذا قررت يومًا أن تغادرنا، يمكنك حذف حسابك بنفسك من الإعدادات. عندها تُحذف فورًا من قاعدة بياناتنا صفقاتك ومصاريفك وملاحظاتك ورسائلك إلينا وإعداداتك ومفاتيح المنصات والأرصدة والحركات المالية وبيانات التنبيهات، ونطلب من Clerk حذف بيانات دخولك أيضًا. أما النسخ الاحتياطية الدورية لدى مزوّد الاستضافة فتنتهي وفق جدولها المعتاد.",
      ]],
      ["كيف نحميها", [
        "جميع الاتصالات مشفّرة (HTTPS)، ومفاتيح المنصات التي نحتفظ بها مخزّنة مشفّرة، ولا يرى كل حساب إلا بياناته.",
        "ونودّ أن نكون صريحين معك: لا يستطيع العملاء الآخرون رؤية بياناتك، لكن القائمين على TraderBoard يستطيعون الوصول إلى قاعدة البيانات، لأن العناية بالخدمة تتطلب ذلك.",
        "ولا تستطيع أي خدمة على الإنترنت أن تعد بأمان كامل، لذلك نرجو مساعدتك أيضًا: حافظ على بيانات دخولك، ولا تعطنا أبدًا مفتاحًا يسمح بسحب الأموال.",
      ]],
      ["حقوقك", [
        "بموجب نظام حماية البيانات الشخصية في المملكة العربية السعودية يحق لك طلب الاطلاع على بياناتك أو تصحيحها أو حذفها، وسحب موافقتك.",
        "ويمكنك حذف كل شيء بنفسك من الإعدادات في أي وقت. وإذا فضّلت مراسلتنا، فسنساعدك بكل سرور.",
      ]],
      ["التغييرات على هذه السياسة", [
        "مع تطوّر TraderBoard قد نحتاج إلى تحديث هذه السياسة. وعندها سنحدّثها هنا ونغيّر التاريخ أعلاه، لتعرف دائمًا أي نسخة تقرأ. ونشكرك على وقتك في قراءتها.",
      ]],
    ],
  },
  tr: {
    title: "Gizlilik politikası", updated: "Son güncelleme", contact: "Verilerinizle ilgili bir sorunuz veya talebiniz mi var?", back: "Geri",
    sections: [
      ["Hoş geldiniz", [
        "İşlem geçmişiniz gibi kişisel bir konuda TraderBoard'a güvendiğiniz için teşekkür ederiz. Bu güvene değer veriyor ve onu hak etmek için çalışıyoruz: hizmetin ihtiyaç duyduğu bilgileri topluyor, bunu açıkça anlatıyor ve önemli kararları size bırakıyoruz.",
        "Bu politika, bize hangi bilgilerin ulaştığını, bunları neden kullandığımızı, korunmasında bize kimlerin yardımcı olduğunu, bilgilerin bizde ne kadar kaldığını ve bizden her zaman neler isteyebileceğinizi sade bir dille açıklar. Sizi okumaya davet ediyoruz; açık olmayan bir nokta varsa bize yazmanızdan memnuniyet duyarız.",
      ]],
      ["Biz kimiz", [
        `TraderBoard, ${COMPANY} şirketinin bir platformudur. Bu politikada "biz", verilerinizin nasıl kullanılacağına karar veren bu şirketi ifade eder.`,
        "Kullanım koşullarımızda da belirtildiği gibi TraderBoard, 18 yaşını doldurmuş kişiler içindir.",
      ]],
      ["Hesabınız ve işlemleriniz", [
        "Hesap açtığınızda adınız ve e-posta adresiniz bize ulaşır. Oturum açma işlemini giriş sağlayıcımız Clerk yürütür; bu nedenle şifrenizi asla görmeyiz.",
        "TraderBoard davetle açılır. Listeye katıldığınız günü, kullandığınız dili ve bir kodla geldiyseniz sizi kimin davet ettiğini saklarız. Yeriniz hazır olduğunda e-posta adresinize yazarız.",
        "Size kendi analizinizi gösterebilmek için içe aktardığınız veya elle girdiğiniz işlem verilerini saklarız: tarihler, çiftler, fiyatlar, miktarlar, ücretler ve sonuçlar.",
        "Rakamlar tek başına hikâyenin tamamını nadiren anlatır. Bu nedenle dilerseniz günlük notlarınızı, ruh hâlinizi ve uykunuzu, planınıza uyup uymadığınızı, işlemlerinize verdiğiniz etiketleri ve işlem giderlerinizi de ekleyebilirsiniz. Bunları paylaşmak tamamen size kalmıştır.",
      ]],
      ["Bir borsa bağladığınızda", [
        "Borsa bağlamak her zaman sizin tercihinizdir. Bağlarsanız bize bir API anahtarı verirsiniz. Bunu yalnızca işlemlerinizi ve bağlı kalırsanız işlem hesabınızda bulunanları, yatırma, çekme ve transferlerinizi ve vadeli işlemlerin size maliyetini okumak için kullanırız. Asla emir vermeyiz veya para aktarmayız.",
        "İşlemlerinizi güncel tutmamızı isterseniz, bağlantıyı kesene kadar anahtarı şifreli olarak saklarız; böyle bir bağlantı için paranızı çekebilen bir anahtarı kabul etmeyiz. Ayrıca günde bir bakiye ile bu para hareketlerini kaydederiz: tutar, tarih ve borsanın karşı taraf hakkında gösterdikleri; örneğin ad veya takma ad, hesap numarası, cüzdan adresi ve ödeme yöntemi, ancak asla e-posta adresi veya telefon numarası değil.",
        "Tek seferlik içe aktarmayı tercih ederseniz yalnızca işlemleri kaydederiz. Anahtar, bakiyeniz ve para hareketleriniz kaydedilmez.",
        "Bir MetaTrader raporu yüklerseniz, nakit akışınız eksiksiz olsun diye rapordaki hesap numaranızı, işlemlerinizi, yatırma ve çekme işlemlerinizi ve her günün bakiyesini kaydederiz.",
        "MetaTrader anahtarsız çalışır. Eklentimizi kendi MetaTrader'ınıza koyarsanız hesap numaranızı, işlemlerinizi, yatırma ve çekme işlemlerinizi ve bakiyenizi, bunları hesabınıza eklemekten başka bir şey yapamayan kişisel bir kodla birlikte bize gönderir. MetaTrader şifrenizi asla istemeyiz. Eklentiyi dilediğiniz zaman kaldırabilir veya bağlantıyı kesebilirsiniz; bundan sonra hiçbir şey gönderilmez.",
      ]],
      ["Bize yazdığınızda", [
        "Görüşün sayfasından gönderdiğiniz mesajlar bizim için her zaman değerlidir. Mesajı, yazdığınız sayfayı ve yanıtımızı saklarız. TraderBoard'u yönetenler, size gereği gibi yardımcı olabilmek için bunları adınız ve e-posta adresinizle birlikte okur.",
        "Hesabınız olmadan da Bize ulaş sayfasından bize yazabilirsiniz. O mesaj ve verdiğiniz e-posta adresi posta kutumuza gelir; bu kutuyu bizim için bir e-posta sağlayıcısı işletir. Görüşün sayfasından gönderilen her mesajın bir kopyası da oraya gelir. Bunları yalnızca size yardımcı olmak için kullanırız ve siz istediğinizde oradan sileriz.",
      ]],
      ["Bültenimiz", [
        "Bültenimizi almak isterseniz e-posta adresinizi bırakır ve size gönderdiğimiz bağlantıyla onaylarsınız. Adresiniz ancak o zaman, okuduğunuz dil ve onayladığınız gün ile birlikte listemize eklenir. Bu liste aynı posta kutusunda durur.",
        "Bu bilgileri, hesabınız olsun olmasın, yalnızca size bülteni göndermek için kullanırız. İstediğiniz zaman ayrılabilirsiniz: e-postalarımızdan birini yanıtlamanız yeter, adresinizi listeden sileriz.",
      ]],
      ["Ayarlar, uyarılar ve teknik kayıtlar", [
        "Yeniden ayarlamak zorunda kalmamanız için tercihlerinizi hatırlarız: örneğin diliniz, para biriminiz, saat diliminiz ve uyarı saatleriniz, kaydettiğiniz raporlar, seçtiğiniz strateji ve kurallar.",
        "Telefon uyarılarını açarsanız tarayıcınızın bildirim hizmeti, uyarıları iletmemiz için bize bir adres verir. Bu adresi bu amaçla saklarız; aynı uyarı size iki kez ulaşmasın diye gönderilen uyarıların kısa bir kaydını da tutarız.",
        "Çoğu çevrim içi hizmet gibi biz de isteklere ve hatalara ilişkin teknik kayıtlar tutarız. Bunlar hizmeti güvenli ve çalışır durumda tutmamıza yardımcı olur.",
      ]],
      ["Herkese açık sayfalarımıza yapılan ziyaretler", [
        "Bazı sayfalarımız, oturum açmadan önce herkese açıktır. Daha açık ve yararlı olmaları için nasıl kullanıldıklarıyla ilgileniriz. Bu amaçla hangi sayfaların açıldığını, nerelere tıklandığını, sayfanın ne kadar kaydırıldığını, ziyaretçinin geldiği siteyi, cihaz ve tarayıcı türünü, dili ve yaklaşık konumu (ülke ve şehir) sayarız.",
        "Bunu kendi sunucumuzda, çerez kullanmadan ve internet adresinizi kaydetmeden yaparız. Sayım, oturum açmaya geçtiğinizde durur; hesabınızın içinde yaptıklarınız hiçbir zaman buna dâhil olmaz.",
      ]],
      ["Çerezler ve cihazınız", [
        "Clerk, oturumunuzu açık tutmak için çerez kullanır. Biz de para biriminizi ve saat diliminizi hatırlayan iki küçük çerez ekleriz. Tarayıcınız ayrıca dil ve açık veya koyu görünüm gibi bazı tercihlerinizi kendi cihazınızda saklar. Bunların hiçbiri reklam için kullanılmaz.",
      ]],
      ["Asla istemediklerimiz", [
        "Borsa şifrenizi veya ödeme kartı bilgilerinizi asla toplamayız. Biri bunları bizim adımıza isterse lütfen paylaşmayın ve bize haber verin.",
      ]],
      ["Verilerinizi nasıl kullanıyoruz", [
        "Verilerinizi yalnızca birkaç açık amaç için kullanırız: size kendi analizinizi göstermek, açtığınız uyarıları göndermek, mesajlarınızı yanıtlamak, istediyseniz bültenimizi göndermek, hizmeti güvenli tutmak ve herkese açık sayfaların nasıl kullanıldığını görmek.",
        "Verilerinizi satmayız, reklam göstermeyiz ve verilerinizi başka müşterilerle paylaşmayız.",
      ]],
      ["Bize yardımcı olanlar", [
        "Çoğu hizmet gibi TraderBoard da her biri işin kendi bölümünü üstlenen birkaç yerleşik sağlayıcıdan yararlanır.",
        "Barındırma sağlayıcımız sunucuları ve veri tabanını çalıştırır. Konumuna bağlı olarak verileriniz Suudi Arabistan dışında saklanabilir. Oturum açma işlemini Clerk yürütür.",
        "Bağladığınız borsa, işlemlerinizi ve bakiyenizi okuduğumuzda anahtarınızı alır. Tarayıcıların bildirim hizmetleri (Google, Apple, Mozilla, Microsoft) uyarı mesajlarını yalnızca cihazınızın okuyabileceği şekilde şifreli taşır.",
      ]],
      ["Ne kadar süre saklıyoruz", [
        "Verilerinizi hesabınız olduğu sürece saklarız. Bir borsanın bağlantısını kestiğinizde anahtarını sileriz; daha önce kaydedilen işlemler, bakiyeler ve para hareketleri hesabınızda kalır.",
        "Bir gün ayrılmaya karar verirseniz hesabınızı Ayarlar'dan kendiniz silebilirsiniz. O zaman işlemleriniz, giderleriniz, notlarınız, bize gönderdiğiniz mesajlar, ayarlarınız, borsa anahtarlarınız, bakiyeleriniz, para hareketleriniz ve uyarı verileriniz veri tabanımızdan hemen silinir; Clerk'ten de giriş bilgilerinizi silmesini isteriz. Barındırma sağlayıcımızın düzenli yedeklerindeki kopyalar olağan takvimlerine göre sona erer.",
      ]],
      ["Nasıl koruyoruz", [
        "Tüm bağlantılar şifrelidir (HTTPS), sakladığımız borsa anahtarları şifreli tutulur ve her hesap yalnızca kendi verilerini görür.",
        "Size karşı açık olmak isteriz: diğer müşteriler verilerinizi göremez, ancak hizmetin bakımı bunu gerektirdiği için TraderBoard'u yönetenler veri tabanına erişebilir.",
        "Hiçbir çevrim içi hizmet tam güvenlik sözü veremez. Bu nedenle sizden de yardım rica ediyoruz: lütfen giriş bilgilerinizi koruyun ve bize asla para çekebilen bir anahtar vermeyin.",
      ]],
      ["Haklarınız", [
        "Suudi Arabistan Kişisel Verilerin Korunması Kanunu uyarınca verilerinizi görmeyi, düzeltmeyi veya silmeyi talep edebilir ve onayınızı geri çekebilirsiniz.",
        "Her şeyi istediğiniz zaman Ayarlar'dan kendiniz silebilirsiniz. Bize yazmayı tercih ederseniz memnuniyetle yardımcı oluruz.",
      ]],
      ["Bu politikadaki değişiklikler", [
        "TraderBoard geliştikçe bu politikayı güncellememiz gerekebilir. Böyle bir durumda politikayı burada günceller ve yukarıdaki tarihi değiştiririz; böylece hangi sürümü okuduğunuzu her zaman bilirsiniz. Okumaya zaman ayırdığınız için teşekkür ederiz.",
      ]],
    ],
  },
  es: {
    title: "Política de privacidad", updated: "Última actualización", contact: "¿Preguntas o solicitudes sobre tus datos?", back: "Volver",
    sections: [
      ["Te damos la bienvenida", [
        "Gracias por confiar a TraderBoard algo tan personal como tu historial de trading. Valoramos esa confianza y trabajamos para merecerla: recogemos lo que el servicio necesita, lo explicamos con claridad y dejamos en tus manos las decisiones importantes.",
        "Esta política describe, con palabras sencillas, qué información nos llega, para qué la usamos, quién nos ayuda a cuidarla, cuánto tiempo permanece con nosotros y qué puedes pedirnos en cualquier momento. Te invitamos a leerla y a escribirnos si algo no queda claro.",
      ]],
      ["Quiénes somos", [
        `TraderBoard es una plataforma de ${COMPANY}. En esta política, «nosotros» significa esa empresa, que decide cómo se usan tus datos.`,
        "TraderBoard está pensado para personas de 18 años o más, como explican nuestras condiciones de uso.",
      ]],
      ["Tu cuenta y tus operaciones", [
        "Cuando abres una cuenta, recibimos tu nombre y tu correo electrónico. Clerk, nuestro proveedor de acceso, se ocupa del inicio de sesión, así que nunca vemos tu contraseña.",
        "TraderBoard abre por invitación. Guardamos el día en que te uniste a la lista, el idioma en que lees y, si llegaste con un código, de quién era la invitación. Cuando tu lugar está listo, te escribimos a tu correo electrónico.",
        "Para mostrarte tu propio análisis, guardamos los datos de trading que importas o escribes: fechas, pares, precios, cantidades, comisiones y resultados.",
        "Los números por sí solos rara vez cuentan toda la historia. Por eso, si quieres, también puedes añadir notas diarias, tu ánimo y tu sueño, si seguiste tu plan, etiquetas en tus operaciones y los gastos de tu trading. Compartirlos depende por completo de ti.",
      ]],
      ["Cuando conectas un exchange", [
        "Conectar un exchange es siempre decisión tuya. Si lo haces, nos das una clave API, y la usamos solo para leer tus operaciones y, si sigues conectado, lo que hay en tu cuenta de trading, tus depósitos, retiradas y transferencias, y lo que te cuestan los futuros. Nunca damos órdenes ni movemos dinero.",
        "Si nos pides mantener tus operaciones al día, guardamos la clave cifrada hasta que desconectes, y para esa conexión no aceptamos una clave que permita retirar tu dinero. También guardamos un saldo por día y esos movimientos de dinero: el importe, la fecha y lo que el exchange muestra de la otra parte, como el nombre o apodo, el número de cuenta, la dirección de la billetera y el método de pago, pero nunca un correo ni un teléfono.",
        "Si prefieres una importación única, guardamos las operaciones. No se guardan la clave, tu saldo ni tus movimientos de dinero.",
        "Si subes un informe de MetaTrader, guardamos de él tu número de cuenta, tus operaciones, tus depósitos y retiradas y el saldo de cada día, para que tu flujo de caja esté completo.",
        "MetaTrader funciona sin clave. Si pones nuestro complemento en tu propio MetaTrader, nos envía tu número de cuenta, tus operaciones, tus depósitos y retiradas y tu saldo, junto con un código personal que solo sirve para añadir estos datos a tu cuenta. Nunca pedimos tu contraseña de MetaTrader. Quita el complemento o desconecta cuando quieras y no se enviará nada más.",
      ]],
      ["Cuando nos escribes", [
        "Tus mensajes en la página Comentarios son siempre bienvenidos. Guardamos el mensaje, la página desde la que lo escribiste y nuestra respuesta. Quienes gestionan TraderBoard los leen junto con tu nombre y tu correo, para poder ayudarte como mereces.",
        "También puedes escribirnos sin tener una cuenta, en la página Contacto. Ese mensaje y la dirección de correo que nos das llegan a nuestro buzón, que un proveedor de correo gestiona para nosotros, y también llega allí una copia de cada mensaje de la página Comentarios. Los usamos solo para ayudarte, y los borramos de allí siempre que lo pidas.",
      ]],
      ["Nuestro boletín", [
        "Si quieres recibir nuestro boletín, déjanos tu correo y confírmalo con el enlace que te enviamos. Solo entonces tu dirección pasa a nuestra lista, junto con el idioma en el que lees y el día en que la confirmaste. La lista se guarda en el mismo buzón.",
        "Usamos estos datos solo para enviarte el boletín, tengas cuenta o no. Puedes darte de baja cuando quieras: basta con responder a uno de nuestros correos, y borraremos tu dirección de la lista.",
      ]],
      ["Ajustes, alertas y registros técnicos", [
        "Recordamos tus preferencias para que no tengas que elegirlas de nuevo: por ejemplo, el idioma, la moneda, la zona horaria y las horas de las alertas, los informes que guardas, y la estrategia y las reglas que eliges.",
        "Si activas las alertas en el móvil, el servicio de notificaciones de tu navegador nos da una dirección para entregarlas. La guardamos con ese fin, junto con un breve registro de las alertas ya enviadas, para que ninguna te llegue dos veces.",
        "Como la mayoría de los servicios en línea, también conservamos registros técnicos de solicitudes y errores. Nos ayudan a que el servicio sea seguro y funcione.",
      ]],
      ["Visitas a nuestras páginas abiertas", [
        "Algunas de nuestras páginas están abiertas a todos, antes de iniciar sesión. Nos interesa saber cómo se usan para que sean más claras y útiles. Por eso contamos qué páginas se abren, dónde se hace clic, hasta dónde se desplaza la página, el sitio de procedencia, el tipo de dispositivo y navegador, el idioma y la ubicación aproximada (país y ciudad).",
        "Lo contamos en nuestro propio servidor, sin cookies y sin guardar tu dirección de internet. El recuento se detiene cuando vas a iniciar sesión, así que lo que haces dentro de tu cuenta nunca forma parte de él.",
      ]],
      ["Las cookies y tu dispositivo", [
        "Clerk usa cookies para mantener tu sesión iniciada. Nosotros añadimos dos pequeñas, que recuerdan tu moneda y tu zona horaria. Tu navegador también guarda algunas de tus preferencias en tu propio dispositivo, como el idioma y el aspecto claro u oscuro. Nada de esto se usa para publicidad.",
      ]],
      ["Lo que nunca te pediremos", [
        "Nunca recogemos la contraseña de tu exchange ni los datos de tus tarjetas de pago. Si alguien te los pide en nuestro nombre, por favor, no los compartas y ten la amabilidad de avisarnos.",
      ]],
      ["Cómo usamos tus datos", [
        "Usamos tus datos solo para unos pocos fines claros: mostrarte tu propio análisis, enviarte las alertas que actives, responder a tus mensajes, enviarte nuestro boletín si lo has pedido, mantener el servicio seguro y ver cómo se usan las páginas abiertas a todos.",
        "No vendemos tus datos, no mostramos publicidad y no compartimos tus datos con otros clientes.",
      ]],
      ["Quiénes nos ayudan", [
        "Como la mayoría de los servicios, TraderBoard cuenta con unos pocos proveedores consolidados, cada uno para su parte del trabajo.",
        "Nuestro proveedor de alojamiento gestiona los servidores y la base de datos. Según su ubicación, tus datos pueden guardarse fuera de Arabia Saudí. Clerk se ocupa del inicio de sesión.",
        "El exchange que conectes recibe tu clave cuando leemos en él tus operaciones y tu saldo. Los servicios de notificaciones de los navegadores (Google, Apple, Mozilla, Microsoft) transportan las alertas cifradas para que solo tu dispositivo pueda leerlas.",
      ]],
      ["Cuánto tiempo los guardamos", [
        "Guardamos tus datos mientras tengas una cuenta. Cuando desconectas un exchange, borramos su clave; las operaciones, los saldos y los movimientos de dinero ya guardados permanecen en tu cuenta.",
        "Si algún día decides irte, puedes eliminar tu cuenta en Ajustes. Entonces se borran de inmediato de nuestra base de datos tus operaciones, gastos, notas, mensajes, ajustes, claves de exchange, saldos, movimientos de dinero y datos de alertas, y pedimos a Clerk que elimine también tu acceso. Las copias de seguridad rutinarias del alojamiento caducan según su calendario normal.",
      ]],
      ["Cómo los protegemos", [
        "Todas las conexiones están cifradas (HTTPS), las claves de exchange que conservamos se guardan cifradas y cada cuenta ve solo sus propios datos.",
        "También queremos ser transparentes contigo: los demás clientes no pueden ver tus datos, pero quienes gestionan TraderBoard pueden acceder a la base de datos, porque cuidar del servicio lo requiere.",
        "Ningún servicio en línea puede prometer una seguridad total, así que también te pedimos ayuda: por favor, protege tu acceso y no nos des nunca una clave que permita retirar dinero.",
      ]],
      ["Tus derechos", [
        "Según la Ley de Protección de Datos Personales de Arabia Saudí, puedes pedir ver, corregir o borrar tus datos y retirar tu consentimiento.",
        "Puedes borrarlo todo en Ajustes en cualquier momento. Si prefieres escribirnos, te ayudaremos con mucho gusto.",
      ]],
      ["Cambios en esta política", [
        "A medida que TraderBoard crezca, es posible que debamos ajustar esta política. Cuando lo hagamos, la actualizaremos aquí y cambiaremos la fecha de arriba, para que siempre sepas qué versión estás leyendo. Gracias por dedicar tiempo a leerla.",
      ]],
    ],
  },
  zh: {
    title: "隐私政策", updated: "最后更新", contact: "对你的数据有问题或请求？", back: "返回",
    sections: [
      ["欢迎", [
        "感谢你把交易记录这样私人的内容托付给 TraderBoard。我们珍视这份信任，并努力不辜负它：收集服务所需的信息，坦诚说明用途，并把重要的选择留给你。",
        "本政策用平实的语言说明：我们会收到哪些信息、为什么使用、谁协助我们保管、保存多久，以及你随时可以向我们提出哪些要求。诚邀你阅读；如有任何不清楚之处，欢迎随时联系我们。",
      ]],
      ["我们是谁", [
        `TraderBoard 是 ${COMPANY} 旗下平台。本政策中的“我们”指该公司，由其决定如何使用你的数据。`,
        "正如使用条款所述，TraderBoard 面向年满 18 岁的人士。",
      ]],
      ["你的账户与交易", [
        "当你开设账户时，我们会收到你的姓名和电子邮箱。登录由我们的登录服务商 Clerk 处理，因此我们从不会看到你的密码。",
        "TraderBoard 采用邀请制。我们会保存你加入名单的日期、你使用的语言，以及在你使用邀请码时邀请你的人。名额准备好后，我们会给你的电子邮箱写信。",
        "为了向你展示你自己的分析，我们会保存你导入或输入的交易数据：日期、交易对、价格、数量、手续费和结果。",
        "数字本身往往说不完整个故事。因此，你也可以选择添加每日笔记、情绪和睡眠、是否遵守计划、交易标签，以及你的交易支出。是否分享这些内容，完全由你决定。",
      ]],
      ["当你连接交易所时", [
        "是否连接交易所，始终由你选择。如果你选择连接，你会向我们提供 API 密钥。我们仅用它读取你的交易；如果你保持连接，还会读取你交易账户中的资产、充值、提现和转账，以及合约产生的费用。我们绝不下单或转移资金。",
        "如果你选择自动更新交易，我们会加密保存密钥，直到你断开连接；对于这类连接，我们不接受可以提取你资金的密钥。我们还会保存每天一次的余额以及上述资金变动：金额、日期和交易所显示的对方信息，例如姓名或昵称、账号、钱包地址和付款方式，但绝不包括电子邮箱或电话号码。",
        "如果你更愿意一次性导入，我们只保存交易本身，不保存密钥、余额和资金变动。",
        "如果你上传 MetaTrader 报告，我们会保存其中的账号、交易、入金和出金以及每天的余额，让你的现金流完整。",
        "MetaTrader 不需要密钥。如果你把我们的插件放进自己的 MetaTrader，它会向我们发送你的账号、交易、入金和出金以及余额，并附带一个个人代码；这个代码只能把这些数据添加到你的账户，别无他用。我们从不索要你的 MetaTrader 密码。你可以随时移除插件或断开连接，此后不会再发送任何内容。",
      ]],
      ["当你写信给我们时", [
        "我们始终欢迎你在“反馈”页面留言。我们会保存你的消息、你撰写时所在的页面以及我们的回复。为了更好地帮助你，运营 TraderBoard 的人员会连同你的姓名和电子邮箱一起阅读。",
        "没有账户，你也可以在“联系我们”页面给我们写信。这条消息和你留下的邮箱地址会发送到我们的邮箱，该邮箱由一家电子邮件服务商为我们运营；“反馈”页面的每条消息也会有一份副本送到那里。我们只用它们来帮助你，并会在你提出要求时从那里删除。",
      ]],
      ["我们的邮件简报", [
        "如果你想收到我们的邮件简报，请留下邮箱地址，并通过我们发给你的链接确认。只有在你确认之后，你的地址才会加入我们的名单，同时记录你使用的语言和确认日期。这份名单保存在同一个邮箱中。",
        "无论你是否有账户，我们都只用这些信息向你发送简报。你随时可以退订：回复我们的任意一封邮件即可，我们会将你的地址从名单中删除。",
      ]],
      ["设置、提醒与技术记录", [
        "我们会记住你的偏好，免去你重新设置的麻烦，例如语言、货币、时区和提醒时间，你保存的报告，以及你选择的策略和规则。",
        "如果你开启手机提醒，浏览器推送服务会向我们提供一个投递地址。我们仅为此目的保存该地址，并简短记录已发送的提醒，以免同一提醒重复送达。",
        "与大多数在线服务一样，我们也会保留请求和错误的技术记录，它们有助于保障服务安全和正常运行。",
      ]],
      ["公开页面的访问", [
        "我们的部分页面在登录前对所有人开放。我们希望了解这些页面的使用情况，让它们更清晰、更有帮助。为此，我们会统计：打开了哪些页面、点击位置、滚动深度、来源网站、设备和浏览器类型、语言，以及大致位置（国家和城市）。",
        "我们在自己的服务器上统计，不使用 Cookie，也不保存你的网络地址。当你前往登录时统计即停止，因此你在账户内的操作绝不会计入其中。",
      ]],
      ["Cookie 与你的设备", [
        "Clerk 使用 Cookie 来保持你的登录状态。我们自己另外使用两个小型 Cookie，用于记住你的货币和时区。你的浏览器还会在你自己的设备上保存一些选择，例如语言以及浅色或深色外观。这些都不会用于广告。",
      ]],
      ["我们绝不索取的内容", [
        "我们绝不收集你的交易所密码或支付卡信息。如果有人以我们的名义向你索取，请不要提供，并烦请告知我们。",
      ]],
      ["我们如何使用你的数据", [
        "我们仅将你的数据用于少数几个明确的目的：向你展示你自己的分析、发送你开启的提醒、回复你的消息、在你订阅后向你发送邮件简报、保障服务安全，以及了解公开页面的使用情况。",
        "我们不出售你的数据，不展示广告，也不与其他客户共享你的数据。",
      ]],
      ["协助我们的服务商", [
        "与大多数服务一样，TraderBoard 依靠少数几家成熟的服务商，它们各自负责其中一部分工作。",
        "我们的托管服务商负责运行服务器和数据库。视其所在地而定，你的数据可能存储在沙特阿拉伯境外。Clerk 负责登录。",
        "当我们从你连接的交易所读取交易和余额时，该交易所会收到你的密钥。浏览器推送服务（Google、Apple、Mozilla、Microsoft）以加密方式传送提醒，只有你的设备能读取。",
      ]],
      ["保存多久", [
        "在你拥有账户期间，我们会保存你的数据。当你断开某个交易所时，我们会删除其密钥；此前已保存的交易、余额和资金变动会保留在你的账户中。",
        "如果有一天你决定离开，可以在设置中自行删除账户。届时，你的交易、支出、笔记、发给我们的消息、设置、交易所密钥、余额、资金变动和提醒数据会立即从我们的数据库中删除，我们也会请 Clerk 删除你的登录信息。托管商例行备份中的副本会按正常周期过期。",
      ]],
      ["我们如何保护数据", [
        "所有连接均已加密（HTTPS），我们保存的交易所密钥以加密形式存储，每个账户只能看到自己的数据。",
        "我们也愿意向你坦诚说明：其他客户无法看到你的数据，但运营 TraderBoard 的人员可以访问数据库，因为维护服务需要这样做。",
        "没有任何在线服务能够承诺绝对安全，因此我们也恳请你的协助：请妥善保管你的登录信息，并且绝不要向我们提供可以提现的密钥。",
      ]],
      ["你的权利", [
        "根据沙特阿拉伯《个人数据保护法》，你可以要求查看、更正或删除你的数据，并撤回同意。",
        "你可以随时在设置中自行删除全部内容。如果你更愿意联系我们，我们很乐意提供帮助。",
      ]],
      ["本政策的变更", [
        "随着 TraderBoard 的发展，我们可能需要完善本政策。届时我们会在此更新，并修改上方日期，让你始终清楚自己阅读的是哪个版本。感谢你抽出时间阅读。",
      ]],
    ],
  },
  ru: {
    title: "Политика конфиденциальности", updated: "Обновлено", contact: "Есть вопрос или запрос о ваших данных?", back: "Назад",
    sections: [
      ["Добро пожаловать", [
        "Благодарим вас за то, что вы доверяете TraderBoard нечто столь личное, как история ваших сделок. Мы ценим это доверие и стараемся его оправдать: собираем то, что нужно для работы сервиса, открыто об этом рассказываем и оставляем важные решения за вами.",
        "В этой политике простыми словами описано, какие сведения к нам поступают, зачем мы их используем, кто помогает нам о них заботиться, как долго они у нас остаются и о чём вы можете попросить нас в любое время. Приглашаем вас прочитать её и написать нам, если что-то покажется неясным.",
      ]],
      ["Кто мы", [
        `TraderBoard — платформа компании ${COMPANY}. В этой политике «мы» означает эту компанию; она решает, как используются ваши данные.`,
        "TraderBoard предназначен для людей от 18 лет, как сказано в наших условиях использования.",
      ]],
      ["Ваш аккаунт и ваши сделки", [
        "Когда вы открываете аккаунт, мы получаем ваше имя и адрес почты. Вход обеспечивает наш поставщик Clerk, поэтому вашего пароля мы никогда не видим.",
        "TraderBoard открывается по приглашению. Мы храним день, когда вы встали в список, язык, на котором вы читаете, и, если вы пришли с кодом, кто вас пригласил. Когда ваше место готово, мы пишем на ваш адрес почты.",
        "Чтобы показывать вам ваш собственный анализ, мы храним торговые данные, которые вы импортируете или вводите: даты, пары, цены, объёмы, комиссии и результаты.",
        "Одни только цифры редко рассказывают всю историю. Поэтому по желанию вы можете добавить ежедневные заметки, настроение и сон, следование плану, теги к сделкам и расходы на торговлю. Делиться этим или нет — решаете только вы.",
      ]],
      ["Когда вы подключаете биржу", [
        "Подключать биржу или нет — всегда ваш выбор. Если вы её подключаете, вы даёте нам API-ключ. Мы используем его только для чтения сделок, а пока вы подключены — также того, что есть на вашем торговом счёте, пополнений, выводов и переводов и ваших расходов на фьючерсы. Мы никогда не выставляем заявки и не переводим деньги.",
        "Если вы просите обновлять сделки автоматически, мы храним ключ в зашифрованном виде, пока вы не отключите биржу, и не принимаем для такого подключения ключ, который позволяет выводить ваши деньги. Мы также сохраняем один баланс за день и эти движения денег: сумму, дату и то, что биржа показывает о другой стороне, например имя или никнейм, номер счёта, адрес кошелька и способ оплаты, но никогда — адрес почты или номер телефона.",
        "Если вам удобнее разовый импорт, мы сохраняем сами сделки. Ключ, ваш баланс и движения денег не сохраняются.",
        "Если вы загружаете отчёт MetaTrader, мы сохраняем из него номер счёта, сделки, пополнения и выводы, а также баланс на каждый день, чтобы ваш денежный поток был полным.",
        "MetaTrader работает без ключа. Если вы поставите наше дополнение в свой MetaTrader, оно отправит нам номер счёта, сделки, пополнения и выводы и баланс вместе с личным кодом, который умеет только добавлять эти данные в ваш аккаунт. Мы никогда не просим пароль от MetaTrader. Удалите дополнение или отключитесь, когда захотите, и больше ничего отправляться не будет.",
      ]],
      ["Когда вы пишете нам", [
        "Мы всегда рады вашим сообщениям на странице «Отзывы». Мы храним сообщение, страницу, с которой вы его написали, и наш ответ. Команда TraderBoard читает их вместе с вашим именем и адресом почты, чтобы помочь вам как следует.",
        "Вы можете написать нам и без аккаунта, на странице «Связаться с нами». Это сообщение и указанный вами адрес почты приходят в наш почтовый ящик, который обслуживает для нас провайдер электронной почты; туда же приходит копия каждого сообщения со страницы «Отзывы». Мы используем их только для того, чтобы помочь вам, и удаляем их оттуда, как только вы попросите.",
      ]],
      ["Наша рассылка", [
        "Если вы хотите получать нашу рассылку, оставьте адрес почты и подтвердите его по ссылке, которую мы вам пришлём. Только после этого адрес попадает в наш список вместе с языком, на котором вы читаете, и днём подтверждения. Список хранится в том же почтовом ящике.",
        "Мы используем эти данные только для отправки рассылки, независимо от того, есть ли у вас аккаунт. Отписаться можно в любой момент: просто ответьте на одно из наших писем, и мы удалим ваш адрес из списка.",
      ]],
      ["Настройки, уведомления и технические записи", [
        "Мы запоминаем ваши предпочтения, чтобы вам не приходилось задавать их заново: например, язык, валюту, часовой пояс и время уведомлений, сохранённые отчёты, а также выбранные вами стратегию и правила.",
        "Если вы включаете уведомления на телефоне, служба уведомлений вашего браузера даёт нам адрес для их доставки. Мы храним его для этой цели вместе с краткой записью об уже отправленных уведомлениях, чтобы ни одно не пришло вам дважды.",
        "Как и большинство онлайн-сервисов, мы ведём технические записи о запросах и ошибках. Они помогают поддерживать безопасность и работу сервиса.",
      ]],
      ["Посещения открытых страниц", [
        "Некоторые наши страницы открыты для всех ещё до входа. Нам важно понимать, как ими пользуются, чтобы делать их понятнее и полезнее. Для этого мы считаем, какие страницы открывают, куда нажимают, насколько прокручивают, с какого сайта пришли, тип устройства и браузера, язык и примерное местоположение (страна и город).",
        "Мы считаем это на собственном сервере, без файлов cookie и без сохранения вашего интернет-адреса. Подсчёт прекращается, когда вы переходите ко входу, поэтому то, что вы делаете внутри аккаунта, в него никогда не попадает.",
      ]],
      ["Файлы cookie и ваше устройство", [
        "Clerk использует файлы cookie, чтобы вы оставались в аккаунте. Мы добавляем два небольших своих: они запоминают вашу валюту и часовой пояс. Кроме того, браузер хранит некоторые ваши настройки на вашем устройстве, например язык и светлое или тёмное оформление. Ничто из этого не используется для рекламы.",
      ]],
      ["О чём мы никогда не просим", [
        "Мы никогда не собираем ваш пароль от биржи и данные платёжных карт. Если кто-то попросит их от нашего имени, пожалуйста, не сообщайте их и, будьте добры, дайте нам знать.",
      ]],
      ["Как мы используем ваши данные", [
        "Мы используем ваши данные только для нескольких понятных целей: показывать вам ваш собственный анализ, отправлять включённые вами уведомления, отвечать на ваши сообщения, присылать рассылку, если вы на неё подписались, защищать сервис и видеть, как используются страницы, открытые для всех.",
        "Мы не продаём ваши данные, не показываем рекламу и не передаём данные другим клиентам.",
      ]],
      ["Кто нам помогает", [
        "Как и большинство сервисов, TraderBoard опирается на нескольких надёжных поставщиков, и каждый отвечает за свою часть работы.",
        "На серверах нашего хостинг-провайдера работают сайт и база данных. В зависимости от его расположения данные могут храниться за пределами Саудовской Аравии. Вход обеспечивает Clerk.",
        "Биржа, которую вы подключаете, получает ваш ключ, когда мы читаем с неё сделки и баланс. Службы уведомлений браузеров (Google, Apple, Mozilla, Microsoft) передают сообщения в зашифрованном виде: прочитать их может только ваше устройство.",
      ]],
      ["Как долго мы их храним", [
        "Мы храним ваши данные, пока у вас есть аккаунт. Когда вы отключаете биржу, мы удаляем её ключ, а уже сохранённые сделки, балансы и движения денег остаются в вашем аккаунте.",
        "Если однажды вы решите уйти, вы можете сами удалить аккаунт в настройках. Тогда ваши сделки, расходы, заметки, сообщения нам, настройки, ключи бирж, балансы, движения денег и данные уведомлений сразу удаляются из нашей базы, и мы просим Clerk удалить также ваши данные для входа. Копии в регулярных резервных копиях хостинга истекают по обычному графику.",
      ]],
      ["Как мы их защищаем", [
        "Все соединения зашифрованы (HTTPS), ключи бирж хранятся у нас в зашифрованном виде, и каждый аккаунт видит только свои данные.",
        "Мы хотим быть с вами откровенны: другие клиенты не видят ваших данных, но команда TraderBoard имеет доступ к базе данных, потому что этого требует забота о сервисе.",
        "Ни один онлайн-сервис не может обещать полную безопасность, поэтому мы просим и вас о помощи: пожалуйста, берегите свои данные для входа и никогда не давайте нам ключ, который позволяет выводить деньги.",
      ]],
      ["Ваши права", [
        "По Закону Саудовской Аравии о защите персональных данных вы можете запросить доступ к данным, их исправление или удаление и отозвать согласие.",
        "Всё можно в любое время удалить самостоятельно в настройках. Если вам удобнее написать нам, мы с радостью поможем.",
      ]],
      ["Изменения в этой политике", [
        "По мере развития TraderBoard нам может понадобиться уточнить эту политику. Тогда мы обновим её здесь и поменяем дату выше, чтобы вы всегда знали, какую версию читаете. Благодарим вас за время, уделённое чтению.",
      ]],
    ],
  },
  ko: {
    title: "개인정보 처리방침", updated: "최종 업데이트", contact: "내 데이터에 관한 문의나 요청이 있으신가요?", back: "뒤로",
    sections: [
      ["환영합니다", [
        "거래 기록처럼 개인적인 정보를 TraderBoard에 맡겨 주셔서 감사합니다. 저희는 그 신뢰를 소중히 여기며, 이에 보답하기 위해 노력합니다. 서비스에 필요한 정보를 수집하고, 이를 투명하게 설명하며, 중요한 선택은 이용자에게 맡깁니다.",
        "이 방침은 저희에게 어떤 정보가 전달되는지, 왜 사용하는지, 누가 관리를 돕는지, 얼마나 보관하는지, 그리고 언제든지 무엇을 요청하실 수 있는지를 쉬운 말로 설명합니다. 읽어 보시고 분명하지 않은 점이 있으면 언제든지 편하게 연락해 주시기 바랍니다.",
      ]],
      ["운영자", [
        `TraderBoard는 ${COMPANY}의 플랫폼입니다. 이 방침에서 ‘저희’는 데이터 이용 방법을 결정하는 해당 회사를 뜻합니다.`,
        "이용약관에서 설명하듯이 TraderBoard는 만 18세 이상을 위한 서비스입니다.",
      ]],
      ["계정과 거래", [
        "계정을 만들면 이름과 이메일 주소가 저희에게 전달됩니다. 로그인은 로그인 제공업체인 Clerk가 처리하므로 저희는 비밀번호를 볼 수 없습니다.",
        "TraderBoard는 초대제로 운영됩니다. 대기 명단에 등록하신 날짜, 사용하시는 언어, 코드로 들어오신 경우 초대한 분을 보관합니다. 자리가 준비되면 이메일 주소로 연락드립니다.",
        "본인의 분석을 보여드리기 위해 가져오거나 입력한 거래 데이터를 보관합니다. 날짜, 종목, 가격, 수량, 수수료, 결과가 여기에 포함됩니다.",
        "숫자만으로는 모든 이야기를 알기 어렵습니다. 그래서 원하시면 일일 메모, 기분과 수면, 계획을 지켰는지 여부, 거래에 붙이는 태그, 거래 비용도 추가하실 수 있습니다. 이러한 내용을 공유할지는 전적으로 이용자의 선택입니다.",
      ]],
      ["거래소를 연결할 때", [
        "거래소 연결은 언제나 이용자의 선택입니다. 연결하면 API 키를 제공하게 되며, 이 키는 거래를 읽는 데에만 사용합니다. 연결을 유지하면 거래 계정의 보유 자산, 입금·출금·이체, 선물 비용도 읽습니다. 주문을 내거나 돈을 옮기는 일은 절대 없습니다.",
        "거래 자동 업데이트를 선택하면 연결을 끊을 때까지 키를 암호화해 보관하며, 이러한 연결에는 자금을 출금할 수 있는 키를 받지 않습니다. 또한 하루 한 번의 잔고와 위의 자금 이동을 보관합니다. 자금 이동에는 금액, 날짜, 거래소가 보여 주는 상대방 정보(이름이나 닉네임, 계좌 번호, 지갑 주소, 결제 수단 등)가 포함되지만 이메일 주소와 전화번호는 절대 보관하지 않습니다.",
        "일회성 가져오기를 원하시면 거래만 저장합니다. 키, 잔고, 자금 이동은 저장하지 않습니다.",
        "MetaTrader 보고서를 올리시면 현금 흐름이 완전하도록 보고서에 있는 계좌 번호, 거래, 입금과 출금, 날마다의 잔고를 저장합니다.",
        "MetaTrader는 키 없이 작동합니다. 저희 애드온을 본인의 MetaTrader에 넣으면 계좌 번호, 거래, 입금과 출금, 잔고가 개인 코드와 함께 저희에게 전송됩니다. 이 코드는 해당 데이터를 이용자의 계정에 추가하는 일만 할 수 있습니다. MetaTrader 비밀번호는 절대 요구하지 않습니다. 언제든지 애드온을 제거하거나 연결을 끊으실 수 있으며, 그 뒤에는 아무것도 전송되지 않습니다.",
      ]],
      ["저희에게 글을 남기실 때", [
        "‘의견’ 페이지에 남겨 주시는 메시지는 언제나 환영합니다. 메시지, 작성한 페이지, 저희의 답변을 보관합니다. 제대로 도와드릴 수 있도록 TraderBoard 운영자가 이름, 이메일 주소와 함께 읽습니다.",
        "계정이 없어도 ‘문의하기’ 페이지에서 저희에게 글을 남기실 수 있습니다. 그 메시지와 알려 주신 이메일 주소는 이메일 서비스 업체가 저희를 위해 운영하는 메일함으로 들어오며, ‘의견’ 페이지에 남기신 메시지의 사본도 그곳으로 들어옵니다. 도와드리는 데에만 사용하고, 요청하시면 언제든지 그곳에서 삭제합니다.",
      ]],
      ["뉴스레터", [
        "뉴스레터를 받고 싶으시면 이메일 주소를 남기고 저희가 보내드리는 링크로 확인해 주세요. 확인하신 뒤에만 주소가 사용하시는 언어, 확인 날짜와 함께 저희 명단에 들어갑니다. 명단은 같은 메일함에 보관합니다.",
        "계정이 있든 없든 이 정보는 뉴스레터를 보내는 데에만 사용합니다. 언제든지 그만두실 수 있습니다. 저희 메일에 답장만 해 주시면 명단에서 주소를 삭제합니다.",
      ]],
      ["설정, 알림, 기술 기록", [
        "다시 설정하지 않으셔도 되도록 선호 사항을 기억합니다. 예를 들어 언어, 통화, 시간대, 알림 시간, 저장한 보고서, 선택한 전략과 규칙이 있습니다.",
        "휴대폰 알림을 켜면 브라우저의 푸시 서비스가 알림을 전달할 주소를 저희에게 제공합니다. 이 주소는 해당 목적으로 보관하며, 같은 알림이 두 번 가지 않도록 이미 보낸 알림의 간단한 기록도 함께 보관합니다.",
        "대부분의 온라인 서비스와 마찬가지로 요청과 오류의 기술 기록을 보관합니다. 이 기록은 서비스를 안전하고 정상적으로 유지하는 데 도움이 됩니다.",
      ]],
      ["공개 페이지 방문", [
        "일부 페이지는 로그인 전에 누구나 볼 수 있습니다. 이 페이지들을 더 명확하고 유용하게 만들기 위해 어떻게 이용되는지 살펴봅니다. 이를 위해 열린 페이지, 클릭한 위치, 스크롤한 정도, 방문 전 사이트, 기기와 브라우저 종류, 언어, 대략적인 위치(국가와 도시)를 집계합니다.",
        "쿠키를 쓰지 않고 인터넷 주소를 저장하지 않으며 자체 서버에서 집계합니다. 로그인으로 이동하면 집계가 중단되므로 계정 안에서 하시는 일은 절대 포함되지 않습니다.",
      ]],
      ["쿠키와 이용자의 기기", [
        "Clerk는 로그인 상태를 유지하기 위해 쿠키를 사용합니다. 저희는 통화와 시간대를 기억하는 작은 쿠키 두 개를 추가로 사용합니다. 또한 언어, 밝은 화면이나 어두운 화면 같은 일부 선택은 브라우저가 이용자의 기기에 보관합니다. 이 중 어느 것도 광고에 사용하지 않습니다.",
      ]],
      ["절대 요청하지 않는 정보", [
        "거래소 비밀번호와 결제 카드 정보는 절대 수집하지 않습니다. 누군가 저희 이름으로 이를 요구한다면 알려 주지 마시고, 저희에게 알려 주시면 감사하겠습니다.",
      ]],
      ["데이터를 사용하는 방법", [
        "데이터는 몇 가지 분명한 목적으로만 사용합니다. 본인의 분석을 보여드리고, 켜 둔 알림을 보내고, 메시지에 답하고, 신청하신 경우 뉴스레터를 보내고, 서비스를 안전하게 유지하고, 누구나 볼 수 있는 페이지가 어떻게 이용되는지 파악하기 위해서입니다.",
        "데이터를 판매하지 않고, 광고를 표시하지 않으며, 다른 고객과 공유하지 않습니다.",
      ]],
      ["저희를 돕는 곳", [
        "대부분의 서비스와 마찬가지로 TraderBoard는 검증된 몇몇 제공업체의 도움을 받으며, 각 업체는 맡은 역할을 담당합니다.",
        "호스팅 업체는 서버와 데이터베이스를 운영합니다. 위치에 따라 데이터가 사우디아라비아 밖에 저장될 수 있습니다. 로그인은 Clerk가 담당합니다.",
        "연결한 거래소는 저희가 거래와 잔고를 읽을 때 키를 전달받습니다. 브라우저 푸시 서비스(Google, Apple, Mozilla, Microsoft)는 알림을 암호화된 상태로 전달하며, 알림은 본인 기기에서만 읽을 수 있습니다.",
      ]],
      ["보관 기간", [
        "계정이 있는 동안 데이터를 보관합니다. 거래소 연결을 끊으면 해당 키를 삭제하며, 이미 저장된 거래, 잔고, 자금 이동은 계정에 남습니다.",
        "언젠가 떠나기로 하신다면 설정에서 직접 계정을 삭제하실 수 있습니다. 그러면 거래, 비용, 메모, 저희에게 보낸 메시지, 설정, 거래소 키, 잔고, 자금 이동, 알림 데이터가 데이터베이스에서 즉시 삭제되며, Clerk에도 로그인 정보 삭제를 요청합니다. 호스팅 업체의 정기 백업에 있는 사본은 정해진 일정에 따라 만료됩니다.",
      ]],
      ["보호 방법", [
        "모든 연결은 암호화되고(HTTPS), 보관하는 거래소 키는 암호화된 상태로 저장되며, 각 계정은 자신의 데이터만 볼 수 있습니다.",
        "한 가지 솔직하게 말씀드리면, 다른 고객은 데이터를 볼 수 없지만 TraderBoard 운영자는 데이터베이스에 접근할 수 있습니다. 서비스를 관리하는 데 필요하기 때문입니다.",
        "어떤 온라인 서비스도 완벽한 보안을 약속할 수는 없습니다. 그래서 이용자의 도움도 부탁드립니다. 로그인 정보를 안전하게 지켜 주시고, 출금할 수 있는 키는 절대 제공하지 마시기 바랍니다.",
      ]],
      ["이용자의 권리", [
        "사우디아라비아 개인정보보호법에 따라 데이터의 열람, 정정, 삭제를 요청하고 동의를 철회할 수 있습니다.",
        "언제든지 설정에서 직접 모두 삭제하실 수 있습니다. 저희에게 연락하시는 편이 좋다면 기꺼이 도와드리겠습니다.",
      ]],
      ["방침의 변경", [
        "TraderBoard가 성장함에 따라 이 방침을 다듬어야 할 수 있습니다. 그럴 때는 이곳을 업데이트하고 위의 날짜를 변경하여, 어떤 버전을 읽고 계신지 언제나 아실 수 있게 하겠습니다. 시간을 내어 읽어 주셔서 감사합니다.",
      ]],
    ],
  },
  fr: {
    title: "Politique de confidentialité", updated: "Dernière mise à jour ", contact: "Une question ou une demande concernant vos données ?", back: "Retour",
    sections: [
      ["Bienvenue", [
        "Merci de confier à TraderBoard quelque chose d’aussi personnel que votre historique de trading. Cette confiance nous est précieuse et nous travaillons à la mériter : nous recueillons ce dont le service a besoin, nous l’expliquons ouvertement, et nous vous laissons les choix importants.",
        "Cette politique décrit, en mots simples, quelles informations nous parviennent, pourquoi nous les utilisons, qui nous aide à en prendre soin, combien de temps elles restent chez nous, et ce que vous pouvez nous demander à tout moment. Nous vous invitons à la lire, et à nous écrire si quelque chose n’est pas clair.",
      ]],
      ["Qui nous sommes", [
        `TraderBoard est une plateforme de ${COMPANY}. Dans cette politique, « nous » désigne cette société, qui décide de l’utilisation de vos données.`,
        "TraderBoard s’adresse aux personnes de 18 ans ou plus, comme l’expliquent nos conditions d’utilisation.",
      ]],
      ["Votre compte et vos trades", [
        "Quand vous ouvrez un compte, nous recevons votre nom et votre adresse e-mail. Clerk, notre prestataire de connexion, s’occupe de l’accès : nous ne voyons donc jamais votre mot de passe.",
        "TraderBoard ouvre sur invitation. Nous conservons le jour où vous avez rejoint la liste, la langue dans laquelle vous lisez et, si vous êtes venu avec un code, de qui venait l’invitation. Quand votre place est prête, nous écrivons à votre adresse e-mail.",
        "Pour vous montrer votre propre analyse, nous conservons les données de trading que vous importez ou saisissez : dates, paires, prix, montants, frais et résultats.",
        "Les chiffres seuls racontent rarement toute l’histoire. Vous pouvez donc aussi ajouter des notes du jour, votre humeur et votre sommeil, si vous avez suivi votre plan, des étiquettes sur vos trades et les coûts de votre trading. Les partager ou non dépend entièrement de vous.",
      ]],
      ["Quand vous connectez une plateforme d’échange", [
        "Connecter une plateforme est toujours votre choix. Si vous le faites, vous nous donnez une clé API, et nous l’utilisons uniquement pour lire vos trades et, si vous restez connecté, ce que contient votre compte de trading, vos dépôts, retraits et transferts, et ce que les futures vous coûtent. Nous ne passons jamais d’ordres et ne déplaçons jamais d’argent.",
        "Si vous nous demandez de garder vos trades à jour, nous conservons la clé chiffrée jusqu’à ce que vous vous déconnectiez, et pour une telle connexion nous n’acceptons pas de clé permettant de retirer votre argent. Nous enregistrons aussi un solde par jour et ces mouvements d’argent : le montant, la date et ce que la plateforme montre de l’autre partie, comme le nom ou le pseudonyme, le numéro de compte, l’adresse du portefeuille et le moyen de paiement, mais jamais une adresse e-mail ni un numéro de téléphone.",
        "Si vous préférez une importation unique, nous enregistrons les trades eux-mêmes. La clé, votre solde et vos mouvements d’argent ne sont pas enregistrés.",
        "Si vous envoyez un rapport MetaTrader, nous en enregistrons votre numéro de compte, vos trades, vos dépôts et retraits et le solde de chaque jour, afin que vos flux d’argent soient complets.",
        "MetaTrader fonctionne sans clé. Si vous installez notre module dans votre propre MetaTrader, il nous envoie votre numéro de compte, vos trades, vos dépôts et retraits et votre solde, avec un code personnel qui ne peut rien faire d’autre qu’ajouter ces données à votre compte. Nous ne demandons jamais votre mot de passe MetaTrader. Retirez le module ou déconnectez-vous quand vous le souhaitez, et plus rien n’est envoyé.",
      ]],
      ["Quand vous nous écrivez", [
        "Vos messages sur la page Avis sont toujours les bienvenus. Nous conservons le message, la page depuis laquelle vous l’avez écrit et notre réponse. Les personnes qui gèrent TraderBoard les lisent avec votre nom et votre adresse e-mail, afin de pouvoir vous aider comme il se doit.",
        "Vous pouvez aussi nous écrire sans compte, sur la page Nous contacter. Ce message et l’adresse e-mail que vous nous donnez arrivent dans notre boîte e-mail, qu’un fournisseur de messagerie gère pour nous, tout comme une copie de chaque message envoyé depuis la page Avis. Nous les utilisons uniquement pour vous aider, et nous les supprimons de cette boîte dès que vous le demandez.",
      ]],
      ["Notre newsletter", [
        "Si vous souhaitez recevoir notre newsletter, laissez-nous votre adresse e-mail et confirmez-la grâce au lien que nous vous envoyons. Votre adresse ne rejoint notre liste qu’à ce moment-là, avec la langue dans laquelle vous lisez et le jour de votre confirmation. Cette liste est conservée dans la même boîte e-mail.",
        "Nous utilisons ces informations uniquement pour vous envoyer la newsletter, que vous ayez un compte ou non. Vous pouvez vous désinscrire à tout moment : il suffit de répondre à l’un de nos e-mails, et nous supprimerons votre adresse de la liste.",
      ]],
      ["Réglages, alertes et données techniques", [
        "Nous retenons vos préférences pour que vous n’ayez pas à les régler de nouveau : par exemple votre langue, votre devise, votre fuseau horaire et vos heures d’alerte, les rapports que vous enregistrez, ainsi que la stratégie et les règles que vous choisissez.",
        "Si vous activez les alertes sur téléphone, le service de notifications de votre navigateur nous donne une adresse pour les remettre. Nous conservons cette adresse dans ce seul but, avec une courte trace des alertes déjà envoyées, pour qu’aucune ne vous parvienne deux fois.",
        "Comme la plupart des services en ligne, le nôtre conserve aussi des données techniques sur les requêtes et les erreurs. Elles nous aident à garder le service sûr et en état de marche.",
      ]],
      ["Visites de nos pages ouvertes", [
        "Certaines de nos pages sont ouvertes à tous, avant la connexion. Nous nous intéressons à leur utilisation, afin de les rendre plus claires et plus utiles. Pour cela, nous comptons les pages ouvertes, les endroits où l’on clique, jusqu’où l’on fait défiler, le site d’où l’on vient, le type d’appareil et de navigateur, la langue et le lieu approximatif (pays et ville).",
        "Nous comptons cela sur notre propre serveur, sans cookies et sans enregistrer votre adresse internet. Le comptage s’arrête quand vous allez vous connecter : ce que vous faites dans votre compte n’en fait donc jamais partie.",
      ]],
      ["Les cookies et votre appareil", [
        "Clerk utilise des cookies pour vous garder connecté. Nous en ajoutons deux petits, qui retiennent votre devise et votre fuseau horaire. Votre navigateur garde aussi quelques-uns de vos choix sur votre propre appareil, comme la langue et l’aspect clair ou sombre. Rien de cela ne sert à la publicité.",
      ]],
      ["Ce que nous ne demandons jamais", [
        "Nous ne recueillons jamais le mot de passe de votre plateforme ni les données de votre carte de paiement. Si quelqu’un vous les demande en notre nom, ne les communiquez pas, et prévenez-nous, s’il vous plaît.",
      ]],
      ["Comment nous utilisons vos données", [
        "Nous utilisons vos données uniquement pour quelques buts clairs : vous montrer votre propre analyse, envoyer les alertes que vous activez, répondre à vos messages, vous envoyer notre newsletter si vous l’avez demandée, garder le service sûr, et voir comment sont utilisées les pages ouvertes à tous.",
        "Nous ne vendons pas vos données, n’affichons pas de publicité et ne partageons pas vos données avec d’autres clients.",
      ]],
      ["Ceux qui nous aident", [
        "Comme la plupart des services, TraderBoard s’appuie sur quelques prestataires reconnus, chacun pour sa part du travail.",
        "Notre hébergeur fait fonctionner les serveurs et la base de données. Selon son emplacement, vos données peuvent être conservées hors d’Arabie saoudite. Clerk s’occupe de la connexion.",
        "La plateforme que vous connectez reçoit votre clé quand nous y lisons vos trades et votre solde. Les services de notifications des navigateurs (Google, Apple, Mozilla, Microsoft) acheminent les messages d’alerte, chiffrés de sorte que seul votre appareil puisse les lire.",
      ]],
      ["Combien de temps nous les conservons", [
        "Nous conservons vos données aussi longtemps que vous avez un compte. Quand vous déconnectez une plateforme, nous supprimons sa clé, tandis que les trades, soldes et mouvements d’argent déjà enregistrés restent dans votre compte.",
        "Si vous décidez un jour de partir, vous pouvez supprimer vous-même votre compte dans Réglages. Vos trades, dépenses, notes, messages adressés à nous, réglages, clés de plateformes, soldes, mouvements d’argent et données d’alerte sont alors immédiatement supprimés de notre base de données, et nous demandons à Clerk de supprimer aussi votre accès. Les copies contenues dans les sauvegardes habituelles de notre hébergeur expirent selon leur calendrier normal.",
      ]],
      ["Comment nous les protégeons", [
        "Toutes les connexions sont chiffrées (HTTPS), les clés de plateformes que nous conservons sont enregistrées chiffrées, et chaque compte ne voit que ses propres données.",
        "Nous tenons aussi à être francs avec vous : les autres clients ne peuvent pas voir vos données, mais les personnes qui gèrent TraderBoard peuvent accéder à la base de données, car l’entretien du service l’exige.",
        "Aucun service en ligne ne peut promettre une sécurité totale. Nous vous demandons donc aussi votre aide : protégez votre accès, et ne nous donnez jamais une clé permettant de retirer de l’argent.",
      ]],
      ["Vos droits", [
        "En vertu de la loi saoudienne sur la protection des données personnelles, vous pouvez demander à voir, corriger ou supprimer vos données, et retirer votre consentement.",
        "Vous pouvez tout supprimer vous-même dans Réglages à tout moment. Si vous préférez nous écrire, nous vous aiderons avec plaisir.",
      ]],
      ["Modifications de cette politique", [
        "À mesure que TraderBoard grandit, nous pourrons avoir à préciser cette politique. Dans ce cas, nous la mettrons à jour ici et changerons la date ci-dessus, pour que vous sachiez toujours quelle version vous lisez. Merci d’avoir pris le temps de la lire.",
      ]],
    ],
  },
  pt: {
    title: "Política de privacidade", updated: "Última atualização", contact: "Perguntas ou pedidos sobre seus dados?", back: "Voltar",
    sections: [
      ["Boas-vindas", [
        "Obrigado por confiar ao TraderBoard algo tão pessoal quanto seu histórico de trading. Valorizamos essa confiança e trabalhamos para merecê-la: coletamos o que o serviço precisa, explicamos isso abertamente e deixamos as escolhas importantes com você.",
        "Esta política descreve, em palavras simples, quais informações chegam até nós, por que as usamos, quem nos ajuda a cuidar delas, por quanto tempo ficam conosco e o que você pode nos pedir a qualquer momento. Convidamos você a lê-la e a nos escrever se algo não estiver claro.",
      ]],
      ["Quem somos", [
        `O TraderBoard é uma plataforma da ${COMPANY}. Nesta política, “nós” significa essa empresa, que decide como seus dados são usados.`,
        "O TraderBoard é destinado a pessoas com 18 anos ou mais, como explicam nossos termos de uso.",
      ]],
      ["Sua conta e seus trades", [
        "Quando você abre uma conta, recebemos seu nome e seu endereço de e-mail. A Clerk, nosso provedor de acesso, cuida do login, então nunca vemos sua senha.",
        "O TraderBoard abre por convite. Guardamos o dia em que você entrou na lista, o idioma em que você lê e, se veio com um código, de quem era o convite. Quando seu lugar estiver pronto, escrevemos para seu endereço de e-mail.",
        "Para mostrar sua própria análise, guardamos os dados de trading que você importa ou digita: datas, pares, preços, valores, taxas e resultados.",
        "Números sozinhos raramente contam a história toda, então você também pode adicionar notas do dia, seu humor e sono, se seguiu seu plano, etiquetas nos seus trades e os custos do seu trading. Compartilhar isso depende só de você.",
      ]],
      ["Quando você conecta uma exchange", [
        "Conectar uma exchange é sempre uma escolha sua. Se conectar, você nos dá uma chave de API, e nós a usamos apenas para ler seus trades e, se você continuar conectado, o que sua conta de trading contém, seus depósitos, saques e transferências, e quanto os futuros custam a você. Nunca enviamos ordens nem movemos dinheiro.",
        "Se você nos pedir para manter seus trades atualizados, guardamos a chave criptografada até você desconectar e, para essa conexão, não aceitamos uma chave que possa sacar seu dinheiro. Também salvamos um saldo por dia e essas movimentações de dinheiro: o valor, a data e o que a exchange mostra sobre a outra parte, como nome ou apelido, número da conta, endereço da carteira e forma de pagamento, mas nunca um endereço de e-mail ou número de telefone.",
        "Se preferir uma importação única, salvamos os trades em si. A chave, seu saldo e suas movimentações de dinheiro não são salvos.",
        "Se você enviar um relatório do MetaTrader, salvamos dele o número da sua conta, seus trades, seus depósitos e saques e o saldo de cada dia, para que seu fluxo de caixa fique completo.",
        "O MetaTrader funciona sem chave. Se você colocar nosso complemento no seu próprio MetaTrader, ele nos envia o número da sua conta, seus trades, seus depósitos e saques e seu saldo, junto com um código pessoal que só serve para adicionar esses dados à sua conta. Nunca pedimos sua senha do MetaTrader. Remova o complemento ou desconecte quando quiser, e nada mais será enviado.",
      ]],
      ["Quando você nos escreve", [
        "Suas mensagens na página Feedback são sempre bem-vindas. Guardamos a mensagem, a página de onde você a escreveu e nossa resposta. As pessoas que cuidam do TraderBoard as leem junto com seu nome e endereço de e-mail, para poder ajudar você como se deve.",
        "Você também pode nos escrever sem ter uma conta, na página Fale com a gente. Essa mensagem e o endereço de e-mail que você nos der chegam à nossa caixa de e-mail, que um provedor de e-mail mantém para nós, assim como uma cópia de cada mensagem da página Feedback. Nós os usamos apenas para ajudar você, e os apagamos de lá sempre que você pedir.",
      ]],
      ["Nossa newsletter", [
        "Se quiser receber nossa newsletter, deixe seu endereço de e-mail e confirme-o pelo link que enviamos. Só então seu endereço entra na nossa lista, junto com o idioma em que você lê e o dia da confirmação. A lista fica guardada na mesma caixa de e-mail.",
        "Usamos esses dados apenas para enviar a newsletter, tenha você uma conta ou não. Você pode sair quando quiser: basta responder a um dos nossos e-mails, e apagaremos seu endereço da lista.",
      ]],
      ["Ajustes, alertas e registros técnicos", [
        "Lembramos suas preferências para que você não precise defini-las de novo: por exemplo, seu idioma, moeda, fuso horário e horários de alerta, os relatórios que você salva, e a estratégia e as regras que escolhe.",
        "Se você ligar os alertas no celular, o serviço de notificações do seu navegador nos dá um endereço para entregá-los. Guardamos esse endereço para essa finalidade, junto com um breve registro dos alertas já enviados, para que nenhum chegue a você duas vezes.",
        "Como a maioria dos serviços online, o nosso também mantém registros técnicos de pedidos e erros. Eles nos ajudam a manter o serviço seguro e funcionando.",
      ]],
      ["Visitas às nossas páginas abertas", [
        "Algumas das nossas páginas são abertas a todos, antes do login. Temos interesse em saber como são usadas, para torná-las mais claras e úteis. Para isso, contamos quais páginas são abertas, onde as pessoas clicam, até onde rolam a página, o site de onde vieram, o tipo de aparelho e navegador, o idioma e a localização aproximada (país e cidade).",
        "Contamos isso no nosso próprio servidor, sem cookies e sem salvar seu endereço de internet. A contagem para quando você vai fazer login, então o que você faz dentro da sua conta nunca faz parte dela.",
      ]],
      ["Cookies e seu aparelho", [
        "A Clerk usa cookies para manter você conectado. Nós adicionamos dois pequenos, que lembram sua moeda e seu fuso horário. Seu navegador também guarda algumas das suas escolhas no seu próprio aparelho, como o idioma e o visual claro ou escuro. Nada disso é usado para publicidade.",
      ]],
      ["O que nunca pedimos", [
        "Nunca coletamos a senha da sua exchange nem os dados do seu cartão de pagamento. Se alguém pedir isso em nosso nome, por favor não compartilhe e avise-nos.",
      ]],
      ["Como usamos seus dados", [
        "Usamos seus dados apenas para algumas finalidades claras: mostrar sua própria análise, enviar os alertas que você liga, responder às suas mensagens, enviar nossa newsletter se você a pediu, manter o serviço seguro e ver como são usadas as páginas abertas a todos.",
        "Não vendemos seus dados, não mostramos publicidade e não compartilhamos seus dados com outros clientes.",
      ]],
      ["Quem nos ajuda", [
        "Como a maioria dos serviços, o TraderBoard conta com alguns provedores consolidados, cada um para sua parte do trabalho.",
        "Nosso provedor de hospedagem opera os servidores e o banco de dados. Dependendo da localização dele, seus dados podem ser armazenados fora da Arábia Saudita. A Clerk cuida do login.",
        "A exchange que você conecta recebe sua chave quando lemos dela seus trades e seu saldo. Os serviços de notificações dos navegadores (Google, Apple, Mozilla, Microsoft) levam as mensagens de alerta, criptografadas para que só seu aparelho possa lê-las.",
      ]],
      ["Por quanto tempo guardamos", [
        "Guardamos seus dados enquanto você tiver uma conta. Quando você desconecta uma exchange, apagamos a chave dela, enquanto os trades, saldos e movimentações de dinheiro já salvos continuam na sua conta.",
        "Se um dia você decidir sair, pode apagar sua conta por conta própria em Ajustes. Seus trades, despesas, notas, mensagens para nós, ajustes, chaves de exchanges, saldos, movimentações de dinheiro e dados de alertas são então apagados do nosso banco de dados na hora, e pedimos à Clerk que apague também seu acesso. As cópias nos backups de rotina da nossa hospedagem expiram no prazo normal delas.",
      ]],
      ["Como protegemos", [
        "Todas as conexões são criptografadas (HTTPS), as chaves de exchanges que guardamos ficam criptografadas, e cada conta vê apenas seus próprios dados.",
        "Também queremos ser francos com você: outros clientes não podem ver seus dados, mas as pessoas que cuidam do TraderBoard podem acessar o banco de dados, porque a manutenção do serviço exige isso.",
        "Nenhum serviço online pode prometer segurança total, então pedimos também sua ajuda: mantenha seu acesso seguro e nunca nos dê uma chave que possa sacar dinheiro.",
      ]],
      ["Seus direitos", [
        "Pela Lei de Proteção de Dados Pessoais da Arábia Saudita, você pode pedir para ver, corrigir ou apagar seus dados e retirar seu consentimento.",
        "Você mesmo pode apagar tudo em Ajustes a qualquer momento. Se preferir nos escrever, ajudaremos com prazer.",
      ]],
      ["Mudanças nesta política", [
        "À medida que o TraderBoard cresce, podemos precisar ajustar esta política. Quando isso acontecer, vamos atualizá-la aqui e mudar a data acima, para que você sempre saiba qual versão está lendo. Obrigado por dedicar seu tempo a esta leitura.",
      ]],
    ],
  },
};

export const TERMS: Record<Lang, Doc> = {
  en: {
    title: "Terms of use", updated: "Last updated", contact: "Questions about these terms?", back: "Back",
    sections: [
      ["What TraderBoard is", [
        `TraderBoard is a platform of ${COMPANY}. In these terms "we" and "us" mean that company.`,
        "TraderBoard analyses your own past trades to help you understand your habits and results.",
        "It is not investment, financial or psychological advice. It gives no signals to buy or sell. Past behavior does not predict future results, and every trading decision is yours.",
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
    title: "شروط الاستخدام", updated: "آخر تحديث", contact: "لديك سؤال حول هذه الشروط؟", back: "رجوع",
    sections: [
      ["ما هو TraderBoard", [
        `TraderBoard منصة تابعة لشركة ${COMPANY}. تعني «نحن» في هذه الشروط تلك الشركة.`,
        "يحلّل TraderBoard صفقاتك السابقة أنت ليساعدك على فهم عاداتك ونتائجك.",
        "ليس نصيحة استثمارية أو مالية أو نفسية. ولا يقدّم توصيات للشراء أو البيع. السلوك السابق لا يتنبأ بالنتائج المستقبلية، وكل قرار تداول قرارك أنت.",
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
        "إذا قُدّمت باقات مدفوعة فسيُعرض السعر والشروط قبل الدفع.",
      ]],
      ["المسؤولية", [
        "في الحدود التي يسمح بها النظام، لسنا مسؤولين عن خسائر التداول أو عن القرارات المتخذة باستخدام الخدمة.",
      ]],
      ["النظام الحاكم", [
        "تخضع هذه الشروط لأنظمة المملكة العربية السعودية.",
      ]],
    ],
  },
  tr: {
    title: "Kullanım koşulları", updated: "Son güncelleme", contact: "Bu koşullarla ilgili bir sorunuz mu var?", back: "Geri",
    sections: [
      ["TraderBoard nedir", [
        `TraderBoard, ${COMPANY} şirketinin bir platformudur. Bu koşullarda "biz" bu şirketi ifade eder.`,
        "TraderBoard, alışkanlıklarınızı ve sonuçlarınızı anlamanıza yardımcı olmak için kendi geçmiş işlemlerinizi analiz eder.",
        "Yatırım, finans veya psikoloji tavsiyesi değildir. Al veya sat sinyali vermez. Geçmiş davranış gelecekteki sonuçları öngörmez ve her işlem kararı size aittir.",
        "Analiz, ancak sağladığınız veriler kadar iyidir.",
      ]],
      ["Hesabınız", [
        "En az 18 yaşında olmalısınız. Doğru bilgi verin ve giriş bilgilerinizi güvende tutun.",
        "Hesabınızı istediğiniz zaman Ayarlar'dan silebilirsiniz.",
      ]],
      ["Verileriniz", [
        "İşlem verileriniz size ait kalır. Bunları yalnızca gizlilik politikasında açıklandığı gibi size hizmet sunmak için saklamamıza ve işlememize izin verirsiniz.",
      ]],
      ["Adil kullanım", [
        "Hizmete saldırmayın, aşırı yüklemeyin veya izinsiz girmeye çalışmayın; otomatik olarak kopyalamayın ve başkalarının verilerini izinleri olmadan yüklemeyin.",
        "Bu koşulları ihlal eden hesapları askıya alabiliriz.",
      ]],
      ["Hizmet", [
        "TraderBoard'un çalışır ve doğru kalması için çalışırız; ancak hizmet olduğu gibi, her zaman kullanılabilir veya hatasız olacağına dair bir garanti olmadan sunulur. Özellikleri değiştirebilir veya kaldırabiliriz.",
        "Ücretli planlar sunulursa fiyat ve koşullar ödemeden önce gösterilir.",
      ]],
      ["Sorumluluk", [
        "Yasaların izin verdiği ölçüde, işlem kayıplarından veya hizmet kullanılarak alınan kararlardan sorumlu değiliz.",
      ]],
      ["Hukuk", [
        "Bu koşullar Suudi Arabistan Krallığı yasalarına tabidir.",
      ]],
    ],
  },
  es: {
    title: "Condiciones de uso", updated: "Última actualización", contact: "¿Preguntas sobre estas condiciones?", back: "Volver",
    sections: [
      ["Qué es TraderBoard", [
        `TraderBoard es una plataforma de ${COMPANY}. En estas condiciones, «nosotros» significa esa empresa.`,
        "TraderBoard analiza tus propias operaciones pasadas para ayudarte a entender tus hábitos y resultados.",
        "No es asesoramiento de inversión, financiero ni psicológico. No da señales de compra ni de venta. El comportamiento pasado no predice resultados futuros, y cada decisión de trading es tuya.",
        "El análisis es tan bueno como los datos que aportas.",
      ]],
      ["Tu cuenta", [
        "Debes tener al menos 18 años. Da datos correctos y protege tu acceso.",
        "Puedes eliminar tu cuenta en cualquier momento en Ajustes.",
      ]],
      ["Tus datos", [
        "Tus datos de trading siguen siendo tuyos. Nos permites guardarlos y tratarlos solo para prestarte el servicio, como describe la política de privacidad.",
      ]],
      ["Uso correcto", [
        "No ataques, sobrecargues ni intentes forzar el servicio, no lo copies de forma automática ni subas datos de otras personas sin su permiso.",
        "Podemos suspender las cuentas que incumplan estas condiciones.",
      ]],
      ["El servicio", [
        "Trabajamos para que TraderBoard funcione y sea correcto, pero se ofrece tal como es, sin garantía de que esté siempre disponible o libre de errores. Podemos cambiar o retirar funciones.",
        "Si se ofrecen planes de pago, verás el precio y las condiciones antes de pagar.",
      ]],
      ["Responsabilidad", [
        "En la medida en que la ley lo permita, no somos responsables de las pérdidas de trading ni de las decisiones tomadas usando el servicio.",
      ]],
      ["Ley aplicable", [
        "Estas condiciones se rigen por las leyes del Reino de Arabia Saudí.",
      ]],
    ],
  },
  zh: {
    title: "使用条款", updated: "最后更新", contact: "对本条款有疑问？", back: "返回",
    sections: [
      ["TraderBoard 是什么", [
        `TraderBoard 是 ${COMPANY} 旗下平台。本条款中的“我们”指该公司。`,
        "TraderBoard 分析你自己过去的交易，帮助你了解自己的习惯和结果。",
        "它不是投资、财务或心理建议，也不提供买卖信号。过去的行为不能预测未来的结果，每个交易决定都由你自己作出。",
        "分析的准确程度取决于你提供的数据。",
      ]],
      ["你的账户", [
        "你必须年满 18 岁。请提供准确信息，并妥善保管登录方式。",
        "你可以随时在设置中删除账户。",
      ]],
      ["你的数据", [
        "你的交易数据始终归你所有。你允许我们仅为向你提供服务而存储和处理这些数据，详见隐私政策。",
      ]],
      ["合理使用", [
        "请勿攻击服务、使其过载或试图入侵，请勿自动抓取，也不要未经许可上传他人的数据。",
        "我们可能会暂停违反本条款的账户。",
      ]],
      ["服务", [
        "我们努力让 TraderBoard 保持运行和准确，但服务按现状提供，不保证始终可用或没有错误。我们可能会更改或移除功能。",
        "如果提供付费方案，价格和条件会在付款前显示。",
      ]],
      ["责任", [
        "在法律允许的范围内，我们不对交易亏损或使用本服务所作的决定负责。",
      ]],
      ["适用法律", [
        "本条款受沙特阿拉伯王国法律管辖。",
      ]],
    ],
  },
  ru: {
    title: "Условия использования", updated: "Обновлено", contact: "Есть вопрос об этих условиях?", back: "Назад",
    sections: [
      ["Что такое TraderBoard", [
        `TraderBoard — платформа компании ${COMPANY}. В этих условиях «мы» означает эту компанию.`,
        "TraderBoard анализирует ваши собственные прошлые сделки, чтобы помочь понять привычки и результаты.",
        "Это не инвестиционная, финансовая или психологическая консультация. Сервис не даёт сигналов покупать или продавать. Прошлое поведение не предсказывает будущих результатов, и каждое торговое решение — ваше.",
        "Анализ настолько точен, насколько точны ваши данные.",
      ]],
      ["Ваш аккаунт", [
        "Вам должно быть не меньше 18 лет. Указывайте верные данные и берегите доступ.",
        "Удалить аккаунт можно в любой момент в настройках.",
      ]],
      ["Ваши данные", [
        "Ваши торговые данные остаются вашими. Вы разрешаете нам хранить и обрабатывать их только для оказания вам услуги, как описано в политике конфиденциальности.",
      ]],
      ["Добросовестное использование", [
        "Не атакуйте и не перегружайте сервис, не пытайтесь его взломать, не копируйте его автоматически и не загружайте чужие данные без разрешения.",
        "Мы можем приостановить аккаунты, нарушающие эти условия.",
      ]],
      ["Сервис", [
        "Мы стараемся, чтобы TraderBoard работал и был точным, но он предоставляется как есть, без гарантии постоянной доступности и отсутствия ошибок. Мы можем менять или убирать функции.",
        "Если появятся платные тарифы, цена и условия будут показаны до оплаты.",
      ]],
      ["Ответственность", [
        "В пределах, разрешённых законом, мы не отвечаем за торговые убытки и за решения, принятые с помощью сервиса.",
      ]],
      ["Применимое право", [
        "Эти условия регулируются законами Королевства Саудовская Аравия.",
      ]],
    ],
  },
  ko: {
    title: "이용약관", updated: "최종 업데이트", contact: "이 약관에 관한 문의가 있으신가요?", back: "뒤로",
    sections: [
      ["TraderBoard란", [
        `TraderBoard는 ${COMPANY}의 플랫폼입니다. 이 약관에서 ‘저희’는 해당 회사를 뜻합니다.`,
        "TraderBoard는 본인의 과거 거래를 분석해 습관과 결과를 이해하도록 돕습니다.",
        "투자, 금융, 심리 상담이 아니며 매수·매도 신호를 제공하지 않습니다. 과거의 행동은 미래의 결과를 예측하지 못하며, 모든 거래 결정은 본인의 몫입니다.",
        "분석의 정확성은 제공한 데이터에 달려 있습니다.",
      ]],
      ["계정", [
        "만 18세 이상이어야 합니다. 정확한 정보를 제공하고 로그인 정보를 안전하게 관리하세요.",
        "설정에서 언제든지 계정을 삭제할 수 있습니다.",
      ]],
      ["데이터", [
        "거래 데이터는 본인의 것입니다. 개인정보 처리방침에 설명된 대로 서비스를 제공하기 위해서만 저장하고 처리하도록 허용합니다.",
      ]],
      ["올바른 이용", [
        "서비스를 공격하거나 과부하를 주거나 침입을 시도하지 말고, 자동으로 복제하거나 다른 사람의 데이터를 허락 없이 올리지 마세요.",
        "이 약관을 어긴 계정은 정지될 수 있습니다.",
      ]],
      ["서비스", [
        "TraderBoard가 정상적이고 정확하게 작동하도록 노력하지만, 현재 상태 그대로 제공되며 항상 이용 가능하거나 오류가 없음을 보장하지 않습니다. 기능을 바꾸거나 없앨 수 있습니다.",
        "유료 요금제를 제공할 경우 결제 전에 가격과 조건을 보여드립니다.",
      ]],
      ["책임", [
        "법이 허용하는 범위에서, 거래 손실이나 서비스를 이용해 내린 결정에 대해 책임지지 않습니다.",
      ]],
      ["준거법", [
        "이 약관은 사우디아라비아 왕국의 법률을 따릅니다.",
      ]],
    ],
  },
  fr: {
    title: "Conditions d’utilisation", updated: "Dernière mise à jour ", contact: "Une question sur ces conditions ?", back: "Retour",
    sections: [
      ["Ce qu’est TraderBoard", [
        `TraderBoard est une plateforme de ${COMPANY}. Dans ces conditions, « nous » désigne cette société.`,
        "TraderBoard analyse vos propres trades passés pour vous aider à comprendre vos habitudes et vos résultats.",
        "Ce n’est pas un conseil en investissement, ni un conseil financier ou psychologique. Il ne donne aucun signal d’achat ou de vente. Le comportement passé ne prédit pas les résultats futurs, et chaque décision de trading vous appartient.",
        "L’analyse ne vaut que ce que valent les données que vous fournissez.",
      ]],
      ["Votre compte", [
        "Vous devez avoir au moins 18 ans. Donnez des informations exactes et protégez votre accès.",
        "Vous pouvez supprimer votre compte à tout moment dans Réglages.",
      ]],
      ["Vos données", [
        "Vos données de trading restent les vôtres. Vous nous autorisez à les conserver et à les traiter uniquement pour vous fournir le service, comme le décrit la politique de confidentialité.",
      ]],
      ["Bon usage", [
        "N’attaquez pas le service, ne le surchargez pas, n’essayez pas d’y pénétrer, ne le copiez pas automatiquement et n’envoyez pas les données d’autres personnes sans leur accord.",
        "Nous pouvons suspendre les comptes qui enfreignent ces conditions.",
      ]],
      ["Le service", [
        "Nous travaillons à garder TraderBoard disponible et juste, mais il est fourni tel quel, sans garantie qu’il soit toujours disponible ou exempt d’erreurs. Nous pouvons modifier ou retirer des fonctions.",
        "Si des formules payantes sont proposées, le prix et les conditions seront affichés avant que vous ne payiez.",
      ]],
      ["Responsabilité", [
        "Dans la mesure permise par la loi, nous ne sommes pas responsables des pertes de trading ni des décisions prises en utilisant le service.",
      ]],
      ["Droit applicable", [
        "Ces conditions sont régies par les lois du Royaume d’Arabie saoudite.",
      ]],
    ],
  },
  pt: {
    title: "Termos de uso", updated: "Última atualização", contact: "Perguntas sobre estes termos?", back: "Voltar",
    sections: [
      ["O que é o TraderBoard", [
        `O TraderBoard é uma plataforma da ${COMPANY}. Nestes termos, “nós” significa essa empresa.`,
        "O TraderBoard analisa seus próprios trades passados para ajudar você a entender seus hábitos e resultados.",
        "Não é aconselhamento de investimento, financeiro ou psicológico. Não dá sinais de compra ou venda. O comportamento passado não prevê resultados futuros, e toda decisão de trading é sua.",
        "A análise só é tão boa quanto os dados que você fornece.",
      ]],
      ["Sua conta", [
        "Você precisa ter pelo menos 18 anos. Informe dados corretos e mantenha seu acesso seguro.",
        "Você pode apagar sua conta a qualquer momento em Ajustes.",
      ]],
      ["Seus dados", [
        "Seus dados de trading continuam seus. Você nos permite armazená-los e processá-los apenas para prestar o serviço a você, como descreve a política de privacidade.",
      ]],
      ["Uso justo", [
        "Não ataque, sobrecarregue nem tente invadir o serviço, não o copie automaticamente e não envie dados de outras pessoas sem a permissão delas.",
        "Podemos suspender contas que violem estes termos.",
      ]],
      ["O serviço", [
        "Trabalhamos para manter o TraderBoard funcionando e correto, mas ele é fornecido como está, sem garantia de que estará sempre disponível ou livre de erros. Podemos mudar ou remover recursos.",
        "Se forem oferecidos planos pagos, o preço e as condições serão mostrados antes de você pagar.",
      ]],
      ["Responsabilidade", [
        "Na medida permitida por lei, não somos responsáveis por perdas em trading nem por decisões tomadas usando o serviço.",
      ]],
      ["Lei", [
        "Estes termos são regidos pelas leis do Reino da Arábia Saudita.",
      ]],
    ],
  },
};

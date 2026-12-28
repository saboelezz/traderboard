/**
 * Privacy policy and terms in every language of the site. Written to match what the site actually does; have them
 * reviewed by a lawyer before launch. When what the site does changes, change every language and UPDATED.
 */
import { COMPANY } from "@/lib/company";
import type { Lang } from "@/lib/i18n";

export const UPDATED = "2026-12-28";
export interface Doc { title: string; updated: string; contact: string; back: string; sections: [string, string[]][] }

export const PRIVACY: Record<Lang, Doc> = {
  en: {
    title: "Privacy policy", updated: "Last updated", contact: "Questions or requests about your data: write to", back: "Back",
    sections: [
      ["Who we are", [`TraderBoard is a platform of ${COMPANY}. In this policy "we" and "us" mean that company, which decides how your data is used.`]],
      ["What we collect", [
        "Your account: email address and name. Sign-in is handled by Clerk, our sign-in provider; we never see your password.",
        "Trading data you import or type in: dates, pairs, prices, amounts, fees and results.",
        "If you connect an exchange: the API key you give us. We use it only to read your trades and, if you stay connected, what your trading account holds, your deposits, withdrawals and transfers, and what futures cost you. We never place orders or move money. If you ask us to keep your trades up to date, we store the key encrypted until you disconnect, one balance a day, and those money moves: the amount, the date and what the exchange shows about the other side (such as the name or nickname, account number, wallet address and payment method, but never an email address or phone number); for a one-time import none of these is saved.",
        "What you write: daily notes, mood, sleep, whether you kept to your plan, and the costs of your trading that you type in or bring from a sheet.",
        "Messages you send us on the Feedback page, the page you wrote them from, and our answers. The people who run TraderBoard read them together with your name and email address.",
        "Settings: language, time zone and alert times.",
        "If you turn on phone alerts: the address your browser's push service gives us to deliver them.",
        "Technical records of requests and errors, kept to keep the service secure and working.",
        "On the pages open to everyone, before you sign in: which pages are opened, where people click, how far they scroll, the website they came from, the type of device and browser, the language, and the approximate location (country and city). We count this on our own server, without cookies and without saving your internet address. It stops when you go to sign in.",
      ]],
      ["What we never collect", ["Your exchange password.", "Payment card details."]],
      ["Why we use it", [
        "Only to show you your own analysis, send the alerts you turn on, keep the service secure, and see how the pages open to everyone are used.",
        "We do not sell your data, show advertising, or share your data with other customers.",
      ]],
      ["Who else handles it", [
        "Our hosting provider, which runs the servers and the database. Depending on its location, your data may be stored outside Saudi Arabia.",
        "Clerk, for sign-in.",
        "Google Fonts, which sends your browser the letters the site is written in, and sees its internet address when it does.",
        "The exchange you connect, which receives your key when we read your trades and balance from it.",
        "Browser push services (Google, Apple, Mozilla, Microsoft), which carry alert messages encrypted so that only your device can read them.",
      ]],
      ["How long we keep it", ["As long as you have an account. When you delete your account in Settings, your trades, expenses, notes, messages to us, settings, exchange keys, balances, money moves and alert data are deleted from our database straight away. Copies in our host's routine backups expire on their normal schedule."]],
      ["Your rights", ["Under Saudi Arabia's Personal Data Protection Law you may ask to see, correct or delete your data, and withdraw your consent. You can delete everything yourself in Settings, or write to us."]],
      ["Security", ["All connections are encrypted (HTTPS). Every account sees only its own data."]],
      ["Changes", ["If this policy changes, we will update it here and change the date above."]],
    ],
  },
  ar: {
    title: "سياسة الخصوصية", updated: "آخر تحديث", contact: "للأسئلة أو الطلبات المتعلقة ببياناتك، راسلنا على", back: "رجوع",
    sections: [
      ["من نحن", [`TraderBoard منصة تابعة لشركة ${COMPANY}. تعني «نحن» في هذه السياسة تلك الشركة، وهي التي تقرر كيف تُستخدم بياناتك.`]],
      ["ما الذي نجمعه", [
        "حسابك: البريد الإلكتروني والاسم. يتولى Clerk، مزوّد تسجيل الدخول لدينا، عملية الدخول؛ ولا نرى كلمة مرورك أبدًا.",
        "بيانات التداول التي تستوردها أو تكتبها: التواريخ والأزواج والأسعار والكميات والرسوم والنتائج.",
        "إذا ربطت منصة: مفتاح API الذي تعطينا إياه. نستخدمه فقط لقراءة صفقاتك، وإذا بقيت مرتبطًا نقرأ أيضًا ما في حساب التداول لديك، وإيداعاتك وسحوباتك وتحويلاتك، وتكاليف العقود الآجلة. لا ننفّذ أوامر ولا ننقل أموالًا أبدًا. إذا طلبت تحديث صفقاتك تلقائيًا نحفظ المفتاح مشفّرًا إلى أن تلغي الربط، ونحفظ رصيدًا واحدًا لكل يوم، وتلك الحركات المالية: المبلغ والتاريخ وما تعرضه المنصة عن الطرف الآخر (مثل الاسم أو الاسم المستعار ورقم الحساب وعنوان المحفظة وطريقة الدفع، ولا نحفظ أبدًا بريدًا إلكترونيًا أو رقم هاتف). أما في الاستيراد لمرة واحدة فلا نحفظ شيئًا من ذلك.",
        "ما تكتبه: الملاحظات اليومية والمزاج والنوم وهل التزمت بخطتك.",
        "الرسائل التي ترسلها إلينا من صفحة «رأيك»، والصفحة التي كتبتها منها، وإجاباتنا. يقرؤها القائمون على TraderBoard مع اسمك وبريدك الإلكتروني.",
        "الإعدادات: اللغة والمنطقة الزمنية وأوقات التنبيهات.",
        "إذا فعّلت تنبيهات الجوال: العنوان الذي تعطينا إياه خدمة الإشعارات في متصفحك لإيصالها.",
        "سجلات تقنية للطلبات والأخطاء، نحتفظ بها لحماية الخدمة واستمرار عملها.",
        "في الصفحات المفتوحة للجميع قبل تسجيل الدخول: الصفحات التي تُفتح، ومواضع النقر، ومقدار التمرير، والموقع الذي جاء منه الزائر، ونوع الجهاز والمتصفح، واللغة، والمكان التقريبي (الدولة والمدينة). نحصي ذلك على خادمنا الخاص، بلا ملفات تعريف ارتباط وبلا حفظ عنوانك على الإنترنت، ويتوقف عند انتقالك إلى تسجيل الدخول.",
      ]],
      ["ما لا نجمعه أبدًا", ["كلمة مرورك في المنصة.", "بيانات بطاقات الدفع."]],
      ["لماذا نستخدمها", [
        "فقط لنعرض عليك تحليلاتك أنت، ونرسل التنبيهات التي تفعّلها، ونحمي الخدمة، ونعرف كيف تُستخدم الصفحات المفتوحة للجميع.",
        "لا نبيع بياناتك، ولا نعرض إعلانات، ولا نشارك بياناتك مع عملاء آخرين.",
      ]],
      ["من يتعامل معها أيضًا", [
        "مزوّد الاستضافة الذي يشغّل الخوادم وقاعدة البيانات. قد تُخزَّن بياناتك خارج المملكة العربية السعودية بحسب موقعه.",
        "Clerk، لتسجيل الدخول.",
        "Google Fonts، التي ترسل إلى متصفحك الخطوط التي يُكتب بها الموقع، وترى عنوانه على الإنترنت عند ذلك.",
        "المنصة التي تربطها، وتستلم مفتاحك عندما نقرأ منها صفقاتك ورصيدك.",
        "خدمات الإشعارات في المتصفحات (Google وApple وMozilla وMicrosoft)، التي تنقل رسائل التنبيه مشفّرة بحيث لا يقرؤها إلا جهازك.",
      ]],
      ["مدة الاحتفاظ", ["طوال وجود حسابك. عند حذف حسابك من الإعدادات تُحذف فورًا من قاعدة بياناتنا صفقاتك وملاحظاتك ورسائلك إلينا وإعداداتك ومفاتيح المنصات والأرصدة والحركات المالية وبيانات التنبيهات. أما النسخ الموجودة في النسخ الاحتياطية الدورية لدى مزوّد الاستضافة فتنتهي وفق جدولها المعتاد."]],
      ["حقوقك", ["بموجب نظام حماية البيانات الشخصية في المملكة العربية السعودية يحق لك طلب الاطلاع على بياناتك أو تصحيحها أو حذفها، وسحب موافقتك. يمكنك حذف كل شيء بنفسك من الإعدادات، أو مراسلتنا."]],
      ["الأمان", ["جميع الاتصالات مشفّرة (HTTPS). ولا يرى كل حساب إلا بياناته."]],
      ["التغييرات", ["إذا تغيّرت هذه السياسة سنحدّثها هنا ونغيّر التاريخ أعلاه."]],
    ],
  },
  tr: {
    title: "Gizlilik politikası", updated: "Son güncelleme", contact: "Verilerinizle ilgili soru veya talepleriniz için bize yazın:", back: "Geri",
    sections: [
      ["Biz kimiz", [`TraderBoard, ${COMPANY} şirketinin bir platformudur. Bu politikada "biz", verilerinizin nasıl kullanılacağına karar veren bu şirketi ifade eder.`]],
      ["Neleri topluyoruz", [
        "Hesabınız: e-posta adresi ve ad. Oturum açma işlemini giriş sağlayıcımız Clerk yürütür; şifrenizi asla görmeyiz.",
        "İçe aktardığınız veya elle girdiğiniz işlem verileri: tarihler, çiftler, fiyatlar, miktarlar, ücretler ve sonuçlar.",
        "Bir borsa bağlarsanız: bize verdiğiniz API anahtarı. Bunu yalnızca işlemlerinizi ve bağlı kalırsanız işlem hesabınızda bulunanları, yatırma, çekme ve transferlerinizi ve vadeli işlemlerin size maliyetini okumak için kullanırız. Asla emir vermeyiz veya para aktarmayız. İşlemlerinizi güncel tutmamızı isterseniz, bağlantıyı kesene kadar anahtarı şifreli olarak, günde bir bakiye ve bu para hareketlerini saklarız: tutar, tarih ve borsanın karşı taraf hakkında gösterdikleri (ad veya takma ad, hesap numarası, cüzdan adresi ve ödeme yöntemi gibi; ancak asla e-posta adresi veya telefon numarası değil). Tek seferlik içe aktarmada bunların hiçbiri kaydedilmez.",
        "Yazdıklarınız: günlük notlar, ruh hâli, uyku ve planınıza uyup uymadığınız.",
        "Görüşün sayfasından bize gönderdiğiniz mesajlar, bunları yazdığınız sayfa ve yanıtlarımız. TraderBoard'u yönetenler bunları adınız ve e-posta adresinizle birlikte okur.",
        "Ayarlar: dil, saat dilimi ve uyarı saatleri.",
        "Telefon uyarılarını açarsanız: tarayıcınızın bildirim hizmetinin, uyarıları iletmemiz için bize verdiği adres.",
        "Hizmeti güvenli ve çalışır durumda tutmak için saklanan istek ve hatalara ilişkin teknik kayıtlar.",
        "Oturum açmadan önce herkese açık sayfalarda: hangi sayfaların açıldığı, nerelere tıklandığı, sayfanın ne kadar kaydırıldığı, ziyaretçinin geldiği site, cihaz ve tarayıcı türü, dil ve yaklaşık konum (ülke ve şehir). Bunu kendi sunucumuzda, çerez kullanmadan ve internet adresinizi kaydetmeden sayarız. Oturum açmaya geçtiğinizde durur.",
      ]],
      ["Asla toplamadıklarımız", ["Borsa şifreniz.", "Ödeme kartı bilgileri."]],
      ["Neden kullanıyoruz", [
        "Yalnızca size kendi analizinizi göstermek, açtığınız uyarıları göndermek, hizmeti güvenli tutmak ve herkese açık sayfaların nasıl kullanıldığını görmek için.",
        "Verilerinizi satmayız, reklam göstermeyiz ve verilerinizi başka müşterilerle paylaşmayız.",
      ]],
      ["Verileri başka kim işliyor", [
        "Sunucuları ve veri tabanını çalıştıran barındırma sağlayıcımız. Konumuna bağlı olarak verileriniz Suudi Arabistan dışında saklanabilir.",
        "Oturum açma için Clerk.",
        "Sitenin yazı tiplerini tarayıcınıza gönderen ve bunu yaparken tarayıcınızın internet adresini gören Google Fonts.",
        "Bağladığınız borsa; işlemlerinizi ve bakiyenizi okuduğumuzda anahtarınızı alır.",
        "Uyarı mesajlarını yalnızca cihazınızın okuyabileceği şekilde şifreli taşıyan tarayıcı bildirim hizmetleri (Google, Apple, Mozilla, Microsoft).",
      ]],
      ["Ne kadar süre saklıyoruz", ["Hesabınız olduğu sürece. Ayarlar'dan hesabınızı sildiğinizde işlemleriniz, notlarınız, bize gönderdiğiniz mesajlar, ayarlarınız, borsa anahtarlarınız, bakiyeleriniz, para hareketleriniz ve uyarı verileriniz veri tabanımızdan hemen silinir. Barındırma sağlayıcımızın düzenli yedeklerindeki kopyalar olağan takvimlerine göre sona erer."]],
      ["Haklarınız", ["Suudi Arabistan Kişisel Verilerin Korunması Kanunu uyarınca verilerinizi görmeyi, düzeltmeyi veya silmeyi talep edebilir ve onayınızı geri çekebilirsiniz. Her şeyi Ayarlar'dan kendiniz silebilir veya bize yazabilirsiniz."]],
      ["Güvenlik", ["Tüm bağlantılar şifrelidir (HTTPS). Her hesap yalnızca kendi verilerini görür."]],
      ["Değişiklikler", ["Bu politika değişirse burada günceller ve yukarıdaki tarihi değiştiririz."]],
    ],
  },
  es: {
    title: "Política de privacidad", updated: "Última actualización", contact: "Preguntas o solicitudes sobre tus datos: escribe a", back: "Volver",
    sections: [
      ["Quiénes somos", [`TraderBoard es una plataforma de ${COMPANY}. En esta política, «nosotros» significa esa empresa, que decide cómo se usan tus datos.`]],
      ["Qué recogemos", [
        "Tu cuenta: correo electrónico y nombre. Clerk, nuestro proveedor de acceso, gestiona el inicio de sesión; nunca vemos tu contraseña.",
        "Los datos de trading que importas o escribes: fechas, pares, precios, cantidades, comisiones y resultados.",
        "Si conectas un exchange: la clave API que nos das. La usamos solo para leer tus operaciones y, si sigues conectado, lo que hay en tu cuenta de trading, tus depósitos, retiradas y transferencias, y lo que te cuestan los futuros. Nunca damos órdenes ni movemos dinero. Si pides mantener tus operaciones al día, guardamos la clave cifrada hasta que desconectes, un saldo por día y esos movimientos de dinero: el importe, la fecha y lo que el exchange muestra de la otra parte (como el nombre o apodo, el número de cuenta, la dirección de la billetera y el método de pago, pero nunca un correo ni un teléfono); en una importación única no se guarda nada de esto.",
        "Lo que escribes: notas diarias, ánimo, sueño y si seguiste tu plan.",
        "Los mensajes que nos envías en la página Comentarios, la página desde la que los escribiste y nuestras respuestas. Quienes gestionan TraderBoard los leen junto con tu nombre y tu correo.",
        "Ajustes: idioma, zona horaria y horas de las alertas.",
        "Si activas las alertas en el móvil: la dirección que nos da el servicio de notificaciones de tu navegador para entregarlas.",
        "Registros técnicos de solicitudes y errores, para que el servicio sea seguro y funcione.",
        "En las páginas abiertas a todos, antes de iniciar sesión: qué páginas se abren, dónde se hace clic, hasta dónde se desplaza la página, el sitio de procedencia, el tipo de dispositivo y navegador, el idioma y la ubicación aproximada (país y ciudad). Lo contamos en nuestro propio servidor, sin cookies y sin guardar tu dirección de internet. Se detiene cuando vas a iniciar sesión.",
      ]],
      ["Qué no recogemos nunca", ["Tu contraseña del exchange.", "Datos de tarjetas de pago."]],
      ["Para qué los usamos", [
        "Solo para mostrarte tu propio análisis, enviarte las alertas que actives, mantener el servicio seguro y ver cómo se usan las páginas abiertas a todos.",
        "No vendemos tus datos, no mostramos publicidad y no compartimos tus datos con otros clientes.",
      ]],
      ["Quién más los trata", [
        "Nuestro proveedor de alojamiento, que gestiona los servidores y la base de datos. Según su ubicación, tus datos pueden guardarse fuera de Arabia Saudí.",
        "Clerk, para el inicio de sesión.",
        "Google Fonts, que envía a tu navegador las letras con las que se escribe el sitio y, al hacerlo, ve su dirección de internet.",
        "El exchange que conectes, que recibe tu clave cuando leemos en él tus operaciones y tu saldo.",
        "Los servicios de notificaciones de los navegadores (Google, Apple, Mozilla, Microsoft), que transportan las alertas cifradas para que solo tu dispositivo pueda leerlas.",
      ]],
      ["Cuánto tiempo los guardamos", ["Mientras tengas una cuenta. Al eliminar tu cuenta en Ajustes, se borran de inmediato de nuestra base de datos tus operaciones, notas, mensajes, ajustes, claves de exchange, saldos, movimientos de dinero y datos de alertas. Las copias de seguridad rutinarias del alojamiento caducan según su calendario normal."]],
      ["Tus derechos", ["Según la Ley de Protección de Datos Personales de Arabia Saudí, puedes pedir ver, corregir o borrar tus datos y retirar tu consentimiento. Puedes borrarlo todo en Ajustes o escribirnos."]],
      ["Seguridad", ["Todas las conexiones están cifradas (HTTPS). Cada cuenta ve solo sus propios datos."]],
      ["Cambios", ["Si esta política cambia, la actualizaremos aquí y cambiaremos la fecha de arriba."]],
    ],
  },
  zh: {
    title: "隐私政策", updated: "最后更新", contact: "有关你的数据的问题或请求，请联系", back: "返回",
    sections: [
      ["我们是谁", [`TraderBoard 是 ${COMPANY} 旗下平台。本政策中的“我们”指该公司，由其决定如何使用你的数据。`]],
      ["我们收集什么", [
        "你的账户：电子邮箱和姓名。登录由我们的登录服务商 Clerk 处理；我们从不会看到你的密码。",
        "你导入或输入的交易数据：日期、交易对、价格、数量、手续费和结果。",
        "如果你连接交易所：你提供的 API 密钥。我们仅用它读取你的交易；如果你保持连接，还会读取你交易账户中的资产、充值、提现和转账，以及合约产生的费用。我们绝不下单或转移资金。如果你选择自动更新交易，我们会加密保存密钥直到你断开连接，并保存每天一次的余额以及上述资金变动：金额、日期和交易所显示的对方信息（例如姓名或昵称、账号、钱包地址和付款方式，但绝不包括电子邮箱或电话号码）；一次性导入时不会保存以上任何内容。",
        "你写下的内容：每日笔记、情绪、睡眠以及是否遵守计划。",
        "你在“反馈”页面发送给我们的消息、你撰写时所在的页面以及我们的回复。运营 TraderBoard 的人员会连同你的姓名和电子邮箱一起阅读。",
        "设置：语言、时区和提醒时间。",
        "如果你开启手机提醒：浏览器推送服务提供给我们的投递地址。",
        "请求和错误的技术记录，用于保障服务安全和正常运行。",
        "在登录前所有人都可访问的页面上：打开了哪些页面、点击位置、滚动深度、来源网站、设备和浏览器类型、语言，以及大致位置（国家和城市）。我们在自己的服务器上统计，不使用 Cookie，也不保存你的网络地址。当你前往登录时即停止。",
      ]],
      ["我们绝不收集什么", ["你的交易所密码。", "支付卡信息。"]],
      ["用途", [
        "仅用于向你展示你自己的分析、发送你开启的提醒、保障服务安全，以及了解公开页面的使用情况。",
        "我们不出售你的数据，不展示广告，也不与其他客户共享你的数据。",
      ]],
      ["还有谁会处理", [
        "我们的托管服务商，负责运行服务器和数据库。视其所在地而定，你的数据可能存储在沙特阿拉伯境外。",
        "Clerk，用于登录。",
        "Google Fonts，向你的浏览器提供网站所用的字体，并在此过程中获知其网络地址。",
        "你连接的交易所，我们从中读取交易和余额时，它会收到你的密钥。",
        "浏览器推送服务（Google、Apple、Mozilla、Microsoft），以加密方式传送提醒，只有你的设备能读取。",
      ]],
      ["保存多久", ["在你拥有账户期间保存。当你在设置中删除账户时，你的交易、笔记、发给我们的消息、设置、交易所密钥、余额、资金变动和提醒数据会立即从我们的数据库中删除。托管商例行备份中的副本会按正常周期过期。"]],
      ["你的权利", ["根据沙特阿拉伯《个人数据保护法》，你可以要求查看、更正或删除你的数据，并撤回同意。你可以在设置中自行删除全部内容，或联系我们。"]],
      ["安全", ["所有连接均已加密（HTTPS）。每个账户只能看到自己的数据。"]],
      ["变更", ["如果本政策有变更，我们会在此更新，并修改上方日期。"]],
    ],
  },
  ru: {
    title: "Политика конфиденциальности", updated: "Обновлено", contact: "Вопросы и запросы о ваших данных: пишите на", back: "Назад",
    sections: [
      ["Кто мы", [`TraderBoard — платформа компании ${COMPANY}. В этой политике «мы» означает эту компанию; она решает, как используются ваши данные.`]],
      ["Что мы собираем", [
        "Ваш аккаунт: адрес почты и имя. Вход обеспечивает наш поставщик Clerk; вашего пароля мы никогда не видим.",
        "Торговые данные, которые вы импортируете или вводите: даты, пары, цены, объёмы, комиссии и результаты.",
        "Если вы подключаете биржу: ваш API-ключ. Мы используем его только для чтения сделок, а пока вы подключены — также того, что есть на вашем торговом счёте, пополнений, выводов и переводов и ваших расходов на фьючерсы. Мы никогда не выставляем заявки и не переводим деньги. Если вы просите обновлять сделки автоматически, мы храним ключ в зашифрованном виде, пока вы не отключите биржу, один баланс за день и эти движения денег: сумму, дату и то, что биржа показывает о другой стороне (например, имя или никнейм, номер счёта, адрес кошелька и способ оплаты, но никогда — адрес почты или номер телефона); при разовом импорте ничего из этого не сохраняется.",
        "То, что вы пишете: ежедневные заметки, настроение, сон и следование плану.",
        "Сообщения, которые вы отправляете нам на странице «Отзывы», страница, с которой вы их написали, и наши ответы. Команда TraderBoard читает их вместе с вашим именем и адресом почты.",
        "Настройки: язык, часовой пояс и время уведомлений.",
        "Если вы включаете уведомления: адрес доставки, который даёт служба уведомлений вашего браузера.",
        "Технические записи о запросах и ошибках — для безопасности и работы сервиса.",
        "На страницах, открытых для всех, до входа: какие страницы открывают, куда нажимают, насколько прокручивают, с какого сайта пришли, тип устройства и браузера, язык и примерное местоположение (страна и город). Мы считаем это на собственном сервере, без файлов cookie и без сохранения вашего интернет-адреса. Подсчёт прекращается, когда вы переходите ко входу.",
      ]],
      ["Чего мы никогда не собираем", ["Ваш пароль от биржи.", "Данные платёжных карт."]],
      ["Зачем они нужны", [
        "Только чтобы показывать вам ваш собственный анализ, отправлять включённые вами уведомления, защищать сервис и видеть, как используются страницы, открытые для всех.",
        "Мы не продаём ваши данные, не показываем рекламу и не передаём данные другим клиентам.",
      ]],
      ["Кто ещё их обрабатывает", [
        "Наш хостинг-провайдер, на котором работают серверы и база данных. В зависимости от его расположения данные могут храниться за пределами Саудовской Аравии.",
        "Clerk — для входа.",
        "Google Fonts — передаёт вашему браузеру шрифты сайта и при этом видит его интернет-адрес.",
        "Биржа, которую вы подключаете: она получает ваш ключ, когда мы читаем с неё сделки и баланс.",
        "Службы уведомлений браузеров (Google, Apple, Mozilla, Microsoft), которые передают сообщения в зашифрованном виде: прочитать их может только ваше устройство.",
      ]],
      ["Как долго мы их храним", ["Пока у вас есть аккаунт. При удалении аккаунта в настройках ваши сделки, заметки, сообщения нам, настройки, ключи бирж, балансы, движения денег и данные уведомлений сразу удаляются из нашей базы. Копии в регулярных резервных копиях хостинга истекают по обычному графику."]],
      ["Ваши права", ["По Закону Саудовской Аравии о защите персональных данных вы можете запросить доступ к данным, их исправление или удаление и отозвать согласие. Всё можно удалить самостоятельно в настройках или написать нам."]],
      ["Безопасность", ["Все соединения зашифрованы (HTTPS). Каждый аккаунт видит только свои данные."]],
      ["Изменения", ["Если политика изменится, мы обновим её здесь и поменяем дату выше."]],
    ],
  },
  ko: {
    title: "개인정보 처리방침", updated: "최종 업데이트", contact: "내 데이터에 관한 문의나 요청:", back: "뒤로",
    sections: [
      ["운영자", [`TraderBoard는 ${COMPANY}의 플랫폼입니다. 이 방침에서 ‘저희’는 데이터 이용 방법을 결정하는 해당 회사를 뜻합니다.`]],
      ["수집하는 정보", [
        "계정: 이메일 주소와 이름. 로그인은 로그인 제공업체인 Clerk가 처리하며, 저희는 비밀번호를 볼 수 없습니다.",
        "가져오거나 입력한 거래 데이터: 날짜, 종목, 가격, 수량, 수수료, 결과.",
        "거래소를 연결하는 경우: 제공한 API 키. 이 키는 거래를 읽는 데에만 사용하며, 연결을 유지하면 거래 계정의 보유 자산, 입금·출금·이체, 선물 비용도 읽습니다. 주문을 내거나 돈을 옮기는 일은 절대 없습니다. 거래 자동 업데이트를 선택하면 연결을 끊을 때까지 키를 암호화해 보관하고, 하루 한 번의 잔고와 위의 자금 이동을 보관합니다. 자금 이동에는 금액, 날짜, 거래소가 보여 주는 상대방 정보(이름이나 닉네임, 계좌 번호, 지갑 주소, 결제 수단 등)가 포함되지만 이메일 주소와 전화번호는 절대 보관하지 않습니다. 일회성 가져오기에서는 이 중 아무것도 저장하지 않습니다.",
        "직접 쓴 내용: 일일 메모, 기분, 수면, 계획을 지켰는지 여부.",
        "‘의견’ 페이지에서 보낸 메시지, 작성한 페이지, 저희의 답변. TraderBoard 운영자가 이름, 이메일 주소와 함께 읽습니다.",
        "설정: 언어, 시간대, 알림 시간.",
        "휴대폰 알림을 켠 경우: 알림 전달을 위해 브라우저의 푸시 서비스가 제공하는 주소.",
        "서비스의 보안과 정상 작동을 위한 요청 및 오류의 기술 기록.",
        "로그인 전 누구나 볼 수 있는 페이지에서: 열린 페이지, 클릭한 위치, 스크롤한 정도, 방문 전 사이트, 기기와 브라우저 종류, 언어, 대략적인 위치(국가와 도시). 쿠키를 쓰지 않고 인터넷 주소를 저장하지 않으며 자체 서버에서 집계합니다. 로그인으로 이동하면 중단됩니다.",
      ]],
      ["절대 수집하지 않는 정보", ["거래소 비밀번호.", "결제 카드 정보."]],
      ["사용 목적", [
        "본인의 분석을 보여주고, 켜 둔 알림을 보내고, 서비스를 안전하게 유지하고, 누구나 볼 수 있는 페이지가 어떻게 이용되는지 파악하는 데만 사용합니다.",
        "데이터를 판매하지 않고, 광고를 표시하지 않으며, 다른 고객과 공유하지 않습니다.",
      ]],
      ["함께 처리하는 곳", [
        "서버와 데이터베이스를 운영하는 호스팅 업체. 위치에 따라 데이터가 사우디아라비아 밖에 저장될 수 있습니다.",
        "로그인을 위한 Clerk.",
        "Google Fonts: 사이트 글꼴을 브라우저에 보내며, 이때 브라우저의 인터넷 주소를 알게 됩니다.",
        "연결한 거래소: 거래와 잔고를 읽을 때 키를 전달받습니다.",
        "브라우저 푸시 서비스(Google, Apple, Mozilla, Microsoft). 알림은 암호화되어 전달되며 본인 기기에서만 읽을 수 있습니다.",
      ]],
      ["보관 기간", ["계정이 있는 동안 보관합니다. 설정에서 계정을 삭제하면 거래, 메모, 저희에게 보낸 메시지, 설정, 거래소 키, 잔고, 자금 이동, 알림 데이터가 데이터베이스에서 즉시 삭제됩니다. 호스팅 업체의 정기 백업에 있는 사본은 정해진 일정에 따라 만료됩니다."]],
      ["이용자의 권리", ["사우디아라비아 개인정보보호법에 따라 데이터의 열람, 정정, 삭제를 요청하고 동의를 철회할 수 있습니다. 설정에서 직접 모두 삭제하거나 저희에게 연락하세요."]],
      ["보안", ["모든 연결은 암호화됩니다(HTTPS). 각 계정은 자신의 데이터만 볼 수 있습니다."]],
      ["변경", ["이 방침이 바뀌면 이곳을 업데이트하고 위의 날짜를 변경합니다."]],
    ],
  },
};

export const TERMS: Record<Lang, Doc> = {
  en: {
    title: "Terms of use", updated: "Last updated", contact: "Questions about these terms: write to", back: "Back",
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
    title: "شروط الاستخدام", updated: "آخر تحديث", contact: "للأسئلة حول هذه الشروط، راسلنا على", back: "رجوع",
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
    title: "Kullanım koşulları", updated: "Son güncelleme", contact: "Bu koşullarla ilgili sorularınız için bize yazın:", back: "Geri",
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
    title: "Condiciones de uso", updated: "Última actualización", contact: "Preguntas sobre estas condiciones: escribe a", back: "Volver",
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
    title: "使用条款", updated: "最后更新", contact: "有关本条款的问题，请联系", back: "返回",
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
    title: "Условия использования", updated: "Обновлено", contact: "Вопросы об этих условиях: пишите на", back: "Назад",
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
    title: "이용약관", updated: "최종 업데이트", contact: "이 약관에 관한 문의:", back: "뒤로",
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
};

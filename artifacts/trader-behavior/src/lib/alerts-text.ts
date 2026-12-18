import { useI18n } from "@/lib/i18n";

/** Text of the phone-alert settings (components/AlertSettings.tsx) and the check-in page (pages/CheckIn.tsx). */
const en = {
  title: "Phone alerts", intro: "Short alerts about your own trading habits. No market signals, no advice to buy or sell.",
  notReady: "Phone alerts are not available yet.",
  installFirst: "On iPhone and iPad, alerts work once TraderBoard is on your Home Screen: tap Share, then \"Add to Home Screen\", and open it from there.",
  unsupported: "This browser cannot receive alerts. Try Chrome, Edge or Firefox, or Safari on iPhone after adding TraderBoard to the Home Screen.",
  blocked: "Alerts are blocked for this site. Allow notifications in your browser's site settings, then come back here.",
  device: "This device", deviceOn: "Alerts are on", deviceOff: "Alerts are off", turnOn: "Turn on alerts", turnOff: "Turn off",
  devices: "Devices with alerts: {n}", test: "Send a test alert", testSent: "Test alert sent. It should arrive within a minute.",
  testNone: "No device received it. Turn alerts on again on this device.",
  failed: "That did not work. Please try again.",
  checkIn: "Pre-trade check-in", checkInText: "Asks how you feel, then shows how days like that usually go for you.",
  pattern: "Morning pattern warning", patternText: "Your weakest weekday or costliest habit, on days it applies. Nothing is sent when nothing stands out.",
  importReminder: "Import reminder", importText: "Reminds you to import your latest file, unless you added trades in the last day.",
  at: "Time", days: "Days", zone: "Times follow this device's time zone: {zone}.",
  save: "Save alert times", saved: "Alert times saved", saving: "Saving…", pickDay: "Pick at least one day.",
  // Check-in page
  ciTitle: "Before you trade", ciSubtitle: "One tap. Your answer is saved in today's note.",
  ciMood: "How do you feel right now?", ciSleep: "How did you sleep?",
  ciDays: "On days you felt like this (days: {n}), your average day was {a}. Your other noted days: {b}.",
  ciSleepDays: "After nights like this (days: {n}), your average day was {a}. Your other noted days: {b}.",
  ciWorse: "Your results are usually weaker on days like this.", ciNotWorse: "Days like this have not gone worse for you than others.",
  ciTooFew: "Not enough noted days like this yet to compare. At least 3 on each side are needed; each check-in adds one.",
  ciToday: "From your recent trades", ciNothing: "Nothing in your recent trades stands out for today.",
  ciWeekday: "{weekday} has been your weakest day lately: average day {avg} (days: {n}). Your other days: {other}.",
  ciBehaviour: "Last 30 days, \"{name}\" cost you {net} (trades: {n}).",
  ciNote: "Open today's note", ciReview: "Open your review",
  ciDisclaimer: "This describes your own past trades. It is not advice to trade or not to trade.",
  ciSaveFailed: "Your answer was not saved. Please try again.",
};

type Text = typeof en;

const ar: Text = {
  title: "تنبيهات الهاتف", intro: "تنبيهات قصيرة عن عاداتك أنت في التداول. لا إشارات سوق، ولا نصائح بالشراء أو البيع.",
  notReady: "تنبيهات الهاتف غير متاحة بعد.",
  installFirst: "على آيفون وآيباد تعمل التنبيهات بعد إضافة TraderBoard إلى الشاشة الرئيسية: اضغط مشاركة، ثم «إضافة إلى الشاشة الرئيسية»، وافتحه من هناك.",
  unsupported: "هذا المتصفح لا يستقبل التنبيهات. جرّب Chrome أو Edge أو Firefox، أو Safari على آيفون بعد إضافة TraderBoard إلى الشاشة الرئيسية.",
  blocked: "التنبيهات محظورة لهذا الموقع. اسمح بالإشعارات من إعدادات الموقع في متصفحك، ثم عُد إلى هنا.",
  device: "هذا الجهاز", deviceOn: "التنبيهات مفعّلة", deviceOff: "التنبيهات متوقفة", turnOn: "تفعيل التنبيهات", turnOff: "إيقاف",
  devices: "الأجهزة التي تصلها التنبيهات: {n}", test: "إرسال تنبيه تجريبي", testSent: "أُرسل التنبيه التجريبي. يُفترض أن يصل خلال دقيقة.",
  testNone: "لم يستلمه أي جهاز. فعّل التنبيهات من جديد على هذا الجهاز.",
  failed: "لم ينجح ذلك. حاول مرة أخرى.",
  checkIn: "سؤال ما قبل التداول", checkInText: "يسألك عن شعورك، ثم يريك كيف تسير عادةً الأيام المشابهة.",
  pattern: "تنبيه النمط الصباحي", patternText: "أضعف أيام أسبوعك أو أكثر عاداتك كلفة، في الأيام التي ينطبق فيها ذلك. لا يُرسل شيء إن لم يبرز شيء.",
  importReminder: "تذكير الاستيراد", importText: "يذكّرك باستيراد أحدث ملف، إلا إذا أضفت صفقات خلال آخر يوم.",
  at: "الوقت", days: "الأيام", zone: "الأوقات بتوقيت هذا الجهاز: {zone}.",
  save: "حفظ أوقات التنبيهات", saved: "حُفظت أوقات التنبيهات", saving: "جارٍ الحفظ…", pickDay: "اختر يومًا واحدًا على الأقل.",
  ciTitle: "قبل أن تتداول", ciSubtitle: "نقرة واحدة. تُحفظ إجابتك في ملاحظة اليوم.",
  ciMood: "كيف تشعر الآن؟", ciSleep: "كيف كان نومك؟",
  ciDays: "في الأيام التي شعرت فيها بهذا (الأيام: {n}) كان متوسط يومك {a}. أيامك الأخرى المدوّنة: {b}.",
  ciSleepDays: "بعد ليالٍ مثل هذه (الأيام: {n}) كان متوسط يومك {a}. أيامك الأخرى المدوّنة: {b}.",
  ciWorse: "نتائجك تكون عادةً أضعف في أيام كهذه.", ciNotWorse: "لم تكن أيام كهذه أسوأ عليك من غيرها.",
  ciTooFew: "لا توجد بعد أيام مدوّنة كافية للمقارنة. يلزم 3 على الأقل في كل جانب، وكل إجابة تضيف يومًا.",
  ciToday: "من صفقاتك الأخيرة", ciNothing: "لا شيء في صفقاتك الأخيرة يبرز لليوم.",
  ciWeekday: "يوم {weekday} هو أضعف أيامك مؤخرًا: متوسط اليوم {avg} (الأيام: {n}). أيامك الأخرى: {other}.",
  ciBehaviour: "في آخر 30 يومًا، كلّفك «{name}» مبلغ {net} (الصفقات: {n}).",
  ciNote: "فتح ملاحظة اليوم", ciReview: "فتح المراجعة",
  ciDisclaimer: "هذا وصف لصفقاتك السابقة أنت. وليس نصيحة بالتداول أو بعدمه.",
  ciSaveFailed: "لم تُحفظ إجابتك. حاول مرة أخرى.",
};

const zh: Text = {
  title: "手机提醒", intro: "关于你自己交易习惯的简短提醒。没有市场信号，也不建议买卖。",
  notReady: "手机提醒暂不可用。",
  installFirst: "在 iPhone 和 iPad 上，需要先把 TraderBoard 添加到主屏幕：点“分享”，再点“添加到主屏幕”，然后从主屏幕打开。",
  unsupported: "这个浏览器无法接收提醒。请使用 Chrome、Edge 或 Firefox；在 iPhone 上，请先把 TraderBoard 添加到主屏幕，再用 Safari 打开。",
  blocked: "此网站的提醒已被阻止。请在浏览器的网站设置中允许通知，然后回到这里。",
  device: "这台设备", deviceOn: "提醒已开启", deviceOff: "提醒已关闭", turnOn: "开启提醒", turnOff: "关闭",
  devices: "接收提醒的设备：{n}", test: "发送测试提醒", testSent: "测试提醒已发送，一分钟内应会收到。",
  testNone: "没有设备收到。请在这台设备上重新开启提醒。",
  failed: "操作未成功，请重试。",
  checkIn: "交易前自检", checkInText: "询问你的感受，然后告诉你类似的日子通常结果如何。",
  pattern: "早间规律提醒", patternText: "在适用的日子提醒你最弱的星期几或代价最大的习惯。没有值得注意的内容就不发送。",
  importReminder: "导入提醒", importText: "提醒你导入最新文件；如果过去一天内已添加交易，则不提醒。",
  at: "时间", days: "日期", zone: "时间按这台设备的时区：{zone}。",
  save: "保存提醒时间", saved: "提醒时间已保存", saving: "正在保存…", pickDay: "请至少选择一天。",
  ciTitle: "交易之前", ciSubtitle: "点一下即可，答案会保存在今天的笔记里。",
  ciMood: "你现在感觉如何？", ciSleep: "你睡得怎么样？",
  ciDays: "在你有这种感觉的日子（天数：{n}），日均为 {a}。你其他有笔记的日子：{b}。",
  ciSleepDays: "在这样的睡眠之后（天数：{n}），日均为 {a}。你其他有笔记的日子：{b}。",
  ciWorse: "在这样的日子里，你的结果通常较差。", ciNotWorse: "这样的日子对你来说并不比其他日子差。",
  ciTooFew: "类似的有笔记日子还不够，暂时无法比较。两边各需至少 3 天，每次自检都会增加一天。",
  ciToday: "来自你最近的交易", ciNothing: "你最近的交易中，今天没有特别值得注意的地方。",
  ciWeekday: "{weekday}是你最近表现最差的一天：日均 {avg}（天数：{n}）。其他日子：{other}。",
  ciBehaviour: "过去 30 天，“{name}”让你损失了 {net}（交易：{n}）。",
  ciNote: "打开今天的笔记", ciReview: "打开复盘",
  ciDisclaimer: "这只是对你自己过去交易的描述，不是交易或不交易的建议。",
  ciSaveFailed: "你的答案没有保存，请重试。",
};

const ru: Text = {
  title: "Уведомления на телефон", intro: "Короткие уведомления о ваших собственных торговых привычках. Никаких рыночных сигналов и советов покупать или продавать.",
  notReady: "Уведомления на телефон пока недоступны.",
  installFirst: "На iPhone и iPad уведомления работают, когда TraderBoard добавлен на экран «Домой»: нажмите «Поделиться», затем «На экран „Домой“» и откройте его оттуда.",
  unsupported: "Этот браузер не принимает уведомления. Попробуйте Chrome, Edge или Firefox, или Safari на iPhone после добавления TraderBoard на экран «Домой».",
  blocked: "Уведомления для этого сайта заблокированы. Разрешите их в настройках сайта в браузере и вернитесь сюда.",
  device: "Это устройство", deviceOn: "Уведомления включены", deviceOff: "Уведомления выключены", turnOn: "Включить уведомления", turnOff: "Выключить",
  devices: "Устройств с уведомлениями: {n}", test: "Отправить тестовое уведомление", testSent: "Тестовое уведомление отправлено. Оно должно прийти в течение минуты.",
  testNone: "Ни одно устройство его не получило. Включите уведомления на этом устройстве ещё раз.",
  failed: "Не получилось. Попробуйте ещё раз.",
  checkIn: "Вопрос перед торговлей", checkInText: "Спрашивает о вашем самочувствии и показывает, как обычно проходят такие дни.",
  pattern: "Утреннее предупреждение", patternText: "Ваш самый слабый день недели или самая дорогая привычка — в дни, когда это актуально. Если ничего не выделяется, ничего не приходит.",
  importReminder: "Напоминание об импорте", importText: "Напоминает импортировать свежий файл, если вы не добавляли сделки за последний день.",
  at: "Время", days: "Дни", zone: "Время по часовому поясу этого устройства: {zone}.",
  save: "Сохранить время уведомлений", saved: "Время уведомлений сохранено", saving: "Сохранение…", pickDay: "Выберите хотя бы один день.",
  ciTitle: "Перед торговлей", ciSubtitle: "Одно касание. Ответ сохранится в сегодняшней заметке.",
  ciMood: "Как вы себя чувствуете?", ciSleep: "Как вы спали?",
  ciDays: "В дни с таким настроением (дней: {n}) ваш средний день: {a}. Другие дни с заметками: {b}.",
  ciSleepDays: "После таких ночей (дней: {n}) ваш средний день: {a}. Другие дни с заметками: {b}.",
  ciWorse: "В такие дни ваши результаты обычно слабее.", ciNotWorse: "Такие дни у вас проходили не хуже других.",
  ciTooFew: "Пока мало похожих дней с заметками для сравнения. Нужно минимум 3 с каждой стороны; каждый ответ добавляет день.",
  ciToday: "По вашим недавним сделкам", ciNothing: "В ваших недавних сделках на сегодня ничего не выделяется.",
  ciWeekday: "{weekday} в последнее время ваш самый слабый день: в среднем {avg} за день (дней: {n}). Другие дни: {other}.",
  ciBehaviour: "За последние 30 дней «{name}» обошлось вам в {net} (сделок: {n}).",
  ciNote: "Открыть сегодняшнюю заметку", ciReview: "Открыть обзор",
  ciDisclaimer: "Это описание ваших собственных прошлых сделок, а не совет торговать или не торговать.",
  ciSaveFailed: "Ответ не сохранён. Попробуйте ещё раз.",
};

const es: Text = {
  title: "Alertas en el móvil", intro: "Alertas breves sobre tus propios hábitos al operar. Sin señales de mercado ni consejos de compra o venta.",
  notReady: "Las alertas en el móvil aún no están disponibles.",
  installFirst: "En iPhone y iPad, las alertas funcionan cuando TraderBoard está en la pantalla de inicio: toca Compartir, luego \"Añadir a pantalla de inicio\", y ábrelo desde allí.",
  unsupported: "Este navegador no puede recibir alertas. Prueba Chrome, Edge o Firefox, o Safari en iPhone tras añadir TraderBoard a la pantalla de inicio.",
  blocked: "Las alertas están bloqueadas para este sitio. Permite las notificaciones en los ajustes del sitio de tu navegador y vuelve aquí.",
  device: "Este dispositivo", deviceOn: "Alertas activadas", deviceOff: "Alertas desactivadas", turnOn: "Activar alertas", turnOff: "Desactivar",
  devices: "Dispositivos con alertas: {n}", test: "Enviar una alerta de prueba", testSent: "Alerta de prueba enviada. Debería llegar en menos de un minuto.",
  testNone: "Ningún dispositivo la recibió. Vuelve a activar las alertas en este dispositivo.",
  failed: "No funcionó. Inténtalo de nuevo.",
  checkIn: "Pregunta antes de operar", checkInText: "Te pregunta cómo te sientes y te muestra cómo suelen ir los días así.",
  pattern: "Aviso de patrón por la mañana", patternText: "Tu día de la semana más flojo o tu hábito más caro, los días en que aplica. Si nada destaca, no se envía nada.",
  importReminder: "Recordatorio de importación", importText: "Te recuerda importar tu último archivo, salvo que hayas añadido operaciones en el último día.",
  at: "Hora", days: "Días", zone: "Las horas siguen la zona horaria de este dispositivo: {zone}.",
  save: "Guardar horas de alertas", saved: "Horas de alertas guardadas", saving: "Guardando…", pickDay: "Elige al menos un día.",
  ciTitle: "Antes de operar", ciSubtitle: "Un toque. Tu respuesta se guarda en la nota de hoy.",
  ciMood: "¿Cómo te sientes ahora?", ciSleep: "¿Cómo dormiste?",
  ciDays: "Los días en que te sentiste así (días: {n}), tu día medio fue {a}. Tus otros días con nota: {b}.",
  ciSleepDays: "Después de noches así (días: {n}), tu día medio fue {a}. Tus otros días con nota: {b}.",
  ciWorse: "Tus resultados suelen ser más flojos en días así.", ciNotWorse: "Los días así no te han ido peor que otros.",
  ciTooFew: "Aún no hay suficientes días con nota así para comparar. Hacen falta al menos 3 en cada lado; cada respuesta suma un día.",
  ciToday: "De tus operaciones recientes", ciNothing: "Nada destaca hoy en tus operaciones recientes.",
  ciWeekday: "El {weekday} ha sido tu día más flojo últimamente: día medio {avg} (días: {n}). Tus otros días: {other}.",
  ciBehaviour: "En los últimos 30 días, \"{name}\" te costó {net} (operaciones: {n}).",
  ciNote: "Abrir la nota de hoy", ciReview: "Abrir tu revisión",
  ciDisclaimer: "Esto describe tus propias operaciones pasadas. No es un consejo para operar o no operar.",
  ciSaveFailed: "No se guardó tu respuesta. Inténtalo de nuevo.",
};

const TEXT = { en, ar, zh, ru, es };
export type AlertKey = keyof Text;

export function useAlertTemplate() {
  const { lang } = useI18n();
  const text = TEXT[lang] ?? en;
  return (key: AlertKey) => text[key] ?? en[key];
}

export function useAlertText() {
  const raw = useAlertTemplate();
  return (key: AlertKey, vars: Record<string, string | number> = {}) => raw(key).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}

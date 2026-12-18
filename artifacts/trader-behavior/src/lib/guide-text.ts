import { useI18n } from "@/lib/i18n";

/** Text of the getting-started guide. Counts are written as "Trades: 3", see import-text.ts. */
const en = {
  welcome: "Welcome to TraderBoard",
  intro: "Three steps to see what your own trades say about your habits.",
  going: "Getting started", progress: "Steps done",
  hide: "Hide guide", hideHint: "You can bring it back in Settings.",
  language: "Language",
  s1: "Add your trades", s1Text: "Export your trade history from your exchange and drop the file in. Nothing is saved until you have checked it.",
  s1Button: "Import trades", s1Done: "Trades added: {n}",
  exportHelp: "How to export the file (opens the exchange's help page):",
  s2: "Read your behaviour report", s2Text: "It compares what you do after wins and after losses. It needs enough trades to tell a habit from chance.",
  s2Ready: "You have enough trades for a first comparison. See what it shows.", s2Button: "Open my report", s2Done: "Report opened",
  wins: "Winning trades", losses: "Losing trades", noClose: "Not counted, because the closing time is missing: {n}", days: "Trading days", s2More: "Import older trades",
  s3: "Write your first daily note", s3Text: "Mood, sleep and whether you kept to your plan. It takes under a minute, and it helps explain your results later.",
  s3Button: "Write a note", s3Done: "First note written",
  allDone: "You are set up", allDoneText: "Import a new file now and then, and add a note on the days you trade. Your report gets clearer with every trade.", close: "Close guide",
  empty: "You have no trades yet. This page fills in once you import them.",
  settingsTitle: "Getting-started guide", settingsText: "Three steps: add trades, read your report, write a note.", show: "Show the guide",
  failed: "That did not work. Please try again.",
};

const ar: typeof en = {
  welcome: "مرحبًا بك في TraderBoard",
  intro: "ثلاث خطوات لتعرف ما تقوله صفقاتك عن عاداتك.",
  going: "خطوات البداية", progress: "الخطوات المكتملة",
  hide: "إخفاء الدليل", hideHint: "يمكنك إظهاره من جديد من الإعدادات.",
  language: "اللغة",
  s1: "أضف صفقاتك", s1Text: "صدّر سجل صفقاتك من بورصتك ثم ارفع الملف هنا. لا نحفظ شيئًا قبل أن تراجعه.",
  s1Button: "استيراد الصفقات", s1Done: "الصفقات المضافة: {n}",
  exportHelp: "طريقة تصدير الملف (تفتح صفحة المساعدة في البورصة):",
  s2: "اقرأ تقرير سلوكك", s2Text: "يقارن التقرير ما تفعله بعد الربح وبعد الخسارة. ويحتاج إلى عدد كافٍ من الصفقات ليفرّق بين العادة والمصادفة.",
  s2Ready: "لديك صفقات تكفي لأول مقارنة. اطّلع على نتيجتها.", s2Button: "فتح تقريري", s2Done: "تم فتح التقرير",
  wins: "الصفقات الرابحة", losses: "الصفقات الخاسرة", noClose: "صفقات لم تُحتسب لعدم وجود وقت إغلاق: {n}", days: "أيام التداول", s2More: "استيراد صفقات أقدم",
  s3: "اكتب أول ملاحظة يومية", s3Text: "مزاجك ونومك وهل التزمت بخطتك. تستغرق أقل من دقيقة، وتساعد لاحقًا على فهم نتائجك.",
  s3Button: "كتابة ملاحظة", s3Done: "كُتبت أول ملاحظة",
  allDone: "أصبح حسابك جاهزًا", allDoneText: "استورد ملفًا جديدًا من وقت لآخر، وأضف ملاحظة في أيام تداولك. يزداد تقريرك وضوحًا مع كل صفقة.", close: "إغلاق الدليل",
  empty: "لا توجد لديك صفقات بعد. ستمتلئ هذه الصفحة بعد استيرادها.",
  settingsTitle: "دليل البداية", settingsText: "ثلاث خطوات: إضافة الصفقات، وقراءة التقرير، وكتابة ملاحظة.", show: "إظهار الدليل",
  failed: "لم ينجح ذلك. يُرجى المحاولة مرة أخرى.",
};

const zh: typeof en = {
  welcome: "欢迎使用 TraderBoard",
  intro: "三个步骤，看看您的交易反映出哪些习惯。",
  going: "开始使用", progress: "已完成步骤",
  hide: "隐藏指南", hideHint: "可在“设置”中重新显示。",
  language: "语言",
  s1: "添加您的交易", s1Text: "从交易所导出交易历史，然后上传文件。在您确认之前不会保存任何内容。",
  s1Button: "导入交易", s1Done: "已添加交易：{n}",
  exportHelp: "如何导出文件（打开交易所的帮助页面）：",
  s2: "阅读您的行为报告", s2Text: "报告比较您在盈利后和亏损后的做法。需要足够多的交易，才能区分习惯与偶然。",
  s2Ready: "您的交易已足够进行首次比较，来看看结果。", s2Button: "打开我的报告", s2Done: "已打开报告",
  wins: "盈利交易", losses: "亏损交易", noClose: "因缺少平仓时间而未计入：{n}", days: "交易天数", s2More: "导入更早的交易",
  s3: "写下第一条每日笔记", s3Text: "记录心情、睡眠以及是否遵守计划。不到一分钟，日后有助于理解您的结果。",
  s3Button: "写笔记", s3Done: "已写下第一条笔记",
  allDone: "设置完成", allDoneText: "请定期导入新文件，并在交易日添加笔记。交易越多，报告越清晰。", close: "关闭指南",
  empty: "您还没有交易。导入后，此页面会显示内容。",
  settingsTitle: "入门指南", settingsText: "三个步骤：添加交易、阅读报告、写笔记。", show: "显示指南",
  failed: "操作未成功，请重试。",
};

const ru: typeof en = {
  welcome: "Добро пожаловать в TraderBoard",
  intro: "Три шага, чтобы увидеть, что ваши сделки говорят о ваших привычках.",
  going: "Начало работы", progress: "Выполнено шагов",
  hide: "Скрыть подсказки", hideHint: "Их можно вернуть в настройках.",
  language: "Язык",
  s1: "Добавьте сделки", s1Text: "Выгрузите историю сделок с биржи и загрузите файл сюда. Ничего не сохраняется, пока вы не проверите.",
  s1Button: "Импортировать сделки", s1Done: "Добавлено сделок: {n}",
  exportHelp: "Как выгрузить файл (откроется справка биржи):",
  s2: "Прочитайте отчёт о поведении", s2Text: "Он сравнивает ваши действия после прибыли и после убытка. Нужно достаточно сделок, чтобы отличить привычку от случайности.",
  s2Ready: "Сделок достаточно для первого сравнения. Посмотрите результат.", s2Button: "Открыть отчёт", s2Done: "Отчёт открыт",
  wins: "Прибыльные сделки", losses: "Убыточные сделки", noClose: "Не учтены, нет времени закрытия: {n}", days: "Торговые дни", s2More: "Импортировать старые сделки",
  s3: "Напишите первую заметку дня", s3Text: "Настроение, сон и соблюдение плана. Это займёт меньше минуты и поможет позже понять результаты.",
  s3Button: "Написать заметку", s3Done: "Первая заметка написана",
  allDone: "Всё готово", allDoneText: "Время от времени импортируйте новый файл и добавляйте заметку в дни торговли. С каждой сделкой отчёт точнее.", close: "Закрыть подсказки",
  empty: "У вас пока нет сделок. Страница заполнится после импорта.",
  settingsTitle: "Подсказки для начала", settingsText: "Три шага: добавить сделки, прочитать отчёт, написать заметку.", show: "Показать подсказки",
  failed: "Не получилось. Попробуйте ещё раз.",
};

const es: typeof en = {
  welcome: "Te damos la bienvenida a TraderBoard",
  intro: "Tres pasos para ver qué dicen tus operaciones sobre tus hábitos.",
  going: "Primeros pasos", progress: "Pasos completados",
  hide: "Ocultar guía", hideHint: "Puedes recuperarla en Ajustes.",
  language: "Idioma",
  s1: "Añade tus operaciones", s1Text: "Exporta el historial de operaciones de tu exchange y sube el archivo. No se guarda nada hasta que lo revises.",
  s1Button: "Importar operaciones", s1Done: "Operaciones añadidas: {n}",
  exportHelp: "Cómo exportar el archivo (abre la ayuda del exchange):",
  s2: "Lee tu informe de comportamiento", s2Text: "Compara lo que haces después de ganar y después de perder. Necesita suficientes operaciones para distinguir un hábito del azar.",
  s2Ready: "Ya tienes operaciones suficientes para una primera comparación. Mira el resultado.", s2Button: "Abrir mi informe", s2Done: "Informe abierto",
  wins: "Operaciones ganadoras", losses: "Operaciones perdedoras", noClose: "No contadas por falta de hora de cierre: {n}", days: "Días de trading", s2More: "Importar operaciones anteriores",
  s3: "Escribe tu primera nota diaria", s3Text: "Ánimo, sueño y si seguiste tu plan. Lleva menos de un minuto y ayuda a entender tus resultados más adelante.",
  s3Button: "Escribir una nota", s3Done: "Primera nota escrita",
  allDone: "Todo listo", allDoneText: "Importa un archivo nuevo de vez en cuando y añade una nota los días que operes. Tu informe será más claro con cada operación.", close: "Cerrar guía",
  empty: "Aún no tienes operaciones. Esta página se llenará cuando las importes.",
  settingsTitle: "Guía de primeros pasos", settingsText: "Tres pasos: añadir operaciones, leer tu informe y escribir una nota.", show: "Mostrar la guía",
  failed: "No ha funcionado. Inténtalo de nuevo.",
};

const TEXT = { en, ar, zh, ru, es };

export function useGuideText() {
  const { lang } = useI18n();
  return (key: keyof typeof en, n?: number) => (TEXT[lang] ?? en)[key].replace("{n}", String(n ?? ""));
}

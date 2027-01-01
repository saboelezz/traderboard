/** Spanish for the shared texts in i18n.tsx (t("...")). A text missing here falls back to English. */
const es = {
  risk: {
    drawdownDesc: "Cuánto cayó tu beneficio desde su mejor punto, en dólares tras comisiones. No es un porcentaje porque no conocemos el saldo de tu cuenta.",
    belowPeak: "Por debajo del máximo", title: "Análisis de riesgo", sharpe: "Ratio de Sharpe", sortino: "Ratio de Sortino",
    var95: "Valor en riesgo (95%)", cvar95: "VaR condicional", dailySharpe: "Sharpe diario", stdDev: "Desviación estándar",
  },
  appName: "TraderBoard",
  nav: {
    payments: "Dinero que entra y sale", feedback: "Comentarios", review: "Revisión", tabHome: "Inicio", tabCalendar: "Calendario",
    tabTrades: "Operaciones", tabBehavior: "Conducta", tabMenu: "Menú", dashboard: "Panel", calendar: "Calendario", heatmaps: "Mapas de calor",
    strategies: "Estrategias", myStrategy: "Mi estrategia", assets: "Activos", myData: "Mis datos", trades: "Operaciones", behavior: "Comportamiento",
    risk: "Riesgo", pnl: "Ganancias y pérdidas", statements: "Estados financieros", cashFlow: "Flujo de caja", trends: "Tendencias", reports: "Informes",
    news: "Noticias", fundamentals: "Fundamentos", research: "Investigación", library: "Biblioteca de investigación", about: "Acerca de",
    admin: "Administración", import: "Importar", sourceHealth: "Estado de fuente", settings: "Ajustes", positions: "Operaciones abiertas",
    backtest: "Prueba de reglas", plans: "Planes", collapse: "Contraer barra", expand: "Expandir barra", results: "Resultados", improve: "Mejorar",
    money: "Dinero", market: "Mercado", more: "Más", signOut: "Cerrar sesión",
  },
  lang: {
    en: "English", es: "Español", ar: "العربية", zh: "中文", ru: "Русский", ko: "한국어",
  },
  dashboard: {
    tabs: {
      overview: "Resumen", chart: "Gráfico",
    },
    netPnl: "PnL Neto", winRate: "Tasa de acierto", disciplineSignal: "Señal de disciplina", daysTraded: "días operados", yearView: "Año",
    monthView: "Mes", topMistakes: "Principales errores", bestPatterns: "Mejores patrones", onPlan: "Según plan", slipping: "Bajando",
    offPlan: "Fuera de plan", noTrades: "Sin operaciones este mes.",
  },
  behavior: {
    subtitle: "Tu ventaja psicológica: identificada, medida y accionable.",
    periods: {
      "7d": "7D", "30d": "30D", "3m": "3M", "1y": "1A", all: "Todo",
    },
    report: "Informe de conducta", patterns: "Patrones detectados", tagAttribution: "Atribución de etiquetas", signals: "Resultados de trading",
    hourly: "Actividad 24h", holdTime: "Tiempo de retención promedio", winners: "Ganadores", losers: "Perdedores", hours: "h",
    tradesLabel: "operaciones", avgPnl: "PnL prom", winRateLabel: "tasa acierto", revenge: "Tasa de venganza", overtrading: "Sobreoperación",
    profitFactor: "Factor de beneficio", expectancy: "Expectativa", noData: "Sin datos para este periodo.",
    hourlyNote: "PnL promedio y conteo por hora (tu hora)", holdNote: "Duración promedio por resultado", winHold: "Retención ganadores",
    lossHold: "Retención perdedores", edgeAmplifier: "Amplificador de ventaja", costlyHabit: "Hábito costoso", neutral: "Neutral",
    archetype: "Perfil de trader", archetypeSubtitle: "Según tu frecuencia, tu apalancamiento y los instrumentos que operas", traits: "Rasgos",
    streaks: "Análisis de rachas", streaksSubtitle: "Rachas de ganancias y pérdidas, y tu resultado según la posición en la racha",
    longestWin: "Mayor racha ganadora", longestLoss: "Mayor racha perdedora", avgWinStreak: "Racha ganadora media",
    avgLossStreak: "Racha perdedora media", streakPosition: "Posición en la racha", afterWinStreak: "Siguiente operación tras 2+ ganancias",
    afterLossStreak: "Siguiente operación tras 2+ pérdidas", emotionalCorrelation: "Emociones y resultados",
    emotionalSubtitle: "Cómo se relacionan tu ánimo, tu sueño y seguir el plan con tus resultados", emotion: "Ánimo", sleep: "Sueño",
    planAdherence: "Seguimiento del plan", followed: "Seguido", deviated: "No seguido", journaledDays: "Días con diario", coverage: "Cobertura",
    noJournalData: "No hay entradas en el diario. Anota tu ánimo y tu sueño en la página del día para ver esta relación.", consistency: "Etiquetado",
    consistencySubtitle: "Con qué frecuencia etiquetas tus operaciones", tagRate: "Tasa de etiquetado", weeklyTagging: "Etiquetado semanal",
    topTags: "Etiquetas más usadas", heatmap: "Mapa de rentabilidad", heatmapSubtitle: "P&L medio por día de la semana y hora (tu hora)",
    scoreTrend: "Evolución de la puntuación", scoreTrendSubtitle: "Puntuación semanal de conducta",
  },
  common: {
    loading: "Cargando...", noData: "Sin datos", darkMode: "Modo Oscuro", lightMode: "Modo Claro",
  },
  trades: {
    subtitle: "Consulta y filtra el historial completo de tu trading.", asset: "Activo", searchAsset: "Buscar moneda", exchange: "Exchange",
    allExchanges: "Todos los exchanges", date: "Fecha", symbol: "Símbolo", direction: "Dirección", size: "Tamaño", entryExit: "Entrada / salida",
    leverage: "Apalancamiento", pnl: "PnL", fees: "Comisiones", noResults: "No se encontraron operaciones con esos filtros.", previous: "Anterior",
    next: "Siguiente", duration: "Duración", open: "Abierta", clearFilters: "Limpiar todo", allDirections: "Todas", long: "Largo", short: "Corto",
    allTypes: "Todos", spot: "Spot", futures: "Futuros", options: "Opciones", leverageRange: "Rango de apalancamiento", leverageMin: "Mín.",
    leverageMax: "Máx.", pnlRange: "Rango de P&L", pnlMin: "Mín. ($)", pnlMax: "Máx. ($)", dateFrom: "Desde", dateTo: "Hasta", tags: "Etiquetas",
    tagsPlaceholder: "Filtrar por etiquetas (separadas por comas)", narrativeTitle: "Resumen de actividad", pivotChart: "Análisis de operaciones",
    pivotAsset: "Activo", pivotDirection: "Dirección", pivotDay: "Día", pivotLeverage: "Apalancamiento", pivotDuration: "Duración",
    instrumentType: "Tipo", statNetPnl: "P&L neto", statWinRate: "Acierto", statTrades: "Operaciones", chartPnl: "P&L", bucketLong: "Largo",
    bucketShort: "Corto", bucketOpen: "Abierta", bucketUnknown: "Desconocido", bucket1x: "1x", bucket2to5x: "2-5x", bucket6to20x: "6-20x",
    bucket20xPlus: "20x+", bucketUnder1h: "<1 h", bucket1to24h: "1-24 h", bucket1dPlus: "1 d+",
  },
  timeRange: {
    "7d": "7D", "30d": "30D", "3m": "3M", "6m": "6M", "1y": "1A", ytd: "Año actual", all: "Todo", custom: "Rango personalizado",
  },
  settings: {
    title: "Ajustes", subtitle: "Gestiona las preferencias y umbrales de alerta de la aplicación.", general: "Preferencias Generales",
    generalDesc: "Actualiza tus ajustes de visualización y localización.", theme: "Tema", themeLight: "Claro", themeDark: "Oscuro",
    themeHigh: "Alto Contraste", language: "Idioma", currency: "Moneda de Visualización", pnlAlert: "Umbral de Alerta de PnL No Realizado (Opcional)",
    pnlAlertDesc: "Recibe una notificación cuando una posición alcance este valor negativo.", privacyMode: "Modo Privacidad",
    privacyDesc: "Oculta los saldos y PnL sensibles en toda la app.", saving: "Guardando...", save: "Guardar Ajustes", saved: "Ajustes Guardados",
    savedDesc: "Tus preferencias han sido actualizadas.", error: "Error", errorDesc: "No se pudieron guardar los ajustes.",
  },
  sourceHealth: {
    title: "Estado del Sistema", subtitle: "Monitoriza el estado de conexión a exchanges y fuentes de datos.", systemIs: "El sistema está",
    lastChecked: "Última comprobación:", status: "Estado", latency: "Latencia", delay: "Retraso", realtime: "Tiempo real", primary: "Principal",
  },
  dayview: {
    summary: "Resumen del día", netPnl: "P&L neto tras comisiones", feesPaid: "Comisiones", journal: "Diario Diario",
    tradeEvidence: "Evidencia de Operaciones", tagHint: "Etiqueta cada operación para comparar resultados por etiqueta",
    mistakesDetected: "Errores que etiquetaste", disclaimer: "Solo con fines educativos — no es asesoramiento financiero.",
    noTrades: "No hay operaciones registradas en este día.", noTradesAdd: "No hay operaciones registradas este día.",
    onlyOpen: "Este día solo tiene operaciones abiertas. El resultado aparecerá al cerrarlas.", moodLabel: "¿Cómo te sentías al entrar?",
    sleepLabel: "Calidad del sueño", planLabel: "Seguiste el plan de trading", marketLabel: "Contexto de mercado", notesLabel: "Notas",
    notesPlaceholder: "¿Qué pasó hoy? ¿Qué harías diferente? ¿Qué salió bien?",
    marketPlaceholder: "Ej.: día de tipos de interés, apertura agitada, tendencia fuerte…", saveJournal: "Guardar diario", saving: "Guardando…",
    journalSaved: "Diario guardado", entry: "Entrada:", exit: "Salida:", done: "Listo", addTag: "+ Etiq.", customTag: "etiqueta propia",
    focused: "Enfocado", confident: "Seguro", neutral: "Neutral", distracted: "Distraído", anxious: "Ansioso", good: "Bueno", average: "Regular",
    poor: "Malo", yes: "Sí", no: "No", tagError: "Error al añadir etiqueta.", journalError: "Error al guardar el diario.",
  },
  trends: {
    title: "Tendencias",
  },
  reports: {
    title: "Informes", subtitle: "Genera y exporta resúmenes de resultados de cualquier periodo.", exportCsv: "Exportar CSV",
    exportPdf: "Guardar como PDF", print: "Imprimir informe", totalPnl: "P&L total", totalFees: "Comisiones totales", winRate: "Tasa de acierto",
    avgWinner: "Ganancia media", avgLoser: "Pérdida media", tradingDays: "Días operados", bestDay: "Mejor día", worstDay: "Peor día",
    byAsset: "Por activo", dailyBreakdown: "Desglose diario", noData: "No hay operaciones en estas fechas. Elige otro periodo.",
  },
  news: {
    title: "Noticias del mercado", subtitle: "Los últimos titulares del mercado cripto.", noArticles: "No hay noticias disponibles ahora.",
    tracking: "Siguiendo tus monedas",
  },
  evidence: {
    title: "Lo que muestran tus operaciones",
    scoreNote: "100 significa que no hay señal de ninguno de los dos sesgos. Dos cosas cuentan igual: soltar las operaciones perdedoras y el riesgo tras pérdidas. La ganancia y el porcentaje de aciertos no afectan a la puntuación.",
    noScore: "No hay datos suficientes para una puntuación", likelyRange: "Rango probable", points: "Puntos", notScored: "Solo informativo, no puntúa.",
    evenIs50: "50% significaría que no hay diferencia.", needTrades: "Se necesitan más operaciones cerradas en al menos 10 días.",
    needDays: "Se necesitan más días con operaciones temprano y más tarde.", afterLoss: "Pérdidas:", afterWin: "Ganancias:",
    noStudy: "No encontramos ningún estudio que lo pruebe directamente.",
    missingClose: "operaciones cerradas no tienen hora de cierre, así que no se puede medir su tiempo abierto ni el comportamiento tras una pérdida. Añade una columna close_time a tu CSV.",
    status: {
      detected: "Sesgo encontrado", opposite: "Patrón opuesto", minimal: "Sin sesgo fuerte", inconclusive: "Aún no está claro",
      insufficient_data: "Faltan datos",
    },
    loss_holding: {
      name: "Mantener más tiempo las perdedoras", meaning: "de las veces, una operación perdedora se mantuvo más que una ganadora.",
      study: "En un estudio de cuentas de bolsa en EE. UU., en los días de venta la cuenta media cerró el 57% de sus ganancias pero solo el 36% de sus pérdidas. Los stops amplios también causan este patrón, así que revisa primero tu plan.",
      opposite: "Corta antes las pérdidas",
    },
    size_later_in_day: {
      name: "Operaciones más grandes más tarde, tras una pérdida temprana",
      meaning: "de las veces, en días que empezaron con pérdida, las operaciones posteriores fueron más grandes.",
      study: "Los traders de futuros de Chicago asumían más riesgo por la tarde tras pérdidas matinales; los de opciones de Taiwán lo hacían tras ganancias matinales. Cada persona es distinta, así que te comparamos contigo.",
      opposite: "Más grandes tras ganancias tempranas",
    },
    size_after_loss: {
      name: "Operación más grande justo después de una pérdida",
      meaning: "de las veces, la operación tras una pérdida fue más grande que la operación tras una ganancia.",
      study: "En experimentos, la gente solía arriesgar menos tras una pérdida cerrada, y los apostadores de carreras también jugaban más seguro. Aumentar el tamaño tras pérdidas sería poco común.",
      opposite: "Más grandes tras ganancias",
    },
    reentry_speed: {
      name: "Volver a entrar más rápido tras una pérdida", meaning: "de las veces, volviste a entrar más rápido tras una pérdida que tras una ganancia.",
      study: "Se suele llamar trading de venganza. Se muestra para que lo juzgues tú.", detected: "Más rápido tras pérdidas",
      opposite: "Más lento tras pérdidas",
    },
    tips: {
      letting_go: "Lo que ayudó en un experimento controlado: poner un stop-loss automático al abrir la operación. Los recordatorios solos no ayudaron.",
      risk_after_loss: "Decide tus límites de tamaño y apalancamiento antes de la sesión. Cuando la regulación limitó el apalancamiento de los traders de divisas en EE. UU., las pérdidas de los muy apalancados bajaron un 40%.",
    },
    profiles: {
      holds_losers: {
        name: "Mantiene las perdedoras", text: "Mantienes abiertas las operaciones perdedoras más que las ganadoras, más de lo que explica el azar.",
      },
      raises_risk_after_losses: {
        name: "Sube el riesgo tras pérdidas", text: "Tus operaciones se hacen más grandes tras pérdidas, más de lo que explica el azar.",
      },
      both: {
        name: "Mantiene perdedoras y sube el riesgo", text: "Mantienes más tiempo las perdedoras y tus operaciones crecen tras las pérdidas.",
      },
      more_risk_after_wins: {
        name: "Más riesgo tras ganancias",
        text: "Tus operaciones son más grandes tras ganancias que tras pérdidas. Los estudios lo llaman efecto del dinero de la casa.",
      },
      no_strong_bias: {
        name: "Sin sesgo fuerte", text: "Tus datos bastan para descartar un sesgo grande en lo que se mide.",
      },
      not_enough_evidence: {
        name: "Aún sin patrón claro", text: "Tu resultado hasta ahora podría ser azar. Más operaciones o un periodo más largo lo aclararán.",
      },
      not_enough_data: {
        name: "Aún faltan datos", text: "Elige un periodo más largo o importa más operaciones cerradas con hora de apertura y cierre.",
      },
    },
    result: {
      name: "¿Tu resultado es habilidad o suerte?", profit_beyond_luck: "Tu ganancia es mayor de lo que la suerte suele explicar.",
      loss_beyond_luck: "Tus pérdidas son mayores de lo que la mala suerte suele explicar.",
      not_distinguishable_from_luck: "Por ahora tu resultado no se distingue de la suerte.",
      insufficient_data: "Se necesitan al menos 20 operaciones cerradas en 10 días.", perTrade: "Media por operación después de comisiones",
      fees: "Ganabas antes de comisiones, pero las comisiones lo convirtieron en pérdida.",
      study: "En Taiwán, menos del 1% de los day traders lograba de forma fiable rentabilidades anormales tras comisiones. En EE. UU., los hogares más activos ganaron un 11,4% anual mientras el mercado subió un 17,9%.",
    },
  },
};
export default es;

"""What the phone alerts say, in the customer's language. They only describe the trader's own history: no market signals, no advice to
buy or sell."""
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from .clock import DAY_MS
from .plan import sentence
from .rounding import whole

WORDS = {
    "en": {
        "weekdays": ("Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"),
        "check_in_title": "Before you trade",
        "check_in_body": "How do you feel right now? One tap, and see how days like this usually go for you.",
        "pattern_title": "Your pattern for today",
        "weekday": "{weekday} has been your toughest day lately: average day {avg} (days: {n}).",
        "behaviour": "Without \"{name}\", your last 30 days would be {net} better.",
        "import_title": "Time to update your trades",
        "import_body": "Days since you last added trades: {n}. Import your latest file to keep your review accurate.",
        "test_title": "Alerts are on",
        "test_body": "This is how TraderBoard alerts will look on this device.",
        "quick_after_loss": "trading again soon after a loss",
        "bigger_after_loss": "bigger trades after a loss",
        "held_losers": "holding losers too long",
        "busy_days": "unusually busy days",
        "late_night": "late-night trades",
        "chasing": "buying coins right after a jump",
        "lottery": "buying coins with huge one-day jumps",
        "liquidated": "liquidated trades",
        "long_title": "Open longer than your winners",
        "long_first": "{symbol} {side}: open for {time}.",
        "long_others": "Other trades open this long: {n}.",
        "long_limit": "9 in 10 of your winning trades had closed by {time}.",
        "long_past": "Your past trades open this long: {n}, won {pct}%, result {net}.",
        "long": "long", "short": "short", "min": "{n} min", "h": "{n} h", "d": "{n} d",
    },
    "ar": {
        "weekdays": ("الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"),
        "check_in_title": "قبل ما تتداول",
        "check_in_body": "كيف شعورك الآن؟ ضغطة وحدة، وتشوف كيف تمشي عادةً أيامك المشابهة.",
        "pattern_title": "نمطك اليوم",
        "weekday": "يوم {weekday} أصعب أيامك في الفترة الأخيرة: متوسط اليوم {avg} (الأيام: {n}).",
        "behaviour": "بدون «{name}» كانت نتيجة آخر 30 يومًا بتكون أفضل بـ {net}.",
        "import_title": "وقت تحديث صفقاتك",
        "import_body": "الأيام من آخر مرة أضفت صفقات: {n}. استورد أحدث ملف عشان تبقى مراجعتك دقيقة.",
        "test_title": "التنبيهات مفعّلة",
        "test_body": "كذا بتظهر تنبيهات TraderBoard على هذا الجهاز.",
        "quick_after_loss": "الرجوع للتداول بسرعة بعد الخسارة",
        "bigger_after_loss": "الصفقات الأكبر بعد الخسارة",
        "held_losers": "التمسك بالصفقات الخاسرة طويلًا",
        "busy_days": "الأيام المزدحمة على غير عادتك",
        "late_night": "صفقات آخر الليل",
        "chasing": "شراء العملات بعد قفزتها على طول",
        "lottery": "شراء عملات تقفز قفزات ضخمة في يوم",
        "liquidated": "الصفقات المصفّاة",
        "long_title": "مفتوحة أطول من صفقاتك الرابحة",
        "long_first": "{side} {symbol}: مفتوحة من {time}.",
        "long_others": "صفقات أخرى مفتوحة بهذا الطول: {n}.",
        "long_limit": "9 من كل 10 من صفقاتك الرابحة تسكّرت خلال {time}.",
        "long_past": "صفقاتك السابقة بهذا الطول: {n}، ربحت {pct}% منها، والنتيجة {net}.",
        "long": "لونق", "short": "شورت", "min": "{n} د", "h": "{n} س", "d": "{n} ي",
    },
    "tr": {
        "weekdays": ("Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"),
        "check_in_title": "İşleme başlamadan önce",
        "check_in_body": "Şu an nasıl hissediyorsun? Tek dokunuşla, böyle günlerin sende genelde nasıl geçtiğini gör.",
        "pattern_title": "Bugüne dair örüntün",
        "weekday": "{weekday} son zamanlarda en zor günün: günlük ortalama {avg} ({n} gün).",
        "behaviour": "\"{name}\" olmasaydı son 30 günün {net} daha iyi olurdu.",
        "import_title": "İşlemlerini güncelleme zamanı",
        "import_body": "Son işlem eklemenden bu yana {n} gün geçti. Değerlendirmen doğru kalsın diye en yeni dosyanı içe aktar.",
        "test_title": "Uyarılar açık",
        "test_body": "TraderBoard uyarıları bu cihazda böyle görünecek.",
        "quick_after_loss": "zarardan kısa süre sonra yeniden işlem yapmak",
        "bigger_after_loss": "zarardan sonra daha büyük işlemler",
        "held_losers": "zarar eden işlemleri fazla uzun tutmak",
        "busy_days": "alışılmadık derecede yoğun günler",
        "late_night": "gece geç saatte yapılan işlemler",
        "chasing": "sıçramanın hemen ardından coin almak",
        "lottery": "bir günde çok büyük sıçrayan coinleri almak",
        "liquidated": "likide olan işlemler",
        "long_title": "Kârlı işlemlerinden daha uzun süredir açık",
        "long_first": "{symbol} {side}: {time} süredir açık.",
        "long_others": "Bu kadar uzun süredir açık diğer işlemler: {n}.",
        "long_limit": "Kârlı işlemlerinin 10'da 9'u {time} içinde kapanmıştı.",
        "long_past": "Bu kadar uzun açık kalan geçmiş işlemlerin: {n}, kazanma oranı %{pct}, sonuç {net}.",
        "long": "long", "short": "short", "min": "{n} dk", "h": "{n} sa", "d": "{n} gün",
    },
    "zh": {
        "weekdays": ("星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"),
        "check_in_title": "交易之前",
        "check_in_body": "你现在感觉如何？点一下，看看类似的日子通常结果如何。",
        "pattern_title": "今天的规律",
        "weekday": "{weekday}是你最近最艰难的一天：日均 {avg}（天数：{n}）。",
        "behaviour": "如果没有“{name}”，过去 30 天的结果会好 {net}。",
        "import_title": "该更新交易了",
        "import_body": "距上次添加交易的天数：{n}。导入最新文件，让复盘保持准确。",
        "test_title": "提醒已开启",
        "test_body": "TraderBoard 的提醒在这台设备上就是这样显示的。",
        "quick_after_loss": "亏损后很快再次交易",
        "bigger_after_loss": "亏损后加大仓位",
        "held_losers": "亏损单拿得太久",
        "busy_days": "交易异常频繁的日子",
        "late_night": "深夜交易",
        "chasing": "币价刚暴涨就买入",
        "lottery": "买入单日暴涨的币",
        "liquidated": "被强平的交易",
        "long_title": "持仓比你的盈利交易更久",
        "long_first": "{symbol} {side}：已持仓 {time}。",
        "long_others": "其他持仓同样久的交易：{n}。",
        "long_limit": "你的盈利交易中，十分之九在 {time} 内平仓。",
        "long_past": "你过去持仓这么久的交易：{n} 笔，胜率 {pct}%，结果 {net}。",
        "long": "做多", "short": "做空", "min": "{n} 分钟", "h": "{n} 小时", "d": "{n} 天",
    },
    "ru": {
        "weekdays": ("воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"),
        "check_in_title": "Перед торговлей",
        "check_in_body": "Как вы себя чувствуете? Одно касание — и вы увидите, как обычно проходят такие дни.",
        "pattern_title": "Ваша закономерность на сегодня",
        "weekday": "{weekday} в последнее время ваш самый трудный день: в среднем {avg} за день (дней: {n}).",
        "behaviour": "Без «{name}» последние 30 дней были бы лучше на {net}.",
        "import_title": "Пора обновить сделки",
        "import_body": "Дней с последнего добавления сделок: {n}. Импортируйте свежий файл, чтобы обзор оставался точным.",
        "test_title": "Уведомления включены",
        "test_body": "Так уведомления TraderBoard будут выглядеть на этом устройстве.",
        "quick_after_loss": "новая сделка сразу после убытка",
        "bigger_after_loss": "более крупные сделки после убытка",
        "held_losers": "долгое удержание убыточных сделок",
        "busy_days": "необычно загруженные дни",
        "late_night": "ночные сделки",
        "chasing": "покупки сразу после скачка цены",
        "lottery": "покупки монет с огромными скачками за день",
        "liquidated": "ликвидированные сделки",
        "long_title": "Открыта дольше ваших прибыльных",
        "long_first": "{symbol}, {side}: открыта {time}.",
        "long_others": "Других сделок, открытых так же долго: {n}.",
        "long_limit": "9 из 10 ваших прибыльных сделок закрывались за {time}.",
        "long_past": "Ваши прошлые сделки такой длительности: {n}, прибыльных {pct}%, результат {net}.",
        "long": "лонг", "short": "шорт", "min": "{n} мин", "h": "{n} ч", "d": "{n} д",
    },
    "es": {
        "weekdays": ("domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"),
        "check_in_title": "Antes de operar",
        "check_in_body": "¿Cómo te sientes ahora? Un toque y verás cómo suelen ir los días así.",
        "pattern_title": "Tu patrón de hoy",
        "weekday": "El {weekday} ha sido tu día más difícil últimamente: día medio {avg} (días: {n}).",
        "behaviour": "Sin \"{name}\", tus últimos 30 días serían {net} mejores.",
        "import_title": "Hora de actualizar tus operaciones",
        "import_body": "Días desde que añadiste operaciones: {n}. Importa tu último archivo para que tu revisión siga siendo exacta.",
        "test_title": "Alertas activadas",
        "test_body": "Así se verán las alertas de TraderBoard en este dispositivo.",
        "quick_after_loss": "volver a operar justo después de perder",
        "bigger_after_loss": "operaciones más grandes después de perder",
        "held_losers": "mantener demasiado las perdedoras",
        "busy_days": "días con mucha más actividad",
        "late_night": "operaciones de madrugada",
        "chasing": "comprar justo después de un salto",
        "lottery": "comprar monedas con saltos enormes en un día",
        "liquidated": "operaciones liquidadas",
        "long_title": "Abierta más tiempo que tus ganadoras",
        "long_first": "{symbol} en {side}: abierta desde hace {time}.",
        "long_others": "Otras operaciones abiertas tanto tiempo: {n}.",
        "long_limit": "9 de cada 10 de tus ganadoras se habían cerrado a los {time}.",
        "long_past": "Tus operaciones pasadas así de largas: {n}, ganaste el {pct}%, resultado {net}.",
        "long": "largo", "short": "corto", "min": "{n} min", "h": "{n} h", "d": "{n} d",
    },
    "ko": {
        "weekdays": ("일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"),
        "check_in_title": "거래하기 전에",
        "check_in_body": "지금 기분이 어떤가요? 한 번만 누르면 비슷한 날의 결과가 보통 어땠는지 볼 수 있습니다.",
        "pattern_title": "오늘의 내 패턴",
        "weekday": "최근 가장 힘든 요일은 {weekday}입니다. 하루 평균 {avg} ({n}일).",
        "behaviour": "\"{name}\" 없이는 최근 30일 결과가 {net} 더 좋았을 것입니다.",
        "import_title": "거래를 업데이트할 때입니다",
        "import_body": "마지막으로 거래를 추가한 지 {n}일이 지났습니다. 최신 파일을 가져와 복기를 정확하게 유지하세요.",
        "test_title": "알림이 켜졌습니다",
        "test_body": "TraderBoard 알림은 이 기기에서 이렇게 보입니다.",
        "quick_after_loss": "손실 직후 다시 거래",
        "bigger_after_loss": "손실 후 더 큰 거래",
        "held_losers": "손실 거래를 너무 오래 보유",
        "busy_days": "유난히 거래가 많은 날",
        "late_night": "심야 거래",
        "chasing": "급등 직후 코인 매수",
        "lottery": "하루 급등이 컸던 코인 매수",
        "liquidated": "강제 청산된 거래",
        "long_title": "수익 거래보다 오래 보유 중",
        "long_first": "{symbol} {side}: {time}째 보유 중.",
        "long_others": "이만큼 오래 보유 중인 다른 거래: {n}건.",
        "long_limit": "수익 거래 10건 중 9건은 {time} 안에 청산되었습니다.",
        "long_past": "이만큼 오래 보유했던 과거 거래: {n}건, 승률 {pct}%, 결과 {net}.",
        "long": "롱", "short": "숏", "min": "{n}분", "h": "{n}시간", "d": "{n}일",
    },
}


def words_of(language: str | None) -> dict[str, Any]:
    return WORDS.get(language or "en", WORDS["en"])


def money(n: float) -> str:
    """A phone shows no colours, so a loss has a minus."""
    return f"{'-' if n < 0 else ''}$\u00a0{Decimal(repr(abs(n))).quantize(Decimal('0.01'), ROUND_HALF_UP):,}"


def _whole_in_arabic(t: dict[str, Any], text: str) -> str:
    """Left-to-right marks keep "-$ 23.40" or "BTCUSDT" whole inside Arabic text on the phone."""
    return f"\u2066{text}\u2069" if t is WORDS["ar"] else text


def written(title: str, body: str, url: str, tag: str) -> dict[str, str]:
    """`url`: the page a tap opens. `tag`: a newer alert with the same one takes the older one's place."""
    return {"title": title, "body": body, "url": url, "tag": tag}


def trial_message(language: str | None) -> dict[str, str]:
    t = words_of(language)
    return written(t["test_title"], t["test_body"], "/settings", "test")


def check_in_message(language: str | None) -> dict[str, str]:
    t = words_of(language)
    return written(t["check_in_title"], t["check_in_body"], "/check-in", "check_in")


def pattern_message(language: str | None, facts: list[dict[str, Any]]) -> dict[str, str] | None:
    t = words_of(language)
    lines = [t["weekday"].format(weekday=t["weekdays"][f["weekday"]], avg=_whole_in_arabic(t, money(f["avgNet"])), n=f["days"]) if f["kind"] == "weekday"
             else t["behaviour"].format(name=t[f["id"]], net=_whole_in_arabic(t, money(abs(f["net"])))) for f in facts]
    return written(t["pattern_title"], "\n".join(lines), "/review", "pattern") if lines else None


def import_message(language: str | None, last_added: int | None, now: int) -> dict[str, str] | None:
    """None when trades were added in the last day, or never: nothing to remind about."""
    days, t = (now - last_added) // DAY_MS if last_added is not None else 0, words_of(language)
    return written(t["import_title"], t["import_body"].format(n=days), "/import", "import") if days >= 1 else None


def _open_for(t: dict[str, Any], hours: float) -> str:
    """Under two days in hours, then in days."""
    return t["min"].format(n=max(1, whole(hours * 60))) if hours < 1 else t["h"].format(n=whole(hours)) if hours < 48 else t["d"].format(n=whole(hours / 24))


def plan_message(found: list[dict[str, Any]]) -> dict[str, str] | None:
    """For what plan.reminders() gives. In English for now, in every language."""
    if not found:
        return None
    t, (first, *more) = WORDS["en"], found
    said = sentence(first)
    values = {k: _open_for(t, v["hours"]) if isinstance(v, dict) else v for k, v in said["v"].items()}
    return written("A gentle reminder of your plan", " ".join([said["t"].format(**values), *([f"Other trades past your plan: {len(more)}."] if more else [])]), "/my-strategy", "plan")


def long_open_message(language: str | None, found: dict[str, Any]) -> dict[str, str] | None:
    """For what long_open.py found. States the trader's own past and leaves the decision to them."""
    if not found["open"]:
        return None
    (trade, *more), past, t = found["open"], found["past"], words_of(language)
    return written(t["long_title"], " ".join([
        t["long_first"].format(symbol=_whole_in_arabic(t, trade["symbol"]), side=t["long" if trade["long"] else "short"], time=_open_for(t, trade["hoursOpen"])),
        *([t["long_others"].format(n=len(more))] if more else []),
        t["long_limit"].format(time=_open_for(t, found["limitHours"])),
        *([t["long_past"].format(n=past["trades"], pct=whole(100 * past["wins"] / past["trades"]), net=_whole_in_arabic(t, money(past["net"])))] if past["trades"] else []),
    ]), "/positions" if more else f"/trade/{trade['id']}", "long_open")

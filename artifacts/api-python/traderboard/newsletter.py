"""The newsletter. Someone leaves their address on the page /newsletter and confirms it with the link in our email. Only then a note about them
comes to our mailbox (CONTACT_EMAIL), where the list is kept by hand.

Nothing is stored here. The link itself holds what was asked, signed, so only we can have made it. It stands behind the "#", which a browser
sends to no server, so no address ends up in a log.
"""
import base64
import hmac
import logging
import secrets
import time
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Request
from starlette.responses import Response

from . import mail, settings
from .answers import answer, asked_json
from .auth import visitor_address
from .contact import LANGUAGES, asked, can_send, is_address, to_us
from .limits import Limit, TooMany

log = logging.getLogger("traderboard")
router = APIRouter()
DAYS = 7
# Nobody can use this to bother someone else, and it never uses up what the mailbox may send in a day.
one_visitor, one_address, everyone, opening = Limit(5, 3600), Limit(3, 86_400), Limit(200, 86_400), Limit(20, 3600)
# Made from a secret the site has anyway. A copy on someone's own computer has none: there a link works until the next start.
_key = hmac.digest(settings.CLERK_SECRET_KEY.encode() or secrets.token_bytes(32), b"newsletter", "sha256")
_opened: set[str] = set()  # links that made their note already, so that pressing one twice doesn't make two
# The languages whose pages have an address of their own (trader-behavior/src/lib/languages.ts). The others read at the one without a language.
ADDRESSES = {"ar", "tr", "es", "pt", "fr", "zh", "ko"}

CONFIRM = {
    "en": ("Please confirm: the TraderBoard newsletter", "Hello,\n\nThis address was entered for the TraderBoard newsletter. To confirm, open this link:\n\n{link}\n\nIt works for seven days. If it wasn't you, you don't need to do anything, and you won't hear from us.\n\nYou can leave at any time: just answer one of our emails.\n\nTraderBoard"),
    "ar": ("أكّد اشتراكك في نشرة TraderBoard", "حيّاك الله،\n\nوصلنا طلب اشتراك في نشرة TraderBoard بهذا البريد. لتأكيد الاشتراك افتح هذا الرابط:\n\n{link}\n\nالرابط صالح لسبعة أيام. وإذا ما كنت أنت صاحب الطلب، تجاهل هذه الرسالة، ولن نراسلك.\n\nوتقدر تلغي اشتراكك في أي وقت: يكفي أن ترد على أي رسالة منّا.\n\nTraderBoard"),
    "tr": ("TraderBoard bültenini onayla", "Merhaba,\n\nBu e-posta adresi TraderBoard bülteni için yazıldı. Onaylamak için bu bağlantıyı aç:\n\n{link}\n\nBağlantı yedi gün geçerli. Bunu sen yapmadıysan bir şey yapmana gerek yok, sana yazmayız.\n\nİstediğin zaman ayrılabilirsin: e-postalarımızdan birini yanıtlaman yeter.\n\nTraderBoard"),
    "es": ("Confirma tu suscripción al boletín de TraderBoard", "Hola:\n\nAlguien ha escrito esta dirección de correo para recibir el boletín de TraderBoard. Para confirmarlo, abre este enlace:\n\n{link}\n\nFunciona durante siete días. Si no has sido tú, no tienes que hacer nada y no te escribiremos.\n\nPuedes darte de baja cuando quieras: basta con responder a uno de nuestros correos.\n\nTraderBoard"),
    "zh": ("请确认订阅 TraderBoard 邮件简报", "你好：\n\n有人用这个邮箱申请订阅 TraderBoard 邮件简报。如需确认，请打开此链接：\n\n{link}\n\n链接七天内有效。如果不是你本人操作，无需理会，我们不会给你发邮件。\n\n你随时可以退订：回复我们的任意一封邮件即可。\n\nTraderBoard"),
    "ru": ("Подтвердите подписку на рассылку TraderBoard", "Здравствуйте!\n\nЭтот адрес почты указали для рассылки TraderBoard. Чтобы подтвердить подписку, откройте эту ссылку:\n\n{link}\n\nОна действует семь дней. Если это были не вы, ничего делать не нужно: мы вам не напишем.\n\nОтписаться можно в любой момент: просто ответьте на одно из наших писем.\n\nTraderBoard"),
    "ko": ("TraderBoard 뉴스레터 구독을 확인해 주세요", "안녕하세요.\n\n이 이메일 주소로 TraderBoard 뉴스레터 구독 신청이 들어왔습니다. 구독을 확인하시려면 아래 링크를 열어 주세요.\n\n{link}\n\n링크는 7일 동안 유효합니다. 직접 신청하지 않으셨다면 아무것도 하지 않으셔도 되며, 저희가 메일을 보내는 일은 없습니다.\n\n구독은 언제든지 그만두실 수 있습니다. 저희 메일에 답장만 해 주세요.\n\nTraderBoard"),
    "fr": ("Confirme ton inscription à la newsletter de TraderBoard", "Bonjour,\n\nCette adresse e-mail a été indiquée pour recevoir la newsletter de TraderBoard. Pour confirmer, ouvre ce lien :\n\n{link}\n\nIl fonctionne pendant sept jours. Si ce n'était pas toi, tu n'as rien à faire, et nous ne t'écrirons pas.\n\nTu peux te désinscrire quand tu veux : il suffit de répondre à l'un de nos e-mails.\n\nTraderBoard"),
    "pt": ("Confirme sua inscrição na newsletter do TraderBoard", "Olá,\n\nEste endereço de e-mail foi informado para receber a newsletter do TraderBoard. Para confirmar, abra este link:\n\n{link}\n\nEle funciona por sete dias. Se não foi você, não precisa fazer nada, e não vamos escrever para você.\n\nVocê pode sair quando quiser: basta responder a um dos nossos e-mails.\n\nTraderBoard"),
}


def _signed(said: str) -> str:
    return hmac.digest(_key, said.encode(), "sha256").hex()[:32]


def link_for(email: str, lang: str, now: float) -> str:
    said = base64.urlsafe_b64encode(f"{int(now)} {lang} {email}".encode()).decode().rstrip("=")
    place = f"{'http' if settings.AT_HOME else 'https'}://{settings.DOMAIN}{f'/{lang}' if lang in ADDRESSES else ''}"
    return f"{place}/newsletter#yes={said}.{_signed(said)}"


def asked_in(link: Any, now: float) -> tuple[str, str] | None:
    """Whom a link is for, and the language they read. None when it is not one of ours, or too old."""
    said, _, sign = link.partition(".") if isinstance(link, str) and link.isascii() else ("", "", "")
    if not said or not hmac.compare_digest(sign, _signed(said)):
        return None
    when, lang, email = base64.urlsafe_b64decode(said + "=" * (-len(said) % 4)).decode().split(" ", 2)
    return (email, lang) if int(when) + DAYS * 86_400 > now else None


async def _write(email: str, subject: str, text: str) -> bool:
    if mail.ON:
        return await mail.send_mail(email, subject, text)
    log.info("A letter to someone, not sent from this computer:\n%s\n\n%s", subject, text)
    return True


@router.post("/api/newsletter")
async def ask(request: Request) -> Response:
    """Someone leaves an address. That counts for nothing until they open the link in our email."""
    m = asked(await asked_json(request))
    if m["website"] or not is_address(m["email"]):  # people never see the box "website", so only a robot fills it in
        return answer(request, {"error": "Please check what you wrote.", "why": "page" if m["website"] else "email"}, 400)
    if wait := one_visitor.wait(visitor_address(request)) or one_address.wait(m["email"].lower()):
        raise TooMany(wait)
    lang = m["lang"] if m["lang"] in CONFIRM else "en"
    subject, text = CONFIRM[lang]
    if not can_send() or everyone.wait("") or not await _write(m["email"], subject, text.replace("{link}", link_for(m["email"], lang, time.time()))):
        return answer(request, {"error": "That did not work. Please try again."}, 503)
    return answer(request, {"sent": True}, 201)


@router.post("/api/newsletter/yes")
async def confirm(request: Request) -> Response:
    """The link in our email was opened. They hear "you're in" only once the note about them is in our mailbox."""
    if wait := opening.wait(visitor_address(request)):
        raise TooMany(wait)
    body = await asked_json(request)
    link = body.get("link") if isinstance(body, dict) else None
    found = asked_in(link, time.time())
    if not found:
        return answer(request, {"error": "This link is too old or not complete.", "why": "link"}, 400)
    email, lang = found
    if link not in _opened:
        if len(_opened) > 10_000:
            _opened.clear()
        _opened.add(link)
        about = [f"Language: {LANGUAGES[lang]}", f"Confirmed: {datetime.now(timezone.utc):%Y-%m-%d, %H:%M} UTC", "",
                 "They asked for the newsletter and confirmed it with the link in our email. Keep this address in your list, and take it out when they ask to leave."]
        if not can_send() or not await to_us("New subscriber", email, about, email):
            _opened.discard(link)
            return answer(request, {"error": "That did not work. Please try again."}, 503)
    return answer(request, {"email": email}, 201)

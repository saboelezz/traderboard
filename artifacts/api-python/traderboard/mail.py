"""Our own e-mails, sent through the site's mailbox (SMTP_... in settings.py)."""
import asyncio
import logging
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formatdate, make_msgid

from . import settings

log = logging.getLogger("traderboard")
ON = bool(settings.SMTP_USER and settings.SMTP_PASSWORD)


def _send(letter: EmailMessage) -> None:
    with smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20, context=ssl.create_default_context()) as box:
        box.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        box.send_message(letter)


async def send_mail(to: str, subject: str, text: str, reply_to: str = "") -> bool:
    """`reply_to`: whom the reader answers by pressing Reply."""
    if not ON:
        return False
    letter = EmailMessage()
    letter["From"], letter["To"], letter["Subject"] = f"TraderBoard <{settings.SMTP_USER}>", to, subject
    # Without these two a letter soon looks like spam.
    letter["Date"], letter["Message-ID"] = formatdate(), make_msgid(domain=settings.SMTP_USER.partition("@")[2] or settings.DOMAIN)
    if reply_to:
        letter["Reply-To"] = reply_to
    letter.set_content(text)
    try:
        await asyncio.to_thread(_send, letter)
    except (OSError, smtplib.SMTPException) as err:
        log.warning("An e-mail could not be sent: %s", type(err).__name__)  # never the address
        return False
    return True

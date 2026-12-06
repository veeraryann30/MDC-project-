"""
Outgoing email over SMTP (Gmail by default) for password reset and email confirmation.

Sending never blocks or breaks a request: callers hand `send_email` to a background task, and any failure
is logged by type only (never the password, the address' token or the message body). When SMTP is not
configured, development mode prints the message to the backend console so the flow can be tried without
a mail account; production never prints links.
"""

import html
import logging
import smtplib
import ssl
from email.message import EmailMessage
from typing import Optional

from backend.app.core.config import settings

logger = logging.getLogger(__name__)


def is_configured() -> bool:
    return bool(settings.SMTP_USER and settings.SMTP_PASSWORD)


def send_email(to: str, subject: str, text: str, html_body: Optional[str] = None) -> bool:
    """Returns True when the mail server accepted the message."""
    if not is_configured():
        if settings.IS_PRODUCTION:
            logger.warning("Email not sent: SMTP_USER / SMTP_PASSWORD are not set.")
        else:
            logger.warning("SMTP not configured; development preview of the email follows.\nTo: %s\nSubject: %s\n\n%s", to, subject, text)
        return False

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"{settings.PROJECT_NAME} <{settings.SMTP_FROM}>"
    msg["To"] = to
    msg.set_content(text)
    if html_body:
        msg.add_alternative(html_body, subtype="html")

    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as smtp:
            smtp.starttls(context=ssl.create_default_context())
            smtp.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            smtp.send_message(msg)
        return True
    except Exception as e:  # noqa: BLE001  (log the kind of failure only; never the credentials or message)
        logger.error("Email to a user could not be sent: %s", type(e).__name__)
        return False


def _page(heading: str, intro: str, button: str, link: str, outro: str) -> str:
    return (
        '<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:auto;color:#111827">'
        f'<h2 style="margin:0 0 12px">{html.escape(heading)}</h2>'
        f'<p style="line-height:1.5">{html.escape(intro)}</p>'
        f'<p style="margin:24px 0"><a href="{html.escape(link, quote=True)}" '
        'style="background:#7c3aed;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;'
        f'font-weight:600">{html.escape(button)}</a></p>'
        f'<p style="font-size:13px;color:#6b7280;line-height:1.5">{html.escape(outro)}<br>'
        f'If the button does not work, copy this address into your browser:<br>{html.escape(link)}</p></div>'
    )


def send_password_reset(to: str, name: str, link: str, minutes: int) -> bool:
    greeting = f"Hi {name}," if name else "Hi,"
    outro = f"This link works once and expires in {minutes} minutes. If you did not ask for it, ignore this email: your password has not changed."
    text = f"{greeting}\n\nSomeone asked to reset the password for your {settings.PROJECT_NAME} account. Open this link to choose a new one:\n\n{link}\n\n{outro}\n"
    return send_email(
        to, f"Reset your {settings.PROJECT_NAME} password", text,
        _page("Reset your password", "Someone asked to reset the password for your account. Choose a new one with the button below.", "Choose a new password", link, outro),
    )


def send_email_verification(to: str, name: str, link: str, hours: int) -> bool:
    greeting = f"Hi {name}," if name else "Hi,"
    outro = f"This link expires in {hours} hours. If you did not create this account, ignore this email."
    text = f"{greeting}\n\nConfirm that this is your email address for {settings.PROJECT_NAME}:\n\n{link}\n\n{outro}\n"
    return send_email(
        to, f"Confirm your email for {settings.PROJECT_NAME}", text,
        _page("Confirm your email", "Confirm that this is your email address so you can reset your password later if you need to.", "Confirm my email", link, outro),
    )

"""Logging with secret redaction. Visitor text is never logged by this module."""
from __future__ import annotations

import logging
import os
import re

_KEY_RE = re.compile(r"sk-[A-Za-z0-9_\-]{8,}")


def redact(text: str) -> str:
    if not text:
        return text
    out = _KEY_RE.sub("sk-***REDACTED***", text)
    key = os.getenv("OPENAI_API_KEY")
    if key and len(key) > 8:
        out = out.replace(key, "***REDACTED***")
    return out


class RedactingFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        try:
            msg = record.getMessage()
        except Exception:
            return True
        red = redact(msg)
        if red != msg:
            record.msg, record.args = red, ()
        return True


def get_logger(name: str) -> logging.Logger:
    logger = logging.getLogger(f"nidaa.ai.nlp.{name}")
    if not any(isinstance(f, RedactingFilter) for f in logger.filters):
        logger.addFilter(RedactingFilter())
    return logger

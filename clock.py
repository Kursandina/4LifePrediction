"""
clock.py — Hora oficial del proyecto: Colombia (America/Bogota), sin importar dónde corra el servidor (Vercel usa UTC).

Colombia es UTC-5 fijo todo el año (sin horario de verano): no hace falta la base de zonas horarias, que en Windows no viene.
"""
from datetime import datetime, timedelta, timezone

BOGOTA = timezone(timedelta(hours=-5), 'America/Bogota')


def now():
    return datetime.now(BOGOTA)


def from_timestamp(ts):
    return datetime.fromtimestamp(ts, BOGOTA)


def iso():
    """Fecha y hora con su zona (…-05:00): el navegador la interpreta bien en cualquier país."""
    return now().isoformat(timespec='seconds')


def stamp():
    """Fecha y hora de Bogotá para mostrar tal cual en listados."""
    return now().strftime('%Y-%m-%d %H:%M:%S')

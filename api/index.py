"""
api/index.py — Entrypoint serverless para Vercel Python runtime.
Reutiliza IntelligenceHubHandler (auth Google, MongoDB Atlas, rutas protegidas).
"""
import os
import sys

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

import server


class handler(server.IntelligenceHubHandler):
    """Manejador HTTP compatible con Vercel Serverless Python."""
    pass

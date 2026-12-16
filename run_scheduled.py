"""
run_scheduled.py — Ejecuta UNA vez la rutina programada (procesar reportes nuevos + campañas de correo).
Pensado para el Programador de tareas de Windows (ver README), sin necesidad de dejar el servidor abierto.
Respeta liveSendEnabled: si está en false, solo simula.
"""
import sys

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

import server  # noqa: E402  (no inicia el servidor: solo carga funciones)

if __name__ == '__main__':
    server.run_scheduled_job()

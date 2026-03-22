#!/usr/bin/env python3
"""
FutbolScan — Servidor local
Corré con: python server.py
Después abrí en tu PC: http://localhost:8000
Desde mobile (misma wifi): http://TU_IP_LOCAL:8000
"""
import http.server
import socketserver
import socket
import os

PORT = 8000

# Change to script directory
os.chdir(os.path.dirname(os.path.abspath(__file__)))

def get_local_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except:
        return "localhost"

class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass  # Silent

ip = get_local_ip()
print(f"\n  ┌─────────────────────────────────────┐")
print(f"  │  🔴 FUTBOLSCAN SERVER ACTIVO         │")
print(f"  ├─────────────────────────────────────┤")
print(f"  │  Local:   http://localhost:{PORT}      │")
print(f"  │  Mobile:  http://{ip}:{PORT}    │")
print(f"  └─────────────────────────────────────┘")
print(f"  Presioná Ctrl+C para detener\n")

with socketserver.TCPServer(("", PORT), Handler) as httpd:
    httpd.allow_reuse_address = True
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n  Servidor detenido.")

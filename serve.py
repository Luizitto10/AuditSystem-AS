"""
Servidor HTTP UpCard - envia sempre Cache-Control: no-store
Assim o browser NUNCA cacheia o dashboard.html (sempre carrega a versão nova).
"""
import http.server, socketserver, sys, os

os.chdir(os.path.dirname(os.path.abspath(__file__)))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
HOST = "127.0.0.1"

class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def log_message(self, fmt, *args):
        # Silencia log de favicon.ico
        if "favicon.ico" in fmt % args: return
        super().log_message(fmt, *args)

with socketserver.TCPServer((HOST, PORT), NoCacheHandler) as httpd:
    print(f"[OK] UpCard servindo em http://{HOST}:{PORT}/dashboard.html")
    print(f"[OK] Cache-Control: no-store (browser sempre pega versao nova)")
    print(f"[OK] Ctrl+C para parar")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n[FIM] Servidor encerrado.")

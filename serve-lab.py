import argparse
import errno
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import socket
import webbrowser


class LabHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


class LabServer(ThreadingHTTPServer):
    allow_reuse_address = False

    def server_bind(self):
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    root = Path(__file__).resolve().parent
    handler = partial(LabHandler, directory=str(root))
    try:
        server = LabServer(("127.0.0.1", 8765), handler)
    except OSError as exc:
        if exc.errno not in (errno.EADDRINUSE, 10048, 10013):
            raise
        print("Cong 8765 dang duoc su dung. Mo ban trong thu muc nay tren cong khac.", flush=True)
        server = LabServer(("127.0.0.1", 0), handler)

    url = f"http://localhost:{server.server_port}/?build=8"
    with server:
        print(f"HCMUT Robotics Smart Motor Assembly Lab v8\nThu muc: {root}\nDia chi: {url}", flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()

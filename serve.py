#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""个人新媒体数据看板 · 本地服务

纯静态服务，只做一件事：让浏览器能 fetch 到 data/*.json（直接双击 index.html 会被
浏览器拦住本地文件请求，所以需要一个 http 服务）。

用法：
    python serve.py              # 默认 127.0.0.1:8901
    python serve.py --port 9000  # 换端口
"""
import os
import socket
import sys
import http.server
import socketserver
from functools import partial

ROOT = os.path.dirname(os.path.abspath(__file__))
HOST = '127.0.0.1'


def get_port():
    argv = sys.argv
    for i, a in enumerate(argv):
        if a == '--port' and i + 1 < len(argv):
            return int(argv[i + 1])
        if a.startswith('--port='):
            return int(a.split('=', 1)[1])
    return 8901


def port_busy(host, port):
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(0.4)
    try:
        s.connect((host, port))
        return True
    except Exception:
        return False
    finally:
        try:
            s.close()
        except Exception:
            pass


def main():
    port = get_port()
    os.chdir(ROOT)
    if port_busy(HOST, port):
        print('端口 %d 已经在跑，直接打开 http://%s:%d/ 就行' % (port, HOST, port))
        return

    handler = partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)

    class Server(socketserver.ThreadingTCPServer):
        allow_reuse_address = True
        daemon_threads = True

    with Server((HOST, port), handler) as httpd:
        print('看板已启动：http://%s:%d/' % (HOST, port))
        print('按 Ctrl+C 停止')
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()

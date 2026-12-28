"""Build and run the editor, the inbox and the optional feed reader."""
import argparse
import contextlib
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parent
SCENE = ROOT / 'scene'
PY = ROOT / '.venv' / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
HTTP = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def install():
    npm = shutil.which('npm.cmd' if os.name == 'nt' else 'npm')
    if not npm or not shutil.which('node'):
        raise SystemExit('请安装 Node.js 24 和 npm 后重试。')
    if not PY.exists():
        subprocess.run([sys.executable, '-m', 'venv', str(ROOT / '.venv')], check=True)
    subprocess.run([str(PY), '-m', 'pip', 'install', '-r', 'requirements.txt'], cwd=SCENE, check=True)
    for command in (['ci', '--ignore-scripts', '--no-audit', '--no-fund'], ['run', 'build']):
        subprocess.run([npm, *command], cwd=SCENE, check=True)


def request(port, path, data=None):
    url = f'http://127.0.0.1:{port}' + path
    req = urllib.request.Request(url, data=json.dumps(data).encode() if data is not None else None,
                                 headers={'X-Studio': 'battlemap-3d', 'Content-Type': 'application/json'})
    with HTTP.open(req, timeout=45) as response:
        return json.load(response)


def stop(child):
    if child.poll() is None:
        child.terminate()
        try:
            child.wait(timeout=6)
        except subprocess.TimeoutExpired:
            child.kill()
            child.wait()


def ports(check):
    with contextlib.ExitStack() as pool:
        for key, default in [('STUDIO_PORT', 5182), ('RADAR_PORT', 8798), ('FRONTIER_PORT', 8797)]:
            sock = pool.enter_context(socket.socket())
            port = 0 if check else int(os.environ.get(key, default))
            try:
                sock.bind(('127.0.0.1', port))
            except OSError:
                raise SystemExit(f'端口 {port} 已被使用，设置 {key} 后重试。')
            yield key, str(sock.getsockname()[1])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--install', action='store_true', help='Install dependencies and rebuild before starting')
    parser.add_argument('--check', action='store_true', help='Run a local smoke test and exit')
    args = parser.parse_args()
    if args.install:
        install()
    if not PY.exists() or not (SCENE/'dist/library/library.json').exists():
        raise SystemExit('首次运行请执行 python start.py --install')
    env = dict(os.environ, FRONTIER_HOST='127.0.0.1')
    env.update(dict(ports(args.check)))
    editor, inbox, radar = (int(env[k]) for k in ('STUDIO_PORT', 'RADAR_PORT', 'FRONTIER_PORT'))
    with contextlib.ExitStack() as stack:
        if args.check:
            tmp = Path(stack.enter_context(tempfile.TemporaryDirectory()))
            env.update(PILOT_DATA=str(tmp/'projects'), FRONTIER_DB=str(tmp/'test.db'),
                       SCENE_MUSEUM=str(SCENE/'dist/library'))
        children = []
        for script in ('radar/server/app.py', 'scene/run.py'):
            child = subprocess.Popen([str(PY), '-B', '-X', 'utf8', str(ROOT/script), '--no-open'],
                                     env=env, cwd=ROOT)
            stack.callback(stop, child)
            children.append(child)
        for port, service in [(radar,'frontier-radar'), (editor,'dode-editor'), (inbox,'dode-inbox')]:
            for _ in range(300):
                if any(child.poll() is not None for child in children):
                    raise SystemExit('子服务退出，请检查上方日志。')
                try:
                    if request(port, '/api/health').get('service') == service:
                        break
                except OSError:
                    pass
                time.sleep(.2)
            else:
                raise SystemExit(f'{service} 启动超时')
            print(f'{service}  http://127.0.0.1:{port}/', flush=True)
        if args.check:
            stock = request(inbox, '/stock')
            if len(stock) < 10:
                raise SystemExit('未生成示例构件')
            doc = dict(version=1, width=120, height=120, name='demo', tiles=[], grid=dict(size=10))
            saved = request(editor, '/api/save', doc)
            if request(editor, '/api/open?id='+urllib.parse.quote(saved['id'])) != doc:
                raise SystemExit('工程复开失败')
            page = request(editor, '/api/ifx', dict(op='page',book=1,seq=1))
            unit = request(editor, '/api/ifx', dict(op='split',book=1,seq=1,
                           source=page['source'],oid=page['items'][0]['oid']))
            if not unit['art']['layers'][0]['shapes']:
                raise SystemExit('拆件失败')
            print('OK · 三个服务、示例目录、保存复开、图片拆件')
            return
        print('按 Ctrl+C 退出。', flush=True)
        while all(child.poll() is None for child in children):
            time.sleep(1)
        raise SystemExit('服务意外退出。')


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        pass

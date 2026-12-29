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
BASE = ROOT / 'creation-base'
PY = ROOT / '.venv' / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
HTTP = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def install():
    npm = shutil.which('npm.cmd' if os.name == 'nt' else 'npm')
    if not npm or not shutil.which('node'):
        raise SystemExit('请安装 Node.js 24 和 npm 后重试。')
    if not PY.exists():
        subprocess.run([sys.executable, '-m', 'venv', str(ROOT / '.venv')], check=True)
    subprocess.run([str(PY), '-m', 'pip', 'install', '-r', 'requirements.txt'], cwd=SCENE, check=True)
    for folder in (SCENE, BASE/'asset-tools'):
        for command in (['ci', '--ignore-scripts', '--no-audit', '--no-fund'], ['run', 'build']):
            subprocess.run([npm, *command], cwd=folder, check=True)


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
        for key, default in [('STUDIO_PORT', 5182), ('RADAR_PORT', 8798), ('FRONTIER_PORT', 8797), ('BASE_PORT', 8826)]:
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
    parser.add_argument('--browser', action='store_true', help='Include Playwright checks in the temporary environment')
    parser.add_argument('--render', metavar='NEW_DIR', help='Include local AI and Cycles, save to a new directory')
    args = parser.parse_args()
    if args.render:
        args.browser = True
    if args.browser:
        args.check = True
    if args.install:
        install()
    if not PY.exists() or not (BASE/'web/viewer.js').is_file() or not (SCENE/'dist/library/library.json').exists():
        raise SystemExit('首次运行请执行 python start.py --install')
    env = dict(os.environ, FRONTIER_HOST='127.0.0.1', PYTHONNOUSERSITE='1')
    env.update(dict(ports(args.check)))
    editor, inbox, radar = (int(env[k]) for k in ('STUDIO_PORT', 'RADAR_PORT', 'FRONTIER_PORT'))
    base = int(env['BASE_PORT'])
    with contextlib.ExitStack() as stack:
        runtime = Path(stack.enter_context(tempfile.TemporaryDirectory()))
        folder = BASE/'data'
        if args.check:
            tmp = runtime
            folder = tmp/'base'
            env.update(PILOT_DATA=str(tmp/'projects'), FRONTIER_DB=str(tmp/'test.db'),
                       SCENE_MUSEUM=str(SCENE/'dist/library'))
        scene_url = f'http://127.0.0.1:{editor}'
        inbox_url = f'http://127.0.0.1:{inbox}'
        radar_db = Path(env.get('FRONTIER_DB') or ROOT/'radar/data/frontier.db').resolve()
        env['FRONTIER_DB'] = str(radar_db)
        library = Path(env.get('SCENE_MUSEUM') or SCENE/'dist/library').resolve()
        env['SCENE_MUSEUM'] = str(library)
        configs = [
            dict(kind='models', scope='scene', name='场景模型', endpoint=scene_url+'/api/catalog',
                 allowedRoot=str(library), importedRoot=str(Path(env.get('PILOT_DATA') or SCENE/'data/projects').resolve()/'导入件')),
            dict(kind='kit', scope='scene', name='场景构件', path=str(SCENE/'src/library.ts')),
            dict(kind='radar', stream='leads', name='前沿雷达', path=str(radar_db)),
        ]
        def config(name, default):
            f = folder/name
            return json.loads(f.read_text('utf-8-sig')) if f.exists() else default
        names = {x['name'] for x in configs}
        configs.extend(x for x in config('sources.json', []) if x['name'] not in names)
        hosts = {**config('hosts.json', {}), scene_url:['scene'], inbox_url:['radar']}
        for name, value in [('hosts.json',hosts), ('sources.json',configs)]:
            (runtime/name).write_text(json.dumps(value,ensure_ascii=False),'utf8')
        children = []
        for script in ('radar/server/app.py', 'scene/run.py'):
            child = subprocess.Popen([str(PY), '-B', '-X', 'utf8', str(ROOT/script), '--no-open'],
                                     env=env, cwd=ROOT)
            stack.callback(stop, child)
            children.append(child)
        for port, service in [(radar,'frontier-radar'), (editor,'dode-editor'), (inbox,'dode-inbox'), (base,'creation-base')]:
            if port == base:
                child = subprocess.Popen([str(PY),'-IB','-X','utf8',str(BASE/'run.py'),
                         '--port',str(base),'--data',str(folder),'--no-open'],
                         env=dict(env, DODE_RUNTIME=str(runtime)), cwd=ROOT)
                stack.callback(stop,child)
                children.append(child)
            for _ in range(300):
                if any(child.poll() is not None for child in children):
                    raise SystemExit('子服务退出，请检查上方日志。')
                try:
                    health = request(port, '/api/health')
                    if health.get('service',health.get('app')) == service:
                        break
                except OSError:
                    pass
                time.sleep(.2)
            else:
                raise SystemExit(f'{service} 启动超时')
            print(f'{service}  http://127.0.0.1:{port}/', flush=True)
        if args.check:
            counts = {s['kind']:s['count'] for s in request(base,'/api/start')['sources']}
            if counts.get('models',0)<10 or counts.get('kit')!=24 or 'radar' not in counts:
                raise SystemExit('底座未接入编辑器或雷达')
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
            subprocess.run([str(PY), '-IB', '-X', 'utf8', str(ROOT/'tests/check_links.py')], env=env, check=True)
            if args.browser:
                subprocess.run([sys.executable, '-B', '-X', 'utf8', str(ROOT/'tests/browser.py'), *([args.render] if args.render else [])], env=env, check=True)
            print('OK · 四个服务、底座索引、示例目录、保存复开、图片拆件')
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

"""Run via start.py --browser. Uses only the throwaway databases and an isolated browser context."""
import os
from pathlib import Path
from urllib.parse import quote
from playwright.sync_api import sync_playwright, expect

DOOR='m:demo-sci-fi-sliding-door'


def address(name,path='/'):
    return 'http://127.0.0.1:'+os.environ[name]+path


def click(page,action):
    page.locator('[data-a="'+action+'"]:visible').first.click()


def button(page,name):
    return page.get_by_role('button',name=name,exact=True)


def read(ctx,service,path):
    response=ctx.request.get(address(service,path))
    assert response.ok, path
    return response.json()


def reopen(ctx,version):
    doc=read(ctx,'STUDIO_PORT','/api/open?id='+quote(version))
    assert any(t.get('m3',{}).get('asset')==DOOR for t in doc['tiles']), '试装件未保存'
    return doc


def linked(ctx):
    editor=ctx.new_page()
    editor.goto(address('STUDIO_PORT','/?scene=1'),wait_until='networkidle')
    editor.locator('#creation-open').click()
    editor.locator('#idea').fill('舱门')
    with ctx.expect_page() as pop:
        editor.locator('#go').click()
    base=pop.value
    expect(base.locator('#idea')).to_have_value('舱门')
    click(base,'create')
    click(base,'gap')
    base.locator('#why').fill('需要推拉门')
    click(base,'confirm')
    base.locator('#partQuery').wait_for()
    expect(base.locator('#modal')).to_contain_text('Airlock Door')
    radar=ctx.new_page()
    radar.goto(address('FRONTIER_PORT'),wait_until='networkidle')
    with ctx.expect_page() as popup:
        radar.get_by_text('底座回件',exact=True).click()
    inbox=popup.value
    click(inbox,'inboxItem')
    inbox.locator('#partQuery').fill('推拉门')
    click(inbox,'findPart')
    click(inbox,'returnPart')
    inbox.locator('#review').wait_for()
    base.bring_to_front()
    base.locator('#review').check()
    base.locator('#reason').fill('仅用于静态占位')
    click(base,'approve')
    click(base,'returned')
    click(base,'offer')
    editor.bring_to_front()
    editor.locator('#accept-add').click()
    editor.locator('#undo-now').wait_for()
    with editor.expect_response(lambda r:r.url.endswith('/api/save')) as saved:
        editor.keyboard.press('Control+s')
    version=saved.value.json()['id']
    reopen(ctx,version)
    expect(base.locator('body')).to_contain_text('原处已保存',timeout=10000)
    click(base,'adopt')
    base.locator('#why').fill('静态试装已存入场景')
    click(base,'confirm')
    expect(base.locator('#modal')).not_to_be_visible()
    gap=read(ctx,'BASE_PORT','/api/inbox')[0]
    assert gap['state']=='closed'
    state=read(ctx,'BASE_PORT','/api/project?project='+gap['project']+'&node='+gap['node'])
    assert state['node']['choice']['resource']['id']=='model:'+DOOR
    assert any(x['state']=='saved' and version in x['note'] for x in state['receipts'])
    print('OK · 创作助手 → 缺口 → 雷达线索 → 模型回件 → 验收 → 试装 → 保存复开 → 采纳',flush=True)
    for tab in (inbox,radar,base,editor):
        tab.close()


def pilot(ctx):
    page=ctx.new_page()
    page.goto(address('STUDIO_PORT','/?pilot=1'),wait_until='networkidle')
    button(page,'缺件雷达').click()
    button(page,'放一块临时占位件').click()
    page.get_by_label('缺件关键词').fill('舱门')
    button(page,'送至雷达').click()
    expect(page.locator('[data-gap]')).to_contain_text('待查')
    with ctx.expect_page() as pop:
        page.get_by_text('打开雷达收件箱',exact=False).click()
    inbox=pop.value
    expect(inbox.locator('article')).to_contain_text('Airlock Door')
    inbox.get_by_placeholder('资产名称或编号').fill('推拉门')
    inbox.get_by_label('候选件').select_option(DOOR)
    button(inbox,'送回试装').click()
    expect(inbox.locator('article')).to_contain_text('待试装')
    page.bring_to_front()
    button(page,'刷新回件').click()
    button(page,'原位试装').click()
    button(page,'接受并结单').click()
    expect(page.locator('[data-gap]')).to_contain_text('已解决')
    record=read(ctx,'RADAR_PORT','/api/intake')[0]
    assert record['candidate']==DOOR
    reopen(ctx,record['resultVersion'])
    button(page,'重新打开缺件').click()
    expect(page.locator('[data-gap]')).to_contain_text('待查')
    assert read(ctx,'RADAR_PORT','/api/intake')[0]['candidate']==''
    print('OK · 占位 → 雷达收件箱 → 推拉门替换 → 结单 → 采用版本复开 → 重开',flush=True)


if __name__=='__main__':
    assert Path(os.environ['FRONTIER_DB']).name=='test.db'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel=os.getenv('DODE_BROWSER') or None,headless=True,
                                   args=['--enable-unsafe-swiftshader','--no-proxy-server'])
        ctx=browser.new_context(viewport={'width':1550,'height':990})
        ctx.set_default_timeout(12000)
        errors=[]
        ctx.on('page',lambda page:page.on('pageerror',lambda error:errors.append(str(error)[:160])))
        try:
            linked(ctx)
            pilot(ctx)
            assert not errors,errors
        finally:
            browser.close()

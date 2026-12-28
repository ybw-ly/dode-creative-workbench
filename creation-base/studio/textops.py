"""Conservative local transforms. No macros, external references or user regex."""
from common import need,Problem
import re,unicodedata,io,zipfile
from xml.etree import ElementTree
from html.parser import HTMLParser
LIMIT=280000
CJK=r'一-鿿㐀-䶿'
HEAD=re.compile(r'^(?:#{1,6}\s+|第[零一二三四五六七八九十百千万两\d]{1,12}[章节部卷回篇幕场]|序章|尾声|前言|附录|后记|[Cc]hapter\s+\d+)')
LIST=re.compile(r'^(?:[-+*>•] |[（(]?[0-9一二三四五六七八九十]{1,4}[、.．)）]\s*|\x60{3}|~~~|\|)')
CLOSE=re.compile(r'[。？！…!?；;：:」』”》.]\s*$')
def check(s):
    need(isinstance(s,str) and s.strip() and len(s)<=LIMIT and not re.search(r'[\0-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff]',s),'正文应为 1 至 28 万字的纯文本')
    return s
def parse(raw,ext):
    need(0<len(raw)<=4_000_000,'文字输入最多 4 MB')
    if ext=='docx':
        try:
            with zipfile.ZipFile(io.BytesIO(raw)) as f:
                info=f.getinfo('word/document.xml')
                need(info.file_size<=4000000 and not info.flag_bits&1,'文档受保护或正文过长')
                x=f.read(info)
                need(not re.search(rb'<!DOCTYPE|<!ENTITY|\x00',x,re.I),'不支持此文档编码或实体')
                r=ElementTree.fromstring(x)
            ns='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
            s='\n'.join(''.join((t.text or '') if t.tag==ns+'t' else '\t' if t.tag==ns+'tab' else '\n' if t.tag==ns+'br' else '' for t in p.iter()) for p in r.iter(ns+'p'))
        except Problem:raise
        except Exception as ex:raise Problem('无法提取 Word 正文，请另存为 DOCX 或纯文本') from ex
    else:
        try:
            s=raw.decode('utf-16' if raw.startswith((b'\xff\xfe',b'\xfe\xff')) else 'utf-8-sig')
        except UnicodeError:
            try:s=raw.decode('gb18030')
            except UnicodeError:raise Problem('文字编码无法识别，建议另存为 UTF-8')
        if ext in ('html','htm'):
            p=Extract();p.feed(s);p.close()
            s=re.sub(r'\n{3,}','\n\n',''.join(p.text)).strip()
    return check(s.replace('\r\n','\n').replace('\r','\n'))
class Extract(HTMLParser):
    def __init__(self):
        super().__init__();self.skip=0;self.text=[]
    def handle_starttag(self,tag,attrs):
        if tag in ('style','script','noscript','head','template','svg'):self.skip+=1
        if not self.skip and tag in ('p','tr','br','div','li','h1','h2','h3','h4','article'):self.text.append('\n')
    def handle_endtag(self,tag):
        if tag in ('style','script','noscript','head','template','svg'):self.skip=max(0,self.skip-1)
        if not self.skip and tag in ('td','th'):self.text.append('\t')
        if not self.skip and tag in ('p','tr','div','li','h1','h2','h3','h4','article'):self.text.append('\n')
    def handle_data(self,data):
        if not self.skip:self.text.append(data)
def meta(s,ext='txt'):
    return dict(kind='text',ext=ext,chars=len(s),lines=s.count('\n')+1,paragraphs=sum(bool(x.strip()) for x in s.split('\n')),sample=s[:9000])
def run(s,op,o,ext='txt'):
    lines=s.split('\n');out=[]
    if op=='tidy':
        empty=0
        for line in lines:
            line=line.rstrip().replace('\u200b','').replace('\ufeff','')
            if o['left']:line=line.lstrip()
            if o['cjk'] and not HEAD.match(line.lstrip()):line=re.sub(fr'(?<=[{CJK}])[ \t　]+(?=[{CJK}])','',line)
            if not line:
                empty+=1
                if not out or empty>o['gaps']:continue
            else:empty=0
            out.append(line)
        result='\n'.join(out).rstrip()
    elif op=='punct':
        trans=str.maketrans(',.!?:;','，。！？：；')
        for line in lines:
            if not line.lstrip().startswith(('|','    ')) and not re.search(r'(?:https?://|@|\x60|[{}<>])',line):
                if o['alnum']:
                    line=re.sub(r'[ａ-ｚＡ-Ｚ０-９]',lambda m:unicodedata.normalize('NFKC',m[0]),line)
                line=re.sub(fr'(?<=[{CJK}」”】）》])[,!?:;.](?![./0-9A-Za-z])',lambda m:m[0].translate(trans),line)
                if o['ellipsis']:line=re.sub(fr'(?<=[{CJK}])\.{{3,6}}(?!\.)','……',line)
            out.append(line)
        result='\n'.join(out)
    elif op=='joinlines':
        previous='';current=[]
        for x in lines:
            t=x.strip();can=t and previous and not HEAD.match(t) and not HEAD.match(previous) and not LIST.match(t) and not LIST.match(previous) and not CLOSE.search(previous)
            if can and len(previous)>=o['minimum'] and not x.startswith(('  ','　','\t')):
                current.append(' ' if re.match('[0-9A-Za-z]',t) and re.search('[0-9A-Za-z,-]$',previous) else '')
            elif current:current.append('\n')
            current.append(x.rstrip() if not can else t)
            previous=t
        result=''.join(current)
    elif op=='replace':
        rules={}
        for row in o['rules'].splitlines():
            if not row.strip():continue
            a,sep,b=row.partition('=>')
            need(sep and a.strip() and a not in rules and len(a)<=120 and len(b)<=240,'每行写 原词=>新词，原词不能重复，空格会保留')
            rules[a]=b
        need(0<len(rules)<=80,'请输入 1 至 80 条替换规则')
        size=len(s)
        def repl(m):
            nonlocal size
            t=rules[m[0]];size+=len(t)-len(m[0]);need(size<=LIMIT,'替换后的文本过长')
            return t
        result=re.sub('|'.join(map(re.escape,sorted(rules,key=len,reverse=True))),repl,s)
    elif op=='unique':
        seen=set();previous=''
        for x in lines:
            tag=x.strip()
            if tag and (tag==previous if o['scope']=='next' else tag in seen):continue
            out.append(x);seen.add(tag);previous=tag
        result='\n'.join(out)
    elif op=='chapters':
        marks=[i for i,v in enumerate(lines) if HEAD.match(v.strip()) and len(v.strip())<=96]
        need(marks,'没有识别到章节标题，可用「第一章」或 Markdown 标题')
        if o['mode']=='one':
            index=o['index']-1
            need(0<=index<len(marks),'共识别出 '+str(len(marks))+' 个标题，请调整序号')
            result='\n'.join(lines[marks[index]:marks[index+1] if index+1<len(marks) else None]).strip()
        elif o['mode']=='toc':result='\n'.join('- '+lines[i].strip().lstrip('# ') for i in marks)
        else:
            for i in marks:lines[i]='## '+lines[i].strip().lstrip('# ')
            result='\n'.join(lines)
        ext='md'
    elif op=='srt':
        last=None
        for i,v in enumerate(lines):
            t=v.strip()
            if not t or t.startswith('WEBVTT') or '-->' in t or t.isdigit() and i+1<len(lines) and '-->' in lines[i+1]:continue
            t=re.sub(r'</?(?:b|i|u|font)(?: [^>]*)?>','',t)
            if o['repeats'] and t==last:continue
            last=t;out.append(t)
        result='\n'.join(out)
    else:raise Problem('未知文字操作')
    check(result)
    return result.encode('utf8'),meta(result,ext)

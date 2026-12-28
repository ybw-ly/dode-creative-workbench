"""Small, editable cross-media vocabulary. A bridge is usable only when its target is in the live catalogue."""
import functools
import re
from common import clean, ROOT, load

@functools.lru_cache(1)
def rules():
    return [(x['from'].split(),x['scope'],x['domain'],x['to'].split('|'),x['try']) for x in load(ROOT/'catalog/associations.json')]

def words():
    return list(dict.fromkeys(w for words,*_ in rules() for w in words))

def clues(idea,scope):
    text=clean(idea)
    found=[w for w in words() if w in text]
    return sorted(found,key=lambda w:(text.find(w),-len(w)))

def expand(scope,terms,readings):
    """Build a small second-pass index. The matching material and book passage are both required for book suggestions."""
    lookup={}
    for words_,target,dom,labels,line in rules():
        if target!=scope:continue
        direct=next((t for t in terms if t in words_),None)
        note=None
        for row in readings:
            both=next((a for a in row['motifs'] if a['word'] in words_),None)
            if both:
                note=dict(book=row['book'],row=row['row'],name=row['name'],term=row['term'],word=both['word'],tip=line)
                break
        if not direct and not note:continue
        for order,key in enumerate(labels):
            link=dict(word=direct or note['word'],key=key,note=None if direct else note,tip=line,priority=(12 if direct else 6)-min(order,4))
            lookup.setdefault(dom,[]).append(link)
    return lookup

def find(links,name):
    hits=[v for v in links if (clean(v['key']) in name if not v['key'].isascii() else
          re.search(r'(?<![a-z0-9])'+re.escape(clean(v['key']))+r'(?![a-z0-9])',name))]
    if not hits:return None
    return max(hits,key=lambda x:x['priority']+(3 if name.startswith(clean(x['key'])) else 0))
"""Rebuild the offline, no-network edition with Python 3.10+."""
from pathlib import Path
import json,base64,re
root=Path(__file__).resolve().parent
parts=['assets/fflate', 'src/dxf', 'src/cost', 'src/excel', 'src/view']
def text(path):return (root/path).read_text(encoding='utf8').strip()
def data(path,kind):
    return 'data:'+kind+';base64,'+base64.b64encode(path.read_bytes()).decode('ascii')
def build():
    samples={}
    ex=root/'examples'
    for f in sorted(ex.iterdir()):
        if f.suffix=='.png' and not f.name.endswith('-mask.png'):samples[f.stem]=data(f,'image/png')
        if f.suffix=='.json':samples[f.stem]=json.loads(f.read_text(encoding='utf8'))
        if f.suffix=='.dxf':samples[f.stem]=f.read_text(encoding='utf8')
    model=json.dumps(samples,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
    code=[text('src/ui.js')]+[text(i+'.js') for i in parts]
    css=text('src/base.css')+'\n'+text('src/style.css')
    for f in (root/'assets').glob('*.woff2'):
        css=css.replace('@'+f.stem+'@',data(f,'font/woff2'))
    assert '.woff2' not in css
    scripts='\n'.join('<script>\n'+re.sub(r'(?i)</script',lambda _:r'<\/script',s)+'\n</script>' for s in code)
    logo=data(root/'assets/mark.svg','image/svg+xml')
    page=f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>PlotLedger</title><link rel="icon" href="{logo}"><style>{css}</style></head>
<body><div id="app"></div><dialog id="modal"></dialog><div id="toast" role="status" aria-live="polite" hidden></div>
<script type="application/json" id="samples">{model}</script>
{scripts}
</body></html>'''
    (root/'index.html').write_bytes(page.encode('utf8'))
    print('PlotLedger',len(page.encode('utf8')),'bytes')
if __name__=='__main__':build()


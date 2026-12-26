import json, pathlib, zipfile, struct, hashlib, re
from html.parser import HTMLParser
base=pathlib.Path(__file__).resolve().parent
root=base/'release'
manifest=json.loads((root/'manifest.json').read_text())
assert re.fullmatch(r'[0-9]+[.][0-9]+[.][0-9]+',manifest['version']) and manifest['manifest_version']==3
assert set(manifest['permissions'])=={'storage','scripting'} and len(manifest['description'])<=132
assert manifest['host_permissions']==manifest['content_scripts'][0]['matches'] and 'externally_connectable' not in manifest
assert manifest['background']=={'service_worker':'worker.js'} and 'default_popup' not in manifest['action']
assert manifest['web_accessible_resources']==[dict(resources=['round.gif','steam.png','privacy.html','privacy.css','guide.html'], matches=['https://app.ovice.com/*','https://app.rc.ovice.com/*','https://*.ovice.in/*'])]
assert manifest['content_scripts']==[dict(matches=manifest['web_accessible_resources'][0]['matches'],js=['popup.js','layout.js','content.js','chat.js','float.js','kettle.js'],run_at='document_idle')]
from layout import build_layout
build_layout(root)
class Check(HTMLParser):
    def handle_starttag(self, tag, attrs):
        for key,value in attrs:
            assert not key.startswith('on')
            if key=='href' and value=='https://quaily.com/yzhu1015':
                assert tag=='a' and dict(attrs).get('rel')=='noopener noreferrer' and dict(attrs).get('target')=='_blank'
            elif key in ('src','href'): assert (root/value).is_file()
        if tag=='script': assert 'src' in dict(attrs)
for page in root.glob('*.html'): Check().feed(page.read_text())
for size,filename in manifest['icons'].items():
    assert struct.unpack('>II',(root/filename).read_bytes()[16:24])==(int(size),)*2
for script in root.glob('*.js'):
    assert not re.search(r'(?:console\.|innerHTML|outerHTML|XMLHttpRequest|fetch\(|sendBeacon|eval\(|new Function|localStorage|chrome.storage.(?:sync|managed|session)|WebSocket|import\()',script.read_text())
names=['manifest.json','round.gif','steam.png','popup.html','popup.css','popup.js','content.js','worker.js','standalone.js','layout.js','float.js','chat.js','kettle.js','privacy.html','privacy.css','guide.html',*manifest['icons'].values()]
out=base/'dist'/('ovice-breakout-v'+manifest['version']+'.zip')
base.joinpath('dist').mkdir(exist_ok=True)
with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for name in names: z.write(root/name,name)
with zipfile.ZipFile(out) as z:
    assert not z.testzip() and z.namelist()==names
print(out,out.stat().st_size,hashlib.sha256(out.read_bytes()).hexdigest())

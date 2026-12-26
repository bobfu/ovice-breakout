import json
from html.parser import HTMLParser

# Bundle only <main> and the shared styles. No HTML sinks or runtime requests.
class Layout(HTMLParser):
    def __init__(self):
        super().__init__()
        self.stack=[]
        self.main=None
    def handle_starttag(self,tag,attrs):
        if not self.stack and tag!='main': return
        node=[tag,dict(attrs),[]]
        if self.stack: self.stack[-1][2].append(node)
        else: self.main=node
        if tag not in ('img','input'): self.stack.append(node)
    def handle_data(self,data):
        if self.stack and data.strip(): self.stack[-1][2].append(data)
    def handle_endtag(self,tag):
        if self.stack: assert self.stack.pop()[0]==tag

def build_layout(root):
    layout=Layout()
    layout.feed((root/'popup.html').read_text())
    assert not layout.stack and layout.main
    layout.main[1].update(role='dialog', **{'aria-label':'ovice breakout','lang':'zh-CN'})
    layout.main[2].insert(1,['button',dict(type='button',id='closePanel', **{'aria-label':'收起浮窗','title':'收起 (Esc)'}),['×']])
    css=(root/'popup.css').read_text()
    (root/'layout.js').write_text("""// Generated from popup.html and popup.css.
function createBreakoutLayout(root) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync("""+json.dumps(css,ensure_ascii=False)+""");
  root.adoptedStyleSheets = [sheet];
  function render([tag, attrs, children]) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      el.setAttribute(key, key === 'src' || (key === 'href' && value !== 'https://quaily.com/yzhu1015') ? chrome.runtime.getURL(value) : value ?? '');
    }
    for (const child of children) el.append(typeof child === 'string' ? child : render(child));
    return el;
  }
  root.append(render("""+json.dumps(layout.main,ensure_ascii=False,indent=2)+"""));
}
""")

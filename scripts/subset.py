"""Create a self-contained UI subset from a local Noto Sans SC variable font."""
import sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
font = TTFont(sys.argv[1])
samples = ''.join(p.read_text(encoding='utf8') for p in (root / 'src').rglob('*.ts*'))
samples += ''.join(p.read_text(encoding='utf8') for p in (root / 'server').glob('*.ts'))
samples += '一二三四五六七八九十百千万日月年星期，。！？（）：；、·「」零周' + 'abcdefghijklmnopqrstuvwxyz'
opt = subset.Options()
opt.flavor = 'woff2'
opt.hinting = False
opt.name_IDs = [0,1,2,3,4,5,6,13,14,16,17,25]
opt.layout_features = ['locl', 'kern', 'mark']
chars = {ord(c) for c in samples if ord(c) > 0x2fff}
builder = subset.Subsetter(options=opt)
builder.populate(unicodes=chars)
builder.subset(font)
font.flavor = 'woff2'
path = root / 'src' / 'assets' / 'breeze-sc.woff2'
font.save(path)
print(len(chars), 'glyphs', path.stat().st_size, 'bytes')

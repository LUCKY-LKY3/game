"""Shrinks the hero and boss textures for the phone download: squeeze.py [names...] (normal maps to 512, webp a notch lower). Skips files already small."""
import glob, os, sys
from PIL import Image
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/assets/bodies'); a = b = 0
for f in sorted(glob.glob(root + '/*/*.webp')):
    if sys.argv[1:] and os.path.basename(os.path.dirname(f)) not in sys.argv[1:]: continue
    n = os.path.getsize(f); im = Image.open(f).convert('RGB'); nm = f.endswith('normal.webp')
    if nm and im.width > 512: im = im.resize((512, 512), Image.LANCZOS)
    elif nm or im.width < 768: a += n; b += n; continue
    im.save(f, quality=74 if nm else 76, method=6); a += n; b += os.path.getsize(f)
print(a, '->', b)

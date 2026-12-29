# Cuts app icons out of sendbloc-icon.png (the tile sits at 300..950 with a 150px corner radius).
from PIL import Image, ImageDraw
src = Image.open('sendbloc-icon.png').convert('RGBA')
full = src.crop((345, 345, 905, 905)).convert('RGB')
for n in (180, 192, 512): full.resize((n, n), Image.LANCZOS).save(f'src/app/icon-{n}.png', optimize=True)
tile = src.crop((300, 300, 950, 950)); mask = Image.new('L', tile.size, 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, 649, 649), 150, fill=255); tile.putalpha(mask)
for n in (16, 48, 128): tile.resize((n, n), Image.LANCZOS).save(f'extension/icon-{n}.png', optimize=True)

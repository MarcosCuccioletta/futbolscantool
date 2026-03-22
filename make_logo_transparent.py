"""
FutbolScan — Remove white background from logo
Run once: python make_logo_transparent.py

Requires Pillow:  pip install Pillow
"""
import sys
import os

try:
    from PIL import Image
except ImportError:
    print("\n  Instalá Pillow primero:")
    print("  pip install Pillow\n")
    sys.exit(1)

src = os.path.join(os.path.dirname(__file__), "assets", "logo.png")
dst = os.path.join(os.path.dirname(__file__), "assets", "logo.png")

img = Image.open(src).convert("RGBA")
data = img.getdata()
new_data = []
threshold = 235  # pixels whiter than this become transparent

for r, g, b, a in data:
    # Remove near-white pixels (the background)
    if r >= threshold and g >= threshold and b >= threshold:
        new_data.append((255, 255, 255, 0))  # fully transparent
    else:
        new_data.append((r, g, b, a))

img.putdata(new_data)
# Save backup of original
backup = src.replace(".png", "_original.png")
if not os.path.exists(backup):
    Image.open(src).save(backup)
    print(f"  Backup guardado en: logo_original.png")

img.save(dst)
print(f"\n  Logo actualizado con fondo transparente: {dst}\n")

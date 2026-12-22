"""grab.py VIDEO OUT.jpg t1 t2 ... : one timestamped sheet of exact moments (seconds)."""
import io, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw, ImageFont

video, out, ts = sys.argv[1], sys.argv[2], [float(x) for x in sys.argv[3:]]


def shot(t):
    r = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t), "-i", video, "-frames:v", "1",
                        "-vf", "scale=640:360", "-f", "image2pipe", "-c:v", "png", "-"], capture_output=True, check=True)
    return Image.open(io.BytesIO(r.stdout)).convert("RGB")


with ThreadPoolExecutor(4) as ex:
    shots = list(ex.map(shot, ts))
cols = 3
sheet = Image.new("RGB", (640 * cols, 360 * -(-len(ts) // cols)))
d, f = ImageDraw.Draw(sheet), ImageFont.load_default(24)
for i, (t, im) in enumerate(zip(ts, shots)):
    x, y = i % cols * 640, i // cols * 360
    sheet.paste(im, (x, y))
    d.rectangle((x, y, x + 100, y + 28), fill="red")
    d.text((x + 4, y + 1), f"{int(t//60):02d}:{t%60:04.1f}", fill="white", font=f)
sheet.save(out, quality=90)

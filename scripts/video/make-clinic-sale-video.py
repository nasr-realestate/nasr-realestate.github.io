#!/usr/bin/env python3
"""فيديو العيادة العام: خمس صور حقيقية وتعليق إعلان منتَج ومقيَّد من جديد.

التوليد مرة واحدة قبل النشر (MP4 الناتج هو الأصل الذي يُخدم على الموقع):
  pip install Pillow arabic-reshaper python-bidi imageio-ffmpeg
  python scripts/video/make-clinic-sale-video.py

لا يقرأ المرفقات الخاصة: الصور والصوت من مسارات النشر المصرح بها في front matter.
يراجع scripts/audio/verify-voice-identity.mjs الصوت في CI قبل نشر الفيديو.
"""
from pathlib import Path
import re
import subprocess
import tempfile

from PIL import Image, ImageDraw, ImageFont, ImageOps
from arabic_reshaper import reshape
from bidi.algorithm import get_display
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parents[2]
SLUG = 'clinic-sale-anwar-elmofty-146m'
LISTING = ROOT / f'_properties/2026-11-23-{SLUG}.md'
OUT = ROOT / f'assets/video/properties/{SLUG}.mp4'
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
W, H = 720, 1280
GOLD, WHITE = (216, 176, 102), (247, 246, 239)


def fm_value(raw, key):
    match = re.search(rf'^{re.escape(key)}:\s*"?([^"\n]*)"?\s*$', raw, flags=re.M)
    if not match:
        raise ValueError(f'حقل {key} مفقود في الإعلان')
    return match.group(1).strip()


def source_details():
    raw = LISTING.read_text(encoding='utf8').split('---', 2)[1]
    assert fm_value(raw, 'slug') == SLUG
    assert fm_value(raw, 'category') == 'clinic'
    assert fm_value(raw, 'video_file') == f'/assets/video/properties/{SLUG}.mp4'
    price = int(fm_value(raw, 'priceNumeric'))
    if price != 6_500_000 or 'ستة مليون وخمسمية ألف' not in fm_value(raw, 'audio_script'):
        raise ValueError('غيّر التعليق الصوتي والسعر معًا بعد أي تغيير في سعر طلب العيادة')
    if fm_value(raw, 'audio_ad') != 'true':
        raise ValueError('يجب تسجيل التعليق الصوتي العام قبل تكوين الفيديو')
    audio_path = f'/assets/audio/properties/{SLUG}.mp3'
    if fm_value(raw, 'audio_file') != audio_path:
        raise ValueError('مسار التعليق الصوتي العام يجب أن يطابق slug الإعلان')
    audio = ROOT / audio_path.lstrip('/')
    if not audio.is_file():
        raise FileNotFoundError(audio)
    # كل لقطة من سجل صور الإعلان، لا صورة مخزنة خارج الأصول العامة أو وحدة أخرى.
    names = fm_value(raw, 'video_images').split(',')
    registered = {fm_value(raw, k) for k in ['image_file', 'image_2', 'image_3', 'image_4', 'image_5']}
    if len(names) != 5 or len(set(names)) != 5 or set(names) != registered:
        raise ValueError('الصور الخمس يجب أن تطابق سجل صور الإعلان بلا تكرار')
    images = []
    for name in names:
        if not re.fullmatch(r'clinic-anwar-elmofty-[a-z-]+\.webp', name):
            raise ValueError(f'اسم صورة غير مسموح: {name}')
        image = ROOT / 'assets/img/properties' / name
        if not image.is_file():
            raise FileNotFoundError(image)
        images.append(image)
    return images, price, audio


def ar(draw, right, y, label, size, color=WHITE):
    visual = get_display(reshape(label))
    draw.text((right, y), visual, font=ImageFont.truetype(FONT, size), fill=color, anchor='ra')


def canvas():
    image = Image.new('RGB', (W, H), (6, 12, 9))
    draw = ImageDraw.Draw(image)
    for y in range(H):
        t = y / H
        draw.line((0, y, W, y), fill=(int(6 + 4*t), int(12 + 12*t), int(9 + 7*t)))
    draw.line((36, 31, W-36, 31), fill=GOLD, width=3)
    draw.line((36, H-31, W-36, H-31), fill=GOLD, width=3)
    ar(draw, W-40, 54, 'سمسار طلبك', 34)
    ar(draw, W-40, 111, 'عيادة للبيع  |  مدينة نصر', 22, GOLD)
    return image


def image_scene(path, caption, index, price_label):
    result = canvas()
    with Image.open(path) as original:
        photo = ImageOps.contain(original.convert('RGB'), (648, 872), Image.Resampling.LANCZOS)
    x, y = (W-photo.width)//2, 194 + (872-photo.height)//2
    mask = Image.new('L', photo.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, photo.width-1, photo.height-1), 18, fill=255)
    result.paste(photo, (x, y), mask)
    draw = ImageDraw.Draw(result)
    draw.rounded_rectangle((x-2, y-2, x+photo.width+1, y+photo.height+1), radius=20, outline=GOLD, width=2)
    ar(draw, W-40, 1090, caption, 34)
    ar(draw, W-40, 1172, f'السعر المطلوب: {price_label}', 23, GOLD)
    draw.text((40, 1170), f'{index:02d}/05', font=ImageFont.truetype(FONT, 20), fill=GOLD)
    return result


def slate(title, subtitle, tag):
    result = canvas()
    draw = ImageDraw.Draw(result)
    draw.rounded_rectangle((56, 290, W-56, 973), radius=26, outline=GOLD, width=2)
    draw.line((132, 402, W-132, 402), fill=GOLD, width=2)
    ar(draw, W-87, 498, title, 50)
    ar(draw, W-87, 615, subtitle, 26, GOLD)
    ar(draw, W-87, 814, tag, 23, (220, 225, 219))
    return result


def main():
    images, price, audio = source_details()
    digits = str(price / 1_000_000).removesuffix('.0').replace('.', '٫').translate(str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩'))
    price_label = f'{digits} مليون جنيه'
    captions = ['الاستقبال', 'ممر داخلي', 'من توزيع الوحدة', 'الحمام', 'ركن خدمي']
    scenes = [
        slate('عيادة للبيع', 'شارع أنور المفتي  |  مدينة نصر', f'السعر المطلوب: {price_label}'),
        *(image_scene(image, label, i, price_label) for i, (image, label) in enumerate(zip(images, captions), 1)),
        slate('للاستفسار والمعاينة', 'تواصل مع سمسار طلبك', 'المواصفات والسعر بحسب إفادة المالكة'),
    ]
    # 26.8 ث تقريبًا: أطول من التعليق المُقاس 26.424 ث، بلا اقتطاع للـCTA.
    durations = [2.4] + [4.9]*5 + [2.6]
    fade, fps = .45, 24
    with tempfile.TemporaryDirectory(prefix='clinic-sale-video-') as tmp:
        inputs = []
        for n, (scene, duration) in enumerate(zip(scenes, durations)):
            image = Path(tmp) / f'frame-{n:02d}.png'
            scene.save(image, optimize=True)
            inputs.extend(['-loop', '1', '-framerate', str(fps), '-t', str(duration), '-i', str(image)])
        filters = [f'[{n}:v]fps={fps},format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[v{n}]'
                   for n in range(len(scenes))]
        previous, start = 'v0', durations[0]-fade
        for n in range(1, len(scenes)):
            name = f'fade{n}'
            filters.append(f'[{previous}][v{n}]xfade=transition=fade:duration={fade}:offset={start:.3f}[{name}]')
            previous = name
            start += durations[n]-fade
        OUT.parent.mkdir(parents=True, exist_ok=True)
        ff = imageio_ffmpeg.get_ffmpeg_exe()
        command = [ff, '-hide_banner', '-loglevel', 'error', '-y', *inputs, '-i', str(audio),
                   '-filter_complex', ';'.join(filters), '-map', f'[{previous}]',
                   '-map', f'{len(scenes)}:a:0', '-af', 'adelay=200,apad',
                   '-r', str(fps), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26',
                   '-pix_fmt', 'yuv420p', '-profile:v', 'baseline', '-level', '3.1',
                   '-c:a', 'aac', '-b:a', '64k', '-ar', '24000', '-ac', '1', '-shortest',
                   '-movflags', '+faststart', str(OUT)]
        subprocess.run(command, check=True, timeout=240)
    print(f'{OUT.relative_to(ROOT)} · {OUT.stat().st_size} bytes · {len(images)} true photos + fresh public voice')


if __name__ == '__main__':
    main()

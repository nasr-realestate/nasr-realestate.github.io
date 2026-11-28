#!/usr/bin/env python3
"""أعد إنتاج فيديو عيادة أنور المفتي بنفس راسم/حركة/شريط فيديوهات النخبة.

  PYTHONPATH=.cache/viddeps python3 scripts/video/make-clinic-sale-video.py --plan
  PYTHONPATH=.cache/viddeps python3 scripts/video/make-clinic-sale-video.py --out=/tmp/clinic-review.mp4
  PYTHONPATH=.cache/viddeps python3 scripts/video/make-clinic-sale-video.py

لبيئة أخرى: ثبّت Pillow وimageio-ffmpeg ومتطلبات scripts/audio/requirements.txt.
الصور الخمس والصوت العام فقط من الإعلان المنشور؛ لا توليد صوت جديد ولا موسيقى.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[2]
SLUG = 'clinic-sale-anwar-elmofty-146m'
LISTING = ROOT / f'_properties/2026-11-23-{SLUG}.md'
OUT = ROOT / f'assets/video/properties/{SLUG}.mp4'
RENDERER = ROOT / 'scripts/audio/make-listing-video.py'


def fm_value(raw, key):
    match = re.search(rf'^{re.escape(key)}:\s*"?([^"\n]*)"?\s*$', raw, flags=re.M)
    if not match:
        raise ValueError(f'حقل {key} مفقود في الإعلان')
    return match.group(1).strip()


def validate_sources():
    raw = LISTING.read_text(encoding='utf8').split('---', 2)[1]
    if fm_value(raw, 'slug') != SLUG or fm_value(raw, 'category') != 'clinic':
        raise ValueError('مصدر الفيديو ليس العيادة المعتمدة')
    if fm_value(raw, 'video_file') != f'/assets/video/properties/{SLUG}.mp4':
        raise ValueError('مسار الفيديو العام لا يطابق العرض')
    price = int(fm_value(raw, 'priceNumeric'))
    script = fm_value(raw, 'audio_script')
    if price != 6_500_000 or 'ستة مليون وخمسمية ألف' not in script:
        raise ValueError('السعر والتعليق يجب أن يظلا على سعر الطلب المؤكد ٦٫٥ مليون')
    if fm_value(raw, 'audio_ad') != 'true':
        raise ValueError('يجب تسجيل التعليق الصوتي العام قبل تكوين الفيديو')
    audio_path = f'assets/audio/properties/{SLUG}.mp3'
    if fm_value(raw, 'audio_file') != '/' + audio_path:
        raise ValueError('الصوت يجب أن يطابق slug الإعلان')
    audio = ROOT / audio_path
    if not audio.is_file():
        raise FileNotFoundError(audio)
    entries = json.loads((ROOT / '_data/audio_voice_log.json').read_text(encoding='utf8'))['entries']
    record = [entry for entry in entries if entry.get('slug') == SLUG]
    if len(record) != 1 or record[0]['audioFile'] != audio_path or record[0]['script'] != script:
        raise ValueError('الصوت لا يطابق النص وسجل الإنتاج المعتمدين')
    if hashlib.sha256(audio.read_bytes()).hexdigest() != record[0]['sha256']:
        raise ValueError('تغيّرت بصمة MP3 العام؛ لا تُنتج فيديو بصوت غير مقيد')
    names = fm_value(raw, 'video_images').split(',')
    registered = {fm_value(raw, key) for key in ('image_file', 'image_2', 'image_3', 'image_4', 'image_5')}
    if len(names) != 5 or len(set(names)) != 5 or set(names) != registered:
        raise ValueError('الصور الخمس يجب أن تطابق صور الإعلان بلا تكرار')
    for name in names:
        if not re.fullmatch(r'clinic-anwar-elmofty-[a-z-]+\.webp', name):
            raise ValueError(f'اسم صورة غير مسموح: {name}')
        if not (ROOT / 'assets/img/properties' / name).is_file():
            raise FileNotFoundError(name)
    # الراسم المشترك يتحقق أيضًا من اختلاف محتوى الصور عبر dHash.
    return names


def render(out, plan=False):
    command = [sys.executable, str(RENDERER), SLUG, f'--out={out}', '--zoom=0.05']
    if plan:
        command.append('--plan')
    subprocess.run(command, check=True, cwd=ROOT)
    if not plan:
        data = out.read_bytes()
        if len(data) < 100_000 or b'ftyp' not in data[:32] or b'moov' not in data:
            raise ValueError('الفيديو الناتج غير مكتمل أو ليس MP4 صالحًا')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, help='نسخة مراجعة خارج المسار العام (الافتراضي: نشر ملف الفيديو العام)')
    parser.add_argument('--plan', action='store_true', help='فحص المصادر وترتيب اللقطات دون استبدال MP4')
    args = parser.parse_args()
    validate_sources()
    target = (args.out or OUT).resolve()
    if args.plan:
        render(target, plan=True)
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    if target != OUT:
        render(target)
        return
    # اكتب النسخة العامة فقط بعد اكتمال الترميز والتحقق؛ الفشل لا يكسر المنشور.
    with tempfile.TemporaryDirectory(prefix='.clinic-elite-', dir=OUT.parent) as temp:
        candidate = Path(temp) / f'{SLUG}.mp4'
        render(candidate)
        os.replace(candidate, OUT)
    print(f'نسخة النخبة العامة: {OUT.relative_to(ROOT)} · {OUT.stat().st_size} bytes')


if __name__ == '__main__':
    main()

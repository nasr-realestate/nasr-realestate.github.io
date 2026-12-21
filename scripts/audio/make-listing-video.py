#!/usr/bin/env python3
"""
مولّد فيديو العرض العقاري — صور الوحدة الحقيقية + حركة خفيفة + نص عربي سليم + الصوت المعتمد.

المبادئ (لا تُخترق):
  1. الصور مسجّلة في العرض نفسه — لا توليد، لا توسيع، لا غرف مُختلقة.
  2. أقصى حركة: 6% زوم في اللقطة. عرض لا تلاعب بالمساحة.
  3. كل رقم على الشاشة مأخوذ من front matter العرض — لا رقم مُختلق.
  4. الصوت هو الملف المعتمد (اختياريًا + موسيقى أصلية مولّدة، محفورة نطاق الكلام).
  5. لا تشغيل تلقائي في الموقع — هذا ملف يُطلب عند الطلب فقط.

الاستعمال:
  python3 scripts/audio/make-listing-video.py <slug> --out=/tmp/x.mp4 [--music]
"""
import subprocess, sys, os, json, re, argparse
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter
import numpy as np
import math

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import arabic_text as AT

FF = os.environ.get('FFMPEG') or ''
if not FF:
    try:
        import imageio_ffmpeg
        FF = imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        FF = 'ffmpeg'

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
W, H = 480, 854   # 9:16 خفيف — الصفحة لا تحمّله إلا عند الطلب
TMP = '/tmp/_vid'

GREEN = (66, 197, 65)
WHITE = (255, 255, 255)
DIM = (176, 184, 176)


def read_front_matter(slug):
    # نطابق حقل slug في الـfront matter، لا اسم الملف: اسم الملف قد يخالفه
    md, hit = '', None
    for f in sorted(os.listdir(f'{ROOT}/_properties')):
        if not f.endswith('.md'):
            continue
        text = open(f'{ROOT}/_properties/{f}', encoding='utf-8').read()
        if re.search(rf'^slug:\s*"?{re.escape(slug)}"?\s*$', text, re.M):
            md, hit = text, f
            break
    if hit is None:
        raise SystemExit(f'لا يوجد عرض بالـslug: {slug}')
    fm = md.split('---')[1]

    def g(key):
        m = re.search(rf'^{key}:\s*"?(.*?)"?\s*$', fm, re.M)
        return m.group(1).strip() if m else ''

    return {k: g(k) for k in ('title', 'category', 'price', 'area', 'rooms', 'bathrooms', 'floor',
                              'finish', 'location', 'image_file', 'image_2', 'image_3',
                              'image_4', 'image_5', 'image_6', 'video_images',
                              'audio_file', 'audio_script', 'occupancy', 'lease_end_year',
                              'video_disclaimer', 'video_contact_text', 'video_price_text',
                              'video_title_text', 'video_price_note')}


def select_scenes(L):
    """لا لقطة إلا لصورة مختلفة ومربوطة صراحةً بإعلان الوحدة."""
    available = {L[k] for k in ('image_file', 'image_2', 'image_3', 'image_4', 'image_5', 'image_6') if L[k]}
    scenes = [name.strip() for name in (L['video_images'] or L['image_file']).split(',')]
    if not 1 <= len(scenes) <= 5 or any(not name for name in scenes):
        raise SystemExit('الفيديو يجب أن يحمل من 1 إلى 5 صور حقيقية للوحدة')
    if len(scenes) != len(set(scenes)):
        raise SystemExit('صورة مكرّرة في الفيديو')
    fingerprints = []
    for name in scenes:
        if name != os.path.basename(name) or not name.endswith('.webp') or name not in available:
            raise SystemExit(f'صورة فيديو غير معتمدة في عرض الوحدة: {name}')
        source = f'{ROOT}/assets/img/properties/{name}'
        if not os.path.isfile(source):
            raise SystemExit(f'صورة فيديو غير موجودة: {name}')
        # اسم مختلف لا يعني لقطة مختلفة: dHash يمنع إعادة ترميز الصورة نفسها
        # باسم جديد لاستكمال العدد. الحد منخفض لتجنب رفض زوايا حقيقية للغرفة.
        with Image.open(source) as im:
            gray = np.asarray(im.convert('L').resize((9, 8), Image.LANCZOS), dtype=np.int16)
        fingerprint = (gray[:, 1:] > gray[:, :-1]).ravel()
        for old_name, old in fingerprints:
            if np.count_nonzero(fingerprint != old) < 8:
                raise SystemExit(f'لقطتان مكررتان أو متشابهتان جدًا: {old_name} و{name}')
        fingerprints.append((name, fingerprint))
    return scenes


def audio_duration(path):
    out = subprocess.run([FF, '-i', path], capture_output=True).stderr.decode('utf8', 'replace')
    m = re.search(r'Duration:\s*(\d+):(\d+):([\d.]+)', out)
    if not m:
        raise SystemExit('لم أقرأ مدة الصوت')
    h, mi, s = m.groups()
    return int(h) * 3600 + int(mi) * 60 + float(s)


def short_title(title):
    """عنوان قصير للشاشة — يحذف البادئة واللواحق الإدارية فقط."""
    t = re.sub(r'^شقة\s*', '', title)
    t = re.sub(r'\s*للبيع.*$', '', t)
    t = re.sub(r'\s*-\s*مدينة نصر.*$', '', t)
    t = re.sub(r'\s*-\s*المنطقة.*$', '', t)
    return t.strip()


def show_title(L):
    """سطر وصفي تحت السعر: النوع ثم الموقع — بلا تحويل عيادة إلى شقة."""
    if L.get('video_title_text'):
        return L['video_title_text'].strip()
    loc = (L.get('location') or '').split('(')[0].split('-')[0].strip()
    if L.get('category') == 'clinic':
        # القصّة العامة تحذف «للبيع» وما يليها من عنوان الشقة؛ على العيادة
        # يصبح «عيادة معروضة» بلا بيان نوع الصفقة. استخرج الصفة من المصدر نفسه.
        deal = 'للبيع' if 'للبيع' in L['title'] else ('للإيجار' if 'للإيجار' in L['title'] else '')
        if not deal or 'عيادة' not in L['title']:
            raise SystemExit('عنوان العيادة لا يحدد نوع الصفقة بوضوح')
        t = f'عيادة {deal}'
    else:
        t = short_title(L['title'])
        t = re.sub(r'^\d+\s*م\s*', '', t).strip()          # احذف المساحة (معروضة كبيرة)
        t = re.sub(r'^\s*[-–—]\s*', '', t).strip()
    parts = [x for x in (t, loc) if x]
    out = ' · '.join(dict.fromkeys(parts))
    if len(out) > 34:
        out = out[:34].rsplit(' ', 1)[0]
    return out


def make_poster(L, out_png, image_file=None):
    """كادر للمشهد: الصورة الحقيقية + تدرّج + نصوص العرض نفسها."""
    src = f"{ROOT}/assets/img/properties/{image_file or L['image_file']}"
    im = Image.open(src).convert('RGB')

    # الصورة الأفقية تفقد أكثر من نصف عرضها إذا قُصّت لتملأ فيديو 9:16؛
    # أظهرها كاملةً بلا تحريف على خلفية ضبابية من الصورة نفسها (لا محتوى مُختلق).
    # الصور الطولية تحتفظ بسلوك الفيديو السابق.
    tr = max(W / im.width, H / im.height)
    cover = im.resize((max(1, int(im.width * tr)), max(1, int(im.height * tr))), Image.LANCZOS)
    x = (cover.width - W) // 2
    y = max(0, int((cover.height - H) * 0.35))
    cover = cover.crop((x, y, x + W, y + H))
    if im.width > im.height:
        frame = im.copy()
        frame.thumbnail((W, H), Image.LANCZOS)
        im = ImageEnhance.Brightness(cover.filter(ImageFilter.GaussianBlur(24))).enhance(0.45)
        im.paste(frame, ((W - frame.width) // 2, (H - frame.height) // 2 - 30))
    else:
        im = cover

    arr = np.array(im, dtype=np.float32)

    # تدرّج: تعتيم أعلى وأسفل — النص يبان، الصورة نفسها بلا تعديل في المحتوى
    yy = np.arange(H, dtype=np.float32)[:, None]
    # التعتيم العلوي أُزيل مع النصوص العلوية ⇒ الصورة تظهر بسطوعها الكامل
    top = np.clip(1 - yy / (H * 0.34), 0, 1) ** 1.4 * 0.0
    bot = np.clip((yy - H * 0.56) / (H * 0.44), 0, 1) ** 1.15 * 0.88
    shade = np.clip(np.maximum(top, bot), 0, 0.88)
    arr = arr * (1 - shade[..., None])

    canvas = arr.astype(np.uint8)
    pad = 22

    # ⚠️ النصوص العلوية (العلامة + الشعار + المساحة) حُذفت بطلب المالك
    # 2026-11-18: «ولا داعي للنصوص الموجوده في اعلي الفيديو». المساحة
    # مذكورة أصلًا في العنوان. لا تُعِدها.

    # ── العنوان + السعر (أسفل) ──
    # من الأسفل للأعلى (لأننا نرصّ فوق الشريط الأخضر):
    bar_h = 52
    base_y = H - bar_h - 20          # آخر سطر (المواصفات)

    # تنويه قصير ثابت على كل لقطة حين تكون الصور أقدم من الحالة الموصوفة.
    # بطاقة إفصاح أعلى اليسار وليست عنوانًا أو علامة ترويجية.
    disclaimer = L.get('video_disclaimer', '').strip()
    if disclaimer:
        note_width = int(AT.measure(disclaimer, 15, '700'))
        if note_width > W // 2 - pad * 2:
            raise SystemExit('تنويه الصور طويل جدًا لوضعه بوضوح أسفل الفيديو')
        note_box = (pad, pad, pad + note_width + 18, pad + 30)
        note_image = Image.fromarray(canvas)
        note_draw = ImageDraw.Draw(note_image, 'RGBA')
        note_draw.rounded_rectangle(note_box, radius=7,
                                    fill=(0, 0, 0, 175), outline=GREEN + (255,), width=1)
        canvas = np.asarray(note_image).copy()
        AT.draw(canvas, (pad + 9, pad + 15), disclaimer, 15, '700', WHITE, 'lm')

    # عيادة أنور المفتي لم نراجع توافرها أو ترخيص استخدامها. حافظ على نفس
    # موضع سطر المواصفات وقالب النخبة، لكن لا تعرض أرقام إفادة المالكة دون تنويه.
    if L.get('category') == 'clinic':
        claim = 'بحسب إفادة المالكة' if 'بحسب إفادة المالكة' in L['area'] else ''
        spec_line = ' · '.join(x for x in ('سعر طلب', claim, 'يُراجع التوافر والترخيص') if x)
        if AT.measure(spec_line, 17, '400') > W - pad * 2 - 6:
            raise SystemExit('تنويه العيادة لا يتسع أسفل فيديو النخبة')
    else:
        specs = []
        if L.get('video_price_note'):
            specs.append(L['video_price_note'])
        if L['bathrooms']:
            specs.append(L['bathrooms'])
        if L['floor']:
            specs.append(L['floor'])
        if L['finish']:
            specs.append(L['finish'])
        # نبني السطر من الأهم للأقل، ونوقف قبل تجاوز العرض المتاح
        spec_line, limit = '', W - pad * 2 - 6
        for part in [x for x in specs if x]:
            cand = part if not spec_line else spec_line + ' · ' + part
            if AT.measure(cand, 17, '400') > limit:
                break
            spec_line = cand
    if spec_line:
        AT.draw(canvas, (W - pad, base_y - 16), spec_line, 17, '400', (226, 234, 226), 'rb')

    price_y = base_y - 52
    price_text = L.get('video_price_text') or L['price']
    try:
        price_size = AT.fit_font_size(price_text, W - pad * 2 - 6, weight='900', initial_size=34, min_size=24)
    except ValueError as error:
        raise SystemExit(f'سعر العرض لا يتّسع في الكادر: {error}') from error
    AT.draw(canvas, (W - pad, price_y), price_text, price_size, '900', WHITE, 'rb')

    title_y = price_y - 54
    title = show_title(L)
    for ln in reversed(AT.wrap(title, 20, W - pad * 2, '700')[:2]):
        AT.draw(canvas, (W - pad, title_y), ln, 20, '700', (238, 242, 238), 'rb')
        title_y -= 27

    # عند وجود مستأجر، الصور قد تبدو خالية. نضع حالة الإشغال أسفل الفيديو
    # (لا أعلى الصورة — بطلب المالك) حتى لا يوحي المشهد بتسليم فوري عند الكتم.
    if L.get('occupancy') == 'tenanted' and re.fullmatch(r'\d{4}', L.get('lease_end_year', '')):
        AT.draw(canvas, (W - pad, H - bar_h - 190),
                f"مؤجرة حتى نهاية {L['lease_end_year']}",
                17, '700', (149, 235, 146), 'rb')

    # ── شريط أخضر سفلي: الدعوة ──
    bar_h = 52
    arr2 = canvas.astype(np.float32)
    arr2[H - bar_h:, :] = np.array(GREEN, dtype=np.float32)
    canvas = arr2.astype(np.uint8)
    contact = L.get('video_contact_text') or 'كلم طارق على واتساب · 01147758857'
    contact_size = AT.fit_font_size(contact, W - pad * 2 - 12, weight='900',
                                    initial_size=17, min_size=13)
    AT.draw(canvas, (W // 2, H - bar_h + 8), contact,
            contact_size, '900', (5, 5, 5), 'ma')

    Image.fromarray(canvas).save(out_png)
    return out_png


def build_audio(L, slug, want_music):
    src = f"{ROOT}{L['audio_file']}"
    if not want_music:
        return src
    dur = audio_duration(src)
    bed = f'{TMP}/bed.wav'
    subprocess.run([sys.executable, f'{ROOT}/scripts/audio/make-music-bed.py',
                    str(dur + 1), bed], check=True, capture_output=True)
    out = f'{TMP}/mix.mp3'
    fc = ("[1:a]volume=0.11,afade=t=in:st=0:d=1.2,"
          f"afade=t=out:st={max(dur - 2.2, 1):.1f}:d=2.2[m];"
          "[0:a][m]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[out]")
    subprocess.run([FF, '-y', '-i', src, '-i', bed, '-filter_complex', fc,
                    '-map', '[out]', '-c:a', 'libmp3lame', '-b:a', '40k',
                    '-ar', '24000', '-ac', '1', out], check=True, capture_output=True)
    return out


def encode_slideshow(posters, aud, dur, zoom, out):
    """خمس لقطات بوصلات ذوبان خفيفة، مع صوت الإعلان الأصلي بلا تبديل."""
    fps, fade = 12, 0.45
    count = len(posters)
    segment = (dur + (count - 1) * fade) / count
    frames = math.ceil(segment * fps)
    inputs, filters = [], []
    for i, poster in enumerate(posters):
        inputs.extend(['-loop', '1', '-framerate', str(fps), '-t', f'{segment + 0.15:.3f}', '-i', poster])
        filters.append(
            f"[{i}:v]zoompan=z='min(1+{zoom}*on/{frames},1+{zoom})':"
            f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':"
            f"d=1:s={W}x{H}:fps={fps},"
            f"trim=duration={segment:.4f},settb=AVTB,setpts=PTS-STARTPTS,fps={fps}[v{i}]"
        )
    inputs.extend(['-i', aud])
    previous = 'v0'
    for i in range(1, count):
        label = f'blend{i}'
        filters.append(
            f'[{previous}][v{i}]xfade=transition=fade:duration={fade}:'
            f'offset={i * (segment - fade):.4f}[{label}]'
        )
        previous = label
    command = [FF, '-y', *inputs, '-filter_complex', ';'.join(filters),
               '-map', f'[{previous}]', '-map', f'{count}:a:0', '-t', f'{dur:.3f}',
               '-c:v', 'libx264', '-preset', 'slow', '-crf', '29',
               '-pix_fmt', 'yuv420p', '-profile:v', 'baseline', '-level', '3.0',
               '-g', str(fps * 2), '-c:a', 'aac', '-b:a', '32k', '-ac', '1',
               '-ar', '24000', '-shortest', '-movflags', '+faststart', out]
    try:
        subprocess.run(command, check=True, capture_output=True)
    except subprocess.CalledProcessError as exc:
        raise SystemExit(exc.stderr.decode('utf8', 'replace')[-4000:]) from exc


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('slug')
    ap.add_argument('--out', required=True)
    ap.add_argument('--music', action='store_true')
    ap.add_argument('--zoom', type=float, default=0.05)
    ap.add_argument('--plan', action='store_true', help='validate images and print scene order without rendering')
    a = ap.parse_args()
    if not 0 <= a.zoom <= 0.06:
        ap.error('--zoom يجب أن يكون بين 0 و0.06 لمنع تغيير إحساس حجم الغرف')

    L = read_front_matter(a.slug)
    scenes = select_scenes(L)
    source_audio = f"{ROOT}{L['audio_file']}"
    if a.plan:
        print(json.dumps({'slug': a.slug, 'images': scenes, 'seconds': round(audio_duration(source_audio), 2),
                          'music': a.music,
                          'video_disclaimer': L['video_disclaimer'] or None,
                          'video_contact_text': L['video_contact_text'] or None,
                          'video_price_text': L['video_price_text'] or None,
                          'video_title_text': L['video_title_text'] or None,
                          'video_price_note': L['video_price_note'] or None}, ensure_ascii=False))
        return

    os.makedirs(TMP, exist_ok=True)
    d = os.path.dirname(a.out)
    if d:
        os.makedirs(d, exist_ok=True)
    posters = [make_poster(L, f'{TMP}/{a.slug}_{i}_poster.png', name)
               for i, name in enumerate(scenes)]
    aud = build_audio(L, a.slug, a.music)
    dur = audio_duration(aud)

    if len(posters) > 1:
        encode_slideshow(posters, aud, dur, a.zoom, a.out)
    else:
        # المسار القديم: الفيديوهات ذات الصورة الواحدة لا تتغير بلا صور إضافية.
        fps = 12
        frames = max(1, int(dur * fps))
        vf = (f"zoompan=z='min(1+{a.zoom}*on/{frames},1+{a.zoom})':"
              f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={W}x{H}:fps={fps}")
        subprocess.run([FF, '-y', '-loop', '1', '-i', posters[0], '-i', aud,
                        '-vf', vf, '-t', f'{dur:.2f}',
                        '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '30',
                        '-pix_fmt', 'yuv420p', '-profile:v', 'baseline', '-level', '3.0',
                        '-g', str(fps * 2),
                        '-c:a', 'aac', '-b:a', '32k', '-ac', '1', '-ar', '24000',
                        '-shortest', '-movflags', '+faststart',
                        a.out], check=True, capture_output=True)

    sz = os.path.getsize(a.out)
    print(json.dumps({'slug': a.slug, 'out': a.out, 'kb': round(sz / 1024),
                      'bytes': sz, 'seconds': round(dur, 2), 'music': a.music,
                      'images': scenes}, ensure_ascii=False))


if __name__ == '__main__':
    main()

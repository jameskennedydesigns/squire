"""Apply the Site Editor's saved content to the site.

  python3 tools/editor/apply.py <editor-content.json> <downloaded-assets-dir>

<editor-content.json> is the editor's saved document (db `editor/content`).
<downloaded-assets-dir> holds the uploaded files, named <asset-id>.<ext>
(what the Artifact read of each asset id saves).

For every "asset:<id>" the editor stored, the upload is resized for the web
(longest side 1600px, JPEG quality 76 — PNG/GIF/SVG/WebP keep their format;
MP4/MOV/M4V videos over 5 MB, and every MOV/M4V, are re-encoded to a muted
H.264 MP4 under 5 MB by compress_video.swift; an opaque WebM becomes an MP4 too
when ffmpeg is installed, so Safari and iPhone play it) and saved under a
readable name in assets/img/, and the reference is rewritten to that path.
Each new photo or video also gets the scenes' web stills in assets/v2/media/
(-s ≤560px, -l ≤1400px WebP; a video's is its first frame, used as its poster),
listed in assets/v2/js/media.js. Fields reset to default (null) are dropped.
Finally assets/js/content.js is rewritten.
"""
import json, os, re, shutil, subprocess, sys, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
IMG_DIR = os.path.join(ROOT, 'assets', 'img')
MAX_SIDE = 1600
VIDEO_MAX_MB = 5            # videos are compressed to fit under this, for phones

def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')[:80] or 'image'

def find_asset(dir_, aid):
    for f in os.listdir(dir_):
        if f.startswith(aid + '.') or f == aid:
            return os.path.join(dir_, f)
    return None

def compress_video_ffmpeg(src, out):
    # same targets as compress_video.swift, for machines without macOS (needs ffmpeg + ffprobe)
    dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src],
                               capture_output=True, text=True, check=True).stdout.strip() or 1)
    max_bytes = VIDEO_MAX_MB * 1_000_000
    rate = int(min(8_000_000, max(400_000, max_bytes * 8 * 0.9 / max(dur, 0.1))))
    scale = f"scale='if(gt(iw,ih),min({MAX_SIDE},iw),-2)':'if(gt(iw,ih),-2,min({MAX_SIDE},ih))'"
    for attempt in range(5):
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', src, '-an', '-vf', scale + ',scale=trunc(iw/2)*2:trunc(ih/2)*2',
                        '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-b:v', str(rate),
                        '-maxrate', str(int(rate * 1.2)), '-bufsize', str(rate * 2), '-movflags', '+faststart', out],
                       check=True, capture_output=True)
        size = os.path.getsize(out)
        if size <= max_bytes: break
        rate = int(rate * min(0.85, max_bytes / size * 0.95))
    else:
        raise RuntimeError(f'still over {VIDEO_MAX_MB} MB after 5 tries')
    return f'ffmpeg {dur:.1f}s {rate // 1000} kbps -> {size / 1e6:.2f} MB'

def compress_video(src, out):
    if not shutil.which('swift'):               # not macOS: fall back to ffmpeg if it's installed
        if shutil.which('ffmpeg') and shutil.which('ffprobe'): return compress_video_ffmpeg(src, out)
        raise RuntimeError('needs macOS (swift) or ffmpeg')
    script = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'compress_video.swift')
    r = subprocess.run(['swift', '-suppress-warnings', script, src, out, str(VIDEO_MAX_MB), str(MAX_SIDE)], capture_output=True, text=True)
    for f in os.listdir(os.path.dirname(out)):          # temp files AVFoundation can leave behind
        if f.startswith(os.path.basename(out) + '.sb-'): os.remove(os.path.join(os.path.dirname(out), f))
    if r.returncode:
        raise RuntimeError((r.stderr or r.stdout).strip()[-300:])
    return r.stdout.strip()

def webm_has_alpha(src):
    # a WebM may carry real transparency (VP8/VP9 alpha), which an MP4 can't keep
    try:
        probe = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name:stream_tags=alpha_mode',
                                '-of', 'json', src], capture_output=True, text=True, check=True)
        st = (json.loads(probe.stdout).get('streams') or [{}])[0]
        if str((st.get('tags') or {}).get('alpha_mode', (st.get('tags') or {}).get('ALPHA_MODE', '0'))) != '1': return False
        import tempfile
        from PIL import Image
        dec = 'libvpx-vp9' if st.get('codec_name') == 'vp9' else 'libvpx'
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run(['ffmpeg', '-v', 'error', '-c:v', dec, '-i', src, '-vf', 'fps=2', '-frames:v', '6', '-pix_fmt', 'rgba',
                            os.path.join(tmp, 'f%02d.png')], check=True, capture_output=True)
            return any(Image.open(os.path.join(tmp, f)).getchannel('A').getextrema()[0] < 250 for f in os.listdir(tmp))
    except Exception:
        return True                 # can't tell: keep the WebM as it is

def optimise(src, name):
    ext = os.path.splitext(src)[1].lower()
    os.makedirs(IMG_DIR, exist_ok=True)
    if ext in ('.mp4', '.mov', '.m4v'):
        out = os.path.join(IMG_DIR, name + '.mp4')
        if ext != '.mp4' or os.path.getsize(src) > VIDEO_MAX_MB * 1_000_000:
            try:
                print(f'video  {name}: {os.path.getsize(src) / 1e6:.1f} MB -> ' + compress_video(src, out))
                return out
            except Exception as e:
                print(f'video  {name}: could not compress ({e}); using the original', file=sys.stderr)
        out = os.path.join(IMG_DIR, name + ext); shutil.copyfile(src, out); return out
    if ext == '.webm' and shutil.which('ffmpeg') and shutil.which('ffprobe') and not webm_has_alpha(src):
        out = os.path.join(IMG_DIR, name + '.mp4')
        try:
            print(f'video  {name}: WebM {os.path.getsize(src) / 1e6:.1f} MB -> MP4, ' + compress_video_ffmpeg(src, out))
            return out
        except Exception as e:
            print(f'video  {name}: could not convert the WebM ({e}); using the original', file=sys.stderr)
    if ext == '.webm' and os.path.getsize(src) > VIDEO_MAX_MB * 1_000_000:
        print(f'video  {name}: WebM over {VIDEO_MAX_MB} MB can\'t be compressed here; upload an MP4 instead', file=sys.stderr)
    if ext in ('.webm', '.svg', '.gif'):
        out = os.path.join(IMG_DIR, name + ext); shutil.copyfile(src, out); return out
    keep = ext in ('.png', '.webp')
    out = os.path.join(IMG_DIR, name + ('.png' if ext == '.png' else '.webp' if ext == '.webp' else '.jpg'))
    args = ['sips', '-Z', str(MAX_SIDE)]
    if not keep: args += ['-s', 'format', 'jpeg', '-s', 'formatOptions', '76']
    try:
        subprocess.run(args + [src, '--out', out], check=True, capture_output=True)
    except Exception:
        try:                        # no sips (not macOS): use Pillow if it's installed
            from PIL import Image
            im = Image.open(src); im.thumbnail((MAX_SIDE, MAX_SIDE))
            if keep: im.save(out)
            else: im.convert('RGB').save(out, 'JPEG', quality=76, optimize=True, progressive=True)
        except Exception:
            shutil.copyfile(src, out)   # neither available: copy as-is
    return out

MEDIA_DIR = os.path.join(ROOT, 'assets', 'v2', 'media')
MEDIA_JS = os.path.join(ROOT, 'assets', 'v2', 'js', 'media.js')

MOTION_SIDE = 560           # the moments' cards are ~200px wide: their clips stay small

def make_motion(path, base):
    # a short, light, looping MP4 of a video or GIF for the moments' cards
    out = os.path.join(MEDIA_DIR, f'{base}-m.mp4')
    scale = f"scale='if(gt(iw,ih),min({MOTION_SIDE},iw),-2)':'if(gt(iw,ih),-2,min({MOTION_SIDE},ih))',scale=trunc(iw/2)*2:trunc(ih/2)*2"
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-t', '12', '-an', '-vf', scale + ",fps='min(30,source_fps)'",
                    '-c:v', 'libx264', '-preset', 'slow', '-crf', '28', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out],
                   check=True, capture_output=True)
    return out

def make_stills(path):
    # the scenes show small cards and big blocks: give them light WebP copies (and videos a poster);
    # videos and GIFs also get a card-sized clip for the moments
    base, ext = os.path.splitext(os.path.basename(path)); ext = ext.lower()
    if ext not in ('.jpg', '.jpeg', '.png', '.webp', '.gif', '.mp4', '.webm', '.mov'): return None
    try:
        from PIL import Image
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            src = path
            if ext in ('.mp4', '.webm', '.mov', '.gif'):
                src = os.path.join(tmp, 'frame.png')
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-frames:v', '1', src], check=True, capture_output=True)
            im = Image.open(src).convert('RGB')
            os.makedirs(MEDIA_DIR, exist_ok=True)
            for size, cap in (('l', 1400), ('s', 560)):
                k = min(1, cap / max(im.size))
                im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS).save(
                    os.path.join(MEDIA_DIR, f'{base}-{size}.webp'), quality=72, method=6)
                if size == 'l': large = [round(im.width * k), round(im.height * k)]
        moving = False
        if ext in ('.mp4', '.webm', '.mov', '.gif') and shutil.which('ffmpeg'):
            try: make_motion(path, base); moving = True
            except Exception as e: print(f'motion {base}: skipped ({e})', file=sys.stderr)
        return base, large + [1] if moving else large
    except Exception as e:
        print(f'stills {base}: skipped ({e})', file=sys.stderr)
        return None

def record_stills(entries):
    # media.js: base -> [w, h] of the large still, plus a trailing 1 when a moments clip (-m.mp4) exists
    text = open(MEDIA_JS, encoding='utf-8').read()
    head, body = text.split('export const MEDIA=', 1)
    media = json.loads(body.strip().rstrip(';'))
    media.update(entries)
    open(MEDIA_JS, 'w', encoding='utf-8').write(head + 'export const MEDIA=' + json.dumps(dict(sorted(media.items())), separators=(',', ':')) + ';\n')

def main(doc_path, assets_dir):
    doc = json.load(open(doc_path, encoding='utf-8'))
    d = doc.get('data', doc)
    content = {k: d.get(k, {}) for k in ('site', 'text', 'links', 'images')}
    for g in ('text', 'links', 'images'):
        content[g] = {k: v for k, v in content[g].items() if v is not None}
    done, missing = {}, []

    def resolve(value, name):
        if not (isinstance(value, str) and value.startswith('asset:')): return value
        aid = value[6:]
        if aid in done: return done[aid]
        src = find_asset(assets_dir, aid)
        if not src: missing.append((name, aid)); return value
        out = optimise(src, slug(name))
        done[aid] = os.path.relpath(out, ROOT).replace(os.sep, '/')
        return done[aid]

    for k, v in list(content['images'].items()):
        content['images'][k] = resolve(v, k)
    s = content['site']
    for i, p in enumerate(s.get('projects', [])):
        base = 'project-' + (p.get('slug') or str(i + 1))
        for f in ('disc', 'image'): p[f] = resolve(p.get(f), f'{base}-{f}')
        for n in range(1, 9):          # gallery under /2: up to 8 blocks
            c = p.get('case') or {}
            if f'gallery{n}' in c: c[f'gallery{n}'] = resolve(c[f'gallery{n}'], f'{base}-gallery{n}')
        c = p.get('case') or {}
        for k in list(c):              # optional section images: image1 … image5, plus image4_2 … image5_4 (2 / 4 image layouts)
            if re.fullmatch(r'image\d+(_\d+)?', k): c[k] = resolve(c[k], f'{base}-{k.replace("_", "-")}')
    for i, p in enumerate(s.get('posts', [])):
        p['image'] = resolve(p.get('image'), 'note-' + (p.get('slug') or str(i + 1)))

    out = os.path.join(ROOT, 'assets', 'js', 'content.js')
    open(out, 'w', encoding='utf-8').write(
        '/* Content overrides — applied from the Site Editor on ' + datetime.date.today().isoformat() + '.\n'
        '   Replace this whole file with the one the editor exports.\n'
        '   Empty = the site shows its built-in defaults. */\n'
        'window.CONTENT = ' + json.dumps(content, ensure_ascii=False, indent=2) + ';\n')
    stills = dict(filter(None, (make_stills(os.path.join(ROOT, path)) for path in done.values())))
    if stills: record_stills(stills)
    for aid, path in done.items():
        print(f'image  {path}  ({os.path.getsize(os.path.join(ROOT, path)) // 1024} KB, from asset {aid})')
    for base in stills: print(f'stills assets/v2/media/{base}-s.webp, -l.webp')
    for name, aid in missing:
        print(f'MISSING upload for {name}: asset {aid} not found in {assets_dir}')
    print('wrote', os.path.relpath(out, ROOT))
    return 1 if missing else 0

if __name__ == '__main__':
    sys.exit(main(sys.argv[1], sys.argv[2]))

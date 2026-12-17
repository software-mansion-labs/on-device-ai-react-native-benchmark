"""Shared helpers for the C1 dataset scripts (Python 3.9, stdlib only).

Run every script as `python3 -I <script>`; the entry points add this directory
to sys.path explicitly, so nothing is imported from the data directories.
"""
import hashlib
import io
import json
import os
import shutil
import sys
import tempfile
import time
import urllib.error
import urllib.request

SEED = 20261105
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # bench/data/datasets
MANIFESTS = os.path.join(ROOT, "manifests")
RAW = os.path.join(ROOT, "raw")
USER_AGENT = "rne-bench-c1/1.0 (dataset subset fetcher)"

SELECTION_RULE = (
    "rank(id) = sha256(f'{seed}:{id}') as lowercase hex; candidates sorted by rank "
    "ascending, ties impossible; take the first n; items are then listed in source order."
)


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def raw_dir(key, *parts):
    p = os.path.join(RAW, key, *parts)
    os.makedirs(p, exist_ok=True)
    return p


def sha256_bytes(b):
    return hashlib.sha256(b).hexdigest()


def sha256_text(s):
    return hashlib.sha256(s.encode("utf-8")).hexdigest()


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def rank(seed, ident):
    return hashlib.sha256(("%s:%s" % (seed, ident)).encode("utf-8")).hexdigest()


def select(ids, n, seed=SEED):
    """Deterministic, language-independent subset: lowest sha256(seed:id) ranks."""
    ids = list(ids)
    if len(set(ids)) != len(ids):
        raise ValueError("duplicate ids in population")
    if n > len(ids):
        raise ValueError("population %d smaller than n=%d" % (len(ids), n))
    chosen = set(sorted(ids, key=lambda i: rank(seed, i))[:n])
    return [i for i in ids if i in chosen]


def _request(url, headers=None):
    h = {"User-Agent": USER_AGENT}
    if headers:
        h.update(headers)
    return urllib.request.Request(url, headers=h)


def http_get(url, headers=None, retries=4, timeout=120):
    last = None
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(_request(url, headers), timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 404, 410):
                raise
            last = e
        except Exception as e:  # network hiccup
            last = e
        time.sleep(2 * (attempt + 1))
    raise last


def http_download(url, dest, retries=4, timeout=300):
    """Stream url to dest (atomic rename). Returns (sha256, bytes)."""
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    last = None
    for attempt in range(retries):
        tmp = dest + ".part"
        try:
            h = hashlib.sha256()
            n = 0
            with urllib.request.urlopen(_request(url), timeout=timeout) as r, open(tmp, "wb") as f:
                for chunk in iter(lambda: r.read(1 << 20), b""):
                    f.write(chunk)
                    h.update(chunk)
                    n += len(chunk)
            os.replace(tmp, dest)
            return h.hexdigest(), n
        except urllib.error.HTTPError as e:
            if os.path.exists(tmp):
                os.remove(tmp)
            if e.code in (401, 403, 404, 410):
                raise
            last = e
        except Exception as e:
            if os.path.exists(tmp):
                os.remove(tmp)
            last = e
        time.sleep(2 * (attempt + 1))
    raise last


def fetch_cached(url, dest, expect_sha=None):
    """Download unless dest exists with the expected hash. Returns file record."""
    if os.path.exists(dest) and (expect_sha is None or sha256_file(dest) == expect_sha):
        pass
    else:
        log("GET", url)
        http_download(url, dest)
    rec = {"url": url, "path": os.path.relpath(dest, RAW), "sha256": sha256_file(dest),
           "bytes": os.path.getsize(dest)}
    if expect_sha and rec["sha256"] != expect_sha:
        raise RuntimeError("sha256 mismatch for %s: %s != %s" % (url, rec["sha256"], expect_sha))
    return rec


class HttpRangeFile(io.RawIOBase):
    """Read-only seekable file over HTTP Range requests (for zipfile on huge archives)."""

    def __init__(self, url, block=1 << 20):
        self.url = url
        self.pos = 0
        self.block = block
        self.cache = {}
        req = _request(url, {"Range": "bytes=0-0"})
        with urllib.request.urlopen(req, timeout=60) as r:
            cr = r.headers.get("Content-Range")
            if r.status != 206 or not cr:
                raise RuntimeError("server does not support Range for %s" % url)
            self.size = int(cr.split("/")[-1])
        self.fetched = 0

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, off, whence=0):
        if whence == 0:
            self.pos = off
        elif whence == 1:
            self.pos += off
        else:
            self.pos = self.size + off
        return self.pos

    def _range(self, start, end):
        data = http_get(self.url, {"Range": "bytes=%d-%d" % (start, end)})
        self.fetched += len(data)
        return data

    def read(self, n=-1):
        if n is None or n < 0:
            n = self.size - self.pos
        n = min(n, self.size - self.pos)
        if n <= 0:
            return b""
        if n > 4 * self.block:  # big member: fetch directly
            data = self._range(self.pos, self.pos + n - 1)
            self.pos += len(data)
            return data
        seg = getattr(self, "segment", None)
        if seg and seg[0] <= self.pos and self.pos + n <= seg[0] + len(seg[1]):
            o = self.pos - seg[0]
            self.pos += n
            return seg[1][o:o + n]
        out = b""
        while n > 0:
            bi = self.pos // self.block
            if bi not in self.cache:
                if len(self.cache) > 64:
                    self.cache.clear()
                s = bi * self.block
                self.cache[bi] = self._range(s, min(self.size, s + self.block) - 1)
            buf = self.cache[bi]
            o = self.pos - bi * self.block
            piece = buf[o:o + n]
            out += piece
            self.pos += len(piece)
            n -= len(piece)
        return out

    def prefetch(self, start, end):
        """Fetch [start, end] in one request; later reads inside it are served from memory."""
        end = min(end, self.size - 1)
        self.segment = (start, self._range(start, end))

    def readinto(self, b):
        d = self.read(len(b))
        b[:len(d)] = d
        return len(d)


def safe_member_name(name):
    """Reject absolute paths / traversal in archive member names."""
    norm = os.path.normpath(name)
    if norm.startswith("..") or os.path.isabs(norm) or "\x00" in norm:
        raise ValueError("unsafe archive member name: %r" % name)
    return norm


def write_bytes(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".part"
    with open(tmp, "wb") as f:
        f.write(data)
    os.replace(tmp, path)
    return {"path": os.path.relpath(path, RAW), "sha256": sha256_bytes(data), "bytes": len(data)}


def write_text(path, text):
    return write_bytes(path, text.encode("utf-8"))


def write_json(path, obj):
    return write_text(path, json.dumps(obj, ensure_ascii=False, indent=1, sort_keys=False) + "\n")


def manifest_path(key):
    return os.path.join(MANIFESTS, key + ".json")


def load_manifest(key):
    p = manifest_path(key)
    if not os.path.exists(p):
        return None
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def save_manifest(key, m):
    os.makedirs(MANIFESTS, exist_ok=True)
    with open(manifest_path(key), "w", encoding="utf-8") as f:
        json.dump(m, f, ensure_ascii=False, indent=1)
        f.write("\n")


def check(rec_expected, path):
    """Compare a file on disk with a manifest file record; raise on mismatch."""
    got = sha256_file(path)
    if got != rec_expected["sha256"]:
        raise RuntimeError("hash mismatch %s: got %s want %s" % (path, got, rec_expected["sha256"]))


def tempdir():
    return tempfile.mkdtemp(prefix="c1-")


def rmtree(p):
    shutil.rmtree(p, ignore_errors=True)


def canonical_json(obj):
    """Canonical text used for text-item hashes: sorted keys, no spaces, UTF-8."""
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def text_item(item_id, record, **fields):
    """Manifest record for a text item: hash of canonical_json(record)."""
    c = canonical_json(record)
    d = {"id": item_id}
    d.update(fields)
    d["sha256"] = sha256_text(c)
    d["bytes"] = len(c.encode("utf-8"))
    return d


def write_jsonl(path, records):
    lines = "".join(canonical_json(r) + "\n" for r in records)
    return write_text(path, lines)


def base_manifest(key, name, source, licence, attribution, method, population, count, **extra):
    m = {
        "dataset": key,
        "name": name,
        "manifest_version": 1,
        "created": time.strftime("%Y-%m-%d"),
        "source": source,
        "licence": licence,
        "attribution": attribution,
        "selection": {"method": method, "seed": SEED, "rule": SELECTION_RULE,
                      "population": population, "count": count},
        "hashing": "Files: sha256 of file bytes as stored under raw/<key>/<path>. Text items: "
                   "sha256 of canonical_json(record) (json.dumps sort_keys=True, "
                   "separators=(',',':'), ensure_ascii=False, UTF-8); the same record is one "
                   "line of raw/<key>/items.jsonl.",
    }
    m.update(extra)
    return m


def flac_duration(data):
    """Duration in seconds from a FLAC STREAMINFO block (None if not FLAC)."""
    if data[:4] != b"fLaC":
        return None
    si = data[8:8 + 34]
    sr = (si[10] << 12) | (si[11] << 4) | (si[12] >> 4)
    total = ((si[13] & 0x0F) << 32) | (si[14] << 24) | (si[15] << 16) | (si[16] << 8) | si[17]
    return round(total / sr, 3) if sr else None


def wav_duration(data):
    import struct
    if data[:4] != b"RIFF" or data[8:12] != b"WAVE":
        return None
    pos, rate, block, size = 12, None, None, None
    while pos + 8 <= len(data):
        cid, ln = data[pos:pos + 4], struct.unpack("<I", data[pos + 4:pos + 8])[0]
        if cid == b"fmt ":
            rate = struct.unpack("<I", data[pos + 12:pos + 16])[0]
            block = struct.unpack("<H", data[pos + 20:pos + 22])[0]
        elif cid == b"data":
            size = ln
            break
        pos += 8 + ln + (ln & 1)
    return round(size / (rate * block), 3) if rate and block and size is not None else None


def tsv_line(*cols):
    return "\t".join(str(c).replace("\t", " ").replace("\n", " ") for c in cols) + "\n"


def zip_read(zf, raw, name):
    """Read one member of a remote zip with a single exact Range request."""
    info = zf.getinfo(name)
    raw.prefetch(info.header_offset, info.header_offset + 30 + len(info.orig_filename.encode()) + 1024
                 + info.compress_size)
    return zf.read(info)


def parallel(fn, args, workers=8):
    """Map fn over args with a thread pool; results in input order."""
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=workers) as ex:
        return list(ex.map(fn, args))


def jpeg_size(data):
    """(width, height) from JPEG SOF marker, or None."""
    import struct
    if data[:2] != b"\xff\xd8":
        return None
    i = 2
    while i + 9 < len(data):
        if data[i] != 0xFF:
            i += 1
            continue
        marker = data[i + 1]
        if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD7:
            i += 2
            continue
        ln = struct.unpack(">H", data[i + 2:i + 4])[0]
        if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
            h, w = struct.unpack(">HH", data[i + 5:i + 9])
            return w, h
        i += 2 + ln
    return None


TEXTVQA_IMAGES_ZIP = "https://dl.fbaipublicfiles.com/textvqa/images/train_val_images.zip"


def remote_zip(url):
    import zipfile
    raw = HttpRangeFile(url)
    return zipfile.ZipFile(raw), raw


def fetch_zip_members(url, names, dest_fn):
    """Fetch selected members of a remote zip (one Range request each, sequential; zipfile is not
    thread-safe on a shared handle so each worker opens its own). Returns dict name -> file record."""
    import threading
    local = threading.local()

    def get(name):
        if not hasattr(local, "zf"):
            local.zf, local.raw = remote_zip(url)
        dest = dest_fn(name)
        data = zip_read(local.zf, local.raw, name)
        return name, write_bytes(dest, data), data

    out = {}
    for name, rec, data in parallel(get, names, workers=6):
        out[name] = (rec, data)
    return out

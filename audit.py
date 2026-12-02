import json
import os
import re
import subprocess
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(".")
SKIP_DIRS = {".git", "node_modules", "__pycache__"}

class PageScanner(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs = []
        self.ids = []
        self.missing_alt = 0

    def handle_starttag(self, tag, attrs):
        attr_map = dict(attrs)
        if attr_map.get("id"):
            self.ids.append((self.getpos()[0], attr_map["id"]))
        for key in ("href", "src", "data-src"):
            val = attr_map.get(key)
            if val:
                self.refs.append((self.getpos()[0], tag, key, val))
        if tag == "img" and "alt" not in attr_map:
            self.missing_alt += 1

def collect_files():
    exact = set()
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for fn in filenames:
            rel = (Path(dirpath) / fn).relative_to(ROOT).as_posix()
            exact.add(rel)
    return exact

def run_audit():
    bugs = []
    warnings = []
    exact_files = collect_files()
    lower_map = {f.lower(): f for f in exact_files}

    valid_routes = {""}
    vercel_path = ROOT / "vercel.json"
    if vercel_path.exists():
        try:
            vdata = json.loads(vercel_path.read_text(encoding="utf-8"))
            for rw in vdata.get("rewrites", []):
                src = rw.get("source", "").lstrip("/")
                if src and ":" not in src and "*" not in src:
                    valid_routes.add(src)
        except Exception as exc:
            bugs.append(f"[JSON] vercel.json rusak: {exc}")

    for rel in sorted(exact_files):
        p = ROOT / rel
        if rel.endswith(".json"):
            try:
                json.loads(p.read_text(encoding="utf-8"))
            except Exception as exc:
                bugs.append(f"[JSON] {rel}: {exc}")

        elif rel.endswith(".js"):
            res = subprocess.run(["node", "--check", str(p)], capture_output=True, text=True)
            if res.returncode != 0:
                err = (res.stderr or res.stdout).strip().splitlines()[0]
                bugs.append(f"[JS SYNTAX] {rel}: {err}")

        elif rel.endswith(".css"):
            css_text = p.read_text(encoding="utf-8", errors="ignore")
            if css_text.count("{") != css_text.count("}"):
                bugs.append(f"[CSS] {rel}: Jumlah kurung kurawal {{ dan }} tidak seimbang")

            clean_css = re.sub(r"/\*.*?\*/", "", css_text, flags=re.S)
            blocks = re.findall(r"([^{}@]+)\{([^{}]+)\}", clean_css)
            positioned = set()
            abs_pseudos = []
            for sel, body in blocks:
                sel_clean = sel.strip()
                if re.search(r"position\s*:\s*(relative|absolute|fixed|sticky)", body):
                    for part in sel_clean.split(","):
                        positioned.add(part.strip())
                if re.search(r"position\s*:\s*absolute", body):
                    for part in sel_clean.split(","):
                        m = re.match(r"^(\.[a-zA-Z0-9_-]+)::(before|after)$", part.strip())
                        if m:
                            abs_pseudos.append(m.group(1))
            for base_cls in sorted(set(abs_pseudos)):
                if base_cls not in positioned:
                    warnings.append(f"[CSS POSISI] {rel}: {base_cls}::before/after pakai absolute tanpa position pada {base_cls}")

        elif rel.endswith(".html"):
            html_text = p.read_text(encoding="utf-8", errors="ignore")
            scanner = PageScanner()
            scanner.feed(html_text)

            seen_ids = {}
            for line, elem_id in scanner.ids:
                if elem_id in seen_ids:
                    bugs.append(f"[HTML ID KEMBAR] {rel}:{line} -> id='{elem_id}' sudah dipakai di baris {seen_ids[elem_id]}")
                else:
                    seen_ids[elem_id] = line

            if scanner.missing_alt > 0:
                warnings.append(f"[AKSESIBILITAS] {rel}: {scanner.missing_alt} tag <img> tanpa atribut alt")

            for line, tag, key, val in scanner.refs:
                if val.startswith(("http://", "https://", "mailto:", "tel:", "javascript:", "data:", "#", "/_vercel/")):
                    continue
                clean = val.split("?")[0].split("#")[0]
                if not clean:
                    continue
                if clean.startswith("/"):
                    target = clean.lstrip("/")
                else:
                    target = os.path.normpath((p.parent / clean).as_posix()).lstrip("./")

                if target in exact_files or target in valid_routes or f"{target}.html" in exact_files:
                    continue
                if target.lower() in lower_map:
                    bugs.append(f"[CASE 404 VERCEL] {rel}:{line} -> '{val}' beda huruf besar/kecil dengan '{lower_map[target.lower()]}'")
                else:
                    bugs.append(f"[LINK MATI] {rel}:{line} -> '{val}' tidak ditemukan")

        if rel.endswith((".html", ".js", ".json", ".md")) and rel != "audit.py":
            txt = p.read_text(encoding="utf-8", errors="ignore")
            if re.search(r"(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|\b\d{8,10}:[A-Za-z0-9_-]{35}\b)", txt):
                bugs.append(f"[KEAMANAN] {rel}: Terdeteksi potensi token API/GitHub/Telegram!")

    print("=== HASIL AUTO BUG AUDIT DMSDEV ===")
    if bugs:
        print(f"\nDitemukan {len(bugs)} BUG KRITIS:")
        for b in bugs:
            print(" -", b)
    else:
        print("\n0 Bug Kritis ditemukan. Semua link, syntax, dan ID aman.")

    if warnings:
        print(f"\nDitemukan {len(warnings)} PERINGATAN:")
        for w in warnings:
            print(" -", w)

if __name__ == "__main__":
    run_audit()

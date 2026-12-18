r"""Обновление живых цен DNS для сайта IT 3D и расчёт изменений для радара скидок (Telegram).

Использует проверенный скрипт `D:\Gemini - Antigravity\Dzen\assets\fetch_dns_prices.py`
(подключается к Chrome 158 на порту 9223 с автозапуском).

Запуск:
  python scripts/update_prices.py
  python scripts/update_prices.py --dry-run
"""
from __future__ import annotations

import datetime as dt
import json
import subprocess
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "src" / "data"
FETCH_DNS = Path(r"D:\Gemini - Antigravity\Dzen\assets\fetch_dns_prices.py")


def fetch_urls(urls: list[str]) -> dict[str, dict]:
    if not urls:
        return {}
    proc = subprocess.run(
        [sys.executable, str(FETCH_DNS), *urls],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=180,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"fetch_dns_prices.py exited {proc.returncode}: {proc.stderr[:400]}")
    arr = json.loads(proc.stdout)
    out: dict[str, dict] = {}
    for u, item in zip(urls, arr):
        out[u] = item
    return out


def main(argv: list[str]) -> int:
    dry_run = "--dry-run" in argv
    today_iso = dt.date.today().isoformat()
    today_ru = dt.date.today().strftime("%d.%m.%Y")

    if not FETCH_DNS.exists():
        print(f"ERROR: не найден {FETCH_DNS}")
        return 1

    gpus_path = DATA_DIR / "gpus.json"
    cpus_path = DATA_DIR / "cpus.json"
    meta_path = DATA_DIR / "meta.json"
    hist_path = DATA_DIR / "price-history.json"

    gpus = json.loads(gpus_path.read_text(encoding="utf-8"))
    cpus = json.loads(cpus_path.read_text(encoding="utf-8"))
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    hist = json.loads(hist_path.read_text(encoding="utf-8"))

    old_date = meta.get("pricesDate", today_ru)
    urls = []
    for item in [*gpus, *cpus]:
        u = (item.get("dns") or {}).get("url")
        if u and "/product/" in u:
            urls.append(u)

    print(f"Снимаем живые цены DNS для {len(urls)} позиций на {today_ru}...")
    results: dict[str, dict] = {}
    batch_size = 8
    for i in range(0, len(urls), batch_size):
        batch = urls[i : i + batch_size]
        results.update(fetch_urls(batch))

    changes = []
    snapshot_prices: dict[str, int] = {}

    def apply_updates(items: list[dict], kind: str):
        for it in items:
            dns = it.get("dns") or {}
            u = dns.get("url")
            if not u or u not in results:
                continue
            r = results[u]
            if r.get("status") != "ok" or not r.get("price"):
                continue
            new_p = int(round(float(r["price"])))
            old_p = dns.get("price")
            in_stock = (r.get("availability") or "") != "OutOfStock"
            dns["inStock"] = in_stock
            if old_p and new_p != old_p:
                pct = (new_p - old_p) / old_p * 100.0
                dns["prevPrice"] = old_p
                dns["prevDate"] = old_date
                changes.append((kind, it["shortName"], old_p, new_p, pct))
            dns["price"] = new_p
            if kind == "GPU":
                snapshot_prices[it["id"]] = new_p

    apply_updates(gpus, "GPU")
    apply_updates(cpus, "CPU")

    if not dry_run:
        meta["pricesDate"] = today_ru
        gpus_path.write_text(json.dumps(gpus, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        cpus_path.write_text(json.dumps(cpus, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

        if snapshot_prices:
            snaps = [s for s in hist.get("snapshots", []) if s.get("date") != today_iso]
            snaps.append({"date": today_iso, "prices": snapshot_prices})
            hist["updatedAt"] = today_iso
            hist["snapshots"] = snaps[-30:]
            hist_path.write_text(json.dumps(hist, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"Готово ({'dry-run' if dry_run else 'сохранено'}). Изменений цен: {len(changes)}")
    for kind, name, old_p, new_p, pct in sorted(changes, key=lambda x: x[4]):
        arrow = "🔻" if new_p < old_p else "🔺"
        print(f"  {arrow} [{kind}] {name}: {old_p:,} → {new_p:,} ₽ ({pct:+.1f} %)".replace(",", " "))

    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

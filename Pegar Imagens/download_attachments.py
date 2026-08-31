import csv
import os
import re
import requests
from urllib.parse import urlparse
import json

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MANUT_DIR = os.path.join(BASE_DIR, "manutencao")
CUSTOS_DIR = os.path.join(BASE_DIR, "custos_operacionais")

os.makedirs(MANUT_DIR, exist_ok=True)
os.makedirs(CUSTOS_DIR, exist_ok=True)

def sanitize(s):
    s = s.strip().replace(" ", "_").replace("/", "-")
    s = re.sub(r'[<>:"|?*\\]', '', s)
    return s[:50]

def get_extension_from_url(url):
    path = urlparse(url).path
    _, ext = os.path.splitext(path)
    return ext if ext else ".pdf"

def download_file(url, dest_path):
    try:
        resp = requests.get(url, timeout=60, allow_redirects=True)
        resp.raise_for_status()
        with open(dest_path, "wb") as f:
            f.write(resp.content)
        return True, len(resp.content)
    except Exception as e:
        return False, str(e)

def process_csv(csv_path, dest_dir, source_type):
    results = []
    with open(csv_path, "r", encoding="utf-8") as f:
        content = f.read()

    reader = csv.DictReader(content.splitlines())

    for row in reader:
        url = row.get("attachment_url", "").strip()
        if not url or not url.startswith("http"):
            continue

        record_id = row.get("id", "unknown")
        plate = sanitize(row.get("plate", "SEM_PLACA"))
        date = sanitize(row.get("date", "SEM_DATA"))
        invoice = sanitize(row.get("invoice_number", "SEM_NF"))

        if source_type == "manutencao":
            cost_type = sanitize(row.get("cost_type", ""))
            cost_group = sanitize(row.get("cost_group", ""))
            filename = f"{record_id}__{plate}__{date}__NF{invoice}__{cost_type}__{cost_group}"
        else:
            cost_name = sanitize(row.get("cost_name", ""))
            filename = f"{record_id}__{plate}__{date}__NF{invoice}__{cost_name}"

        ext = get_extension_from_url(url)
        filename = f"{filename}{ext}"
        dest_path = os.path.join(dest_dir, filename)

        success, info = download_file(url, dest_path)
        results.append({
            "source": source_type,
            "record_id": record_id,
            "plate": row.get("plate", ""),
            "date": row.get("date", ""),
            "invoice_number": row.get("invoice_number", ""),
            "url": url,
            "filename": filename,
            "success": success,
            "info": info if not success else f"{info} bytes"
        })
        status = "OK" if success else "FALHA"
        print(f"  [{status}] {filename}")

    return results

print("=== Baixando anexos de MANUTENÇÃO ===")
manut_results = process_csv(
    os.path.join(BASE_DIR, "MaintenanceRecord_export.csv"),
    MANUT_DIR,
    "manutencao"
)

print(f"\n=== Baixando anexos de CUSTOS OPERACIONAIS ===")
custos_results = process_csv(
    os.path.join(BASE_DIR, "OperationalCostRecord_export.csv"),
    CUSTOS_DIR,
    "custos_operacionais"
)

all_results = manut_results + custos_results
report_path = os.path.join(BASE_DIR, "download_report.json")
with open(report_path, "w", encoding="utf-8") as f:
    json.dump(all_results, f, ensure_ascii=False, indent=2)

ok = sum(1 for r in all_results if r["success"])
fail = sum(1 for r in all_results if not r["success"])
print(f"\n=== RESUMO ===")
print(f"Total: {len(all_results)} | Sucesso: {ok} | Falha: {fail}")
print(f"Relatório salvo em: {report_path}")

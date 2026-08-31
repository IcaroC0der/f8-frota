"""Migra os anexos baixados do Base44 para Vercel Blob e atualiza o banco via API."""
import json
import os
import sys
import requests

API = os.getenv("API_URL", "http://localhost:8000/api/v1")
EMAIL = os.getenv("ADMIN_EMAIL", "grupof8.ely2026@gmail.com")
PASSWORD = os.getenv("ADMIN_PASSWORD", "Frota@2026")
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

def login():
    r = requests.post(f"{API}/auth/login/json", json={"email": EMAIL, "password": PASSWORD})
    r.raise_for_status()
    return r.json()["access_token"]

def upload_file(token, filepath):
    with open(filepath, "rb") as f:
        r = requests.post(
            f"{API}/upload",
            files={"file": (os.path.basename(filepath), f, "application/pdf")},
            headers={"Authorization": f"Bearer {token}"},
        )
    r.raise_for_status()
    return r.json()["url"]

def find_record_by_legacy(token, source, legacy_id):
    endpoint = "maintenance-records" if source == "manutencao" else "operational-cost-records"
    records = requests.get(
        f"{API}/{endpoint}", params={"limit": 5000},
        headers={"Authorization": f"Bearer {token}"},
    ).json()
    for rec in records:
        if rec.get("legacy_id") == legacy_id:
            return endpoint, rec["id"]
    return endpoint, None

def update_attachment(token, endpoint, record_id, blob_url):
    r = requests.put(
        f"{API}/{endpoint}/{record_id}",
        json={"attachment_url": blob_url},
        headers={"Authorization": f"Bearer {token}"},
    )
    r.raise_for_status()
    return r.status_code

def main():
    report_path = os.path.join(BASE_DIR, "download_report.json")
    with open(report_path, encoding="utf-8") as f:
        report = json.load(f)

    token = login()
    print(f"Autenticado. {len(report)} registros no report.\n")

    results = {"ok": 0, "skip": 0, "fail": 0}

    for entry in report:
        if not entry.get("success"):
            print(f"  SKIP (download falhou): {entry['filename']}")
            results["skip"] += 1
            continue

        folder = entry["source"]
        filepath = os.path.join(BASE_DIR, folder, entry["filename"])
        if not os.path.isfile(filepath):
            print(f"  SKIP (arquivo local ausente): {filepath}")
            results["skip"] += 1
            continue

        legacy_id = entry["record_id"]
        endpoint, record_id = find_record_by_legacy(token, folder, legacy_id)
        if not record_id:
            print(f"  SKIP (registro não encontrado): legacy={legacy_id}")
            results["skip"] += 1
            continue

        try:
            blob_url = upload_file(token, filepath)
            status = update_attachment(token, endpoint, record_id, blob_url)
            print(f"  OK [{status}] {entry['filename'][:60]}... -> {blob_url[:60]}...")
            results["ok"] += 1
        except Exception as e:
            print(f"  FAIL {entry['filename']}: {e}")
            results["fail"] += 1

    print(f"\nConcluído: {results['ok']} migrados, {results['skip']} ignorados, {results['fail']} erros.")

if __name__ == "__main__":
    main()

"""
Step 1 - Download
Downloads CNPJ ZIP files from the Brazilian Federal Tax Authority (Receita Federal).
Supports Nextcloud-based shares via WebDAV.
"""

import os
import re
import sys
import logging
import xml.etree.ElementTree as ET
from urllib.parse import urlparse, parse_qs

import requests
import yaml
from tqdm import tqdm
from concurrent.futures import ThreadPoolExecutor, as_completed

# ── Paths ──────────────────────────────────────────────────────────────────────
PATH_PROJECT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATH_CONFIG  = os.path.join(PATH_PROJECT, 'config', 'config.yaml')

with open(PATH_CONFIG, encoding='utf-8') as f:
    config = yaml.safe_load(f)

PATH_INCOMING = os.path.join(PATH_PROJECT, config['data_incoming'])
PATH_LOGS     = os.path.join(PATH_PROJECT, config['logs_dir'])
BASE_URL      = config['base_url']

os.makedirs(PATH_INCOMING, exist_ok=True)
os.makedirs(PATH_LOGS,     exist_ok=True)

logging.basicConfig(
    filename=os.path.join(PATH_LOGS, 'download.log'),
    level=logging.INFO,
    format='%(asctime)s | %(levelname)s | %(message)s'
)

DAV_NS = {'d': 'DAV:'}


# ── Nextcloud helpers ───────────────────────────────────────────────────────────

def parse_nextcloud_url(url: str) -> tuple[str, str, str]:
    """Extract (token, dir_path, webdav_base) from a Nextcloud share URL."""
    parsed = urlparse(url)
    token = parsed.path.split('/s/')[-1]
    qs = parse_qs(parsed.query)
    dir_path = qs.get('dir', ['/'])[0].strip('/')
    webdav_base = f"{parsed.scheme}://{parsed.netloc}/public.php/webdav"
    return token, dir_path, webdav_base


def propfind(url: str, token: str) -> ET.Element:
    """Send WebDAV PROPFIND and return parsed XML root."""
    resp = requests.request(
        'PROPFIND', url,
        auth=(token, ''),
        headers={'Depth': '1'},
        timeout=30
    )
    resp.raise_for_status()
    return ET.fromstring(resp.content)


def get_latest_folder(token: str, webdav_base: str, dir_path: str) -> str:
    """Return WebDAV URL of the most recent YYYY-MM subfolder."""
    url = f"{webdav_base}/{dir_path}/"
    root = propfind(url, token)
    folders = []
    for response in root.findall('d:response', DAV_NS):
        href = response.find('d:href', DAV_NS).text
        name = href.rstrip('/').split('/')[-1]
        if re.match(r'^\d{4}-\d{2}$', name):
            folders.append(name)
    if not folders:
        raise RuntimeError('No YYYY-MM folders found on the server.')
    latest = sorted(folders)[-1]
    tqdm.write(f'Latest folder: {latest}')
    logging.info(f'Latest folder: {latest}')
    return f"{webdav_base}/{dir_path}/{latest}"


def list_zip_files(folder_url: str, token: str) -> list[dict]:
    """Return list of dicts with name and url for each ZIP in the folder."""
    root = propfind(folder_url + '/', token)
    files = []
    for response in root.findall('d:response', DAV_NS):
        href = response.find('d:href', DAV_NS).text
        name = href.rstrip('/').split('/')[-1]
        if name.lower().endswith('.zip'):
            files.append({'name': name, 'url': f"{folder_url}/{name}"})
    tqdm.write(f'Found {len(files)} ZIP files.')
    logging.info(f'Found {len(files)} ZIP files.')
    return files


def remote_file_size(url: str, token: str) -> int:
    """Return Content-Length from HTTP HEAD, or -1 if unavailable."""
    try:
        resp = requests.head(url, auth=(token, ''), timeout=15, allow_redirects=True)
        return int(resp.headers.get('Content-Length', -1))
    except Exception:
        return -1


def download_file(file: dict, token: str) -> None:
    """Download a single ZIP file, skipping if already complete."""
    name     = file['name']
    url      = file['url']
    dst_path = os.path.join(PATH_INCOMING, name)

    remote_size = remote_file_size(url, token)
    if os.path.exists(dst_path) and remote_size > 0:
        if os.path.getsize(dst_path) == remote_size:
            tqdm.write(f'[SKIP] {name} (already downloaded)')
            logging.info(f'Skipped: {name}')
            return

    tqdm.write(f'[DOWN] {name}')
    logging.info(f'Downloading: {name}')

    try:
        with requests.get(url, auth=(token, ''), stream=True, timeout=120) as resp:
            resp.raise_for_status()
            total = int(resp.headers.get('Content-Length', 0))
            with open(dst_path, 'wb') as f, tqdm(
                total=total, unit='B', unit_scale=True,
                desc=name, leave=False
            ) as bar:
                for chunk in resp.iter_content(chunk_size=1024 * 1024):
                    f.write(chunk)
                    bar.update(len(chunk))
        logging.info(f'Done: {name}')
    except Exception as e:
        logging.error(f'Error downloading {name}: {e}')
        tqdm.write(f'[ERROR] {name}: {e}')


# ── Main ───────────────────────────────────────────────────────────────────────

def main():
    tqdm.write('=' * 50)
    tqdm.write(' CNPJ API Lite — Step 1: Download')
    tqdm.write('=' * 50)

    token, dir_path, webdav_base = parse_nextcloud_url(BASE_URL)

    try:
        folder_url = get_latest_folder(token, webdav_base, dir_path)
        zip_files  = list_zip_files(folder_url, token)
    except Exception as e:
        tqdm.write(f'[ERROR] Could not reach server: {e}')
        logging.error(f'Server error: {e}')
        sys.exit(1)

    workers = os.cpu_count() or 4
    with ThreadPoolExecutor(max_workers=workers) as executor:
        futures = {executor.submit(download_file, f, token): f for f in zip_files}
        for future in as_completed(futures):
            future.result()

    tqdm.write('\nDownload complete. Run Step 2 to prepare the data.')


if __name__ == '__main__':
    main()

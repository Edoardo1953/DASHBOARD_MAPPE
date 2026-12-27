import sys
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if sys.stdout is None:
    try:
        sys.stdout = open(os.path.join(BASE_DIR, "server.log"), "a", encoding="utf-8")
    except Exception:
        sys.stdout = open(os.devnull, "w")
if sys.stderr is None:
    try:
        sys.stderr = open(os.path.join(BASE_DIR, "server.log"), "a", encoding="utf-8")
    except Exception:
        sys.stderr = open(os.devnull, "w")

import http.server
import json
import glob
import base64
import io
import urllib.parse
import webbrowser
from datetime import datetime
import openpyxl
from openpyxl.drawing.image import Image as OpenpyxlImage
from openpyxl.utils import get_column_letter
from PIL import Image as PILImage

import unicodedata
import re
import subprocess
import threading

PORT = 8055
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

def normalize_key(s):
    if not s: return ''
    s = unicodedata.normalize('NFD', str(s)).encode('ascii', 'ignore').decode('utf-8')
    return re.sub(r'[^a-z0-9]', '', s.lower())

# Comprehensive City -> (Country, Region, Province) Mapping
CITY_LOOKUP = {
    # Brasile
    'natal': ('BRASILE', 'RIO GRANDE DO NORTE', 'NATAL'),
    'pipa': ('BRASILE', 'RIO GRANDE DO NORTE', 'TIBAU DO SUL'),
    'tibaudosul': ('BRASILE', 'RIO GRANDE DO NORTE', 'TIBAU DO SUL'),
    'belohorizonte': ('BRASILE', 'MINAS GERAIS', 'BELO HORIZONTE'),
    'sanpaolo': ('BRASILE', 'SAO PAULO', 'SAO PAULO'),
    'saopaulo': ('BRASILE', 'SAO PAULO', 'SAO PAULO'),
    'portoalegre': ('BRASILE', 'RIO GRANDE DO SUL', 'PORTO ALEGRE'),
    'riodejaneiro': ('BRASILE', 'RIO DE JANEIRO', 'RIO DE JANEIRO'),
    'brasilia': ('BRASILE', 'DISTRITO FEDERAL', 'BRASILIA'),
    'salvador': ('BRASILE', 'BAHIA', 'SALVADOR'),
    'fortaleza': ('BRASILE', 'CEARA', 'FORTALEZA'),
    'recife': ('BRASILE', 'PERNAMBUCO', 'RECIFE'),
    'curitiba': ('BRASILE', 'PARANA', 'CURITIBA'),
    'manaus': ('BRASILE', 'AMAZONAS', 'MANAUS'),
    'florianopolis': ('BRASILE', 'SANTA CATARINA', 'FLORIANOPOLIS'),
    'goiania': ('BRASILE', 'GOIAS', 'GOIANIA'),
    'belem': ('BRASILE', 'PARA', 'BELEM'),
    'joaopessoa': ('BRASILE', 'PARAIBA', 'JOAO PESSOA'),
    'maceio': ('BRASILE', 'ALAGOAS', 'MACEIO'),
    'aracaju': ('BRASILE', 'SERGIPE', 'ARACAJU'),
    'teresina': ('BRASILE', 'PIAUI', 'TERESINA'),
    'saoluis': ('BRASILE', 'MARANHAO', 'SAO LUIS'),
    'campinas': ('BRASILE', 'SAO PAULO', 'CAMPINAS'),
    'santos': ('BRASILE', 'SAO PAULO', 'SANTOS'),
    'ribeiraopreto': ('BRASILE', 'SAO PAULO', 'RIBEIRAO PRETO'),
    
    # Italia
    'roma': ('ITALIA', 'LAZIO', 'ROMA'),
    'milano': ('ITALIA', 'LOMBARDIA', 'MILANO'),
    'napoli': ('ITALIA', 'CAMPANIA', 'NAPOLI'),
    'torino': ('ITALIA', 'PIEMONTE', 'TORINO'),
    'palermo': ('ITALIA', 'SICILIA', 'PALERMO'),
    'genova': ('ITALIA', 'LIGURIA', 'GENOVA'),
    'bologna': ('ITALIA', 'EMILIA ROMAGNA', 'BOLOGNA'),
    'firenze': ('ITALIA', 'TOSCANA', 'FIRENZE'),
    'bari': ('ITALIA', 'PUGLIA', 'BARI'),
    'catania': ('ITALIA', 'SICILIA', 'CATANIA'),
    'venezia': ('ITALIA', 'VENETO', 'VENEZIA'),
    'verona': ('ITALIA', 'VENETO', 'VERONA'),
    'messina': ('ITALIA', 'SICILIA', 'MESSINA'),
    'padova': ('ITALIA', 'VENETO', 'PADOVA'),
    'trieste': ('ITALIA', 'FRIULI VENEZIA GIULIA', 'TRIESTE'),
    'taranto': ('ITALIA', 'PUGLIA', 'TARANTO'),
    'brescia': ('ITALIA', 'LOMBARDIA', 'BRESCIA'),
    'parma': ('ITALIA', 'EMILIA ROMAGNA', 'PARMA'),
    'prato': ('ITALIA', 'TOSCANA', 'PRATO'),
    'modena': ('ITALIA', 'EMILIA ROMAGNA', 'MODENA'),
    'reggiocalabria': ('ITALIA', 'CALABRIA', 'REGGIO CALABRIA'),
    'reggioemilia': ('ITALIA', 'EMILIA ROMAGNA', 'REGGIO EMILIA'),
    'perugia': ('ITALIA', 'UMBRIA', 'PERUGIA'),
    'ravenna': ('ITALIA', 'EMILIA ROMAGNA', 'RAVENNA'),
    'livorno': ('ITALIA', 'TOSCANA', 'LIVORNO'),
    'cagliari': ('ITALIA', 'SARDEGNA', 'CAGLIARI'),
    'foggia': ('ITALIA', 'PUGLIA', 'FOGGIA'),
    'rimini': ('ITALIA', 'EMILIA ROMAGNA', 'RIMINI'),
    'salerno': ('ITALIA', 'CAMPANIA', 'SALERNO'),
    'ferrara': ('ITALIA', 'EMILIA ROMAGNA', 'FERRARA'),
    'sassari': ('ITALIA', 'SARDEGNA', 'SASSARI'),
    'latina': ('ITALIA', 'LAZIO', 'LATINA'),
    'monza': ('ITALIA', 'LOMBARDIA', 'MONZA E DELLA BRIANZA'),
    'bergamo': ('ITALIA', 'LOMBARDIA', 'BERGAMO'),
    'pescara': ('ITALIA', 'ABRUZZO', 'PESCARA'),
    'siracusa': ('ITALIA', 'SICILIA', 'SIRACUSA'),
    'forli': ('ITALIA', 'EMILIA ROMAGNA', 'FORLI-CESENA'),
    'trento': ('ITALIA', 'TRENTINO-ALTO ADIGE', 'TRENTO'),
    'vicenza': ('ITALIA', 'VENETO', 'VICENZA'),
    'terni': ('ITALIA', 'UMBRIA', 'TERNI'),
    'bolzano': ('ITALIA', 'TRENTINO-ALTO ADIGE', 'BOLZANO'),
    'novara': ('ITALIA', 'PIEMONTE', 'NOVARA'),
    'piacenza': ('ITALIA', 'EMILIA ROMAGNA', 'PIACENZA'),
    'ancona': ('ITALIA', 'MARCHE', 'ANCONA'),
    'udine': ('ITALIA', 'FRIULI VENEZIA GIULIA', 'UDINE'),
    'arezzo': ('ITALIA', 'TOSCANA', 'AREZZO'),
    'cesena': ('ITALIA', 'EMILIA ROMAGNA', 'FORLI-CESENA'),
    'lecce': ('ITALIA', 'PUGLIA', 'LECCE'),
    'pesaro': ('ITALIA', 'MARCHE', 'PESARO E URBINO'),
    'alessandria': ('ITALIA', 'PIEMONTE', 'ALESSANDRIA'),
    'laspezia': ('ITALIA', 'LIGURIA', 'LA SPEZIA'),
    'pisa': ('ITALIA', 'TOSCANA', 'PISA'),
    'pistoia': ('ITALIA', 'TOSCANA', 'PISTOIA'),
    'lucca': ('ITALIA', 'TOSCANA', 'LUCCA'),
    'trapani': ('ITALIA', 'SICILIA', 'TRAPANI'),
    
    # Europa & Mondo
    'lima': ('PERU', 'LIMA', 'LIMA'),
    'cusco': ('PERU', 'CUSCO', 'CUSCO'),
    'parigi': ('FRANCIA', 'ILE-DE-FRANCE', 'PARIGI'),
    'paris': ('FRANCIA', 'ILE-DE-FRANCE', 'PARIGI'),
    'lione': ('FRANCIA', 'AUVERGNE-RHONE-ALPES', 'LIONE'),
    'marsiglia': ('FRANCIA', 'PROVENCE-ALPES-COTE D AZUR', 'MARSIGLIA'),
    'nizza': ('FRANCIA', 'PROVENCE-ALPES-COTE D AZUR', 'NIZZA'),
    'bordeaux': ('FRANCIA', 'NOUVELLE-AQUITAINE', 'BORDEAUX'),
    'londra': ('REGNO UNITO', 'ENGLAND', 'GREATER LONDON'),
    'london': ('REGNO UNITO', 'ENGLAND', 'GREATER LONDON'),
    'manchester': ('REGNO UNITO', 'ENGLAND', 'MANCHESTER'),
    'birmingham': ('REGNO UNITO', 'ENGLAND', 'BIRMINGHAM'),
    'edimburgo': ('REGNO UNITO', 'SCOTLAND', 'EDINBURGH'),
    'zurigo': ('SVIZZERA', 'ZURIGO', 'ZURIGO'),
    'zurich': ('SVIZZERA', 'ZURIGO', 'ZURIGO'),
    'ginevra': ('SVIZZERA', 'GINEVRA', 'GINEVRA'),
    'lugano': ('SVIZZERA', 'TICINO', 'LUGANO'),
    'berna': ('SVIZZERA', 'BERNA', 'BERNA'),
    'basilea': ('SVIZZERA', 'BASILEA', 'BASILEA'),
    'santiago': ('CILE', 'SANTIAGO', 'SANTIAGO'),
    'valparaiso': ('CILE', 'VALPARAISO', 'VALPARAISO'),
    'buenosaires': ('ARGENTINA', 'BUENOS AIRES', 'BUENOS AIRES'),
    'cordoba': ('ARGENTINA', 'CORDOBA', 'CORDOBA'),
    'rosario': ('ARGENTINA', 'SANTA FE', 'ROSARIO'),
    'mendoza': ('ARGENTINA', 'MENDOZA', 'MENDOZA'),
    'madrid': ('SPAGNA', 'MADRID', 'MADRID'),
    'barcellona': ('SPAGNA', 'CATALONIA', 'BARCELLONA'),
    'barcelona': ('SPAGNA', 'CATALONIA', 'BARCELLONA'),
    'valencia': ('SPAGNA', 'VALENCIA', 'VALENCIA'),
    'siviglia': ('SPAGNA', 'ANDALUCIA', 'SIVIGLIA'),
    'lisbona': ('PORTOGALLO', 'LISBONA', 'LISBONA'),
    'porto': ('PORTOGALLO', 'PORTO', 'PORTO'),
    'berlino': ('GERMANIA', 'BERLINO', 'BERLINO'),
    'berlin': ('GERMANIA', 'BERLINO', 'BERLINO'),
    'monaco': ('GERMANIA', 'BAVIERA', 'MONACO'),
    'monacodibaviera': ('GERMANIA', 'BAVIERA', 'MONACO'),
    'francoforte': ('GERMANIA', 'ASSIA', 'FRANCOFORTE'),
    'amburgo': ('GERMANIA', 'AMBURGO', 'AMBURGO'),
    'vienna': ('AUSTRIA', 'VIENNA', 'VIENNA'),
    'bruxelles': ('BELGIO', 'BRUXELLES', 'BRUXELLES'),
    'amsterdam': ('PAESI BASSI', 'OLANDA SETTENTRIONALE', 'AMSTERDAM'),
    'newyork': ('STATI UNITI', 'NEW YORK', 'NEW YORK'),
    'losangeles': ('STATI UNITI', 'CALIFORNIA', 'LOS ANGELES'),
    'sanfrancisco': ('STATI UNITI', 'CALIFORNIA', 'SAN FRANCISCO'),
    'miami': ('STATI UNITI', 'FLORIDA', 'MIAMI'),
    'orlando': ('STATI UNITI', 'FLORIDA', 'ORLANDO'),
    'chicago': ('STATI UNITI', 'ILLINOIS', 'CHICAGO'),
    'toronto': ('CANADA', 'ONTARIO', 'TORONTO'),
    'montreal': ('CANADA', 'QUEBEC', 'MONTREAL'),
    'vancouver': ('CANADA', 'BRITISH COLUMBIA', 'VANCOUVER'),
    'cittadelmessico': ('MESSICO', 'CIUDAD DE MEXICO', 'CIUDAD DE MEXICO'),
    'bogota': ('COLOMBIA', 'BOGOTA', 'BOGOTA'),
    'montevideo': ('URUGUAY', 'MONTEVIDEO', 'MONTEVIDEO'),
    'asuncion': ('PARAGUAY', 'ASUNCION', 'ASUNCION'),
    'tokyo': ('GIAPPONE', 'TOKYO', 'TOKYO'),
    'pechino': ('CINA', 'BEIJING', 'PECHINO'),
    'shanghai': ('CINA', 'SHANGHAI', 'SHANGHAI'),
    'sydney': ('AUSTRALIA', 'NEW SOUTH WALES', 'SYDNEY'),
    'dubai': ('EMIRATI ARABI UNITI', 'DUBAI', 'DUBAI')
}

def get_desktop_excel_path():
    # Prioritize workspace Mappe.xlsx (built from Uploads/) over Desktop
    for name in ["Mappe.xlsx", "mappe.xlsx"]:
        p = os.path.join(BASE_DIR, name)
        if os.path.exists(p):
            return p

    user_home = os.path.expanduser("~")
    desktop_dir = os.path.join(user_home, "Desktop")

    for name in ["Mappe.xlsx", "mappe.xlsx", "Mappe.xls", "mappe.xls"]:
        p = os.path.join(desktop_dir, name)
        if os.path.exists(p):
            return p

    matches = glob.glob(os.path.join(desktop_dir, "*mappe*.xlsx")) + glob.glob(os.path.join(desktop_dir, "*mappe*.xls"))
    if matches:
        return matches[0]

    return None


def get_uploads_data_json(force_rebuild=False):
    """
    Ensures data/provenienza_clienti.json and Mappe.xlsx are built and up-to-date
    with respect to the four Excel files in Uploads/.
    Returns the JSON payload dict, or None if Uploads/ files are not present.
    """
    uploads_dir = os.path.join(BASE_DIR, "Uploads")
    json_path = os.path.join(BASE_DIR, "data", "provenienza_clienti.json")
    required_files = [
        os.path.join(uploads_dir, "Dados Floresta I.xlsx"),
        os.path.join(uploads_dir, "Dados Floresta II.xlsx"),
        os.path.join(uploads_dir, "Dados Hotel.xlsx"),
        os.path.join(uploads_dir, "Dados Resort.xlsx"),
    ]
    has_uploads = all(os.path.exists(p) for p in required_files)

    need_rebuild = False
    if has_uploads:
        if force_rebuild or not os.path.exists(json_path):
            need_rebuild = True
        else:
            json_mtime = os.path.getmtime(json_path)
            latest_upload_mtime = max(os.path.getmtime(p) for p in required_files)
            if latest_upload_mtime > json_mtime:
                need_rebuild = True

    if need_rebuild:
        try:
            import build_data
            payload, _stats = build_data.build_all(write_files=True)
            print("Dati rigenerati con successo da Uploads/ -> Mappe.xlsx & data/provenienza_clienti.json")
            return payload
        except Exception as e:
            print(f"Errore rigenerazione dati da Uploads/: {e}")

    if os.path.exists(json_path):
        try:
            with open(json_path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            print(f"Errore lettura {json_path}: {e}")

    return None


def get_finance_data_json(force_rebuild=False):
    """
    Ensures data/analisi_finanziaria.json is built and up-to-date
    with respect to the four Excel files in Uploads/.
    Returns the JSON payload dict, or None if unavailable.
    """
    uploads_dir = os.path.join(BASE_DIR, "Uploads")
    fin_json_path = os.path.join(BASE_DIR, "data", "analisi_finanziaria.json")
    required_files = [
        os.path.join(uploads_dir, "Dados Floresta I.xlsx"),
        os.path.join(uploads_dir, "Dados Floresta II.xlsx"),
        os.path.join(uploads_dir, "Dados Hotel.xlsx"),
        os.path.join(uploads_dir, "Dados Resort.xlsx"),
    ]
    has_uploads = all(os.path.exists(p) for p in required_files)

    need_rebuild = False
    if has_uploads:
        if force_rebuild or not os.path.exists(fin_json_path):
            need_rebuild = True
        else:
            json_mtime = os.path.getmtime(fin_json_path)
            latest_upload_mtime = max(os.path.getmtime(p) for p in required_files)
            if latest_upload_mtime > json_mtime:
                need_rebuild = True

    if need_rebuild:
        try:
            import build_data
            build_data.build_all(write_files=True)
            print("Dati finanziari rigenerati con successo da Uploads/ -> data/analisi_finanziaria.json")
        except Exception as e:
            print(f"Errore rigenerazione dati finanziari da Uploads/: {e}")

    if os.path.exists(fin_json_path):
        try:
            with open(fin_json_path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            print(f"Errore lettura {fin_json_path}: {e}")

    return None


CONTROLLABLE_VIEWS = [
    "view-mappa",
    "view-clienti",
    "view-canali",
    "view-database",
    "view-fin-sintesi",
    "view-fin-canali-cat",
    "view-fin-geografia",
    "view-fin-cortesie",
    "view-strumenti",
]

PAGE_VISIBILITY_FILE = os.path.join(BASE_DIR, "data", "page_visibility.json")


def get_page_visibility_data():
    """
    Reads data/page_visibility.json and returns normalized visibility state
    for all controllable views.
    """
    visibility = {view_id: True for view_id in CONTROLLABLE_VIEWS}
    updated_at = 0

    if os.path.exists(PAGE_VISIBILITY_FILE):
        try:
            with open(PAGE_VISIBILITY_FILE, "r", encoding="utf-8") as f:
                raw = json.load(f)
            if isinstance(raw, dict):
                raw_vis = raw.get("visibility", raw)
                if isinstance(raw_vis, dict):
                    for view_id in CONTROLLABLE_VIEWS:
                        if view_id in raw_vis:
                            visibility[view_id] = bool(raw_vis[view_id])
                try:
                    updated_at = int(raw.get("updatedAt", 0) or 0)
                except (TypeError, ValueError):
                    updated_at = 0
        except Exception as e:
            print(f"Errore lettura {PAGE_VISIBILITY_FILE}: {e}")

    return {
        "success": True,
        "visibility": visibility,
        "updatedAt": updated_at,
    }


def save_page_visibility_data(visibility_map, updated_at=None):
    """
    Validates and saves page visibility configuration to data/page_visibility.json.
    """
    clean_vis = {view_id: True for view_id in CONTROLLABLE_VIEWS}
    if isinstance(visibility_map, dict):
        for view_id in CONTROLLABLE_VIEWS:
            if view_id in visibility_map:
                clean_vis[view_id] = bool(visibility_map[view_id])

    try:
        ts = int(updated_at) if updated_at is not None else int(datetime.now().timestamp() * 1000)
    except (TypeError, ValueError):
        ts = int(datetime.now().timestamp() * 1000)

    payload = {
        "visibility": clean_vis,
        "updatedAt": ts,
    }

    try:
        os.makedirs(os.path.dirname(PAGE_VISIBILITY_FILE), exist_ok=True)
        with open(PAGE_VISIBILITY_FILE, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
            f.write("\n")
        return {
            "success": True,
            "visibility": clean_vis,
            "updatedAt": ts,
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"Errore salvataggio visibilità pagine: {str(e)}",
        }


USERS_CONFIG_FILE = os.path.join(BASE_DIR, "data", "users_config.json")
PERMISSION_KEYS = ["view", "export", "changePassword", "create", "edit", "delete", "manageUsers"]


def normalize_user_entry(username, raw):
    """
    Normalizes a user account record into the full permissions schema.
    Guarantees primary 'admin' always stays active ADMIN with full permissions.
    """
    uname_clean = str(username or "").strip().lower()
    raw_dict = raw if isinstance(raw, dict) else {}

    role = str(raw_dict.get("role", "USER")).strip().upper()
    if role not in ("ADMIN", "USER"):
        role = "USER"

    status = str(raw_dict.get("status", "active")).strip().lower()
    if status not in ("active", "blocked"):
        status = "active"

    if uname_clean == "admin":
        role = "ADMIN"
        status = "active"

    password = str(raw_dict.get("password", "")).strip()
    raw_perms = raw_dict.get("permissions") if isinstance(raw_dict.get("permissions"), dict) else {}

    if role == "ADMIN":
        perms = {k: True for k in PERMISSION_KEYS}
    else:
        perms = {
            "view": True,
            "export": bool(raw_perms.get("export", True)),
            "changePassword": bool(raw_perms.get("changePassword", True)),
            "create": bool(raw_perms.get("create", False)),
            "edit": bool(raw_perms.get("edit", False)),
            "delete": bool(raw_perms.get("delete", False)),
            "manageUsers": False,
        }

    pwd_changed = bool(raw_dict.get("passwordChangedByUser", False))
    pwd_updated_at = raw_dict.get("passwordUpdatedAt")
    if pwd_updated_at is not None:
        pwd_updated_at = str(pwd_updated_at)

    return {
        "password": password,
        "role": role,
        "status": status,
        "permissions": perms,
        "passwordChangedByUser": pwd_changed,
        "passwordUpdatedAt": pwd_updated_at,
    }


def get_users_config_data():
    """
    Reads data/users_config.json and returns normalized user accounts.
    If missing, returns users=None so the frontend keeps DEFAULT_USERS.
    """
    if not os.path.exists(USERS_CONFIG_FILE):
        return {
            "success": True,
            "users": None,
            "updatedAt": 0,
        }

    try:
        with open(USERS_CONFIG_FILE, "r", encoding="utf-8") as f:
            raw = json.load(f)
        if not isinstance(raw, dict):
            return {"success": True, "users": None, "updatedAt": 0}

        raw_users = raw.get("users")
        if not isinstance(raw_users, dict) or len(raw_users) == 0:
            return {"success": True, "users": None, "updatedAt": 0}

        normalized = {}
        for uname, entry in raw_users.items():
            key = str(uname).strip().lower()
            if not key:
                continue
            normalized[key] = normalize_user_entry(key, entry)

        if "admin" not in normalized:
            normalized["admin"] = normalize_user_entry("admin", {"password": "edo2bia", "role": "ADMIN"})

        try:
            updated_at = int(raw.get("updatedAt", 0) or 0)
        except (TypeError, ValueError):
            updated_at = 0

        return {
            "success": True,
            "users": normalized,
            "updatedAt": updated_at,
        }
    except Exception as e:
        print(f"Errore lettura {USERS_CONFIG_FILE}: {e}")
        return {
            "success": False,
            "error": str(e),
            "users": None,
            "updatedAt": 0,
        }


def save_users_config_data(users_map, updated_at=None):
    """
    Validates and saves users/permissions configuration to data/users_config.json.
    """
    if not isinstance(users_map, dict) or len(users_map) == 0:
        return {
            "success": False,
            "error": "Mappa utenti non valida o vuota.",
        }

    clean_users = {}
    for uname, entry in users_map.items():
        key = str(uname).strip().lower()
        if not key:
            continue
        clean_users[key] = normalize_user_entry(key, entry)

    if "admin" not in clean_users:
        clean_users["admin"] = normalize_user_entry("admin", {"password": "edo2bia", "role": "ADMIN"})
    else:
        clean_users["admin"] = normalize_user_entry("admin", clean_users["admin"])

    try:
        ts = int(updated_at) if updated_at is not None else int(datetime.now().timestamp() * 1000)
    except (TypeError, ValueError):
        ts = int(datetime.now().timestamp() * 1000)

    payload = {
        "users": clean_users,
        "updatedAt": ts,
    }

    try:
        os.makedirs(os.path.dirname(USERS_CONFIG_FILE), exist_ok=True)
        with open(USERS_CONFIG_FILE, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
            f.write("\n")
        return {
            "success": True,
            "users": clean_users,
            "updatedAt": ts,
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"Errore salvataggio utenti: {str(e)}",
        }


_GIT_SYNC_LOCK = threading.Lock()
GITHUB_REPO = "Edoardo1953/DASHBOARD_MAPPE"
SYNCABLE_CONFIG_FILES = {"data/page_visibility.json", "data/users_config.json"}


def sync_files_to_github(rel_paths, commit_msg="Sync configurazione dashboard"):
    """
    Thread-safe git add/commit/push restricted strictly to SYNCABLE_CONFIG_FILES.
    Never stages or commits unrelated workspace files.
    """
    if not os.path.isdir(os.path.join(BASE_DIR, ".git")):
        return {
            "success": False,
            "error": "Repository git non trovato in questa cartella.",
        }

    requested = []
    if isinstance(rel_paths, list):
        for p in rel_paths:
            norm = str(p or "").replace("\\", "/").strip()
            if norm in SYNCABLE_CONFIG_FILES and norm not in requested:
                requested.append(norm)
    if not requested:
        requested = sorted(SYNCABLE_CONFIG_FILES)

    existing = [p for p in requested if os.path.exists(os.path.join(BASE_DIR, p.replace("/", os.sep)))]
    if not existing:
        return {
            "success": False,
            "error": "Nessun file di configurazione trovato da sincronizzare.",
        }

    safe_msg = str(commit_msg or "Sync configurazione dashboard").strip()[:160]

    with _GIT_SYNC_LOCK:
        try:
            subprocess.run(
                ["git", "add", "--", *existing],
                cwd=BASE_DIR,
                check=True,
                capture_output=True,
                text=True,
                timeout=20,
            )

            diff_res = subprocess.run(
                ["git", "diff", "--cached", "--quiet", "--", *existing],
                cwd=BASE_DIR,
                capture_output=True,
                text=True,
                timeout=15,
            )

            if diff_res.returncode == 0:
                return {
                    "success": True,
                    "pushed": False,
                    "files": existing,
                    "message": "Nessuna nuova modifica da pubblicare (già sincronizzato su GitHub).",
                }

            commit_res = subprocess.run(
                ["git", "commit", "-m", safe_msg, "--", *existing],
                cwd=BASE_DIR,
                capture_output=True,
                text=True,
                timeout=25,
            )
            if commit_res.returncode != 0:
                err_txt = (commit_res.stderr or commit_res.stdout or "Errore git commit").strip()
                return {"success": False, "error": err_txt}

            push_res = subprocess.run(
                ["git", "push", "origin", "main"],
                cwd=BASE_DIR,
                capture_output=True,
                text=True,
                timeout=35,
            )
            if push_res.returncode != 0:
                err_txt = (push_res.stderr or push_res.stdout or "Errore git push").strip()
                return {"success": False, "error": err_txt}

            return {
                "success": True,
                "pushed": True,
                "files": existing,
                "message": "Configurazione pubblicata su GitHub!",
            }
        except subprocess.TimeoutExpired:
            return {"success": False, "error": "Timeout durante la sincronizzazione con GitHub."}
        except Exception as e:
            return {"success": False, "error": f"Errore sincronizzazione GitHub: {str(e)}"}


def enrich_and_save_excel(file_path, sheet_name=None):
    """
    Checks the Excel file for any rows where CITTA is present but PAESE, REGIONE, or PROVINCIA are empty.
    Fills in the missing values from CITY_LOOKUP and saves the Excel file directly to disk.
    """
    if not file_path or not os.path.exists(file_path):
        return False
    try:
        wb = openpyxl.load_workbook(file_path)
        sheets_to_check = [sheet_name] if (sheet_name and sheet_name in wb.sheetnames) else wb.sheetnames
        
        country_keywords = ["paese", "stato", "country", "nazione", "state", "nazioni", "stati"]
        region_keywords = ["regione", "region", "regioni", "reg", "distretto", "departement", "departamento", "estado"]
        province_keywords = ["provincia", "prov", "province", "sigla", "county"]
        city_keywords = ["citta", "città", "city", "cidade", "municipio", "comune"]
        
        total_modified = 0
        for sname in sheets_to_check:
            ws = wb[sname]
            header_row_idx = None
            col_c, col_r, col_p, col_city = None, None, None, None
            
            for r_idx, row in enumerate(ws.iter_rows(values_only=True), start=1):
                cells = [str(c).strip().lower() for c in row if c is not None and str(c).strip()]
                if any(any(kw == c or kw in c for kw in city_keywords) for c in cells):
                    header_row_idx = r_idx
                    break
            
            if not header_row_idx:
                continue
                
            for c_idx in range(1, ws.max_column + 1):
                v = ws.cell(row=header_row_idx, column=c_idx).value
                if not v:
                    continue
                v_str = str(v).strip().lower()
                if not col_c and any(kw in v_str for kw in country_keywords):
                    col_c = c_idx
                elif not col_r and any(kw in v_str for kw in region_keywords):
                    col_r = c_idx
                elif not col_p and any(kw in v_str for kw in province_keywords):
                    col_p = c_idx
                elif not col_city and any(kw in v_str for kw in city_keywords):
                    col_city = c_idx
                    
            if not col_city:
                continue
                
            for r_idx in range(header_row_idx + 1, ws.max_row + 1):
                city_val = ws.cell(row=r_idx, column=col_city).value
                if not city_val:
                    continue
                c_norm = normalize_key(city_val)
                geo = CITY_LOOKUP.get(c_norm)
                if geo:
                    match_country, match_region, match_province = geo
                    if col_c:
                        c_cell = ws.cell(row=r_idx, column=col_c)
                        if c_cell.value is None or str(c_cell.value).strip() == "":
                            c_cell.value = match_country
                            total_modified += 1
                    if col_r:
                        r_cell = ws.cell(row=r_idx, column=col_r)
                        if r_cell.value is None or str(r_cell.value).strip() == "":
                            r_cell.value = match_region
                            total_modified += 1
                    if col_p:
                        p_cell = ws.cell(row=r_idx, column=col_p)
                        if p_cell.value is None or str(p_cell.value).strip() == "":
                            p_cell.value = match_province
                            total_modified += 1
                            
        if total_modified > 0:
            wb.save(file_path)
            print(f"Aggiornate {total_modified} celle geografiche e salvato il file Excel: {file_path}")
            return True
    except PermissionError:
        print(f"File Excel aperto da un'altra applicazione, aggiornamento su disco posticipato: {file_path}")
    except Exception as e:
        print(f"Errore arricchimento Excel su disco: {e}")
    return False

def parse_excel_file(file_path, sheet_name=None):
    if not file_path or not os.path.exists(file_path):
        return {
            "success": False,
            "error": f"File non trovato sul Desktop: {file_path or 'Mappe.xlsx'}"
        }

    # Automatically enrich missing Paese, Regione, Provincia from Citta and save to Excel file
    enrich_and_save_excel(file_path, sheet_name)

    try:
        wb = openpyxl.load_workbook(file_path, data_only=True)
        sheets = wb.sheetnames
        
        if sheet_name and sheet_name in sheets:
            ws = wb[sheet_name]
            selected_sheet = sheet_name
        else:
            ws = wb.active
            selected_sheet = ws.title

        rows_data = list(ws.iter_rows(values_only=True))
        if not rows_data:
            return {
                "success": False,
                "error": "Il foglio Excel selezionato è vuoto."
            }

        country_keywords = ["paese", "stato", "country", "nazione", "state", "nazioni", "stati"]
        region_keywords = ["regione", "region", "regioni", "reg", "distretto", "departement", "departamento", "estado"]
        province_keywords = ["provincia", "prov", "province", "sigla", "county"]
        city_keywords = ["citta", "città", "city", "cidade", "municipio", "comune"]
        channel_keywords = ["canali", "canale", "prenotazione", "prenotazioni", "preovenienza", "provenienza", "booking_channel", "channel", "fonte", "tipo", "tipologia", "agenzia", "agency", "origine"]
        hotel_keywords = ["hotel", "struttura", "albergo", "resort", "strutture", "unita", "unità", "proprieta", "proprietà", "stabilimento"]
        year_keywords = ["anno", "year", "exercicio", "esercizio"]
        month_keywords = ["mese", "month", "mes"]
        metric_keywords = ["clienti", "ospiti", "presenze", "pernottamenti", "vendite", "vendita", "valore", "importo", "fatturato", "sales", "revenue", "qta", "quantita", "quantità", "valori", "totale", "total", "%", "percentuale", "quota", "share"]

        best_score = -1
        best_row_idx = 0
        
        for idx, row in enumerate(rows_data):
            if not row:
                continue
            cells = [str(c).strip().lower() for c in row if c is not None and str(c).strip()]
            if len(cells) < 1:
                continue
                
            score = 0
            for c in cells:
                if any(kw == c or kw in c for kw in country_keywords):
                    score += 10
                if any(kw == c or kw in c for kw in region_keywords):
                    score += 10
                if any(kw == c or kw in c for kw in city_keywords):
                    score += 10
                if any(kw == c or kw in c for kw in channel_keywords):
                    score += 8
                if any(kw == c or kw in c for kw in province_keywords):
                    score += 10
                if any(kw == c or kw in c for kw in metric_keywords):
                    score += 8
                if len(c) > 1 and not c.replace('.', '', 1).replace(',', '', 1).isdigit():
                    score += 1
                    
            if score > best_score:
                best_score = score
                best_row_idx = idx

        header_idx = best_row_idx
        raw_headers = rows_data[header_idx]
        
        headers = []
        for i, h in enumerate(raw_headers):
            if h is not None and str(h).strip():
                headers.append((i, str(h).strip()))
            else:
                has_data = any(rows_data[r][i] is not None for r in range(header_idx + 1, min(len(rows_data), header_idx + 50)) if i < len(rows_data[r]))
                if has_data:
                    headers.append((i, f"Colonna_{i+1}"))

        if not headers:
            return {
                "success": False,
                "error": "Nessuna colonna valida identificata nel foglio."
            }

        records = []
        for r_idx in range(header_idx + 1, len(rows_data)):
            row = rows_data[r_idx]
            if not row or all(c is None or str(c).strip() == "" for c in row):
                continue
                
            item = {}
            has_val = False
            for col_idx, col_name in headers:
                if col_idx < len(row):
                    val = row[col_idx]
                    if val is not None:
                        if isinstance(val, str):
                            val = val.strip()
                        item[col_name] = val
                        has_val = True
                    else:
                        item[col_name] = None
                else:
                    item[col_name] = None
            if has_val:
                records.append(item)

        detected = {
            "hotel": None,
            "year": None,
            "month": None,
            "country": None,
            "region": None,
            "province": None,
            "city": None,
            "channel": None,
            "metrics": [],
            "all": [h[1] for h in headers]
        }

        for _, name in headers:
            nl = name.lower()
            if not detected["hotel"] and any(kw == nl or kw in nl for kw in hotel_keywords):
                detected["hotel"] = name
            elif not detected["year"] and any(kw == nl or kw in nl for kw in year_keywords):
                detected["year"] = name
            elif not detected["month"] and any(kw == nl or kw in nl for kw in month_keywords):
                detected["month"] = name
            elif not detected["country"] and any(kw in nl for kw in country_keywords):
                detected["country"] = name
            elif not detected["region"] and any(kw in nl for kw in region_keywords):
                detected["region"] = name
            elif not detected["city"] and any(kw in nl for kw in city_keywords):
                detected["city"] = name
            elif not detected["channel"] and any(kw in nl for kw in channel_keywords):
                detected["channel"] = name
            elif not detected["province"] and any(kw in nl for kw in province_keywords):
                detected["province"] = name

        # Automatic Geographic Enrichment: When CITTA is present, auto-fill missing Country, Region, Province
        c_col = detected["country"] or "PAESE"
        r_col = detected["region"] or "REGIONE"
        p_col = detected["province"] or "PROVINCIA"
        city_col = detected["city"]

        for r in records:
            city_val = r.get(city_col) if city_col else None
            if city_val:
                c_norm = normalize_key(city_val)
                geo_match = CITY_LOOKUP.get(c_norm)
                if geo_match:
                    match_country, match_region, match_province = geo_match
                    if not r.get(c_col) or str(r.get(c_col)).strip() == "":
                        r[c_col] = match_country
                        if not detected["country"]: detected["country"] = c_col
                    if not r.get(r_col) or str(r.get(r_col)).strip() == "":
                        r[r_col] = match_region
                        if not detected["region"]: detected["region"] = r_col
                    if not r.get(p_col) or str(r.get(p_col)).strip() == "":
                        r[p_col] = match_province
                        if not detected["province"]: detected["province"] = p_col

        # Extract distinct hotels if hotel column is detected
        hotels_found = []
        if detected["hotel"]:
            hotels_found = sorted(list(set(str(r[detected["hotel"]]).strip() for r in records if r.get(detected["hotel"]))))

        # Exclude summary/total rows (e.g. bottom total row)
        dim_cols_check = [detected["hotel"], detected["country"], detected["region"], detected["province"]]
        dim_cols_check = [d for d in dim_cols_check if d]
        if dim_cols_check:
            clean_records = []
            for r in records:
                has_dim = any(r.get(d) is not None and str(r.get(d)).strip() != "" for d in dim_cols_check)
                is_total = any(str(v).strip().lower() in ["totale", "total", "somma", "grand total"] for v in r.values() if v is not None and isinstance(v, str))
                if has_dim and not is_total:
                    clean_records.append(r)
            records = clean_records

        # Classify metric columns (excluding dimensions)
        dim_cols = [detected["hotel"], detected["year"], detected["month"], detected["country"], detected["region"], detected["province"]]
        for _, name in headers:
            if name in dim_cols:
                continue
            num_count = 0
            val_count = 0
            for item in records:
                v = item.get(name)
                if v is not None:
                    val_count += 1
                    if isinstance(v, (int, float)):
                        num_count += 1
                    elif isinstance(v, str):
                        try:
                            float(v.replace(',', '.').replace('%', '').strip())
                            num_count += 1
                        except ValueError:
                            pass
            if val_count > 0 and (num_count / val_count >= 0.4):
                detected["metrics"].append(name)

        if not detected["metrics"] and records:
            for _, name in headers:
                if name not in dim_cols:
                    detected["metrics"].append(name)

        last_mod = os.path.getmtime(file_path)
        last_mod_str = datetime.fromtimestamp(last_mod).strftime("%d/%m/%Y %H:%M:%S")

        return {
            "success": True,
            "filename": os.path.basename(file_path),
            "filepath": file_path,
            "last_modified": last_mod_str,
            "sheets": sheets,
            "current_sheet": selected_sheet,
            "detected_columns": detected,
            "hotels": hotels_found,
            "row_count": len(records),
            "data": records
        }

    except PermissionError:
        return {
            "success": False,
            "error": f"Il file '{os.path.basename(file_path)}' è aperto in Excel. Chiudilo e riprova."
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"Errore durante la lettura di Excel: {str(e)}"
        }

def save_map_to_excel(image_bytes, sheet_name=None, custom_path=None):
    file_path = custom_path or get_desktop_excel_path()
    if not file_path or not os.path.exists(file_path):
        return {
            "success": False,
            "error": f"File Excel non trovato sul Desktop: {file_path or 'Mappe.xlsx'}"
        }

    try:
        temp_img_path = os.path.join(BASE_DIR, "temp_map_export.png")
        pil_img = PILImage.open(io.BytesIO(image_bytes))
        
        # Max width 800px for high clarity in Excel
        max_w = 800
        if pil_img.width > max_w:
            ratio = max_w / float(pil_img.width)
            new_h = int(float(pil_img.height) * ratio)
            pil_img = pil_img.resize((max_w, new_h), PILImage.LANCZOS)
            
        pil_img.save(temp_img_path, format="PNG")

        wb = openpyxl.load_workbook(file_path)
        if sheet_name and sheet_name in wb.sheetnames:
            ws = wb[sheet_name]
        else:
            ws = wb.active

        # Find bounds of existing data table
        min_r, max_r, min_c, max_c = None, None, None, None
        for r_idx, row in enumerate(ws.iter_rows(values_only=True), start=1):
            for c_idx, val in enumerate(row, start=1):
                if val is not None and str(val).strip():
                    if min_r is None or r_idx < min_r: min_r = r_idx
                    if max_r is None or r_idx > max_r: max_r = r_idx
                    if min_c is None or c_idx < min_c: min_c = c_idx
                    if max_c is None or c_idx > max_c: max_c = c_idx

        # Calculate position 2 columns to the right of the table
        target_col_idx = (max_c or 6) + 2
        target_row_idx = min_r or 1
        anchor_cell = f"{get_column_letter(target_col_idx)}{target_row_idx}"

        # Clear existing images on sheet
        ws._images = []

        # Insert image
        img = OpenpyxlImage(temp_img_path)
        img.anchor = anchor_cell
        ws.add_image(img)

        wb.save(file_path)

        return {
            "success": True,
            "anchor": anchor_cell,
            "filename": os.path.basename(file_path),
            "message": f"Mappa inserita con successo nel file Excel '{os.path.basename(file_path)}' alla posizione {anchor_cell}!"
        }

    except PermissionError:
        return {
            "success": False,
            "error": f"Il file '{os.path.basename(file_path)}' è attualmente aperto in Microsoft Excel. Chiudi il file Excel sul tuo computer e riprova a cliccare sul pulsante."
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"Errore durante il salvataggio in Excel: {str(e)}"
        }

class MapDashboardHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/data":
            params = urllib.parse.parse_qs(parsed.query)
            sheet = params.get("sheet", [None])[0]
            custom_path = params.get("path", [None])[0]
            force_reload = params.get("reload", ["0"])[0] in ("1", "true", "yes")

            res = None
            if not custom_path:
                json_payload = get_uploads_data_json(force_rebuild=force_reload)
                if json_payload and (not sheet or sheet == json_payload.get("current_sheet")):
                    res = json_payload

            if res is None:
                excel_path = custom_path or get_desktop_excel_path()
                res = parse_excel_file(excel_path, sheet)

            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
            self.end_headers()
            self.wfile.write(json.dumps(res, ensure_ascii=False).encode("utf-8"))
            return

        if parsed.path == "/api/finance":
            params = urllib.parse.parse_qs(parsed.query)
            force_reload = params.get("reload", ["0"])[0] in ("1", "true", "yes")
            fin_payload = get_finance_data_json(force_rebuild=force_reload)
            if fin_payload is None:
                fin_payload = {"success": False, "error": "Dati finanziari non disponibili."}

            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
            self.end_headers()
            self.wfile.write(json.dumps(fin_payload, ensure_ascii=False).encode("utf-8"))
            return

        if parsed.path == "/api/page-visibility":
            vis_payload = get_page_visibility_data()
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
            self.end_headers()
            self.wfile.write(json.dumps(vis_payload, ensure_ascii=False).encode("utf-8"))
            return

        if parsed.path == "/api/users":
            users_payload = get_users_config_data()
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
            self.end_headers()
            self.wfile.write(json.dumps(users_payload, ensure_ascii=False).encode("utf-8"))
            return

        if parsed.path == "/api/github-sync-status":
            status_payload = {
                "success": True,
                "available": os.path.isdir(os.path.join(BASE_DIR, ".git")),
                "repo": GITHUB_REPO,
            }
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
            self.end_headers()
            self.wfile.write(json.dumps(status_payload, ensure_ascii=False).encode("utf-8"))
            return

        if parsed.path == "/api/status":
            excel_path = get_desktop_excel_path()
            status = {
                "running": True,
                "excel_path": excel_path,
                "excel_exists": excel_path is not None and os.path.exists(excel_path)
            }
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(json.dumps(status).encode("utf-8"))
            return

        super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/page-visibility":
            content_length = int(self.headers.get('Content-Length', 0))
            body = self.rfile.read(content_length)
            try:
                data = json.loads(body.decode('utf-8')) if body else {}
                res = save_page_visibility_data(data.get("visibility", {}), data.get("updatedAt"))
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
                self.end_headers()
                self.wfile.write(json.dumps(res, ensure_ascii=False).encode("utf-8"))
            except Exception as e:
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(json.dumps({"success": False, "error": str(e)}).encode("utf-8"))
            return

        if parsed.path == "/api/users":
            content_length = int(self.headers.get('Content-Length', 0))
            body = self.rfile.read(content_length)
            try:
                data = json.loads(body.decode('utf-8')) if body else {}
                res = save_users_config_data(data.get("users"), data.get("updatedAt"))
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
                self.end_headers()
                self.wfile.write(json.dumps(res, ensure_ascii=False).encode("utf-8"))
            except Exception as e:
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(json.dumps({"success": False, "error": str(e)}).encode("utf-8"))
            return

        if parsed.path == "/api/sync-github":
            content_length = int(self.headers.get('Content-Length', 0))
            body = self.rfile.read(content_length)
            try:
                data = json.loads(body.decode('utf-8')) if body else {}
                res = sync_files_to_github(data.get("files"), data.get("message"))
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
                self.end_headers()
                self.wfile.write(json.dumps(res, ensure_ascii=False).encode("utf-8"))
            except Exception as e:
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(json.dumps({"success": False, "error": str(e)}).encode("utf-8"))
            return

        if parsed.path == "/api/export-excel":
            content_length = int(self.headers.get('Content-Length', 0))
            body = self.rfile.read(content_length)
            
            try:
                data = json.loads(body.decode('utf-8'))
                img_data_url = data.get("image_base64", "")
                sheet = data.get("sheet", None)
                custom_path = data.get("path", None)

                if "," in img_data_url:
                    img_data_url = img_data_url.split(",", 1)[1]
                
                img_bytes = base64.b64decode(img_data_url)
                res = save_map_to_excel(img_bytes, sheet, custom_path)
                
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(json.dumps(res, ensure_ascii=False).encode("utf-8"))
            except Exception as e:
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(json.dumps({"success": False, "error": str(e)}).encode("utf-8"))
            return

        super().do_POST()

def open_browser_delayed(url):
    import time
    import subprocess
    time.sleep(0.4)
    try:
        edge_path = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
        chrome_path = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
        if os.path.exists(edge_path):
            subprocess.Popen([edge_path, url])
        elif os.path.exists(chrome_path):
            subprocess.Popen([chrome_path, url])
        else:
            webbrowser.open(url)
    except Exception as e:
        try:
            webbrowser.open(url)
        except Exception:
            pass

def run_server(port=PORT):
    http.server.ThreadingHTTPServer.allow_reuse_address = False
    actual_port = port
    server = None
    for p in range(port, port + 10):
        try:
            server = http.server.ThreadingHTTPServer(("127.0.0.1", p), MapDashboardHandler)
            actual_port = p
            break
        except OSError:
            continue
            
    if not server:
        print(f"Impossibile avviare il server sulle porte {port}-{port+10}")
        return

    url = f"http://127.0.0.1:{actual_port}"
    print(f"==================================================")
    print(f"   DASHBOARD MAPPE HOTEL AVVIATA CON SUCCESSO!    ")
    print(f"==================================================")
    print(f"Indirizzo Web: {url}")
    excel = get_desktop_excel_path()
    if excel:
        print(f"File Excel rilevato: {excel}")
    else:
        print("In attesa di file 'Mappe.xlsx' sul Desktop...")
    print(f"Apertura automatica del browser in corso...")
    print(f"Premi CTRL+C per chiudere la dashboard.")
    print(f"==================================================")
    
    # Browser is managed directly by launcher script or opened on request
    # import threading
    # t = threading.Thread(target=open_browser_delayed, args=(url,), daemon=True)
    # t.start()
        
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nArresto del server.")
        server.server_close()

if __name__ == "__main__":
    p = int(sys.argv[1]) if len(sys.argv) > 1 else PORT
    run_server(p)

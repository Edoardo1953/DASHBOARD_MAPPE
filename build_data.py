"""
ETL pipeline to load, clean, normalize, and aggregate client geographic origin data
from the four real Excel exports inside Uploads/ into:
  - Mappe.xlsx (aggregated, PII-free workbook with 2 sheets)
  - data/provenienza_clienti.json (fast static/API payload)

Never modifies or deletes any file in Uploads/.
Never writes guest names or email addresses into output files.
"""

import datetime
import json
import os
import re
import unicodedata
from collections import Counter, defaultdict
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOADS_DIR = os.path.join(BASE_DIR, "Uploads")
DATA_DIR = os.path.join(BASE_DIR, "data")
OUTPUT_XLSX = os.path.join(BASE_DIR, "Mappe.xlsx")
OUTPUT_JSON = os.path.join(DATA_DIR, "provenienza_clienti.json")
SHEET_MAIN = "Provenienza Clienti"
SHEET_SUMMARY = "Riepilogo Strutture"


def normalize_key(s):
    if s is None:
        return ""
    s = unicodedata.normalize("NFD", str(s)).encode("ascii", "ignore").decode("utf-8")
    return re.sub(r"[^a-z0-9]", "", s.lower())


def normalize_space(s):
    if s is None:
        return ""
    return re.sub(r"\s+", " ", str(s).strip())


# Portuguese / raw country names -> Standardized Italian uppercase
COUNTRY_MAP = {
    "brasil": "BRASILE",
    "brasile": "BRASILE",
    "brazil": "BRASILE",
    "argentina": "ARGENTINA",
    "portugal": "PORTOGALLO",
    "portogallo": "PORTOGALLO",
    "estados unidos": "STATI UNITI",
    "usa": "STATI UNITI",
    "united states": "STATI UNITI",
    "chile": "CILE",
    "cile": "CILE",
    "franca": "FRANCIA",
    "francia": "FRANCIA",
    "france": "FRANCIA",
    "guiana francesa": "FRANCIA",
    "ilha de sao martinho (franca)": "FRANCIA",
    "uruguai": "URUGUAY",
    "uruguay": "URUGUAY",
    "suica": "SVIZZERA",
    "svizzera": "SVIZZERA",
    "italia": "ITALIA",
    "italy": "ITALIA",
    "reino unido": "REGNO UNITO",
    "united kingdom": "REGNO UNITO",
    "alemanha": "GERMANIA",
    "germania": "GERMANIA",
    "espanha": "SPAGNA",
    "spagna": "SPAGNA",
    "paises baixos (holanda)": "PAESI BASSI",
    "paises baixos": "PAESI BASSI",
    "holanda": "PAESI BASSI",
    "paesi bassi": "PAESI BASSI",
    "belgica": "BELGIO",
    "belgio": "BELGIO",
    "canada": "CANADA",
    "noruega": "NORVEGIA",
    "norvegia": "NORVEGIA",
    "israel": "ISRAELE",
    "israele": "ISRAELE",
    "paraguai": "PARAGUAY",
    "paraguay": "PARAGUAY",
    "irlanda": "IRLANDA",
    "australia": "AUSTRALIA",
    "polonia, republica da": "POLONIA",
    "polonia": "POLONIA",
    "luxemburgo": "LUSSEMBURGO",
    "lussemburgo": "LUSSEMBURGO",
    "grecia": "GRECIA",
    "austria": "AUSTRIA",
    "suecia": "SVEZIA",
    "svezia": "SVEZIA",
    "africa do sul": "SUDAFRICA",
    "sudafrica": "SUDAFRICA",
    "kuwait": "KUWAIT",
    "arabia saudita": "ARABIA SAUDITA",
    "mexico": "MESSICO",
    "messico": "MESSICO",
    "emirados arabes unidos": "EMIRATI ARABI UNITI",
    "emirati arabi uniti": "EMIRATI ARABI UNITI",
    "finlandia": "FINLANDIA",
    "eslovaca, republica": "SLOVACCHIA",
    "slovacchia": "SLOVACCHIA",
    "mocambique": "MOZAMBICO",
    "mozambico": "MOZAMBICO",
    "equador": "ECUADOR",
    "ecuador": "ECUADOR",
    "nova zelandia": "NUOVA ZELANDA",
    "nuova zelanda": "NUOVA ZELANDA",
    "peru": "PERU",
    "argelia": "ALGERIA",
    "algeria": "ALGERIA",
    "dinamarca": "DANIMARCA",
    "danimarca": "DANIMARCA",
    "turquia": "TURCHIA",
    "turchia": "TURCHIA",
    "colombia": "COLOMBIA",
    "japao": "GIAPPONE",
    "giappone": "GIAPPONE",
    "china": "CINA",
    "cina": "CINA",
    "russia": "RUSSIA",
}

# Official accented Brazilian states matching geo_data/brazil_states.geojson
BRAZIL_STATE_CANON = {
    "acre": "Acre",
    "ac": "Acre",
    "alagoas": "Alagoas",
    "al": "Alagoas",
    "amazonas": "Amazonas",
    "am": "Amazonas",
    "amapa": "Amapá",
    "ap": "Amapá",
    "bahia": "Bahia",
    "ba": "Bahia",
    "ceara": "Ceará",
    "ce": "Ceará",
    "distritofederal": "Distrito Federal",
    "df": "Distrito Federal",
    "brasilia": "Distrito Federal",
    "espiritosanto": "Espírito Santo",
    "es": "Espírito Santo",
    "goias": "Goiás",
    "go": "Goiás",
    "maranhao": "Maranhão",
    "ma": "Maranhão",
    "minasgerais": "Minas Gerais",
    "mg": "Minas Gerais",
    "matogrossodosul": "Mato Grosso do Sul",
    "ms": "Mato Grosso do Sul",
    "matogrosso": "Mato Grosso",
    "mt": "Mato Grosso",
    "para": "Pará",
    "pa": "Pará",
    "paraiba": "Paraíba",
    "pb": "Paraíba",
    "pernambuco": "Pernambuco",
    "pe": "Pernambuco",
    "piaui": "Piauí",
    "pi": "Piauí",
    "parana": "Paraná",
    "pr": "Paraná",
    "riodejaneiro": "Rio de Janeiro",
    "rj": "Rio de Janeiro",
    "riograndedonorte": "Rio Grande do Norte",
    "rn": "Rio Grande do Norte",
    "rondonia": "Rondônia",
    "ro": "Rondônia",
    "roraima": "Roraima",
    "rr": "Roraima",
    "riograndedosul": "Rio Grande do Sul",
    "rs": "Rio Grande do Sul",
    "santacatarina": "Santa Catarina",
    "sc": "Santa Catarina",
    "sergipe": "Sergipe",
    "se": "Sergipe",
    "saopaulo": "São Paulo",
    "sp": "São Paulo",
    "tocantins": "Tocantins",
    "to": "Tocantins",
}

# Explicit IBGE mapping for all 104 Floresta Brazilian municipalities not in Hotel/Resort lookup
FLORESTA_EXTRA_CITIES = {
    "soledade": "Paraíba",
    "maxaranguape": "Rio Grande do Norte",
    "curvelo": "Minas Gerais",
    "merces": "Minas Gerais",
    "patobranco": "Paraná",
    "brejodossantos": "Paraíba",
    "cacador": "Santa Catarina",
    "viamao": "Rio Grande do Sul",
    "guaruja": "São Paulo",
    "duquedecaxias": "Rio de Janeiro",
    "catanduva": "São Paulo",
    "beberibe": "Ceará",
    "pacaembu": "São Paulo",
    "doutorseveriano": "Rio Grande do Norte",
    "cearamirim": "Rio Grande do Norte",
    "mataraca": "Paraíba",
    "ribeiraodasneves": "Minas Gerais",
    "saoraimundononato": "Piauí",
    "santoaugusto": "Rio Grande do Sul",
    "cruzeiro": "São Paulo",
    "lencoispaulista": "São Paulo",
    "capitaopoco": "Pará",
    "saosebastiaodoparaiso": "Minas Gerais",
    "tacaratu": "Pernambuco",
    "treslagoas": "Mato Grosso do Sul",
    "juazeiro": "Bahia",
    "sertaozinho": "São Paulo",
    "balsas": "Maranhão",
    "terraboa": "Paraná",
    "breves": "Pará",
    "araruna": "Paraíba",
    "botucatu": "São Paulo",
    "picos": "Piauí",
    "santarosa": "Rio Grande do Sul",
    "armacaodosbuzios": "Rio de Janeiro",
    "monteazulpaulista": "São Paulo",
    "timoteo": "Minas Gerais",
    "jandira": "São Paulo",
    "campomourao": "Paraná",
    "realeza": "Paraná",
    "teresopolis": "Rio de Janeiro",
    "vertentes": "Pernambuco",
    "serrabranca": "Paraíba",
    "canguaretama": "Rio Grande do Norte",
    "aguasdaprata": "São Paulo",
    "janauba": "Minas Gerais",
    "ararangua": "Santa Catarina",
    "montealegredosul": "São Paulo",
    "cabreuva": "São Paulo",
    "fraiburgo": "Santa Catarina",
    "condor": "Rio Grande do Sul",
    "tuparetama": "Pernambuco",
    "peruibe": "São Paulo",
    "varzea": "Paraíba",
    "passofundo": "Rio Grande do Sul",
    "pendencias": "Rio Grande do Norte",
    "santoantoniododescoberto": "Goiás",
    "ribeiradopombal": "Bahia",
    "mesquita": "Rio de Janeiro",
    "caucaia": "Ceará",
    "pilar": "Paraíba",
    "trairi": "Ceará",
    "pedra": "Pernambuco",
    "barauna": "Rio Grande do Norte",
    "brumadinho": "Minas Gerais",
    "saomigueldooeste": "Santa Catarina",
    "pauloafonso": "Bahia",
    "taubate": "São Paulo",
    "itaperuna": "Rio de Janeiro",
    "louveira": "São Paulo",
    "floriano": "Piauí",
    "cananeia": "São Paulo",
    "tamboara": "Paraná",
    "itapema": "Santa Catarina",
    "senadorcanedo": "Goiás",
    "engenheirocoelho": "São Paulo",
    "buique": "Pernambuco",
    "costarica": "Mato Grosso do Sul",
    "nossasenhoradasdores": "Sergipe",
    "saotome": "Rio Grande do Norte",
    "florania": "Rio Grande do Norte",
    "ponteselacerda": "Mato Grosso",
    "muriae": "Minas Gerais",
    "medianeira": "Paraná",
    "campolimpopaulista": "São Paulo",
    "araguari": "Minas Gerais",
    "itajai": "Santa Catarina",
    "seara": "Santa Catarina",
    "montealegre": "Rio Grande do Norte",
    "luziania": "Goiás",
    "santarem": "Pará",
    "timbo": "Santa Catarina",
    "rolimdemoura": "Rondônia",
    "fenix": "Paraná",
    "itambe": "Pernambuco",
    "osorio": "Rio Grande do Sul",
    "floresdacunha": "Rio Grande do Sul",
    "posse": "Goiás",
    "carlosbarbosa": "Rio Grande do Sul",
    "arturnogueira": "São Paulo",
    "saojosedemipibu": "Rio Grande do Norte",
    "saoroque": "São Paulo",
    "pinhais": "Paraná",
    "cariacica": "Espírito Santo",
}

# Italian cities -> official region names matching geo_data/italy_regions.geojson
ITALY_CITY_REGION = {
    "roma": "Lazio",
    "rome": "Lazio",
    "frosinone": "Lazio",
    "latina": "Lazio",
    "viterbo": "Lazio",
    "rieti": "Lazio",
    "milano": "Lombardia",
    "milao": "Lombardia",
    "lecco": "Lombardia",
    "castellodibrianza": "Lombardia",
    "brescia": "Lombardia",
    "bergamo": "Lombardia",
    "monza": "Lombardia",
    "como": "Lombardia",
    "pavia": "Lombardia",
    "varese": "Lombardia",
    "cremona": "Lombardia",
    "mantova": "Lombardia",
    "venezia": "Veneto",
    "veneza": "Veneto",
    "padova": "Veneto",
    "padovia": "Veneto",
    "treviso": "Veneto",
    "treuiso": "Veneto",
    "verona": "Veneto",
    "vicenza": "Veneto",
    "rovigo": "Veneto",
    "belluno": "Veneto",
    "modena": "Emilia-Romagna",
    "bologna": "Emilia-Romagna",
    "parma": "Emilia-Romagna",
    "reggioemilia": "Emilia-Romagna",
    "ravenna": "Emilia-Romagna",
    "rimini": "Emilia-Romagna",
    "ferrara": "Emilia-Romagna",
    "piacenza": "Emilia-Romagna",
    "forli": "Emilia-Romagna",
    "cesena": "Emilia-Romagna",
    "firenze": "Toscana",
    "florence": "Toscana",
    "pisa": "Toscana",
    "lucca": "Toscana",
    "prato": "Toscana",
    "livorno": "Toscana",
    "arezzo": "Toscana",
    "siena": "Toscana",
    "pistoia": "Toscana",
    "torino": "Piemonte",
    "barbaresco": "Piemonte",
    "novara": "Piemonte",
    "alessandria": "Piemonte",
    "asti": "Piemonte",
    "cuneo": "Piemonte",
    "napoli": "Campania",
    "salerno": "Campania",
    "caserta": "Campania",
    "avellino": "Campania",
    "gallipoli": "Puglia",
    "bari": "Puglia",
    "lecce": "Puglia",
    "taranto": "Puglia",
    "foggia": "Puglia",
    "pesaro": "Marche",
    "ancona": "Marche",
    "ancoma": "Marche",
    "macerata": "Marche",
    "santielpidio": "Marche",
    "santelpidio": "Marche",
    "terzodiaquileia": "Friuli-Venezia Giulia",
    "trieste": "Friuli-Venezia Giulia",
    "udine": "Friuli-Venezia Giulia",
    "pordenone": "Friuli-Venezia Giulia",
    "bolzano": "Trentino-Alto Adige/Südtirol",
    "trento": "Trentino-Alto Adige/Südtirol",
    "genova": "Liguria",
    "laspezia": "Liguria",
    "savona": "Liguria",
    "imperia": "Liguria",
    "palermo": "Sicilia",
    "catania": "Sicilia",
    "messina": "Sicilia",
    "siracusa": "Sicilia",
    "trapani": "Sicilia",
    "cagliari": "Sardegna",
    "sassari": "Sardegna",
    "perugia": "Umbria",
    "terni": "Umbria",
    "pescara": "Abruzzo",
    "laquila": "Abruzzo",
    "reggiocalabria": "Calabria",
}

# USA cities/states -> official state names matching geo_data/usa_states.geojson
USA_CITY_STATE = {
    "newyork": "New York",
    "novayork": "New York",
    "suffern": "New York",
    "brooklyn": "New York",
    "miami": "Florida",
    "kissimmee": "Florida",
    "orlando": "Florida",
    "florida": "Florida",
    "tampa": "Florida",
    "ganesville": "Florida",
    "gainesville": "Florida",
    "fortlauderdale": "Florida",
    "california": "California",
    "ranchosantamargarita": "California",
    "losangeles": "California",
    "sanfrancisco": "California",
    "sandiego": "California",
    "tiburon": "California",
    "rocklin": "California",
    "massachusetts": "Massachusetts",
    "stoneham": "Massachusetts",
    "boston": "Massachusetts",
    "texas": "Texas",
    "houston": "Texas",
    "dallas": "Texas",
    "austin": "Texas",
    "charlotte": "North Carolina",
    "northcarolina": "North Carolina",
    "boulder": "Colorado",
    "denver": "Colorado",
    "colorado": "Colorado",
    "winnetka": "Illinois",
    "winnetica": "Illinois",
    "chicago": "Illinois",
    "illinois": "Illinois",
    "cincinnati": "Ohio",
    "columbus": "Ohio",
    "ohio": "Ohio",
    "atlanta": "Georgia",
    "georgia": "Georgia",
    "utah": "Utah",
    "saltlakecity": "Utah",
    "cheshire": "Connecticut",
    "connecticut": "Connecticut",
    "bettendorf": "Iowa",
    "iowa": "Iowa",
    "brunswick": "Maine",
    "maine": "Maine",
    "seattle": "Washington",
    "washington": "Washington",
    "washingtondc": "District of Columbia",
    "lasvegas": "Nevada",
    "nevada": "Nevada",
    "phoenix": "Arizona",
    "arizona": "Arizona",
    "philadelphia": "Pennsylvania",
    "pennsylvania": "Pennsylvania",
    "newjersey": "New Jersey",
    "virginia": "Virginia",
    "michigan": "Michigan",
    "detroit": "Michigan",
    "minneapolis": "Minnesota",
    "minnesota": "Minnesota",
}

# Valid national email TLDs -> Italian country name (strictly excluding typo TLDs)
VALID_TLD_COUNTRY = {
    "br": "BRASILE",
    "ar": "ARGENTINA",
    "pt": "PORTOGALLO",
    "cl": "CILE",
    "fr": "FRANCIA",
    "it": "ITALIA",
    "de": "GERMANIA",
    "uk": "REGNO UNITO",
    "ch": "SVIZZERA",
    "uy": "URUGUAY",
    "lu": "LUSSEMBURGO",
    "nl": "PAESI BASSI",
    "no": "NORVEGIA",
    "es": "SPAGNA",
    "be": "BELGIO",
    "au": "AUSTRALIA",
    "at": "AUSTRIA",
    "tr": "TURCHIA",
    "mx": "MESSICO",
    "py": "PARAGUAY",
    "pe": "PERU",
    "co": "COLOMBIA",
    "se": "SVEZIA",
    "dk": "DANIMARCA",
    "fi": "FINLANDIA",
    "ie": "IRLANDA",
    "pl": "POLONIA",
    "il": "ISRAELE",
    "ca": "CANADA",
    "jp": "GIAPPONE",
    "nz": "NUOVA ZELANDA",
    "gr": "GRECIA",
}

# Canonical accented city display names for common cities that appear unaccented in Hotel/Resort
COMMON_CITY_DISPLAY = {
    "saopaulo": "São Paulo",
    "joaopessoa": "João Pessoa",
    "brasilia": "Brasília",
    "goiania": "Goiânia",
    "maceio": "Maceió",
    "florianopolis": "Florianópolis",
    "belem": "Belém",
    "niteroi": "Niterói",
    "cuiaba": "Cuiabá",
    "mossoro": "Mossoró",
    "jundiai": "Jundiaí",
    "jaboataodosguararapes": "Jaboatão dos Guararapes",
    "saoluis": "São Luís",
    "ribeiraopreto": "Ribeirão Preto",
    "uberlandia": "Uberlândia",
    "vitoria": "Vitória",
    "pacaja": "Pacajá",
    "tailandia": "Tailândia",
    "acu": "Açu",
    "assucion": "Asunción",
    "santanadeparnaiba": "Santana de Parnaíba",
    "macapa": "Macapá",
    "petropolis": "Petrópolis",
    "jaraguadosul": "Jaraguá do Sul",
    "saojosedoscampos": "São José dos Campos",
    "saobernardodocampo": "São Bernardo do Campo",
    "saocaetanodosul": "São Caetano do Sul",
    "santoandre": "Santo André",
    "taubate": "Taubaté",
    "saojosedoriopreto": "São José do Rio Preto",
    "marilia": "Marília",
    "fozdoiguacu": "Foz do Iguaçu",
    "maringa": "Maringá",
    "guaratingueta": "Guaratinguetá",
    "araquari": "Araquari",
    "juazeirodonorte": "Juazeiro do Norte",
    "saogoncalo": "São Gonçalo",
    "novaiguacu": "Nova Iguaçu",
    "gravata": "Gravatá",
    "patosdeminas": "Patos de Minas",
    "milao": "Milano",
    "rome": "Roma",
    "veneza": "Venezia",
    "padovia": "Padova",
    "treuiso": "Treviso",
    "ancoma": "Ancona",
    "florence": "Firenze",
    "novayork": "New York",
}


def canonicalize_country(raw_pais):
    if not raw_pais:
        return ""
    s = normalize_space(raw_pais).lower()
    if s in COUNTRY_MAP:
        return COUNTRY_MAP[s]
    s_ascii = unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode("utf-8")
    if s_ascii in COUNTRY_MAP:
        return COUNTRY_MAP[s_ascii]
    return ""


def canonicalize_br_state(raw_estado):
    if not raw_estado:
        return ""
    k = normalize_key(raw_estado)
    return BRAZIL_STATE_CANON.get(k, "")


def canonicalize_channel(raw_ch):
    if not raw_ch:
        return "NON SPECIFICATO"
    ch = normalize_space(raw_ch).upper()
    if not ch or ch in ("-", "NONE", "NULL", "N/D"):
        return "NON SPECIFICATO"
    if (
        "PARTICULAR" in ch
        or "MOTOR DE RESERVAS" in ch
        or "BALCÃO" in ch
        or "BALCAO" in ch
        or "PRIVAT" in ch
        or "DIRET" in ch
        or "DIRECT" in ch
        or "WALK" in ch
    ):
        return "PRIVATI"
    if "BOOKING" in ch:
        return "BOOKING.COM"
    if "EXPEDIA" in ch:
        return "EXPEDIA"
    if ch.startswith("CVC"):
        return "CVC"
    if ch.startswith("DECOLAR"):
        return "DECOLAR"
    if ch.startswith("ITAPARICA"):
        return "ITAPARICA TOUR OPERATOR"
    if ch.startswith("TOURMED"):
        return "TOURMED"
    if ch.startswith("ORINTER"):
        return "ORINTER"
    if ch.startswith("ATS VIAGENS") or ch == "AZUL VIAGENS":
        return "AZUL VIAGENS / ATS"
    if ch.startswith("LDS OPERADORA"):
        return "LDS OPERADORA"
    if ch in ("B.M TOUR", "B.M_TOUR"):
        return "B.M TOUR"
    if ch.startswith("TBO HOLIDAYS"):
        return "TBO HOLIDAYS"
    if ch.startswith("VIA CAPI"):
        return "VIA CAPI"
    if ch.startswith("TRAVELTINO"):
        return "TRAVELTINO"
    if "SOLFERIAS" in ch:
        return "SOLFERIAS"
    return ch


def infer_country_from_email_or_agency(email, agency):
    """Deduce country for Floresta rows that have no city."""
    if email:
        em = str(email).strip().lower()
        if "@" in em:
            dom = em.split("@")[-1].strip()
            # Ignore generic/OTA relay domains
            if dom not in (
                "guest.booking.com",
                "m.expediapartnercentral.com",
                "gmail.com",
                "hotmail.com",
                "yahoo.com",
                "outlook.com",
                "icloud.com",
                "live.com",
                "me.com",
                "mac.com",
                "aol.com",
                "gmai.com",
            ):
                parts = dom.split(".")
                if len(parts) >= 2 and len(parts[-1]) == 2:
                    tld = parts[-1]
                    if tld in VALID_TLD_COUNTRY:
                        return VALID_TLD_COUNTRY[tld]

    if agency:
        ag = normalize_space(agency).upper()
        if ag.endswith("- AR") or " - AR " in ag:
            return "ARGENTINA"
        if ag.endswith("- CL") or " - CL " in ag:
            return "CILE"
        if ag.endswith("- UY") or " - UY " in ag:
            return "URUGUAY"
        if ag.endswith("- ES") or " - ES " in ag or "- ES (" in ag:
            return "SPAGNA"
        if ag.endswith("- MX") or " - MX " in ag or "- MX (" in ag:
            return "MESSICO"
        if "SOLFERIAS" in ag:
            return "PORTOGALLO"
        if "CVC" in ag:
            return ""  # CVC sells mostly BR, leave unspecified rather than guess city/state
    return ""


def parse_date(val):
    if isinstance(val, datetime.datetime):
        return val.date()
    if isinstance(val, datetime.date):
        return val
    if isinstance(val, str):
        s = val.strip()
        if not s:
            return None
        for fmt in ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y"):
            try:
                return datetime.datetime.strptime(s[:10], fmt).date()
            except ValueError:
                continue
    return None


def safe_int(val, default=0):
    if val is None or val == "":
        return default
    if isinstance(val, (int, float)):
        return int(round(val))
    try:
        return int(round(float(str(val).replace(",", ".").strip())))
    except ValueError:
        return default


def read_sheet_dicts(filepath):
    wb = openpyxl.load_workbook(filepath, data_only=True, read_only=True)
    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    wb.close()
    if not rows:
        return []
    headers = [normalize_space(h) if h is not None else f"Col_{i}" for i, h in enumerate(rows[0])]
    records = []
    for r in rows[1:]:
        if not r or all(x is None or str(x).strip() == "" for x in r):
            continue
        records.append(dict(zip(headers, r)))
    return records


def smart_title_city(raw_city):
    s = normalize_space(raw_city)
    if not s:
        return ""
    if s.isupper():
        small = {"de", "da", "do", "dos", "das", "e", "di", "del", "della", "la", "le", "of", "the"}
        words = s.lower().split()
        out = []
        for idx, w in enumerate(words):
            if idx > 0 and w in small:
                out.append(w)
            else:
                out.append(w.capitalize())
        return " ".join(out)
    return s


def build_all(write_files=True):
    f_floresta1 = os.path.join(UPLOADS_DIR, "Dados Floresta I.xlsx")
    f_floresta2 = os.path.join(UPLOADS_DIR, "Dados Floresta II.xlsx")
    f_hotel = os.path.join(UPLOADS_DIR, "Dados Hotel.xlsx")
    f_resort = os.path.join(UPLOADS_DIR, "Dados Resort.xlsx")

    for p in (f_floresta1, f_floresta2, f_hotel, f_resort):
        if not os.path.exists(p):
            raise FileNotFoundError(f"Missing required Excel file: {p}")

    # Load all 4 files
    hotel_raw = read_sheet_dicts(f_hotel)
    resort_raw = read_sheet_dicts(f_resort)
    floresta1_raw = read_sheet_dicts(f_floresta1)
    floresta2_raw = read_sheet_dicts(f_floresta2)

    # Build city display map (prefer properly accented names from Floresta)
    city_display_map = dict(COMMON_CITY_DISPLAY)
    for row in floresta1_raw + floresta2_raw:
        c = normalize_space(row.get("Cidade hóspede principal"))
        if c:
            k = normalize_key(c)
            if k not in city_display_map:
                city_display_map[k] = c
            else:
                # Prefer version with accents if current has none
                cur = city_display_map[k]
                has_acc_new = any(ord(ch) > 127 for ch in c)
                has_acc_cur = any(ord(ch) > 127 for ch in cur)
                if has_acc_new and not has_acc_cur:
                    city_display_map[k] = c

    # Build city -> (PAESE, REGIONE) lookup from Hotel + Resort (excluding AFEGANISTAO)
    city_geo_counter = defaultdict(Counter)
    for row in hotel_raw + resort_raw:
        raw_p = normalize_space(row.get("Pais"))
        if not raw_p or raw_p.upper() == "AFEGANISTAO":
            continue
        paese = canonicalize_country(raw_p)
        if not paese:
            continue
        raw_c = normalize_space(row.get("Cidade"))
        if not raw_c:
            continue
        ck = normalize_key(raw_c)
        if not ck:
            continue
        reg = canonicalize_br_state(row.get("Estado")) if paese == "BRASILE" else ""
        city_geo_counter[ck][(paese, reg)] += 1

    city_lookup = {ck: cnt.most_common(1)[0][0] for ck, cnt in city_geo_counter.items()}

    def format_city(raw_city):
        c = normalize_space(raw_city)
        if not c:
            return ""
        ck = normalize_key(c)
        if ck in city_display_map:
            return city_display_map[ck]
        return smart_title_city(c)

    def normalize_hotel_resort_row(row, default_hotel, is_resort=False):
        dt_in = parse_date(row.get("Data Chegada Prevista"))
        dt_out = parse_date(row.get("Data Partida Prevista"))
        if not dt_in:
            return None
        anno = dt_in.year
        mese = dt_in.month

        if is_resort:
            hotel = default_hotel
        else:
            tipo_uh = normalize_space(row.get("Tipo de UH")).upper()
            hotel = "SOMBRA VILLAS" if tipo_uh == "SOMBRA VILLAS" else "SOMBRA HOTEL"

        raw_pais = normalize_space(row.get("Pais"))
        raw_estado = normalize_space(row.get("Estado"))
        raw_city = normalize_space(row.get("Cidade"))

        # Fix AFEGANISTAO PMS default bug
        br_state = canonicalize_br_state(raw_estado)
        if raw_pais.upper() == "AFEGANISTAO":
            if br_state:
                paese = "BRASILE"
            elif "CHAUX-DE-FONDS" in raw_city.upper() or "CHAUX DE FONDS" in raw_city.upper():
                paese = "SVIZZERA"
                raw_city = "La Chaux-de-Fonds"
            else:
                paese = ""
        else:
            paese = canonicalize_country(raw_pais)

        # Fallback: infer Brasil if Brazilian state is present and country missing
        if not paese and br_state:
            paese = "BRASILE"

        # Determine region/state
        ck = normalize_key(raw_city)
        if paese == "BRASILE":
            regione = br_state or FLORESTA_EXTRA_CITIES.get(ck, "")
            if not regione and ck in city_lookup and city_lookup[ck][0] == "BRASILE":
                regione = city_lookup[ck][1]
        elif paese == "ITALIA":
            regione = ITALY_CITY_REGION.get(ck, "")
        elif paese == "STATI UNITI":
            regione = USA_CITY_STATE.get(ck, "")
        else:
            regione = ""

        citta = format_city(raw_city)
        canale = canonicalize_channel(row.get("Cliente"))

        adt = safe_int(row.get("Qtd Adt"), 0)
        cri = safe_int(row.get("Qtd Cri"), 0)
        clienti = adt + cri
        if is_resort:
            notti = safe_int(row.get("Room Nights"), 0)
            if notti <= 0 and dt_out:
                notti = max(1, (dt_out - dt_in).days)
        else:
            notti = max(1, (dt_out - dt_in).days) if dt_out else 1

        return {
            "ANNO": anno,
            "MESE": mese,
            "HOTEL": hotel,
            "PAESE": paese,
            "REGIONE": regione,
            "CITTA": citta,
            "CANALI PRENOTAZIONE": canale,
            "CLIENTI": clienti,
            "PRENOTAZIONI": 1,
            "NOTTI": notti,
        }

    normalized = []
    unmapped_floresta_cities = Counter()

    # 1. Process Hotel + Villas
    for row in hotel_raw:
        rec = normalize_hotel_resort_row(row, "SOMBRA HOTEL", is_resort=False)
        if rec:
            normalized.append(rec)

    # 2. Process Resort
    for row in resort_raw:
        rec = normalize_hotel_resort_row(row, "SOMBRA RESORT", is_resort=True)
        if rec:
            normalized.append(rec)

    # 3. Process Floresta I + II with deduplication
    seen_floresta = set()
    floresta_dupes = 0
    for row in floresta1_raw + floresta2_raw:
        dt_in = parse_date(row.get("Check-in"))
        if not dt_in:
            continue
        apt = normalize_space(row.get("Apartamento"))
        ospiti = normalize_space(row.get("Hóspedes do apartamento")).upper()
        dedup_key = (dt_in.isoformat(), apt, ospiti)
        if dedup_key in seen_floresta:
            floresta_dupes += 1
            continue
        seen_floresta.add(dedup_key)

        raw_city = normalize_space(row.get("Cidade hóspede principal"))
        email = normalize_space(row.get("E-mail hóspede principal"))
        agency = normalize_space(row.get("Empresa / agência de viagem / tmc / ota"))

        ck = normalize_key(raw_city)
        paese = ""
        regione = ""
        citta = ""

        if ck:
            if ck in FLORESTA_EXTRA_CITIES:
                paese = "BRASILE"
                regione = FLORESTA_EXTRA_CITIES[ck]
            elif ck in city_lookup:
                paese, regione = city_lookup[ck]
                if paese == "BRASILE" and not regione:
                    regione = FLORESTA_EXTRA_CITIES.get(ck, "")
            else:
                unmapped_floresta_cities[raw_city] += 1
                paese = infer_country_from_email_or_agency(email, agency)
            citta = format_city(raw_city)
        else:
            paese = infer_country_from_email_or_agency(email, agency)

        adt = safe_int(row.get("Adulto"), 0)
        cri = safe_int(row.get("Criança"), 0)
        clienti = adt + cri
        notti = safe_int(row.get("Qtd. Diárias"), 0)
        if notti <= 0:
            dt_out = parse_date(row.get("Check-out"))
            notti = max(1, (dt_out - dt_in).days) if dt_out else 1

        normalized.append({
            "ANNO": dt_in.year,
            "MESE": dt_in.month,
            "HOTEL": "SOMBRA FLORESTA",
            "PAESE": paese,
            "REGIONE": regione,
            "CITTA": citta,
            "CANALI PRENOTAZIONE": canonicalize_channel(agency),
            "CLIENTI": clienti,
            "PRENOTAZIONI": 1,
            "NOTTI": notti,
        })

    # 4. Aggregate strictly without PII
    agg = {}
    for rec in normalized:
        key = (
            rec["ANNO"],
            rec["MESE"],
            rec["HOTEL"],
            rec["PAESE"],
            rec["REGIONE"],
            rec["CITTA"],
            rec["CANALI PRENOTAZIONE"],
        )
        if key not in agg:
            agg[key] = [0, 0, 0]
        agg[key][0] += rec["CLIENTI"]
        agg[key][1] += rec["PRENOTAZIONI"]
        agg[key][2] += rec["NOTTI"]

    headers = [
        "ANNO",
        "MESE",
        "HOTEL",
        "PAESE",
        "REGIONE",
        "CITTA",
        "CANALI PRENOTAZIONE",
        "CLIENTI",
        "PRENOTAZIONI",
        "NOTTI",
    ]

    records = []
    for key, (clienti, pren, notti) in agg.items():
        anno, mese, hotel, paese, regione, citta, canale = key
        records.append({
            "ANNO": anno,
            "MESE": mese,
            "HOTEL": hotel,
            "PAESE": paese or None,
            "REGIONE": regione or None,
            "CITTA": citta or None,
            "CANALI PRENOTAZIONE": canale,
            "CLIENTI": clienti,
            "PRENOTAZIONI": pren,
            "NOTTI": notti,
        })

    # Sort descending by (ANNO, MESE, CLIENTI)
    records.sort(key=lambda r: (r["ANNO"], r["MESE"], r["CLIENTI"]), reverse=True)

    hotels_found = sorted({r["HOTEL"] for r in records})

    now_str = datetime.datetime.now().strftime("%d/%m/%Y %H:%M:%S")
    payload = {
        "success": True,
        "filename": "Mappe.xlsx (da Uploads)",
        "filepath": OUTPUT_XLSX,
        "last_modified": now_str,
        "sheets": [SHEET_MAIN, SHEET_SUMMARY],
        "current_sheet": SHEET_MAIN,
        "detected_columns": {
            "hotel": "HOTEL",
            "year": "ANNO",
            "month": "MESE",
            "country": "PAESE",
            "region": "REGIONE",
            "province": None,
            "city": "CITTA",
            "channel": "CANALI PRENOTAZIONE",
            "metrics": ["CLIENTI", "PRENOTAZIONI", "NOTTI"],
            "all": headers,
        },
        "hotels": hotels_found,
        "row_count": len(records),
        "data": records,
    }

    if write_files:
        os.makedirs(DATA_DIR, exist_ok=True)
        with open(OUTPUT_JSON, "w", encoding="utf-8") as jf:
            json.dump(payload, jf, ensure_ascii=False, separators=(",", ":"))

        # Write Mappe.xlsx with Sheet 1 (Provenienza Clienti) & Sheet 2 (Riepilogo Strutture)
        wb = openpyxl.Workbook()
        ws_main = wb.active
        ws_main.title = SHEET_MAIN
        ws_main.append(headers)

        header_fill = PatternFill(start_color="083361", end_color="083361", fill_type="solid")
        header_font = Font(color="FFFFFF", bold=True)
        for col_idx in range(1, len(headers) + 1):
            cell = ws_main.cell(row=1, column=col_idx)
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center")

        for r in records:
            ws_main.append([r[h] for h in headers])

        col_widths = [8, 7, 18, 20, 22, 24, 28, 11, 14, 10]
        for idx, w in enumerate(col_widths, start=1):
            ws_main.column_dimensions[get_column_letter(idx)].width = w
        ws_main.auto_filter.ref = f"A1:{get_column_letter(len(headers))}{len(records) + 1}"
        ws_main.freeze_panes = "A2"

        # Sheet 2: Riepilogo Strutture
        ws_sum = wb.create_sheet(title=SHEET_SUMMARY)
        ws_sum.append(["RIEPILOGO PER STRUTTURA E ANNO"])
        ws_sum.cell(1, 1).font = Font(bold=True, size=13, color="083361")
        ws_sum.append(["HOTEL", "ANNO", "PRENOTAZIONI", "OSPITI (CLIENTI)", "NOTTI"])
        for col_idx in range(1, 6):
            cell = ws_sum.cell(2, col_idx)
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center")

        sum_by_hotel_year = defaultdict(lambda: [0, 0, 0])
        sum_by_country = defaultdict(lambda: [0, 0, 0])
        sum_by_br_state = defaultdict(lambda: [0, 0, 0])
        for r in records:
            hy = (r["HOTEL"], r["ANNO"])
            sum_by_hotel_year[hy][0] += r["PRENOTAZIONI"]
            sum_by_hotel_year[hy][1] += r["CLIENTI"]
            sum_by_hotel_year[hy][2] += r["NOTTI"]
            pk = r["PAESE"] or "Non indicato"
            sum_by_country[pk][0] += r["PRENOTAZIONI"]
            sum_by_country[pk][1] += r["CLIENTI"]
            sum_by_country[pk][2] += r["NOTTI"]
            if r["PAESE"] == "BRASILE":
                sk = r["REGIONE"] or "Non indicato"
                sum_by_br_state[sk][0] += r["PRENOTAZIONI"]
                sum_by_br_state[sk][1] += r["CLIENTI"]
                sum_by_br_state[sk][2] += r["NOTTI"]

        for (h, y), (p, c, n) in sorted(sum_by_hotel_year.items()):
            ws_sum.append([h, y, p, c, n])

        ws_sum.append([])
        ws_sum.append(["RIEPILOGO PER PAESE"])
        ws_sum.cell(ws_sum.max_row, 1).font = Font(bold=True, size=12, color="083361")
        ws_sum.append(["PAESE", "PRENOTAZIONI", "OSPITI (CLIENTI)", "NOTTI"])
        hdr_row = ws_sum.max_row
        for col_idx in range(1, 5):
            cell = ws_sum.cell(hdr_row, col_idx)
            cell.fill = header_fill
            cell.font = header_font
        for pk, (p, c, n) in sorted(sum_by_country.items(), key=lambda x: -x[1][1]):
            ws_sum.append([pk, p, c, n])

        ws_sum.append([])
        ws_sum.append(["RIEPILOGO BRASILE PER STATO (UF)"])
        ws_sum.cell(ws_sum.max_row, 1).font = Font(bold=True, size=12, color="083361")
        ws_sum.append(["STATO BRASILE", "PRENOTAZIONI", "OSPITI (CLIENTI)", "NOTTI"])
        hdr_row = ws_sum.max_row
        for col_idx in range(1, 5):
            cell = ws_sum.cell(hdr_row, col_idx)
            cell.fill = header_fill
            cell.font = header_font
        for sk, (p, c, n) in sorted(sum_by_br_state.items(), key=lambda x: -x[1][1]):
            ws_sum.append([sk, p, c, n])

        for idx, w in enumerate([26, 12, 16, 18, 12], start=1):
            ws_sum.column_dimensions[get_column_letter(idx)].width = w

        wb.save(OUTPUT_XLSX)

    stats = {
        "floresta_duplicates_removed": floresta_dupes,
        "total_raw_deduplicated": len(normalized),
        "total_aggregated_rows": len(records),
        "unmapped_floresta_cities": dict(unmapped_floresta_cities),
        "by_hotel": {
            h: {
                "prenotazioni": sum(r["PRENOTAZIONI"] for r in records if r["HOTEL"] == h),
                "clienti": sum(r["CLIENTI"] for r in records if r["HOTEL"] == h),
                "notti": sum(r["NOTTI"] for r in records if r["HOTEL"] == h),
            }
            for h in hotels_found
        },
        "by_year": {
            y: {
                "prenotazioni": sum(r["PRENOTAZIONI"] for r in records if r["ANNO"] == y),
                "clienti": sum(r["CLIENTI"] for r in records if r["ANNO"] == y),
            }
            for y in sorted({r["ANNO"] for r in records})
        },
        "countries": sorted({r["PAESE"] for r in records if r["PAESE"]}),
        "br_states": sorted({r["REGIONE"] for r in records if r["PAESE"] == "BRASILE" and r["REGIONE"]}),
        "no_country_clienti": sum(r["CLIENTI"] for r in records if not r["PAESE"]),
        "total_clienti": sum(r["CLIENTI"] for r in records),
    }
    return payload, stats


if __name__ == "__main__":
    payload, stats = build_all(write_files=True)
    print("ETL completed successfully!")
    print(f"  Output Excel : {OUTPUT_XLSX}")
    print(f"  Output JSON  : {OUTPUT_JSON}")
    print(f"  Floresta dupes removed : {stats['floresta_duplicates_removed']}")
    print(f"  Total deduplicated rows: {stats['total_raw_deduplicated']}")
    print(f"  Total aggregated rows  : {stats['total_aggregated_rows']}")
    print(f"  Total guests (CLIENTI) : {stats['total_clienti']}")
    print(f"  Guests without country : {stats['no_country_clienti']}")
    print(f"  Unmapped Floresta cities: {stats['unmapped_floresta_cities']}")
    print("\nBy Hotel:")
    for h, s in stats["by_hotel"].items():
        print(f"  {h:18s} | pren={s['prenotazioni']:5d} | clienti={s['clienti']:6d} | notti={s['notti']:6d}")
    print("\nBy Year:")
    for y, s in stats["by_year"].items():
        print(f"  {y} | pren={s['prenotazioni']:5d} | clienti={s['clienti']:6d}")
    print(f"\nCountries ({len(stats['countries'])}): {stats['countries']}")
    print(f"Brazil States ({len(stats['br_states'])}): {stats['br_states']}")

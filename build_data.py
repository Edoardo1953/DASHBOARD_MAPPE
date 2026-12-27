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
OUTPUT_FIN_JSON = os.path.join(DATA_DIR, "analisi_finanziaria.json")
SHEET_MAIN = "Provenienza Clienti"
SHEET_SUMMARY = "Riepilogo Strutture"
SHEET_FIN_SUMMARY = "Riepilogo Finanziario"

# Official Brazilian UF code + Macro-Region for all 27 canonical state names
BRAZIL_UF_META = {
    "Acre": ("AC", "Norte"),
    "Alagoas": ("AL", "Nordeste"),
    "Amapá": ("AP", "Norte"),
    "Amazonas": ("AM", "Norte"),
    "Bahia": ("BA", "Nordeste"),
    "Ceará": ("CE", "Nordeste"),
    "Distrito Federal": ("DF", "Centro-Oeste"),
    "Espírito Santo": ("ES", "Sudeste"),
    "Goiás": ("GO", "Centro-Oeste"),
    "Maranhão": ("MA", "Nordeste"),
    "Mato Grosso": ("MT", "Centro-Oeste"),
    "Mato Grosso do Sul": ("MS", "Centro-Oeste"),
    "Minas Gerais": ("MG", "Sudeste"),
    "Pará": ("PA", "Norte"),
    "Paraíba": ("PB", "Nordeste"),
    "Paraná": ("PR", "Sul"),
    "Pernambuco": ("PE", "Nordeste"),
    "Piauí": ("PI", "Nordeste"),
    "Rio de Janeiro": ("RJ", "Sudeste"),
    "Rio Grande do Norte": ("RN", "Nordeste"),
    "Rio Grande do Sul": ("RS", "Sul"),
    "Rondônia": ("RO", "Norte"),
    "Roraima": ("RR", "Norte"),
    "Santa Catarina": ("SC", "Sul"),
    "Sergipe": ("SE", "Nordeste"),
    "São Paulo": ("SP", "Sudeste"),
    "Tocantins": ("TO", "Norte"),
}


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


def split_nights_by_competenza(dt_in, notti):
    """
    Splits a stay starting at dt_in with `notti` nights into ordered
    (year, month, slice_nights) tuples on an accrual basis (per competenza).
    Example: dt_in=2025-12-30, notti=4 -> [(2025, 12, 2), (2026, 1, 2)].
    """
    total = max(1, int(notti or 1))
    counts = {}
    order = []
    for k in range(total):
        d = dt_in + datetime.timedelta(days=k)
        ym = (d.year, d.month)
        if ym not in counts:
            counts[ym] = 0
            order.append(ym)
        counts[ym] += 1
    return [(y, m, counts[(y, m)]) for (y, m) in order]


def split_amount_by_slices(total_amount, slices, total_nights):
    """
    Pro-rates a monetary amount across competenza slices by slice_nights / total_nights,
    reconciling rounding remainders on the final slice so the sum matches total_amount
    to the exact cent.
    """
    if total_amount is None:
        return [None] * len(slices)
    if len(slices) == 1:
        return [round(float(total_amount), 2)]
    denom = float(sum(s[2] for s in slices) or total_nights or 1)
    total_rounded = round(float(total_amount), 2)
    out = []
    remaining = total_rounded
    for idx, (_, _, s_nt) in enumerate(slices):
        if idx == len(slices) - 1:
            out.append(round(remaining, 2))
        else:
            share = round(total_rounded * (s_nt / denom), 2)
            out.append(share)
            remaining = round(remaining - share, 2)
    return out


def safe_int(val, default=0):
    if val is None or val == "":
        return default
    if isinstance(val, (int, float)):
        return int(round(val))
    try:
        return int(round(float(str(val).replace(",", ".").strip())))
    except ValueError:
        return default


def safe_float(val, default=0.0):
    if val is None or val == "":
        return default
    if isinstance(val, (int, float)):
        return float(val)
    try:
        s = str(val).replace("R$", "").strip()
        if "," in s and "." in s:
            s = s.replace(".", "").replace(",", ".")
        elif "," in s:
            s = s.replace(",", ".")
        return float(s)
    except ValueError:
        return default


def classify_macro_channel(raw_ch):
    if not raw_ch:
        return "DIRECT"
    ch = normalize_space(raw_ch).upper()
    if not ch or ch in ("-", "NONE", "NULL", "N/D"):
        return "DIRECT"
    if any(k in ch for k in ("BOOKING", "EXPEDIA", "DECOLAR", "AIRBNB", "HOTEIS.COM", "AGODA")):
        return "OTA"
    if any(k in ch for k in ("PARTICULAR", "MOTOR DE RESERVAS", "BALCÃO", "BALCAO", "PRIVAT", "DIRET", "DIRECT", "WALK")):
        return "DIRECT"
    return "AGENZIE"


def canonicalize_fin_operator(raw_ch):
    if not raw_ch:
        return "Non specificato"
    ch = normalize_space(raw_ch).upper()
    if not ch or ch in ("-", "NONE", "NULL", "N/D"):
        return "Non specificato"
    if "BOOKING" in ch:
        return "Booking.com"
    if "EXPEDIA" in ch:
        return "Expedia"
    if ch.startswith("DECOLAR"):
        return "Decolar"
    if "AIRBNB" in ch:
        return "Airbnb"
    if "MOTOR DE RESERVAS" in ch or "PARTICULAR SITE" in ch:
        return "Motor de Reservas (Sito Web)"
    if "BALCÃO" in ch or "BALCAO" in ch or "WALK" in ch:
        return "Balcão (Walk-in)"
    if "PARTICULAR" in ch or "PRIVAT" in ch or "DIRET" in ch or "DIRECT" in ch:
        return "Particular (Diretto)"
    if ch.startswith("ITAPARICA"):
        return "Itaparica Tour Operator"
    if ch.startswith("TOURMED"):
        return "Tourmed Viagens"
    if ch.startswith("CVC"):
        return "CVC"
    if ch.startswith("ORINTER"):
        return "Orinter"
    if ch.startswith("VIA CAPI"):
        return "Via Capi"
    if ch.startswith("TBO HOLIDAYS"):
        return "TBO Holidays (B2B)"
    if ch.startswith("LDS OPERADORA"):
        return "LDS Operadora"
    if ch.startswith("ATS VIAGENS") or ch == "AZUL VIAGENS":
        return "Azul Viagens / ATS"
    if ch in ("B.M TOUR", "B.M_TOUR"):
        return "B.M Tour"
    if ch.startswith("TRAVELTINO"):
        return "Traveltino (B2B)"
    if "SOLFERIAS" in ch:
        return "Solferias"
    if ch.startswith("E-HTL"):
        return "E-HTL (B2B)"
    if ch.startswith("W2M"):
        return "W2M Dynamic (B2B)"
    return normalize_space(raw_ch)


def classify_cortesia(guest_name_internal, raw_ch, tarifa=""):
    """
    Uses guest_name strictly in memory to categorize R$ 0,00 stays into the 3 classes
    used in the PDF report. Never writes guest_name to output files.
    """
    g = normalize_space(guest_name_internal).upper()
    if any(k in g for k in ("TROCA", "COSTURA", "MANUT", "STAFF", "TESTE")):
        return "Staff / Manutenzione"
    mc = classify_macro_channel(raw_ch)
    if mc != "DIRECT":
        return "Fam Trip / T.O."
    return "Cortesia / Proprietà / Uso Interno"


def expand_category_label(hotel, raw_cat):
    c = normalize_space(raw_cat)
    if not c:
        return "N/D"
    cu = c.upper()
    if hotel == "SOMBRA FLORESTA":
        mapping = {
            "EX": "Executive (EX)",
            "PR": "Premium (PR)",
            "EP": "Executive PLUS (EP)",
        }
        return mapping.get(cu, c)
    return smart_title_city(c)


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

    # Dynamically detect if Dados Hotel.xlsx contains any monetary revenue column
    hotel_rev_candidates = ("Total de Diárias", "Diária Realizada", "Diária Prevista", "Diária")
    hotel_has_fin = any(
        any(r.get(col) is not None and str(r.get(col)).strip() != "" for r in hotel_raw)
        for col in hotel_rev_candidates
    )
    resort_has_fin = any(
        any(r.get(col) is not None and str(r.get(col)).strip() != "" for r in resort_raw)
        for col in ("Diária Realizada", "Diária Prevista", "Diária")
    )

    def normalize_hotel_resort_row(row, default_hotel, is_resort=False):
        dt_in = parse_date(row.get("Data Chegada Prevista"))
        dt_out = parse_date(row.get("Data Partida Prevista"))
        if not dt_in:
            return None, None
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
        raw_ch = row.get("Cliente")
        canale = canonicalize_channel(raw_ch)

        adt = safe_int(row.get("Qtd Adt"), 0)
        cri = safe_int(row.get("Qtd Cri"), 0)
        clienti = adt + cri
        if is_resort:
            notti = safe_int(row.get("Room Nights"), 0)
            if notti <= 0 and dt_out:
                notti = max(1, (dt_out - dt_in).days)
        else:
            notti = max(1, (dt_out - dt_in).days) if dt_out else 1

        # Financial values
        has_fin = resort_has_fin if is_resort else hotel_has_fin
        rv = None
        cs = 0.0
        if has_fin:
            if is_resort:
                rev_real = row.get("Diária Realizada")
                rev_prev = row.get("Diária Prevista")
                r_real_val = safe_float(rev_real, -1.0) if rev_real is not None and str(rev_real).strip() != "" else -1.0
                r_prev_val = safe_float(rev_prev, 0.0)
                rv = round(r_real_val if r_real_val > 0 else r_prev_val, 2)
                cs = round(safe_float(row.get("Consumo"), 0.0), 2)
            else:
                rev_real = row.get("Diária Realizada")
                rev_prev = row.get("Diária Prevista")
                rev_tot = row.get("Total de Diárias")
                if rev_tot is not None and str(rev_tot).strip() != "":
                    rv = round(safe_float(rev_tot, 0.0), 2)
                elif rev_real is not None and str(rev_real).strip() != "" and safe_float(rev_real, 0.0) > 0:
                    rv = round(safe_float(rev_real, 0.0), 2)
                else:
                    rv = round(safe_float(rev_prev, 0.0), 2)
                cs = round(safe_float(row.get("Consumo"), 0.0), 2)

        is_cortesia = 1 if (has_fin and rv is not None and rv <= 0.0) else 0
        cat_label = expand_category_label(hotel, row.get("Tipo de UH"))
        uh_label = normalize_space(row.get("UH")) or "N/D"
        mc = classify_macro_channel(raw_ch)
        op = canonicalize_fin_operator(raw_ch)
        tarifa = normalize_space(row.get("Tarifa"))

        slices = split_nights_by_competenza(dt_in, notti)
        rv_slices = split_amount_by_slices(rv, slices, notti)
        cs_slices = split_amount_by_slices(cs, slices, notti)
        cort_cls = classify_cortesia(row.get("Hóspede"), raw_ch, tarifa) if is_cortesia else ""

        origin_recs = []
        fin_recs = []
        for idx, (s_year, s_month, s_nt) in enumerate(slices):
            is_first = (idx == 0)
            origin_recs.append({
                "ANNO": s_year,
                "MESE": s_month,
                "HOTEL": hotel,
                "PAESE": paese,
                "REGIONE": regione,
                "CITTA": citta,
                "CANALI PRENOTAZIONE": canale,
                "CLIENTI": clienti if is_first else 0,
                "PRENOTAZIONI": 1 if is_first else 0,
                "NOTTI": s_nt,
            })
            fin_recs.append({
                "h": hotel,
                "y": s_year,
                "m": s_month,
                "cat": cat_label,
                "uh": uh_label,
                "pa": paese or "Non indicato",
                "reg": regione or "Non indicato",
                "cit": citta or "Non indicata",
                "mc": mc,
                "ch": op,
                "px": clienti if is_first else 0,
                "nt": s_nt,
                "pr": 1 if is_first else 0,
                "rv": rv_slices[idx],
                "cs": cs_slices[idx],
                "ct": is_cortesia,
                "_ci": dt_in.isoformat(),
                "_co": dt_out.isoformat() if dt_out else "",
                "_cls": cort_cls,
                "_tar": tarifa,
                "_tot_nt": notti,
                "_px_stay": clienti,
            })
        return origin_recs, fin_recs

    normalized = []
    fin_normalized = []
    unmapped_floresta_cities = Counter()

    # 1. Process Hotel + Villas
    for row in hotel_raw:
        recs, frecs = normalize_hotel_resort_row(row, "SOMBRA HOTEL", is_resort=False)
        if recs:
            normalized.extend(recs)
            fin_normalized.extend(frecs)

    # 2. Process Resort
    for row in resort_raw:
        recs, frecs = normalize_hotel_resort_row(row, "SOMBRA RESORT", is_resort=True)
        if recs:
            normalized.extend(recs)
            fin_normalized.extend(frecs)

    # 3. Process Floresta I + II with deduplication
    seen_floresta = set()
    floresta_dupes = 0
    for row in floresta1_raw + floresta2_raw:
        dt_in = parse_date(row.get("Check-in"))
        if not dt_in:
            continue
        dt_out = parse_date(row.get("Check-out"))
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
            notti = max(1, (dt_out - dt_in).days) if dt_out else 1

        rv = round(safe_float(row.get("Total de Diárias"), 0.0), 2)
        is_cortesia = 1 if rv <= 0.0 else 0
        cat_label = expand_category_label("SOMBRA FLORESTA", row.get("Categoria de apartamento"))
        uh_label = apt or "N/D"
        tarifa = normalize_space(row.get("Tarifário"))

        slices = split_nights_by_competenza(dt_in, notti)
        rv_slices = split_amount_by_slices(rv, slices, notti)
        fl_channel = canonicalize_channel(agency)
        fl_mc = classify_macro_channel(agency)
        fl_op = canonicalize_fin_operator(agency)
        fl_cort_cls = classify_cortesia(ospiti, agency, tarifa) if is_cortesia else ""

        for idx, (s_year, s_month, s_nt) in enumerate(slices):
            is_first = (idx == 0)
            normalized.append({
                "ANNO": s_year,
                "MESE": s_month,
                "HOTEL": "SOMBRA FLORESTA",
                "PAESE": paese,
                "REGIONE": regione,
                "CITTA": citta,
                "CANALI PRENOTAZIONE": fl_channel,
                "CLIENTI": clienti if is_first else 0,
                "PRENOTAZIONI": 1 if is_first else 0,
                "NOTTI": s_nt,
            })
            fin_normalized.append({
                "h": "SOMBRA FLORESTA",
                "y": s_year,
                "m": s_month,
                "cat": cat_label,
                "uh": uh_label,
                "pa": paese or "Non indicato",
                "reg": regione or "Non indicato",
                "cit": citta or "Non indicata",
                "mc": fl_mc,
                "ch": fl_op,
                "px": clienti if is_first else 0,
                "nt": s_nt,
                "pr": 1 if is_first else 0,
                "rv": rv_slices[idx],
                "cs": 0.0,
                "ct": is_cortesia,
                "_ci": dt_in.isoformat(),
                "_co": dt_out.isoformat() if dt_out else "",
                "_cls": fl_cort_cls,
                "_tar": tarifa,
                "_tot_nt": notti,
                "_px_stay": clienti,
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

    # Build financial JSON payload (strictly PII-free)
    fin_agg = {}
    cortesie_list = []
    units_by_hc = defaultdict(set)
    for fr in fin_normalized:
        if fr["uh"] and fr["uh"] != "N/D":
            units_by_hc[(fr["h"], fr["cat"])].add(fr["uh"])
        key = (
            fr["h"], fr["y"], fr["m"], fr["cat"], fr["uh"],
            fr["pa"], fr["reg"], fr["cit"], fr["mc"], fr["ch"], fr["ct"]
        )
        if key not in fin_agg:
            fin_agg[key] = [0, 0, 0, 0.0 if fr["rv"] is not None else None, 0.0]
        bucket = fin_agg[key]
        bucket[0] += fr["px"]
        bucket[1] += fr["nt"]
        bucket[2] += fr["pr"]
        if fr["rv"] is not None:
            bucket[3] = round((bucket[3] or 0.0) + fr["rv"], 2)
        bucket[4] = round(bucket[4] + fr["cs"], 2)

        if fr["ct"] == 1:
            cortesie_list.append({
                "ci": fr["_ci"],
                "co": fr["_co"],
                "h": fr["h"],
                "y": fr["y"],
                "m": fr["m"],
                "cat": fr["cat"],
                "uh": fr["uh"],
                "cls": fr["_cls"],
                "ch": fr["ch"],
                "px": fr["_px_stay"],
                "nt": fr["nt"],
                "tot_nt": fr["_tot_nt"],
                "pr": fr["pr"],
                "tar": fr["_tar"],
            })

    cortesie_list.sort(key=lambda c: (c["ci"], c["h"], c["uh"]))

    fin_rows = []
    for key, vals in fin_agg.items():
        h, y, m, cat, uh, pa, reg, cit, mc, ch, ct = key
        px, nt, pr, rv, cs = vals
        fin_rows.append([h, y, m, cat, uh, pa, reg, cit, mc, ch, px, nt, pr, rv, cs, ct])
    fin_rows.sort(key=lambda r: (r[1], r[2], r[0]), reverse=True)

    has_fin_by_hotel = {
        "SOMBRA FLORESTA": True,
        "SOMBRA RESORT": resort_has_fin,
        "SOMBRA HOTEL": hotel_has_fin,
        "SOMBRA VILLAS": hotel_has_fin,
    }
    units_count_dict = {}
    for (h, cat), uhs in units_by_hc.items():
        units_count_dict.setdefault(h, {})[cat] = len(uhs)

    fin_years = sorted({fr["y"] for fr in fin_normalized})
    unique_cortesie_count = len({(c["h"], c["uh"], c["ci"], c["co"]) for c in cortesie_list})
    fin_payload = {
        "success": True,
        "meta": {
            "last_modified": now_str,
            "attribution_mode": "competenza",
            "hotels": hotels_found,
            "years": fin_years,
            "has_financials_by_hotel": has_fin_by_hotel,
            "brazil_uf_meta": {k: {"uf": v[0], "macro": v[1]} for k, v in BRAZIL_UF_META.items()},
            "units_count_by_hotel_cat": units_count_dict,
            "row_count": len(fin_rows),
            "cortesie_count": unique_cortesie_count,
        },
        "fields": ["h", "y", "m", "cat", "uh", "pa", "reg", "cit", "mc", "ch", "px", "nt", "pr", "rv", "cs", "ct"],
        "rows": fin_rows,
        "cortesie": cortesie_list,
    }

    payload = {
        "success": True,
        "filename": "Mappe.xlsx (da Uploads)",
        "filepath": OUTPUT_XLSX,
        "last_modified": now_str,
        "attribution_mode": "competenza",
        "sheets": [SHEET_MAIN, SHEET_SUMMARY, SHEET_FIN_SUMMARY],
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
        with open(OUTPUT_FIN_JSON, "w", encoding="utf-8") as ff:
            json.dump(fin_payload, ff, ensure_ascii=False, separators=(",", ":"))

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

        # Sheet 3: Riepilogo Finanziario
        ws_fin = wb.create_sheet(title=SHEET_FIN_SUMMARY)
        ws_fin.append(["RIEPILOGO FINANZIARIO PER STRUTTURA E ANNO · CRITERIO DI COMPETENZA (CORTESIA = R$ 0,00)"])
        ws_fin.cell(1, 1).font = Font(bold=True, size=13, color="083361")
        fin_hdrs = ["HOTEL", "ANNO", "DATI R$", "RICAVI CAMERE (R$)", "NOTTI PAGANTI", "ADR PAGANTI (R$)", "CONSUMO (R$)", "SOGG. CORTESIA", "NOTTI CORTESIA", "NOTTI TOTALI"]
        ws_fin.append(fin_hdrs)
        for col_idx in range(1, len(fin_hdrs) + 1):
            cell = ws_fin.cell(2, col_idx)
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center")

        fin_hy = defaultdict(lambda: [0.0, 0, 0.0, 0, 0, 0])
        for fr in fin_normalized:
            hy = (fr["h"], fr["y"])
            if fr["ct"] == 1:
                fin_hy[hy][3] += fr["pr"]
                fin_hy[hy][4] += fr["nt"]
            else:
                if fr["rv"] is not None:
                    fin_hy[hy][0] += fr["rv"]
                fin_hy[hy][1] += fr["nt"]
            fin_hy[hy][2] += fr["cs"]
            fin_hy[hy][5] += fr["nt"]

        for (h, y), (rv, pnt, cs, c_cnt, c_nt, tot_nt) in sorted(fin_hy.items()):
            hf = has_fin_by_hotel.get(h, False)
            adr = round(rv / pnt, 2) if (hf and pnt > 0) else None
            ws_fin.append([
                h, y, "Sì" if hf else "No (Solo Notti)",
                round(rv, 2) if hf else None,
                pnt if hf else tot_nt,
                adr,
                round(cs, 2) if hf else None,
                c_cnt if hf else None,
                c_nt if hf else None,
                tot_nt
            ])

        for idx, w in enumerate([20, 8, 16, 20, 14, 18, 16, 15, 15, 14], start=1):
            ws_fin.column_dimensions[get_column_letter(idx)].width = w

        wb.save(OUTPUT_XLSX)

    stats = {
        "floresta_duplicates_removed": floresta_dupes,
        "total_raw_deduplicated": sum(r["PRENOTAZIONI"] for r in records),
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
        "fin_rows": len(fin_rows),
        "cortesie_count": unique_cortesie_count,
        "cortesie_by_hotel_year": {
            f"{h}_{y}": {
                "stays": len({(c["h"], c["uh"], c["ci"], c["co"]) for c in cortesie_list if c["h"] == h and c["y"] == y}),
                "nights": sum(c["nt"] for c in cortesie_list if c["h"] == h and c["y"] == y),
            }
            for h in ("SOMBRA FLORESTA", "SOMBRA RESORT")
            for y in fin_years
        },
        "has_financials_by_hotel": has_fin_by_hotel,
    }
    return payload, stats


if __name__ == "__main__":
    payload, stats = build_all(write_files=True)
    print("ETL completed successfully!")
    print(f"  Output Excel   : {OUTPUT_XLSX}")
    print(f"  Output JSON    : {OUTPUT_JSON}")
    print(f"  Output Fin JSON: {OUTPUT_FIN_JSON}")
    print(f"  Floresta dupes removed : {stats['floresta_duplicates_removed']}")
    print(f"  Total deduplicated rows: {stats['total_raw_deduplicated']}")
    print(f"  Total aggregated rows  : {stats['total_aggregated_rows']}")
    print(f"  Total fin agg rows     : {stats['fin_rows']}")
    print(f"  Total Cortesie (R$ 0)  : {stats['cortesie_count']} -> {stats['cortesie_by_hotel_year']}")
    print(f"  Has financials by hotel: {stats['has_financials_by_hotel']}")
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

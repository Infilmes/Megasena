# Copyright 2026 EmpirioLabs.ai LLC. Licensed under the Apache License, Version 2.0.
"""EmpirioLabs G2P for the Canora Portuguese model (one self-contained file).

    from g2p_pt import PortugueseG2P
    phonemes, _ = PortugueseG2P()(text)
"""
from __future__ import annotations
"""Shared pieces of the EmpirioLabs G2P modules: the Kokoro-82M phoneme vocabulary, punctuation-aware
chunking, and an espeak-ng runner that calls the `espeak-ng` program (no library linking)."""

import os
import re
import shutil
import subprocess
import unicodedata

# The 114 symbols Kokoro-82M's config.json maps to ids (hexgrad/Kokoro-82M, vocab unchanged).
KOKORO_SYMBOLS = (
    ';:,.!?\u2014…"()“” ̃ʣʥʦʨᵝꭧAIOQSTWYᵊ'
    'abcdefhijklmnopqrstuvwxyz'
    'ɑɐɒæβɔɕçɖðʤəɚɛɜɟɡ'
    'ɥɨɪʝɯɰŋɳɲɴøɸθœɹɾɻ'
    'ʁɽʂʃʈʧʊʋʌɣɤχʎʒʔˈˌ'
    'ːʰʲ↓→↗↘ᵻ'
)
VOCAB = frozenset(KOKORO_SYMBOLS)
assert len(VOCAB) == 114, len(VOCAB)

PUNCT_KEEP = ";:,.!?…"          # punctuation tokens we emit
EM = "\u2014"                         # Kokoro's dash token

# Affricates written as two letters by espeak-ng; Kokoro has single-symbol ligatures for them.
AFFRICATES = (("t͡s", "ʦ"), ("d͡z", "ʣ"), ("t͡ʃ", "ʧ"),
              ("d͡ʒ", "ʤ"), ("t͡ɕ", "ʨ"), ("d͡ʑ", "ʥ"),
              ("ts", "ʦ"), ("dz", "ʣ"), ("tʃ", "ʧ"), ("dʒ", "ʤ"),
              ("tɕ", "ʨ"), ("dʑ", "ʥ"))


def nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text)


def clean_spaces(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def keep_final_punct(original: str, normalized: str) -> str:
    """An abbreviation such as `r.` or a number such as `295.` can swallow the sentence-final period."""
    o, n = original.rstrip(), normalized.rstrip()
    if o and o[-1] in ".!?…" and n and n[-1] not in ".!?…":
        return n + o[-1]
    return n


def unify_punctuation(text: str) -> str:
    """Map typographic variants onto the small punctuation set the models were trained with."""
    text = text.replace("…", "...").replace(" ", " ").replace(" ", " ")
    text = re.sub(r"[‘’‚‛ʼ´`]", "'", text)
    text = re.sub(r"[“”„‟«»‹›\"]", '"', text)
    text = re.sub(r"\s[\-–\u2014]+\s", " \u2014 ", text)       # spaced dash = pause
    text = re.sub(r"[–\u2014]", " \u2014 ", text)
    text = re.sub(r"\.{3,}", "…", text)
    text = re.sub(r"[!?]{2,}", lambda m: m.group(0)[0], text)
    return clean_spaces(text)


_SPLIT = re.compile(r"([;:,.!?…\u2014\"()\[\]{}¿¡]+)")


def chunk(text: str) -> list[tuple[str, str]]:
    """Split normalised text into (words, following punctuation) pairs. Quotes and brackets end a chunk but
    emit no token; ;:,.!?... and the dash are kept as Kokoro tokens."""
    out: list[tuple[str, str]] = []
    parts = _SPLIT.split(text)
    for i in range(0, len(parts), 2):
        words = parts[i].strip()
        punct = parts[i + 1] if i + 1 < len(parts) else ""
        kept = "".join(ch for ch in punct if ch in PUNCT_KEEP or ch == EM)
        if kept:
            # keep one mark: the strongest (sentence end beats clause marks)
            for strong in ("?", "!", "…", ".", ";", ":", EM, ","):
                if strong in kept:
                    kept = strong
                    break
        if words:
            out.append((words, kept))
        elif kept and out and not out[-1][1]:
            out[-1] = (out[-1][0], kept)
    return out


def join_chunks(phonemized: list[str], puncts: list[str]) -> str:
    pieces = []
    for ph, p in zip(phonemized, puncts):
        ph = ph.strip()
        if not ph:
            continue
        if p == EM:
            pieces.append(ph + " " + EM)
        else:
            pieces.append(ph + p)
    return clean_spaces(" ".join(pieces))


def map_symbols(ps: str, table: list[tuple[str, str]]) -> str:
    for a, b in table:
        ps = ps.replace(a, b)
    return ps


def to_vocab(ps: str) -> str:
    """Drop anything Kokoro cannot embed (it would be silently dropped by KModel anyway)."""
    return clean_spaces("".join(ch for ch in ps if ch in VOCAB))


class Espeak:
    """Runs the espeak-ng program once per call on newline-separated chunks (one output line per chunk).
    Set ESPEAK_NG_BIN to point at a specific binary."""

    def __init__(self, voice: str):
        self.voice = voice
        self.bin = os.environ.get("ESPEAK_NG_BIN") or shutil.which("espeak-ng") or shutil.which("espeak")
        if not self.bin:
            raise RuntimeError("espeak-ng not found: install it (apt-get install espeak-ng, brew install "
                               "espeak-ng, or the Windows installer) or set ESPEAK_NG_BIN")

    def _run(self, lines: list[str]) -> list[str]:
        r = subprocess.run([self.bin, "-q", "--ipa", "-v", self.voice, "-b", "1"],
                           input="\n".join(lines) + "\n", capture_output=True, text=True, encoding="utf-8",
                           check=True)
        return [ln.strip() for ln in r.stdout.splitlines() if ln.strip()]

    def __call__(self, chunks: list[str]) -> list[str]:
        if not chunks:
            return []
        out = self._run(chunks)
        if len(out) == len(chunks):
            return out
        return [" ".join(self._run([c])) for c in chunks]   # a chunk split into clauses: do one at a time


def version_of_espeak() -> str:
    exe = os.environ.get("ESPEAK_NG_BIN") or shutil.which("espeak-ng") or "espeak-ng"
    try:
        return subprocess.run([exe, "--version"], capture_output=True, text=True).stdout.strip()
    except OSError:
        return "missing"


# ---- language module ----
"""Brazilian Portuguese G2P for the EmpirioLabs Canora Portuguese model: plain text (numbers that agree in gender with
their noun, dates, times, money, percentages, temperatures, units, ordinals, Roman numerals, common abbreviations,
acronyms, telephone numbers and e-mail addresses included) to Kokoro-82M phonemes, through the espeak-ng program
(voice `pt-br`).

    g2p = PortugueseG2P()
    phonemes, _ = g2p("O trem para São Paulo sai às 14h35 da plataforma 5.")

`normalize(text)` returns the spoken form, read as in Brazil: "21 pessoas" -> "vinte e uma pessoas", "200 casas" ->
"duzentas casas", "2 mil pessoas" -> "duas mil pessoas", "2.000.000 de habitantes" -> "dois milhões de habitantes",
"1.250" -> "mil duzentos e cinquenta", "2025" -> "dois mil e vinte e cinco", "3,5" -> "três vírgula cinco", "1º" ->
"primeiro", "21ª" -> "vigésima primeira", "12/03/2025" -> "doze de março de dois mil e vinte e cinco", "1º de maio"
-> "primeiro de maio", "14h35" and "14:35" -> "catorze e trinta e cinco", "às 18h" -> "às dezoito horas", "R$ 12,50"
-> "doze reais e cinquenta centavos", "R$ 2,5 milhões" -> "dois vírgula cinco milhões de reais", "US$ 1,5 bilhão" ->
"um vírgula cinco bilhão de dólares", "-12 °C" -> "menos doze graus", "Dom Pedro II" -> "Dom Pedro segundo", "século
XXI" -> "século vinte e um", "CPF" -> "cê pê efe", "SUS" -> "sus", "(11) 98765-4321" -> "onze, nove oito sete meia
cinco, quatro três dois um" (telephone digits say "meia" for six, as Brazilians do).

Phonemes follow Kokoro-82M's own Brazilian Portuguese pipeline (misaki 0.9.4 `EspeakG2P('pt-br')`, which Kokoro's
`KPipeline(lang_code='p')` uses), so the fine-tune starts from what Kokoro-82M's voices `pf_dora`, `pm_alex` and
`pm_santa` learned: espeak-ng is asked for a tie inside multi-letter phonemes (`--tie=^`, as misaki asks the library)
and only the tied pairs misaki maps are merged: the diphthongs [ej] [aj] [aw] [ɔj] become Kokoro's single symbols
A I W Y ("sei" sˈA, "pai" pˈI, "mal" mˈW, "herói" eɾˈY), the affricates of Brazilian "ti" and "di" become ʧ ʤ ("tia"
ʧˈiæ), every other tie is dropped (ɐ̃ʊ̃ in "não", ɛɪ in "ideia", oɪ in "foi" stay two symbols), and so is espeak-ng's
hyphen. Everything else is espeak-ng's own symbol, as Kokoro-82M was trained on it: æ for unstressed a ("casa" kˈazæ),
y j i for a final unstressed e ("nove" nˈɔvy), ʊ w for a final unstressed o, x for the strong r ("carro" kˈaxʊ),
ə after a coda r ("porta" pˈɔɾətæ), nasal vowels as the base vowel plus U+0303 (in Kokoro's vocabulary; espeak-ng
writes them decomposed) or plus ŋ ("sim" sˈiŋ). The text keeps its case, as misaki gives it. Language-switch flags,
tied too under --tie ("(e^n)"), are removed as misaki's `remove-flags` does; espeak-ng pt-br switched no word of the
24,000 pool sentences (2026-11-23).

Measured 2026-11-23 on the first 1,000 of the 24,000 pool sentences (Common Voice 22 text, box espeak-ng 1.51 against
`KPipeline(lang_code='p')` with misaki 0.9.4 and the espeak-ng 1.52 library it loads, its output filtered to Kokoro's
vocabulary as KModel does): 985 sentences identical. The others, none intended to change: a doubled mark ("dia?,",
"decisão;.") keeps one token in our chunker, as in every Canora language; espeak-ng 1.52's data reads some names
written without their accent as the accented name (Fatima fˈaʧimæ, Angela ˈɐ̃ŋʒelæ, Victoria vˌiktˈɔɾjæ) where 1.51
stresses them by spelling (fˌaʧˈimæ, ˌɐ̃ŋʒˈɛlæ, vˌiktoɾˈiæ); and the program stresses a function word standing alone
between commas ("mas," mˈas) where the library does not.

Intended differences from Kokoro-82M's own pipeline, which hands raw text to espeak-ng:
- numbers, dates, times, money, units, ordinals and abbreviations are read by our normaliser (espeak-ng reads "14h35"
  as "catorze agá trinta e cinco", "R$ 12,50" as "real dólar doze, cinquenta", "1.500" as "um. quinhentos" and drops
  the minus of "-12 °C");
- acronyms: espeak-ng spells only those without a vowel; INSS, IBGE, UTI, OAB and BNDES it reads as words, ONU with
  the stress on the first syllable, USP without its final [i]. Ours are spelled with Brazilian letter names, joined
  into one word whose last letter takes the stress (the form espeak-ng gives the ones it spells: CPF sˌepˌeˈɛfy), or
  read as words with the Brazilian stress (ONU onˈu, USP ˈuspi, ENEM enˈAŋ);
- a chunk that is only the verb "é" ("Sim, é.", "É!") espeak-ng reads as "e agudo" (ˌɛaɡˈudʊ), Kokoro's pipeline
  too, and a chunk that is only the conjunction "e" ("E, de repente") as the letter name; we give ˈɛ and ˈi;
- a few words espeak-ng misreads are respelled for espeak-ng only (RESPELL; the normalised text keeps the real
  spelling): byte and its multiples, "et cetera", Celsius, Fahrenheit, underline, versus;
- quotes and brackets are dropped and a spaced dash is a pause token (—), as in the other Canora languages.
"""

import re
import subprocess


UNITS = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze",
         "treze", "catorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"]
TENS = {2: "vinte", 3: "trinta", 4: "quarenta", 5: "cinquenta", 6: "sessenta", 7: "setenta", 8: "oitenta",
        9: "noventa"}
HUNDREDS = {1: "cento", 2: "duzentos", 3: "trezentos", 4: "quatrocentos", 5: "quinhentos", 6: "seiscentos",
            7: "setecentos", 8: "oitocentos", 9: "novecentos"}
SCALES = ((10 ** 12, "trilhão", "trilhões"), (10 ** 9, "bilhão", "bilhões"), (10 ** 6, "milhão", "milhões"))
ORD_UNITS = ["", "primeiro", "segundo", "terceiro", "quarto", "quinto", "sexto", "sétimo", "oitavo", "nono"]
ORD_TENS = ["", "décimo", "vigésimo", "trigésimo", "quadragésimo", "quinquagésimo", "sexagésimo", "septuagésimo",
            "octogésimo", "nonagésimo"]
ORD_HUNDREDS = ["", "centésimo", "ducentésimo", "trecentésimo", "quadringentésimo", "quingentésimo", "sexcentésimo",
                "septingentésimo", "octingentésimo", "nongentésimo"]
MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro",
          "novembro", "dezembro"]
MONTH_ABBR = {"jan": 1, "fev": 2, "mar": 3, "abr": 4, "mai": 5, "jun": 6, "jul": 7, "ago": 8, "set": 9, "out": 10,
              "nov": 11, "dez": 12}
WEEKDAY_ABBR = {"seg": "segunda", "ter": "terça", "qua": "quarta", "qui": "quinta", "sex": "sexta", "sáb": "sábado",
                "sab": "sábado", "dom": "domingo"}
# Brazilian letter names, for acronyms that are spelled (CPF: cê pê efe).
LETTERS = {"a": "á", "b": "bê", "c": "cê", "d": "dê", "e": "é", "f": "efe", "g": "gê", "h": "agá", "i": "i",
           "j": "jota", "k": "cá", "l": "ele", "m": "eme", "n": "ene", "o": "ó", "p": "pê", "q": "quê", "r": "erre",
           "s": "esse", "t": "tê", "u": "u", "v": "vê", "w": "dáblio", "x": "xis", "y": "ípsilon", "z": "zê",
           "ç": "cê cedilha"}
# The same names as given to espeak-ng, which reads "é" as the unstressed verb, and "ele" and "esse" as the pronouns
# (closed e, unstressed: ˌely, ˌesi); the letters are ˈɛ, ˈɛli, ˈɛsi. "efe" and "erre" it reads right.
ESPEAK_LETTERS = dict(LETTERS, e="éh", l="éle", s="ésse")
# Acronyms read as words although they look unpronounceable, and acronyms spelled although they look like words.
ACRONYM_READ = {"USP", "ONG", "SESC", "UNICAMP", "UNESP", "UNIFESP", "FUVEST", "MASP", "UERJ", "UFBA", "AIDS", "PSOL",
                "INEP", "BRICS", "NAFTA", "FAPESP", "SABESP"}
ACRONYM_SPELLED = {"UTI", "OAB", "API", "IPI", "IOF", "CEO", "CFO", "CTO", "HIV", "SUV", "CEF", "CIA", "UPP", "ECT",
                   "OMS", "OMC", "OEA", "ABC", "ONS", "ISS", "TCU", "IML", "IPO", "UFC", "UFF", "OIT", "AGU", "TRE",
                   "UTF", "DOU", "BBB", "CBN", "SBT"}
# Acronyms with a fixed reading.
ACRONYM_WORDS = {"EUA": "Estados Unidos", "OK": "ok", "TV": "tevê", "PCdoB": "pecedobê", "CNPq": "cê ene pê quê",
                 "UnB": "u ene bê"}
# Words often written in capitals that are not acronyms ("NÃO", "EU", "SIM", "NO", "DA").
SHORT_WORDS = {"NÃO", "SIM", "EU", "TU", "ELE", "ELA", "NÓS", "VÓS", "UM", "UMA", "DE", "DO", "DA", "DOS", "DAS", "EM",
               "NO", "NA", "NOS", "NAS", "OS", "AS", "AO", "AOS", "SE", "JÁ", "AÍ", "OI", "OU", "MAS", "QUE", "COM",
               "SEM", "POR", "PRA", "PRO", "MEU", "SEU", "SUA", "TEU", "LÁ", "CÁ", "SÓ", "BOM", "BEM", "MAL", "FIM",
               "PAZ", "LUZ", "SOL", "MAR", "DIA", "VAI", "VOU", "TEM", "HÁ", "PÉ", "FÉ", "RUA", "ATÉ", "OLÁ", "UAU",
               "OBA", "EIS", "MEL", "PAI", "MÃE", "LEI", "REI", "SAL", "SER", "TER", "VER", "DAR", "FAZ", "MIL"}
# Plural abbreviations with doubled letters (EE. UU. in Spanish) are not Portuguese; these are fixed phrases.
# (pattern, words, ends a sentence): matched case-insensitively unless the pattern sets its own case; capitalised only
# at the start of a sentence. Abbreviations that usually close a sentence keep their period before a capitalised word.
ABBREVIATIONS = [
    (r"p\.\s?ex\.", "por exemplo", False), (r"i\.\s?e\.", "isto é", False), (r"etc\b\.?", "et cetera", True),
    (r"aprox\b\.?", "aproximadamente", False), (r"a\.\s?C\.", "antes de Cristo", True),
    (r"d\.\s?C\.", "depois de Cristo", True), (r"Ltda\b\.?", "limitada", True), (r"Cia\b\.", "companhia", True),
    (r"V\.\s?Exa?\.?", "Vossa Excelência", False), (r"V\.\s?Sa\.?", "Vossa Senhoria", False),
    (r"Srta\.", "senhorita", False), (r"Sras\.", "senhoras", False), (r"Sra\.", "senhora", False),
    (r"Srs\.", "senhores", False), (r"Sr\.", "senhor", False), (r"Dras\.", "doutoras", False),
    (r"Dra\.", "doutora", False), (r"Drs\.", "doutores", False), (r"Dr\.", "doutor", False),
    (r"Profa\.|Prof\.ª", "professora", False), (r"Profs\.", "professores", False), (r"Prof\.", "professor", False),
    (r"Enga?\.(?=\s[A-ZÀ-Ú])", "engenheiro", False), (r"Arq\.(?=\s[A-ZÀ-Ú])", "arquiteto", False),
    (r"Exmo\.", "excelentíssimo", False), (r"Exma\.", "excelentíssima", False), (r"Ilmo\.", "ilustríssimo", False),
    (r"Ilma\.", "ilustríssima", False), (r"Gal\.|Gen\.(?=\s[A-ZÀ-Ú])", "general", False),
    (r"(?-i:Cel\.(?=\s[A-ZÀ-Ú]))", "coronel", False), (r"(?-i:[Cc]el)\.(?=\s?[:\d(+])", "celular", False),
    (r"(?-i:Ten)\.(?=\s[A-ZÀ-Ú])", "tenente", False), (r"Sgt\.(?=\s[A-ZÀ-Ú])", "sargento", False),
    (r"(?-i:Cap)\.(?=\s[A-ZÀ-Ú][a-zà-ú])", "capitão", False), (r"(?-i:Maj)\.(?=\s[A-ZÀ-Ú])", "major", False),
    (r"(?-i:Pe)\.(?=\s[A-ZÀ-Ú])", "padre", False), (r"(?-i:Fr)\.(?=\s[A-ZÀ-Ú])", "frei", False),
    (r"(?-i:Sto)\.", "santo", False), (r"(?-i:Sta)\.", "santa", False), (r"(?-i:Jr)\b\.?", "júnior", True),
    (r"D\.ª|Dª", "dona", False), (r"Av\.|Avda\.", "avenida", False), (r"(?-i:Al)\.(?=\s[A-ZÀ-Ú])", "alameda", False),
    (r"Pça\.|Pç\.", "praça", False), (r"Rod\.(?=\s[A-ZÀ-Ú\d])", "rodovia", False),
    (r"Trav\.(?=\s[A-ZÀ-Ú])", "travessa", False), (r"Est\.(?=\s[A-ZÀ-Ú])", "estrada", False),
    (r"n\.\s?[º°]s", "números", False), (r"n\.\s?[º°]", "número", False), (r"n[º°]s", "números", False),
    (r"n[º°]", "número", False), (r"núm\.", "número", False), (r"no\.(?=\s?\d)", "número", False),
    (r"tel\.", "telefone", False), (r"apto?\.|apt\.", "apartamento", False),
    (r"bl\.(?=\s?[\dA-Z])", "bloco", False), (r"cj\.(?=\s?\d)", "conjunto", False),
    (r"págs\.", "páginas", False), (r"pág\.", "página", False), (r"pp\.(?=\s?\d)", "páginas", False),
    (r"p\.(?=\s?\d)", "página", False), (r"caps\.(?=\s?[\dIVXL])", "capítulos", False),
    (r"cap\.(?=\s?[\dIVXL])", "capítulo", False), (r"arts\.(?=\s?\d)", "artigos", False),
    (r"art\.(?=\s?\d)", "artigo", False), (r"inc\.(?=\s?[\dIVXL])", "inciso", False),
    (r"§§", "parágrafos", False), (r"vol\.", "volume", False), (r"ed\.(?=\s?\d)", "edição", False),
    (r"fig\.", "figura", False), (r"obs\.", "observação", False), (r"máx\.", "máximo", False),
    (r"mín\.", "mínimo", False), (r"sécs\.(?=\s?[IVXL])", "séculos", False),
    (r"séc\.(?=\s?[IVXL])", "século", False), (r"ref\.", "referência", False),
    (r"ex\.(?=\s?:|\s+[a-zà-ú\d\"])", "exemplo", False), (r"cf\.", "confira", False), (r"vs\.?(?=\s)", "versus", False),
    (r"depto\.|dept\.", "departamento", False), (r"adm\.", "administração", False),
    (r"c/c\b", "conta-corrente", False), (r"s/n[º°]?(?![\w])", "sem número", False),
    (r"c/(?=\s?[a-zà-ú])", "com ", False), (r"s/(?=\s?[a-zà-ú])", "sem ", False),
    (r"(?-i:vc)\b", "você", False), (r"(?-i:vcs)\b", "vocês", False), (r"(?-i:tbm?)\b", "também", False),
    (r"(?-i:pq)\b", "porque", False), (r"(?-i:qdo)\b", "quando", False), (r"(?-i:obg)\b", "obrigado", False),
]
TITLES = {"senhor", "senhora", "senhorita", "senhores", "senhoras", "doutor", "doutora", "doutores", "doutoras",
          "professor", "professora", "professores", "engenheiro", "arquiteto", "general", "coronel", "tenente",
          "sargento", "capitão", "major", "padre", "frei", "dona", "número", "números"}
# unit: (singular, plural, gender of the noun). A value under 2 takes the singular ("1,5 quilômetro", "zero grau").
UNIT_WORDS = {
    "km/h": ("quilômetro por hora", "quilômetros por hora", "m"),
    "m/s": ("metro por segundo", "metros por segundo", "m"),
    "km²": ("quilômetro quadrado", "quilômetros quadrados", "m"),
    "km2": ("quilômetro quadrado", "quilômetros quadrados", "m"),
    "m²": ("metro quadrado", "metros quadrados", "m"), "m2": ("metro quadrado", "metros quadrados", "m"),
    "cm²": ("centímetro quadrado", "centímetros quadrados", "m"),
    "m³": ("metro cúbico", "metros cúbicos", "m"), "m3": ("metro cúbico", "metros cúbicos", "m"),
    "cm³": ("centímetro cúbico", "centímetros cúbicos", "m"),
    "kWh": ("quilowatt-hora", "quilowatts-hora", "m"), "MWh": ("megawatt-hora", "megawatts-hora", "m"),
    "GWh": ("gigawatt-hora", "gigawatts-hora", "m"), "TWh": ("terawatt-hora", "terawatts-hora", "m"),
    "kW": ("quilowatt", "quilowatts", "m"), "MW": ("megawatt", "megawatts", "m"), "GW": ("gigawatt", "gigawatts", "m"),
    "W": ("watt", "watts", "m"), "V": ("volt", "volts", "m"), "mAh": ("miliampere-hora", "miliamperes-hora", "m"),
    "km": ("quilômetro", "quilômetros", "m"), "cm": ("centímetro", "centímetros", "m"),
    "mm": ("milímetro", "milímetros", "m"), "m": ("metro", "metros", "m"), "kg": ("quilo", "quilos", "m"),
    "g": ("grama", "gramas", "m"), "mg": ("miligrama", "miligramas", "m"), "t": ("tonelada", "toneladas", "f"),
    "l": ("litro", "litros", "m"), "L": ("litro", "litros", "m"), "ml": ("mililitro", "mililitros", "m"),
    "mL": ("mililitro", "mililitros", "m"), "ha": ("hectare", "hectares", "m"),
    "°C": ("grau", "graus", "m"), "ºC": ("grau", "graus", "m"), "° C": ("grau", "graus", "m"),
    "°F": ("grau Fahrenheit", "graus Fahrenheit", "m"), "°": ("grau", "graus", "m"),
    "kcal": ("quilocaloria", "quilocalorias", "f"), "cal": ("caloria", "calorias", "f"),
    "h": ("hora", "horas", "f"), "hs": ("hora", "horas", "f"), "hrs": ("hora", "horas", "f"),
    "hr": ("hora", "horas", "f"), "min": ("minuto", "minutos", "m"), "seg": ("segundo", "segundos", "m"),
    "s": ("segundo", "segundos", "m"), "ms": ("milissegundo", "milissegundos", "m"),
    "kB": ("quilobyte", "quilobytes", "m"), "KB": ("quilobyte", "quilobytes", "m"),
    "MB": ("megabyte", "megabytes", "m"), "GB": ("gigabyte", "gigabytes", "m"), "TB": ("terabyte", "terabytes", "m"),
    "Mbps": ("megabit por segundo", "megabits por segundo", "m"),
    "Gbps": ("gigabit por segundo", "gigabits por segundo", "m"),
    "dB": ("decibel", "decibéis", "m"), "Hz": ("hertz", "hertz", "m"), "kHz": ("quilohertz", "quilohertz", "m"),
    "MHz": ("megahertz", "megahertz", "m"), "GHz": ("gigahertz", "gigahertz", "m"),
    "cv": ("cavalo", "cavalos", "m"), "CV": ("cavalo", "cavalos", "m"), "hp": ("cavalo", "cavalos", "m"),
    "mph": ("milha por hora", "milhas por hora", "f"), "pol": ("polegada", "polegadas", "f"),
    "un": ("unidade", "unidades", "f"), "unid": ("unidade", "unidades", "f"),
}
# unit symbols read as words even without a number before them ("por m²", "quantos km?")
STANDALONE_UNITS = ("km/h", "km²", "km2", "m²", "m2", "m³", "m3", "kWh", "km", "kg", "cm", "ml")
# A unit after a slash, as in "R$ 5/kg" (cinco reais por quilo) or "R$ 900/mês" (novecentos reais por mês).
PER_UNIT = {"kg": "quilo", "quilo": "quilo", "g": "grama", "l": "litro", "litro": "litro", "km": "quilômetro",
            "m": "metro", "m2": "metro quadrado", "m²": "metro quadrado", "h": "hora", "hora": "hora",
            "kWh": "quilowatt-hora", "un": "unidade", "unid": "unidade", "unidade": "unidade", "pessoa": "pessoa",
            "noite": "noite", "diária": "diária", "dia": "dia", "mês": "mês", "ano": "ano", "semana": "semana",
            "aula": "aula", "mensal": "mês", "ação": "ação"}
# currency: (singular, plural, hundredth singular, hundredth plural, gender)
CURRENCIES = {"brl": ("real", "reais", "centavo", "centavos", "m"),
              "usd": ("dólar", "dólares", "centavo", "centavos", "m"),
              "eur": ("euro", "euros", "centavo", "centavos", "m"),
              "gbp": ("libra", "libras", "pêni", "pence", "f"),
              "jpy": ("iene", "ienes", "", "", "m"),
              "chf": ("franco suíço", "francos suíços", "centavo", "centavos", "m"),
              "ars": ("peso argentino", "pesos argentinos", "centavo", "centavos", "m")}
CURRENCY_KEYS = {"r$": "brl", "brl": "brl", "real": "brl", "reais": "brl", "us$": "usd", "u$": "usd", "$": "usd",
                 "usd": "usd", "dólar": "usd", "dólares": "usd", "€": "eur", "eur": "eur", "euro": "eur",
                 "euros": "eur", "£": "gbp", "gbp": "gbp", "libra": "gbp", "libras": "gbp", "¥": "jpy", "jpy": "jpy",
                 "iene": "jpy", "ienes": "jpy", "chf": "chf", "ars": "ars"}
SCALE_WORDS = {"mil": ("mil", "mil"), "milhão": ("milhão", "milhões"), "milhões": ("milhão", "milhões"),
               "mi": ("milhão", "milhões"), "bilhão": ("bilhão", "bilhões"), "bilhões": ("bilhão", "bilhões"),
               "bi": ("bilhão", "bilhões"), "trilhão": ("trilhão", "trilhões"), "trilhões": ("trilhão", "trilhões"),
               "tri": ("trilhão", "trilhões")}

# Gender of the word after a number ("vinte e um anos", "vinte e uma pessoas", "duzentas casas"). Closed-class words
# and common verbs mean no noun follows ("o dia 21 de março": vinte e um).
FUNCTION_WORDS = set("""a o as os à às ao aos um uma uns umas de do da dos das em no na nos nas num numa por pelo pela
pelos pelas para pra pro com sem sob sobre entre até desde após ante contra perante e ou nem mas porém que se como
quando onde enquanto porque pois já não sim mais menos muito muita muitos muitas pouco pouca poucos poucas tão tanto
tanta tantos tantas quanto quase apenas só somente também ainda depois antes logo então aqui ali lá aí hoje ontem
amanhã sempre nunca jamais cada outro outra outros outras mesmo mesma mesmos mesmas todo toda todos todas nada nenhum
nenhuma algum alguma alguns algumas este esta isto estes estas esse essa isso esses essas aquele aquela aquilo
aqueles aquelas meu minha meus minhas seu sua seus suas nosso nossa nossos nossas é são era eram foi foram será serão
seja sejam seria há havia houve haverá tem têm tinha teve terá está estão estava estavam esteve cerca perto longe
dentro fora acima abaixo atrás junto aproximadamente exatamente respectivamente vezes""".split())
FEM_NOUNS = set("""pessoa pessoas hora horas vez vezes semana semanas página páginas casa casas moradia moradias escola
escolas empresa empresas cidade cidades criança crianças mulher mulheres menina meninas aula aulas noite noites tarde
tardes manhã manhãs rua ruas linha linhas parte partes vaga vagas cadeira cadeiras mesa mesas xícara xícaras garrafa
garrafas libra libras tonelada toneladas caloria calorias quilocaloria quilocalorias milha milhas polegada polegadas
unidade unidades vitória vitórias derrota derrotas medalha medalhas carta cartas foto fotos imagem imagens moeda moedas
peça peças cota cotas fatura faturas conta contas parcela parcelas prestação prestações questão questões pergunta
perguntas resposta respostas palavra palavras letra letras frase frases nota notas edição edições temporada temporadas
série séries etapa etapas fase fases rodada rodadas partida partidas volta voltas estação estações parada paradas
saída saídas chegada chegadas porta portas janela janelas ilha ilhas praia praias região regiões capital capitais
universidade universidades sala salas cama camas vida vidas morte mortes vítima vítimas espécie espécies obra obras
canção canções música músicas dúzia dúzias década décadas geração gerações estrela estrelas máquina máquinas loja
lojas família famílias mão mãos perna pernas árvore árvores fruta frutas maçã maçãs laranja laranjas banana bananas
bolacha bolachas lata latas caixa caixas bolsa bolsas cerveja cervejas taça taças colher colheres sessão sessões
reunião reuniões lição lições flor flores chave chaves fonte fontes torre torres pele peles idade idades turma turmas
equipe equipes vaca vacas ovelha ovelhas galinha galinhas moto motos bicicleta bicicletas viagem viagens passagem
passagens mensagem mensagens aldeia aldeias favela favelas via vias rodovia rodovias avenida avenidas estrada estradas
cabeça cabeças ação ações operação operações pizza pizzas fatia fatias gota gotas pílula pílulas dose doses cápsula
cápsulas folha folhas diária diárias tentativa tentativas chance chances opção opções escolha escolhas regra regras lei
leis norma normas faixa faixas categoria categorias classe classes prova provas disciplina disciplinas matéria matérias
vacina vacinas cirurgia cirurgias consulta consultas ponte pontes usina usinas fábrica fábricas igreja igrejas
biblioteca bibliotecas emissora emissoras televisão televisões novela novelas apresentação apresentações exposição
exposições cópia cópias versão versões tela telas camisa camisas calça calças blusa blusas bota botas plataforma
plataformas forma formas turma turmas arma armas alma almas chama chamas fila filas sacola sacolas""".split())
MASC_NOUNS = set("""ano anos dia dias mês meses minuto minutos segundo segundos real reais euro euros dólar dólares
centavo centavos quilo quilos quilômetro quilômetros metro metros grau graus litro litros grama gramas ponto pontos
voto votos habitante habitantes menino meninos homem homens aluno alunos estudante estudantes paciente pacientes carro
carros livro livros país países século séculos milhão milhões bilhão bilhões trilhão trilhões problema problemas
sistema sistemas programa programas tema temas idioma idiomas mapa mapas planeta planetas clima climas poema poemas
jogador jogadores jogo jogos gol gols time times lugar lugares prêmio prêmios voo voos trem trens ônibus avião aviões
navio navios café cafés pão pães copo copos prato pratos andar andares apartamento apartamentos quarto quartos banheiro
banheiros capítulo capítulos artigo artigos volume volumes item itens episódio episódios filme filmes município
municípios estado estados funcionário funcionários trabalhador trabalhadores morador moradores brasileiro brasileiros
idoso idosos casal casais pai pais irmão irmãos filho filhos neto netos cachorro cachorros gato gatos animal animais
hectare hectares quilowatt quilowatts watt watts byte bytes megabyte megabytes gigabyte gigabytes centímetro
centímetros milímetro milímetros pé pés dente dentes olho olhos dedo dedos caso casos óbito óbitos morto mortos ferido
feridos turista turistas visitante visitantes torcedor torcedores espectador espectadores cliente clientes usuário
usuários candidato candidatos deputado deputados senador senadores vereador vereadores ministro ministros policial
policiais soldado soldados médico médicos professor professores bairro bairros remédio remédios comprimido comprimidos
ovo ovos biscoito biscoitos pedaço pedaços quilograma quilogramas mililitro mililitros galão galões degrau degraus
passo passos drama dramas dilema dilemas esquema esquemas diploma diplomas aroma aromas cinema cinemas telefonema
telefonemas emblema emblemas panorama panoramas pijama pijamas fantasma fantasmas teorema teoremas sintoma sintomas
trauma traumas enigma enigmas diagrama diagramas cometa cometas atleta atletas poeta poetas guia guias""".split())
FEM_ENDINGS = ("ção", "ções", "são", "sões", "dade", "dades", "tude", "tudes", "gem", "gens", "ise", "ises")
# Adjectives with one form for both genders, looked past: "21 grandes empresas" (vinte e uma grandes empresas).
SKIP_ADJ = {"grandes", "maiores", "menores", "melhores", "piores", "principais", "diferentes", "jovens",
            "importantes", "enormes", "anteriores", "seguintes", "possíveis", "simples", "iguais", "grande", "maior",
            "menor", "melhor", "pior", "principal", "diferente", "jovem", "importante", "enorme", "anterior",
            "seguinte", "excelentes", "felizes", "recentes", "atuais", "fortes", "leves", "breves", "graves"}
# Determiners before a number with its noun left out: "às 21" (vinte e uma), "umas 200" (duzentas).
FEM_DETERMINERS = {"as", "às", "das", "nas", "pelas", "umas", "estas", "essas", "aquelas", "outras", "algumas",
                   "todas", "quantas", "minhas", "suas", "nossas", "tuas", "à"}
_VERBISH = re.compile(r"(?:ou|aram|eram|iram|ava|avam|ará|erá|irá|arão|erão|irão|ando|endo|indo|ado|ados|ido|idos)$")
# Nouns read with an ordinal after "1°" (the degree sign written as an ordinal sign).
ORDINAL_NOUNS = ("lugar", "colocado", "colocada", "andar", "ano", "série", "período", "semestre", "trimestre",
                 "bimestre", "turno", "tempo", "dia", "aniversário", "edição", "etapa", "fase", "nível", "prêmio",
                 "posição", "vez", "grau", "batalhão", "distrito", "turma", "volume", "capítulo", "artigo",
                 "parágrafo", "caderno", "secretário", "sargento", "tenente", "BPM", "DP", "mandato", "escalão")
# Roman numerals after these nouns are cardinals (capítulo IV: capítulo quatro); after a name they are regnal (Dom
# Pedro II: segundo, Luís XIV: catorze), ordinals up to ten and cardinals after.
ROMAN_NOUNS = ("capítulo", "tomo", "volume", "parte", "ato", "livro", "fase", "nível", "título", "anexo", "seção",
               "cena", "canto", "grupo", "categoria", "divisão", "distrito", "episódio", "temporada", "liga", "série",
               "tipo", "etapa", "lição", "unidade", "bloco", "módulo", "zona", "região", "sala", "inciso", "item",
               "artigo", "classe", "turma", "estágio", "grau", "quadro", "tabela", "figura", "apêndice", "lei")
# A capital letter after these nouns is a letter name, vowels included (classe A: classe á, vitamina C, plano B).
LETTER_NOUNS = ("classe", "plano", "vitamina", "série", "tipo", "grupo", "letra", "bloco", "portão", "setor", "nota",
                "categoria", "anexo", "zona", "ala", "opção", "alternativa", "modelo", "lado", "chave", "torre",
                "terminal", "fila", "seção", "item", "prédio", "eixo", "quadra", "lote", "faixa", "geração", "turma",
                "camada", "padrão", "conceito", "fator", "hepatite", "letras")
REGNAL = set("""Pedro João José Luís Luiz Carlos Henrique Eduardo Jorge Guilherme Frederico Filipe Felipe Fernando
Afonso Manuel Sebastião Paulo Pio Bento Leão Gregório Clemente Inocêncio Bonifácio Urbano Alexandre Nicolau Napoleão
Francisco Ricardo Jaime Maria Isabel Elizabeth Elisabete Catarina Leopoldo Vítor Constantino Justiniano Teodósio
Ramsés Ptolomeu Rodolfo Otávio Gustavo Olavo Haroldo Cristiano Alberto Humberto Vitório Juan Isabella Luis""".split())
FEMALE_NAMES = {"Maria", "Isabel", "Elizabeth", "Elisabete", "Catarina", "Isabella", "Leopoldina", "Teresa",
                "Vitória", "Ana", "Joana", "Carlota", "Luísa", "Beatriz", "Leonor", "Margarida", "Cristina", "Juliana",
                "Amélia", "Mariana", "Dona", "Rainha", "Imperatriz", "Princesa"}
FRACTIONS = {2: ("meio", "meios"), 3: ("terço", "terços"), 4: ("quarto", "quartos"), 5: ("quinto", "quintos"),
             6: ("sexto", "sextos"), 7: ("sétimo", "sétimos"), 8: ("oitavo", "oitavos"), 9: ("nono", "nonos"),
             10: ("décimo", "décimos"), 100: ("centésimo", "centésimos"), 1000: ("milésimo", "milésimos")}
SYMBOLS = {"&": " e ", "+": " mais ", "=": " igual a ", "@": " arroba ", "§": " parágrafo ", "%": " por cento ",
           "‰": " por mil ", "°": " graus ", "º": " ", "ª": " ", "×": " vezes ", "€": " euros ", "$": " dólares ",
           "£": " libras ", "½": " meio ", "¼": " um quarto ", "¾": " três quartos ", "²": " ao quadrado ",
           "³": " ao cubo ", "#": " ", "*": " ", "_": " ", "|": " ", "~": " ", "^": " ", "<": " ", ">": " ",
           "\\": " "}
# Telephone and postal-code digits: Brazilians say "meia" (half a dozen) for six there.
PHONE_DIGITS = ["zero", "um", "dois", "três", "quatro", "cinco", "meia", "sete", "oito", "nove"]
# Parts of web and e-mail addresses read as words although they are short or look unpronounceable.
WEB_WORDS = {"com", "org", "net", "gov", "edu", "app", "dev", "uol", "bol", "terra", "info", "site", "blog", "mail",
             "web", "ig", "jus", "leg", "mil", "art", "eco", "tur", "vet", "med", "adv", "nom", "gmail", "hotmail",
             "outlook", "yahoo", "icloud", "live", "msn", "globo", "youtube", "instagram", "facebook", "twitter"}

# Words espeak-ng reads wrongly, respelled for espeak-ng only (the normalized text keeps the real spelling). Checked
# 2026-11-23 on espeak-ng 1.51 (pt-br): it reads "byte" with Portuguese letters (bˈitʃy), "et cetera" as ˈɛtʃ sˌetˈeɾæ,
# the nh of "Fahrenheit" as ɲ, "Celsius" with a stressed final i, "underline" as ˌũŋdeɾəlˈiny, "versus" stressed on
# its last syllable; and acronyms read as words without their Brazilian stress or final vowel (onu ˈonu, usp ˈusp,
# enem ˈeneɪŋ). Matched whatever the case (Unicamp, Enem and Covid are often written so).
RESPELL = {"byte": "baite", "bytes": "baites", "quilobyte": "quilobaite", "quilobytes": "quilobaites",
           "megabyte": "megabaite", "megabytes": "megabaites", "gigabyte": "gigabaite", "gigabytes": "gigabaites",
           "terabyte": "terabaite", "terabytes": "terabaites", "et cetera": "etecétera", "fahrenheit": "fárenraite",
           "celsius": "célsius", "underline": "ãnderlaine", "versus": "vérsus",
           "onu": "onú", "usp": "úspi", "puc": "púqui", "mec": "méqui", "cep": "cépi", "pib": "píbi", "ong": "ôngui",
           "ongs": "ônguis", "sesc": "séski", "enem": "eném", "aids": "áidis", "covid": "covídi",
           "unicamp": "unicâmpi", "unesp": "unéspi", "unifesp": "unifésspi", "fuvest": "fuvésti", "masp": "máspi",
           "uerj": "uérj", "psol": "pessól", "inep": "inépi", "ufba": "úfiba", "fapesp": "fapéspi",
           "sabesp": "sabéspi", "brics": "bríquis", "pec": "péqui"}

AMOUNT = r"(\d{1,3}(?:\.\d{3})+|\d+)(?:([,.])(\d+))?(?!\d)"   # 1.500 / 12,50 / 3.5 (a decimal point)
ABBR_DOT = r"(?:\.(?=\s+[a-zà-úç\d]))?"                         # an abbreviation's period, unless it ends the sentence

# Kokoro-82M's own pipeline maps exactly these tied pairs (misaki 0.9.4 EspeakG2P.e2m) and then drops the remaining
# ties and hyphens; nothing else is mapped.
TIED_MAP = (("a^ɪ", "I"), ("a^ʊ", "W"), ("d^z", "ʣ"), ("d^ʒ", "ʤ"), ("e^ɪ", "A"), ("o^ʊ", "O"), ("s^s", "S"),
            ("t^s", "ʦ"), ("t^ʃ", "ʧ"), ("ɔ^ɪ", "Y"), ("ə^ʊ", "Q"))
SYMBOL_MAP = TIED_MAP + (("^", ""), ("-", ""), ("g", "ɡ"))
# espeak-ng's language switch marks, such as (en) and (pt-br); with --tie their letters are tied too: (e^n)
_LANG_SWITCH = re.compile(r"\((?:\^?[a-z0-9-]){2,12}\^?\)")
_RESPELL_RE = re.compile(r"(?i)(?<![\w-])(" + "|".join(sorted(map(re.escape, RESPELL), key=len, reverse=True))
                          + r")(?![\w-])")
_WORD_AFTER = re.compile(r"\s+([^\W\d_]+)")
_VOWELS = "AEIOUÁÂÃÀÉÊÍÓÔÕÚ"
_ONSETS = {"BR", "BL", "CR", "CL", "DR", "FR", "FL", "GR", "GL", "PR", "PL", "TR", "VR", "CH", "LH", "NH"}
_CODAS = set("SRLNMZX")
_ROMAN = re.compile(r"(?=[MDCLXVI])M{0,3}(?:C[MD]|D?C{0,3})(?:X[CL]|L?X{0,3})(?:I[XV]|V?I{0,3})")
_UP = "A-ZÁÂÃÀÇÉÊÍÓÔÕÚÜ"
_LOW = "a-záâãàçéêíóôõúü"
_MONTH_RX = "|".join(MONTHS)
_LETTER_NAMES = {f for n in ESPEAK_LETTERS.values() if " " not in n
                 for f in (n, n if n.endswith("s") else (n[:-1] if n.endswith("h") else n) + "s")}   # and plurals


# ---- numbers ----

def _unit(n: int, g: str) -> str:
    if n == 1:
        return "uma" if g == "f" else "um"
    if n == 2:
        return "duas" if g == "f" else "dois"
    return UNITS[n]


def _below_100(n: int, g: str = "") -> str:
    if n < 20:
        return _unit(n, g)
    t, u = divmod(n, 10)
    return TENS[t] + (f" e {_unit(u, g)}" if u else "")


def _below_1000(n: int, g: str = "") -> str:
    h, r = divmod(n, 100)
    if not h:
        return _below_100(r, g)
    if h == 1 and not r:
        return "cem"
    head = HUNDREDS[h][:-2] + "as" if g == "f" and h > 1 else HUNDREDS[h]
    return head + (f" e {_below_100(r, g)}" if r else "")


def cardinal(n: int, g: str = "") -> str:
    """A cardinal in words. `g` "f" makes it agree with a feminine noun (uma, duas, vinte e uma, duzentas, duas mil);
    anything else is the masculine, which is also the counting form. Millions are masculine nouns themselves
    (duzentos milhões de pessoas). "e" joins the last group when it is below a hundred or a round hundred (mil e
    cem, dois mil e vinte e cinco, dois milhões e trezentos mil), not otherwise (mil duzentos e cinquenta)."""
    if n < 0:
        return "menos " + cardinal(-n, g)
    if n == 0:
        return "zero"
    if n >= 10 ** 15:
        return _digits(str(n))
    groups: list[tuple[str, int]] = []
    rest = n
    for value, sg, pl in SCALES:
        q, rest = divmod(rest, value)
        if q:
            groups.append((f"{_below_1000(q)} {sg if q == 1 else pl}", q))
    q, rest = divmod(rest, 1000)
    if q:
        groups.append(("mil" if q == 1 else f"{_below_1000(q, g)} mil", q))
    if rest:
        groups.append((_below_1000(rest, g), rest))
    words = [w for w, _ in groups]
    if len(groups) > 1 and (groups[-1][1] < 100 or groups[-1][1] % 100 == 0):
        words[-1] = "e " + words[-1]
    return " ".join(words)


def ordinal(n: int, form: str = "o") -> str:
    """An ordinal: form "o" (primeiro, vigésimo primeiro), "a" (primeira, vigésima primeira), "os" or "as". 1000 is
    milésimo; above it the cardinal is read."""
    if n == 1000:
        words = ["milésimo"]
    elif not 0 < n < 1000:
        return cardinal(n)
    else:
        h, r = divmod(n, 100)
        t, u = divmod(r, 10)
        words = [w for w in (ORD_HUNDREDS[h], ORD_TENS[t], ORD_UNITS[u]) if w]
    if form in ("a", "as"):
        words = [w[:-1] + "a" for w in words]
    if form in ("os", "as"):
        words = [w + "s" for w in words]
    return " ".join(words)


def _digits(s: str, names: list[str] = UNITS) -> str:
    return " ".join(names[int(d)] for d in s if d.isdigit())


def _num(s: str) -> int:
    return int(s.replace(".", ""))


def _value(whole: str, frac: str | None) -> float:
    return float(f"{_num(whole)}.{frac}") if frac else float(_num(whole))


def _decimal(whole: str, sep: str | None, frac: str) -> str:
    """3,5 três vírgula cinco; 3,14 três vírgula catorze; 0,05 zero vírgula zero cinco; 3,14159 três vírgula um
    quatro um cinco nove; 3.5 (a decimal point) três ponto cinco."""
    rest = frac.lstrip("0")
    tail = ["zero"] * (len(frac) - len(rest))
    if rest:
        tail += [cardinal(int(rest))] if len(rest) <= 3 else [UNITS[int(d)] for d in rest]
    return f"{cardinal(_num(whole))} {'ponto' if sep == '.' else 'vírgula'} {' '.join(tail)}"


# ---- grammar context ----

def _following_words(s: str, end: int, k: int = 3) -> list[str]:
    """Up to k words right after position `end` (stops at punctuation or a digit)."""
    out: list[str] = []
    while len(out) < k:
        m = _WORD_AFTER.match(s, end)
        if not m:
            break
        out.append(m.group(1))
        end = m.end()
    return out


def _noun_gender(word: str, strict: bool) -> str:
    """'f' or 'm' when `word` is a noun, '' when it is not. strict: only the nouns listed count (after a year: "em
    2021 houve")."""
    w = word.lower()
    if w in FEM_NOUNS:
        return "f"
    if w in MASC_NOUNS:
        return "m"
    if strict or word[:1].isupper() or w in FUNCTION_WORDS or _VERBISH.search(w):
        return ""
    if w.endswith(FEM_ENDINGS) or (w.endswith(("a", "as")) and not w.endswith(("ista", "istas"))):
        return "f"
    return "m"


def _gender_after(s: str, end: int, strict: bool = False) -> str:
    # "2 a 3 horas", "1 ou 2 pessoas": the noun after the second number decides
    m = re.match(r"\s+(?:a|e|ou|até)\s+\d[\d.,]*\s+([^\W\d_]+)", s[end:])
    if m and re.match(r"(?i:mil|milhões|milhão|bilhões|bilhão)$", m.group(1)) is None:
        return _noun_gender(m.group(1), strict)
    words = _following_words(s, end)
    for i, w in enumerate(words):
        lw = w.lower()
        if lw == "mil":
            continue                                  # 21 mil pessoas: the noun after "mil" decides
        if lw in ("milhão", "milhões", "bilhão", "bilhões", "trilhão", "trilhões"):
            return "m"
        if lw in SKIP_ADJ and i + 1 < len(words):
            continue
        return _noun_gender(w, strict)
    return "m" if words and words[-1].lower() == "mil" else ""


def _number_gender(s: str, start: int, end: int, strict: bool = False) -> str:
    """The agreement of a number from the words around it. A feminine plural determiner decides unless a listed
    masculine noun follows (as 200 restantes: duzentas; às 21: vinte e uma; à 1: uma)."""
    prev = re.search(r"([^\W\d_]+)\s+$", s[:start])
    p = prev.group(1).lower() if prev else ""
    nxt = _following_words(s, end, 1)
    if p in FEM_DETERMINERS and not (nxt and nxt[0].lower() in MASC_NOUNS):
        return "f"
    return _gender_after(s, end, strict)


def _plain_number(m: re.Match) -> str:
    s = m.group(0)
    if len(s) > 1 and s[0] == "0":
        return _digits(s)                             # 007, 0150: digit by digit
    n = _num(s)
    strict = len(s) == 4 and 1000 <= n <= 2100        # a year, unless a listed noun follows (1500 pessoas)
    words = cardinal(n, _number_gender(m.string, m.start(), m.end(), strict))
    nxt = _following_words(m.string, m.end(), 1)
    if n >= 10 ** 6 and not n % 10 ** 6 and nxt and nxt[0][:1].islower() and nxt[0] not in FUNCTION_WORDS:
        words += " de"                                # 2.000.000 habitantes: dois milhões de habitantes
    return words


# ---- dates, times, money ----

def _date(d: int, mo: int, y: int | None = None) -> str | None:
    """12/03/2025 doze de março de dois mil e vinte e cinco; the first day is "primeiro" (1º de maio)."""
    if not (1 <= mo <= 12 and 1 <= d <= 31):
        return None
    day = "primeiro" if d == 1 else cardinal(d)
    return f"{day} de {MONTHS[mo - 1]}" + (f" de {cardinal(y)}" if y is not None else "")


def _year(s: str) -> int:
    y = int(s)
    return (2000 + y if y < 50 else 1900 + y) if len(s) == 2 else y


def _month_abbr_date(m: re.Match) -> str:
    """12 mar. 2025, 12/mar/2025, 5 de dez. de 2024, 12 jan 2025; "12 mar" alone stays (mar is also the sea)."""
    if not (m.group("dot") or m.group("y") or m.group("sep").strip() in ("/", "-")):
        return m.group(0)
    date = _date(int(m.group("d")), MONTH_ABBR[m.group("mon").lower()], int(m.group("y")) if m.group("y") else None)
    if not date:
        return m.group(0)
    ends = m.group("dot") and not m.group("y") and re.match(rf"\s+[{_UP}]", m.string[m.end():])
    return date + ("." if ends else "")                # "... em 12 mar. Depois": the period also ends the sentence


def _clock(h: int, mi: int, sec: int | None = None, full: bool = False) -> str | None:
    """14h35 and 14:35 catorze e trinta e cinco; 9h00 nove horas; 1:15 uma e quinze; 21:00 vinte e uma horas; 0:30
    zero hora e trinta; full (14h35min, 14:35:20) catorze horas e trinta e cinco minutos (e vinte segundos)."""
    if h > 24 or mi > 59 or (sec is not None and sec > 59):
        return None
    hour = cardinal(h, "f")
    hours = f"{hour} {'hora' if h < 2 else 'horas'}"
    if sec is not None:
        return (f"{hours} {cardinal(mi)} {'minuto' if mi == 1 else 'minutos'} e {cardinal(sec)} "
                f"{'segundo' if sec == 1 else 'segundos'}")
    if not mi:
        return hours
    if full:
        return f"{hours} e {cardinal(mi)} {'minuto' if mi == 1 else 'minutos'}"
    return f"{hours if h == 0 else hour} e {cardinal(mi)}"


def _quantity(whole: str, sep: str | None, frac: str | None, sg: str, pl: str, g: str) -> str:
    """A number with its unit: 1 h uma hora, 21 t vinte e uma toneladas, 0 °C zero grau, 2.000.000 km dois milhões de
    quilômetros; a half as said: 2,5 kg dois quilos e meio, 1,5 h uma hora e meia, 0,5 l meio litro; metres with two
    decimals as a height: 1,80 m um metro e oitenta; other decimals with vírgula: 12,3 kg doze vírgula três quilos."""
    n = _num(whole)
    if frac == "5" and sep == "," and " " not in sg:
        half = "meia" if g == "f" else "meio"
        return f"{half} {sg}" if not n else f"{cardinal(n, g)} {sg if n == 1 else pl} e {half}"
    if frac and len(frac) == 2 and sep == "," and sg == "metro":
        c = int(frac)
        if not n:
            return f"{cardinal(c)} {'centímetro' if c == 1 else 'centímetros'}"
        return f"{cardinal(n)} {sg if n == 1 else pl}" + (f" e {cardinal(c)}" if c else "")
    if frac:
        return f"{_decimal(whole, sep, frac)} {sg if _value(whole, frac) < 2 else pl}"
    de = "de " if n >= 10 ** 6 and not n % 10 ** 6 else ""
    return f"{cardinal(n, g)} {de}{sg if n < 2 else pl}"


def _money(whole: str, sep: str | None, frac: str | None, key: str) -> str:
    """R$ 12,50 doze reais e cinquenta centavos; R$ 1,00 um real; R$ 0,50 cinquenta centavos; R$ 2.000.000 dois
    milhões de reais; R$ 1.500.000 um milhão e quinhentos mil reais."""
    sg, pl, sub_sg, sub_pl, g = CURRENCIES[key]
    if frac and sep == "." and len(frac) == 3:
        whole, frac = whole + frac, None              # US$ 1.500 written as a single thousands group
    if frac and (len(frac) > 2 or not sub_sg):
        return f"{_decimal(whole, sep, frac)} {sg if _value(whole, frac) < 2 else pl}"
    w = _num(whole)
    c = int(frac.ljust(2, "0")) if frac else 0
    if not w and c:
        return f"{cardinal(c)} {sub_sg if c == 1 else sub_pl}"
    de = "de " if w >= 10 ** 6 and not w % 10 ** 6 else ""
    s = f"{cardinal(w, g)} {de}{sg if w == 1 else pl}"
    return s + (f" e {cardinal(c)} {sub_sg if c == 1 else sub_pl}" if c else "")


def _scaled(whole: str, sep: str | None, frac: str | None, scale: str, key: str | None) -> str:
    """2,5 milhões (de reais), 1,5 milhão (a value under 2 takes the singular), 3 mil reais, 2 mi, 3 bi."""
    sg, pl = SCALE_WORDS[scale.lower().rstrip(".")]
    if frac:
        num = _decimal(whole, sep, frac)
    else:
        n = _num(whole)
        num = "" if n == 1 and sg == "mil" else cardinal(n, CURRENCIES[key][4] if key and sg == "mil" else "m")
    word = sg if _value(whole, frac) < 2 else pl
    s = f"{num} {word}".strip()
    if key:
        s += f" {'' if sg == 'mil' else 'de '}{CURRENCIES[key][1]}"
    return s


# ---- letters, acronyms, Roman numerals ----

def _spell(word: str, letters: dict, plural: str = "") -> list[str]:
    names = [letters.get(ch, ch) for ch in word.lower()]
    if plural:
        last = names[-1]
        names[-1] = last if last.endswith("s") else (last[:-1] if last.endswith("h") else last) + "s"
    return names


def _join_spelled(names: list[str], espeak: bool) -> str:
    """Letter names as said: separate words in the normalized text, one hyphenated word for espeak-ng (cê-pê-éfe),
    whose stresses PortugueseG2P then reduces to the last one."""
    return "-".join(names) if espeak else " ".join(names)


def _cluster_ok(run: str) -> bool:
    """A consonant run between two vowels splits into a Portuguese coda (none, one of S R L N M Z X, or NS RS BS) and
    an onset (one consonant or a cluster such as BR, TR, CH, NH): trans-por-te, cons-tru-ção, em-bra-pa."""
    for cut in range(len(run)):
        coda, onset = run[:cut], run[cut:]
        if (not coda or (len(coda) == 1 and coda in _CODAS) or coda in ("NS", "RS", "BS")) and \
                (len(onset) == 1 or onset in _ONSETS):
            return True
    return False


def _speakable(word: str) -> bool:
    """Whether an all-caps word reads as a Portuguese word (SUS, ENEM, ANVISA, PETROBRAS, TRANSPORTE) rather than
    letter by letter (CPF, INSS, IBGE, IPTU, BNDES): its onset, coda and every consonant run must be Portuguese."""
    vowels = [i for i, ch in enumerate(word) if ch in _VOWELS]
    if not vowels or (len(word) <= 3 and re.search(f"[{_VOWELS}]{{3}}", word)):
        return False                                  # no vowel, or OEA
    onset, coda = word[:vowels[0]], word[vowels[-1] + 1:]
    if (len(onset) > 1 and onset not in _ONSETS) or len(coda) > 1:
        return False
    return all(_cluster_ok(run) for run in re.findall(f"[^{_VOWELS}]+", word[vowels[0]:vowels[-1] + 1]))


def _acronym(m: re.Match, espeak: bool) -> str:
    word, plural = m.group(1), m.group(2) or ""
    if word in ACRONYM_WORDS:
        return ACRONYM_WORDS[word] + plural
    if word in SHORT_WORDS or re.search(r"[ÁÂÃÀÉÊÍÓÔÕÚ]", word):
        return word.lower() + plural                  # NÃO, É, EU: words in capitals
    if word in ACRONYM_READ or (word not in ACRONYM_SPELLED and len(word) >= 3 and _speakable(word)):
        return word.lower() + plural
    return _join_spelled(_spell(word, ESPEAK_LETTERS if espeak else LETTERS, plural), espeak)


def _initial(m: re.Match, letters: dict) -> str:
    """J. K. Rowling: jota cá Rowling. "a vitamina C. Ela ..." keeps its period: a capitalised function word follows."""
    if m.group(2).lower() in FUNCTION_WORDS or m.group(2).lower() in ("ele", "ela", "eles", "elas", "eu", "você"):
        return m.group(0)
    return letters[m.group(1).lower()] + " "


def _roman(s: str) -> int:
    """Value of a Roman numeral, 0 if `s` is not one."""
    if not s or not _ROMAN.fullmatch(s):
        return 0
    values = [{"I": 1, "V": 5, "X": 10, "L": 50, "C": 100, "D": 500, "M": 1000}[ch] for ch in s]
    return sum(-v if i + 1 < len(values) and v < values[i + 1] else v for i, v in enumerate(values))


def _regnal(m: re.Match) -> str:
    """Dom Pedro II: Dom Pedro segundo; Elizabeth II: Elizabeth segunda; Luís XIV: Luís catorze (ordinals up to ten,
    then cardinals). A one-letter numeral counts only after a known regnal name (Malcolm X, Geração X stay)."""
    name, numeral = m.group(1), m.group(2)
    n = _roman(numeral)
    after = m.string[m.end():]
    if not n or name.lower() in ROMAN_NOUNS or (len(numeral) == 1 and (name not in REGNAL or numeral == "L"
                                                                       or re.match(rf"\.\s+[{_UP}]", after))):
        return m.group(0)
    return f"{name} {cardinal(n) if n > 10 else ordinal(n, 'a' if name in FEMALE_NAMES else 'o')}"


def _roman_before(m: re.Match) -> str:
    """a II Guerra Mundial: a segunda Guerra Mundial; o III Congresso: o terceiro Congresso."""
    article, numeral = m.group(1), m.group(2)
    n = _roman(numeral)
    if not n:
        return m.group(0)
    a = article.lower()
    form = "as" if a in ("as", "das", "nas", "pelas", "às") else "os" if a in ("os", "dos", "nos", "pelos", "aos") \
        else "a" if a in ("a", "da", "na", "pela", "à") else "o"
    return f"{article} {ordinal(n, form)} "


def _roman_ahead(m: re.Match) -> str:
    """II Guerra Mundial: Segunda Guerra Mundial; III Reich: Terceiro Reich (a numeral before a capitalised noun and
    after no name; after a name it is regnal: Dom Pedro II)."""
    n = _roman(m.group(1))
    before = m.string[:m.start()]
    if not n or re.search(rf"[{_UP}][{_LOW}]+\s+$", before):
        return m.group(0)
    w = ordinal(n, "a" if _noun_gender(m.group(2).lower(), False) == "f" else "o")
    start = not before.strip() or re.search(r"[.!?…:\"]\s*$", before)
    return (w[0].upper() + w[1:] if start else w) + " "


def _century(m: re.Match) -> str:
    """século XXI: século vinte e um; século V: século quinto (ordinals up to ten, as for kings)."""
    def one(r: re.Match) -> str:
        n = _roman(r.group(0))
        return (cardinal(n) if n > 10 else ordinal(n)) if n else r.group(0)
    return f"{m.group(1)} " + re.sub(r"[IVXL]+", one, m.group(2))


# ---- other rules ----

def _abbreviation(words: str, terminal: bool):
    def rep(m: re.Match) -> str:
        if "." not in m.group(0) and m.group(0).isupper() and len(m.group(0)) > 2:
            return m.group(0)                         # ETC, APROX in capitals: the acronym pass handles them
        before = m.string[:m.start()]
        start = not before.strip() or re.search(r"[.!?…:\"]\s*$", before)
        upper = m.group(0)[0].isupper() and (start or words not in TITLES)     # o doutor Silva, Vossa Excelência
        w = words[0].upper() + words[1:] if upper else words
        if terminal and m.group(1):
            w += "."
        nxt = m.string[m.end():m.end() + 1]
        return w + (" " if nxt.isalnum() else "")
    return rep


def _street(m: re.Match, word: str) -> str:
    """R. Augusta: rua Augusta; S. José: São José (saint's names keep their capital); but George R. R. Martin and T. S.
    Monk keep their initials (a capitalised word or another initial before)."""
    nxt = re.match(r"\s*([^\W\d_]+)", m.string[m.end():])
    if re.search(rf"[{_UP}][{_LOW}]+\s+$|[{_UP}]\.\s*$", m.string[:m.start()]) or \
            (nxt and nxt.group(1).lower() in FUNCTION_WORDS | {"ele", "ela", "eles", "elas", "eu", "você", "depois"}):
        return m.group(0)                             # "... do grupo S. Depois": the end of a sentence
    start = not m.string[:m.start()].strip() or re.search(r"[.!?…:\"]\s*$", m.string[:m.start()])
    return (word.capitalize() if start or word == "são" else word) + " "


def _dona(m: re.Match) -> str:
    """D. Pedro: Dom Pedro; D. Maria: Dona Maria."""
    name = m.group(1)
    return ("Dona " if name in FEMALE_NAMES or name.endswith("a") else "Dom ") + name


def _web(m: re.Match, espeak: bool) -> str:
    """contato@empresa.com.br: contato arroba empresa ponto com ponto bê erre; www.ibge.gov.br: dáblio dáblio dáblio
    ponto i bê gê é ponto gov ponto bê erre. Short or unpronounceable parts are spelled."""
    s = re.sub(r"^(?i:https?://)", "", m.group(0))
    www = s.lower().startswith("www.")
    s = s[4:] if www else s
    letters = ESPEAK_LETTERS if espeak else LETTERS
    out = [_join_spelled([letters["w"]] * 3, espeak), "ponto"] if www else []
    for part in re.split(r"([.@/_-])", s):
        sep = {".": "ponto", "@": "arroba", "/": "barra", "-": "hífen", "_": "underline"}.get(part)
        up = part.upper()
        if sep:
            out.append(sep)
        elif part.isalpha() and part.lower() not in WEB_WORDS and up not in ACRONYM_READ and \
                (up in ACRONYM_SPELLED or len(part) <= 2 or (len(part) <= 5 and not _speakable(up))):
            out.append(_join_spelled(_spell(part, letters), espeak))
        elif part:
            out.append(part.lower() if part.isupper() else part)
    return " ".join(out)


_PHONE = re.compile(r"(?<![\w+(])(?:\+\s?(?P<cc>\d{1,3})\s?)?(?:\(\s?(?P<ddd>\d{2,3})\s?\)\s?|(?P<ddd2>\d{2})\s)?"
                    r"(?P<a>9?\d{4})(?P<dash>-?)(?P<b>\d{4})(?![\d-])")


def _phone(m: re.Match) -> str:
    """(11) 98765-4321 onze, nove oito sete meia cinco, quatro três dois um; +55 mais cinquenta e cinco. Without an
    area or country code, only a mobile number (9xxxx-xxxx) or a number after a telephone word is read so (a bare
    2014-2018 is a range of years)."""
    country, area, head, tail = m.group("cc"), m.group("ddd") or m.group("ddd2"), m.group("a"), m.group("b")
    context = re.search(r"\b(?i:tel|telefone|telefones|fone|celular|whatsapp|zap|ligue|ligar|contato|ramal|sac|fax)"
                        r"\b\W+(?:\w+\W+){0,3}$", m.string[:m.start()])
    if not (country or m.group("ddd") or ((m.group("ddd2") or m.group("dash")) and context) or
            (m.group("dash") and len(head) == 5 and head[0] == "9")):
        return m.group(0)
    parts = [f"mais {cardinal(int(country))}"] if country else []
    if area:
        parts.append(_digits(area, PHONE_DIGITS) if area[0] == "0" or len(area) != 2 else cardinal(int(area)))
    return ", ".join(parts + [_digits(head, PHONE_DIGITS), _digits(tail, PHONE_DIGITS)])


_RANGE_NUM = r"\d{1,3}(?:\.\d{3})+(?!\d)|\d+(?:[,:]\d{1,2})?"


def _ordinal_suffix(m: re.Match) -> str:
    """1º primeiro, 1ª primeira, 1.º, 2ºs segundos; 1° (a degree sign) only before "de <month>" or an ordinal noun."""
    n, suffix, plural = int(m.group(1)), m.group(2), m.group(3) or ""
    if suffix == "°" and not re.match(rf"\s+(?:de\s+(?:{_MONTH_RX})\b|(?:{'|'.join(ORDINAL_NOUNS)})\b)",
                                      m.string[m.end():]):
        return m.group(0)                             # 30°: degrees
    form = "a" if suffix == "ª" else "o"
    return ordinal(n, form + ("s" if plural else ""))


def _fraction_or_date(m: re.Match) -> str:
    """1/2 meio, 2/3 dois terços, 3/4 três quartos; a day and month 25/12 vinte e cinco de dezembro; 24/7 vinte e
    quatro por sete; others "barra"."""
    a, b = int(m.group(1)), int(m.group(2))
    context = re.search(r"\b(?i:dia|dias|em|desde|até|a partir de|entre|no|na|de)\s+$", m.string[:m.start()])
    proper = 0 < a < b and b in FRACTIONS
    if (a, b) == (24, 7):
        return "vinte e quatro por sete"
    if proper and not (context and context.group(0).strip().lower() in ("dia", "dias", "desde", "a partir de")):
        if b == 2:
            return "meia" if _gender_after(m.string, m.end()) == "f" else "meio"      # 1/2 hora: meia hora
        return f"{cardinal(a)} {FRACTIONS[b][a > 1]}"
    date = _date(a, b) if m.group(1)[0] == "0" or m.group(2)[0] == "0" or context or b <= 12 else None
    return date or f"{m.group(1)} barra {m.group(2)}"


def _normalize(text: str, espeak: bool = False) -> str:
    letters = ESPEAK_LETTERS if espeak else LETTERS
    t = nfc(text).replace("\u2212", "-").replace("\u2011", "-").replace("\u00a0", " ").replace("\u202f", " ")
    # ranges with a dash, before a spaced dash becomes a pause: 9–17 nove a dezessete, 9h-18h nove horas a dezoito horas
    t = re.sub(r"(?<![\d.,:])(\d{1,2}h(?:\d{2})?)\s?[-–]\s?(?=\d{1,2}h)", r"\1 a ", t)
    t = re.sub(rf"(?<![\d.,:])({_RANGE_NUM})\s?–\s?({_RANGE_NUM})(?![\d])", r"\1 a \2", t)
    t = unify_punctuation(t)
    # e-mail and web addresses
    t = re.sub(r"\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b|\b(?:https?://)?(?:www\.)?[\w-]+(?:\.[\w-]+)*"
               r"\.(?:br|com|org|net|gov|edu|io|ai|info|pt|me|tv|app|dev|co|us|uk|eu|online|site|store|tech|ly)\b"
               r"(?:/(?:[\w\-./?=&]*[\w\-/=&])?)?", lambda m: _web(m, espeak), t)
    # abbreviations (S.A., R. and D. need their own rules), weekday ranges (seg. a sex.)
    t = re.sub(rf"(?<![\w.])(?:S\.\s?A\.|S/A\b)(\s+[{_UP}])?",
               lambda m: _join_spelled([letters["s"], letters["a"]], espeak) + ("." + m.group(1) if m.group(1) else ""),
               t)
    t = re.sub(r"(?i)\b(seg|ter|qua|qui|sex|sáb|sab|dom)\.?\s?(?:a|à|-|até)\s?(seg|ter|qua|qui|sex|sáb|sab|dom)\b\.?",
               lambda m: f"{WEEKDAY_ABBR[m.group(1).lower()]} a {WEEKDAY_ABBR[m.group(2).lower()]}", t)
    for pat, words, terminal in ABBREVIATIONS:
        t = re.sub(r"(?<![\w.])(?i:" + pat + r")" + (rf"(?=(\s+[{_UP}])|)" if terminal else "()"),
                   _abbreviation(words, terminal), t)
    t = re.sub(rf"(?<![\w.])R\.\s(?=(?:d[aeo]s?\s)?[{_UP}])", lambda m: _street(m, "rua"), t)
    t = re.sub(rf"(?<![\w.])S\.\s?(?=[{_UP}][{_LOW}])", lambda m: _street(m, "são"), t)
    t = re.sub(rf"(?<![\w.])D\.\s?([{_UP}][{_LOW}]+)", _dona, t)
    # identity numbers, postal codes and telephone numbers (after "tel." and "cel." are words)
    t = re.sub(r"\b(\d{3})\.(\d{3})\.(\d{3})-(\d{2})\b",
               lambda m: ", ".join(_digits(g, PHONE_DIGITS) for g in m.groups()), t)              # CPF 123.456.789-09
    t = re.sub(r"(?<![\d.,/-])(\d{5})-(\d{3})(?![\d-])",
               lambda m: f"{_digits(m.group(1), PHONE_DIGITS)}, {_digits(m.group(2), PHONE_DIGITS)}", t)    # CEP
    t = re.sub(r"\b(0[3589]00)[\s-]?(\d{3})[\s-]?(\d{4})\b",
               lambda m: f"zero {cardinal(int(m.group(1)))}, {_digits(m.group(2), PHONE_DIGITS)}, "
                         f"{_digits(m.group(3), PHONE_DIGITS)}", t)                                  # 0800 123 4567
    t = _PHONE.sub(_phone, t)
    # dates: 2025-03-12, 12/03/2025, 12.03.2025, 12-03-25, 12 mar. 2025, 1 de maio, dia 1
    t = re.sub(r"\b(\d{4})-(\d{1,2})-(\d{1,2})\b",
               lambda m: _date(int(m.group(3)), int(m.group(2)), int(m.group(1))) or m.group(0), t)
    t = re.sub(r"(?<![\d.,/])(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})(?![\d]|[./-]\d)",
               lambda m: _date(int(m.group(1)), int(m.group(3)), _year(m.group(4))) or m.group(0), t)
    t = re.sub(rf"\b(?P<d>\d{{1,2}})(?P<sep>\s?[/-]\s?|\s(?:de\s)?)(?P<mon>(?i:{'|'.join(MONTH_ABBR)}))(?P<dot>\.)?"
               rf"(?:(?:\s?[/-]\s?|\s(?:de\s)?)(?P<y>\d{{4}}))?(?![\w])", _month_abbr_date, t)
    t = re.sub(rf"(?<![\d.,])\b1(?=\s+de\s+(?i:{_MONTH_RX})\b)", "primeiro", t)
    t = re.sub(r"\b((?i:dia))\s1\b(?![\d,:/ºª°]|\.\d)", r"\1 primeiro", t)
    # ordinals: 1º, 1ª, 1.º, 2ºs, 3o andar, 2a série
    t = re.sub(r"\b(\d{1,4})\.?(º|ª|°)(s)?(?![\w])", _ordinal_suffix, t)
    t = re.sub(rf"\b(\d{{1,3}})(o|a|os|as)\b(?=\s+[{_LOW}])", lambda m: ordinal(int(m.group(1)), m.group(2)), t)
    # ranges and scores: 10-15 dez a quinze, 3 x 1 três a um, 2024/25; minus signs; decades (anos 80)
    t = re.sub(rf"(?<![\d.,:/])({_RANGE_NUM})-({_RANGE_NUM})(?![\d/-])", r"\1 a \2", t)
    t = re.sub(r"(?<=\d)\s[xX]\s(?=\d+(?![\d.,]*\s?(?:m|cm|mm|km|metros?)\b))", " a ", t)
    t = re.sub(r"\b(\d{4})/(\d{2}|\d{4})\b", r"\1 a \2", t)
    t = re.sub(r"(?<![\w,.])-(?=\d)", "menos ", t)
    t = re.sub(r"(?<=[^\W\d_])-(?=\d)", " ", t)                          # COVID-19, BR-101
    t = re.sub(r"\b(\d0)'?s\b", r"\1", t)
    # times: 14h35min, 14h35, 14:35, 14:35:20, 14:00h
    t = re.sub(r"(?<![\d.,:])(\d{1,2})\s?h\s?(\d{2})\s?min\b\.?",
               lambda m: _clock(int(m.group(1)), int(m.group(2)), full=True) or m.group(0), t)
    t = re.sub(r"(?<![\d.,:])(\d{1,2})\s?h\s?(\d{2})(?![\d])",
               lambda m: _clock(int(m.group(1)), int(m.group(2))) or m.group(0), t)
    t = re.sub(r"(?<![\d.,:])(\d{1,2}):(\d{2})(?::(\d{2}))?(?![\d:])(?:\s?(?:h|hs|hrs|horas)\b\.?)?",
               lambda m: _clock(int(m.group(1)), int(m.group(2)), int(m.group(3)) if m.group(3) else None)
               or m.group(0), t)
    t = re.sub(r"(?<![\d.,:])(\d+):(\d+)(?![\d:])", r"\1 a \2", t)       # 3:1 (a ratio or a score)
    t = re.sub(r"(?<=\d)\s?[x×]\s?(?=\d)", " por ", t)                   # 3x4: três por quatro
    # money: R$ 12,50, US$ 1,5 bilhão, € 10, 10 euros, 2,5 milhões de reais, 3 mil reais
    amount = r"(?P<w>\d{1,3}(?:\.\d{3})+|\d+)(?:(?P<sep>[,.])(?P<f>\d+))?(?!\d)"
    scale = r"(?:\s?(?P<s>mil|milhões|milhão|bilhões|bilhão|trilhões|trilhão|mi|bi|tri)\b\.?)?"
    cur_pre = r"(?P<c>R\$|US\$|U\$|\$|€|£|¥|(?:BRL|USD|EUR|GBP|JPY|CHF|ARS)\b)"
    cur_post = r"(?P<c>€|(?:reais|real|euros?|dólares|dólar|libras?|ienes?|BRL|USD|EUR)\b)"

    def money(m: re.Match) -> str:
        key = CURRENCY_KEYS[m.group("c").lower()]
        if m.group("s"):
            return _scaled(m.group("w"), m.group("sep"), m.group("f"), m.group("s"), key)
        return _money(m.group("w"), m.group("sep"), m.group("f"), key)
    t = re.sub(r"(?<![\w.,/])" + cur_pre + r"\s?" + amount + scale, money, t)
    t = re.sub(r"(?<![\d.,:/])" + amount + scale + r"\s?(?:de\s)?" + cur_post, money, t)
    # percent and per mille
    t = re.sub(r"(?<![\d.,:/])" + AMOUNT + r"\s?([%‰])",
               lambda m: (_decimal(m.group(1), m.group(2), m.group(3)) if m.group(3) else cardinal(_num(m.group(1))))
               + (" por cento" if m.group(4) == "%" else " por mil"), t)
    # units: 90 km/h, 1 h, 21 kg, 3,5 °C, 200 t
    unit_rx = "|".join(re.escape(u) for u in sorted(UNIT_WORDS, key=len, reverse=True))
    t = re.sub(r"(?<![\d.,:/])" + AMOUNT + r"\s?(" + unit_rx + r")(?![\w²³/-])" + ABBR_DOT,
               lambda m: _quantity(m.group(1), m.group(2), m.group(3), *UNIT_WORDS[m.group(4)]), t)
    per_rx = "|".join(re.escape(u) for u in sorted(PER_UNIT, key=len, reverse=True))
    t = re.sub(r"\b(reais|real|euros?|dólares|dólar|libras?|centavos?)\s?/\s?(" + per_rx + r")(?![\w²])\.?",
               lambda m: f"{m.group(1)} por {PER_UNIT[m.group(2)]}", t)
    # scales without a currency: 2,5 milhões de pessoas, 1,5 mil, 3 mi de habitantes
    t = re.sub(r"(?<![\d.,:/])" + AMOUNT + r"\s?(milhões|milhão|bilhões|bilhão|trilhões|trilhão|mil|mi|bi|tri)\b"
               r"(?(3)|(?=\s+de\b))",
               lambda m: _scaled(m.group(1), m.group(2), m.group(3), m.group(4), None)
               if m.group(3) or m.group(4) in ("mi", "bi", "tri") else m.group(0), t)
    # unit symbols without a number before them: "por m²" (por metro quadrado), "quantos km?" (quilômetros)
    t = re.sub(r"(?<![\w/])(" + "|".join(re.escape(u) for u in STANDALONE_UNITS) + r")(?![\w²³/])",
               lambda m: UNIT_WORDS[m.group(1)][0 if re.search(r"\b(?i:por|o|um|cada)\s+$", m.string[:m.start()])
                                                or re.match(r"\s?\d", m.string[m.end():]) else 1], t)   # km 23
    # fractions and days of the month, decimals, version numbers
    t = re.sub(r"(?<=\d)\s?([½¼¾])", lambda m: " e" + SYMBOLS[m.group(1)].rstrip(), t)   # 2 ½: dois e meio
    t = re.sub(r"(?<![\d/.,])(\d{1,2})/(\d{1,4})(?![\d/])", _fraction_or_date, t)
    t = re.sub(r"(?<![\d.,])(\d{1,3}(?:\.\d{3})+|\d+),(\d+)(?![\d,])",
               lambda m: _decimal(m.group(1), ",", m.group(2)), t)
    t = re.sub(r"\b\d+(?:\.\d+)+\b", lambda m: m.group(0) if re.fullmatch(r"\d{1,3}(?:\.\d{3})+", m.group(0)) else
               " ponto ".join(cardinal(int(p)) if not (len(p) > 1 and p[0] == "0") else _digits(p)
                              for p in m.group(0).split(".")), t)                # 3.5, 2.1.4 (not 1.500)
    # Roman numerals: século XXI, capítulo IV, Dom Pedro II, a II Guerra Mundial, a bare XIV
    t = re.sub(r"\b((?i:séculos?))\s([IVXL]+\b(?:(?:\s?[,–-]\s?|\s(?:e|ou|a|ao|até)\s)[IVXL]+\b)*)", _century, t)
    t = re.sub(r"\b((?i:" + "|".join(ROMAN_NOUNS) + r"))\s([IVXL]+)\b(?![\w'])",
               lambda m: f"{m.group(1)} {cardinal(_roman(m.group(2)))}" if _roman(m.group(2)) else m.group(0), t)
    t = re.sub(rf"\b((?i:o|a|os|as|do|da|dos|das|no|na|nos|nas|ao|à|aos|às|pelo|pela|pelos|pelas))\s([IVX]+)\s"
               rf"(?=[{_UP}][{_LOW}])", _roman_before, t)
    t = re.sub(rf"(?<![\w.])([IVX]{{2,}}|I(?=\s(?:Guerra|República|Reich|Império|Bienal|Congresso)))"
               rf"\s(?=([{_UP}][{_LOW}]+))", _roman_ahead, t)
    t = re.sub(rf"\b([{_UP}][{_LOW}]+)\s([IVXL]+)\b(?![\w'])", _regnal, t)
    t = re.sub(r"(?<![\w.])([IVX]{2,})(?![\w.])", lambda m: cardinal(_roman(m.group(1))) if _roman(m.group(1))
               and m.group(1) not in ("XX", "XXX") else m.group(0), t)
    # remaining integers, after splitting letters from digits (4G, MP3, G20)
    t = re.sub(r"(?<![\w])([^\W\d_])(?=\d)|(?<=\d)([^\W\d_])(?!\w)",
               lambda m: f" {letters.get((m.group(1) or m.group(2)).lower(), m.group(0))} ", t)
    t = re.sub(r"(?<=[^\W\d_])(?=\d)|(?<=\d)(?=[^\W\d_])", " ", t)
    t = re.sub(r"\b\d{1,3}(?:\.\d{3})+\b|\b\d+\b", _plain_number, t)
    # symbols, acronyms and single capital letters
    t = re.sub(r"\b([A-Z])&([A-Z])\b", lambda m: f"{letters[m.group(1).lower()]} e {letters[m.group(2).lower()]}", t)
    for sym, word in SYMBOLS.items():
        t = t.replace(sym, word)
    t = re.sub(rf"\b([{_UP}]{{2,}}|CNPq|UnB|PCdoB)(s)?\b", lambda m: _acronym(m, espeak), t)
    t = re.sub(rf"\b((?i:{'|'.join(LETTER_NOUNS)}))\s([A-Z])\b(?![\w'])",
               lambda m: f"{m.group(1)} {letters[m.group(2).lower()]}", t)          # classe A, plano B, vitamina C
    t = re.sub(rf"(?<![\w.'])([B-DF-HJ-NP-TV-Z])\.\s?(?=([{_UP}][^\W\d_]*))", lambda m: _initial(m, letters), t)
    t = re.sub(r"(?<![\w'-])([B-DF-HJ-NP-TV-Z])(?![\w'-])", lambda m: letters[m.group(1).lower()], t)    # nota C
    t = t.replace("/", " ")
    t = re.sub(r"(?<![\w])-+(?![\w])", " ", t)
    t = re.sub(r"\s+([,.;:!?…)])", r"\1", clean_spaces(t))
    t = re.sub(r"\(\s+", "(", t)
    return keep_final_punct(text, t)


def normalize(text: str) -> str:
    """Plain Brazilian Portuguese text to the words a speaker says: no digits, abbreviations or unit symbols remain."""
    return _normalize(text)


def _espeak_form(words: str) -> str:
    """The words of one chunk as given to espeak-ng: respelled where it misreads them, case kept (as Kokoro-82M's
    pipeline gives them). A chunk that is only the verb "é" ("Sim, é.", "É!") espeak-ng reads as the letter with its
    accent named, ˌɛaɡˈudʊ, and a chunk that is only the conjunction "e" ("E, de repente") as the letter, ˈɛ: they are
    given as "éh" (ˈɛ) and "i" (ˈi)."""
    if words in ("é", "É"):
        return "éh"
    if words in ("e", "E"):
        return "i"
    return _RESPELL_RE.sub(lambda m: RESPELL[m.group(1).lower()], words)


def _spelled_stress(words: str, ph: str) -> str:
    """A spelled acronym, one hyphenated word of letter names for espeak-ng, keeps only its last primary stress
    (cê-pê-éfe: sˈepˈeˈɛfy becomes sˌepˌeˈɛfy, the form espeak-ng gives the acronyms it spells itself). Words and
    phoneme words are paired by position; when espeak-ng split or joined a word, the chunk is left as it is."""
    ws, ps = words.split(), ph.split()
    if len(ws) != len(ps):
        return ph
    out = []
    for w, p in zip(ws, ps):
        n = p.count("ˈ")
        if n > 1 and "-" in w and all(part in _LETTER_NAMES for part in w.split("-")):
            p = p.replace("ˈ", "ˌ", n - 1)
        out.append(p)
    return " ".join(out)


class _TiedEspeak(Espeak):
    """The espeak-ng program with a tie inside multi-letter phonemes (`--tie=^`), as misaki asks the library."""

    def _run(self, lines: list[str]) -> list[str]:
        r = subprocess.run([self.bin, "-q", "--ipa", "--tie=^", "-v", self.voice, "-b", "1"],
                           input="\n".join(lines) + "\n", capture_output=True, text=True, encoding="utf-8",
                           check=True)
        return [ln.strip() for ln in r.stdout.splitlines() if ln.strip()]


class PortugueseG2P:
    """Callable like the misaki G2P classes: returns (phonemes, None)."""

    lang = "pt"

    def __init__(self):
        self.espeak = _TiedEspeak("pt-br")

    def phonemize_normalized(self, text: str) -> str:
        """`text` in the espeak-ng form of `_normalize` (spelled acronyms are hyphenated letter names)."""
        pairs = chunk(text)
        if not pairs:
            return ""
        forms = [_espeak_form(w) for w, _ in pairs]
        ph = [_spelled_stress(f, p) for f, p in zip(forms, self.espeak(forms))]
        ps = join_chunks([_LANG_SWITCH.sub("", p) for p in ph], [p for _, p in pairs])
        return to_vocab(map_symbols(ps, list(SYMBOL_MAP)))

    def __call__(self, text: str):
        # the text is normalized in its espeak-ng form (letter names respelled, spelled acronyms hyphenated);
        # `normalize` gives the same words as a reader says them
        return self.phonemize_normalized(_normalize(text, espeak=True)), None

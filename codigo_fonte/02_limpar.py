"""Produz um CSV analítico, com uma linha por AppID, e um registro de auditoria JSON."""
import argparse
import bisect
import csv
import io
import json
import math
import re
import unicodedata
from collections import Counter
from datetime import date, datetime
from pathlib import Path
from zipfile import ZipFile

CORTE = date(2026, 11, 28)
FAIXAS = ["(0,5]", "(5,10]", "(10,20]", "(20,40]", "(40,60]", "(60,+inf)"]
LIMITES = [5, 10, 20, 40, 60]
MESES = dict(zip("jan feb mar apr may jun jul aug sep oct nov dec".split(), range(1, 13)))


def registros(arquivo):
    """Percorre o objeto JSON por blocos, preservando e verificando as chaves AppID."""
    dec = json.JSONDecoder()
    buf = ""
    pos = 0

    def carregar():
        nonlocal buf, pos
        bloco = arquivo.read(1024 * 1024)
        buf = buf[pos:] + bloco
        pos = 0
        return bool(bloco)

    def proximo():
        nonlocal pos
        while True:
            while pos < len(buf) and buf[pos].isspace():
                pos += 1
            if pos < len(buf):
                return buf[pos]
            if not carregar():
                return ""

    def consumir(ch):
        nonlocal pos
        if proximo() != ch:
            raise ValueError(f"JSON inválido, esperado {ch!r}")
        pos += 1

    def ler():
        nonlocal pos
        proximo()
        while True:
            try:
                item, pos = dec.raw_decode(buf, pos)
                return item
            except json.JSONDecodeError:
                if not carregar():
                    raise

    consumir("{")
    while proximo() != "}":
        chave = ler()
        consumir(":")
        yield chave, ler()
        if proximo() == "}":
            break
        consumir(",")
    consumir("}")
    if proximo():
        raise ValueError("Conteúdo inesperado após o objeto JSON")


def texto(v):
    return " ".join(unicodedata.normalize("NFC", str(v or "")).replace("\x00", "").split())


def lista(v):
    if isinstance(v, dict):
        v = list(v)
    if not isinstance(v, list):
        return []
    itens = {}
    for item in v:
        s = texto(item)
        if s:
            itens.setdefault(s.casefold(), s)
    return list(itens.values())


def numero(v, inteiro=False):
    if isinstance(v, bool) or v is None:
        return None
    try:
        n = float(v)
    except (ValueError, TypeError, OverflowError):
        return None
    if not math.isfinite(n) or n < 0 or (inteiro and not n.is_integer()):
        return None
    return int(n) if inteiro else n


def data_lancamento(v):
    """Mantém a precisão de mês quando a fonte omite o dia."""
    s = texto(v)
    for fmt, precisao in [("%Y-%m-%d", "dia"), ("%Y-%m", "mes")]:
        try:
            return datetime.strptime(s, fmt).date(), precisao
        except ValueError:
            pass
    m = re.fullmatch(r"([A-Za-z]+)\.?\s+(?:(\d{1,2}),?\s+)?(\d{4})", s)
    if m and m[1][:3].lower() in MESES:
        try:
            return date(int(m[3]), MESES[m[1][:3].lower()], int(m[2] or 1)), "dia" if m[2] else "mes"
        except ValueError:
            pass
    return None, None


def serializar(v):
    return json.dumps(v, ensure_ascii=False, separators=(",", ":"))


def executar(pacote, destino, auditoria):
    jogos, vistos = [], set()
    portfolio = Counter()
    motivos = Counter()
    chaves_csv, chaves_json, larguras = set(), set(), Counter()
    with ZipFile(pacote) as z:
        csv.field_size_limit(8 * 1024 * 1024)
        with io.TextIOWrapper(z.open("games.csv"), encoding="utf-8-sig", newline="") as f:
            r = csv.reader(f)
            cab = next(r)
            for linha in r:
                larguras[len(linha)] += 1
                chaves_csv.add(linha[0])
        fonte = {"edicao": 62, "data_fonte": CORTE.isoformat(), "cabecalho_csv": len(cab),
                 "linhas_csv": sum(larguras.values()), "campos_por_linha_csv": dict(larguras),
                 "coluna_fundida": "DiscountDLC count" in cab}
        with io.TextIOWrapper(z.open("games.json"), encoding="utf-8-sig") as entrada:
            for chave, g in registros(entrada):
                chaves_json.add(chave)
                motivos["lidos"] += 1
                app = numero(chave, True)
                if not app or not texto(g.get("name")):
                    motivos["sem_identificacao"] += 1
                    continue
                if app in vistos:
                    motivos["appid_repetido"] += 1
                    continue
                vistos.add(app)
                dt, precisao = data_lancamento(g.get("release_date"))
                if not dt or dt > CORTE:
                    motivos["data_invalida_ou_futura"] += 1
                    continue
                editores = lista(g.get("publishers"))
                portfolio.update(p.casefold() for p in editores)
                generos = lista(g.get("genres"))
                if not generos:
                    motivos["sem_genero"] += 1
                    continue
                preco = numero(g.get("price"))
                pos, neg = [numero(g.get(k), True) for k in ("positive", "negative")]
                if None in (preco, pos, neg):
                    motivos["medida_essencial_invalida"] += 1
                    continue
                if preco == 0:
                    motivos["gratuito"] += 1
                    continue
                total = pos + neg
                if total < 50:
                    motivos["menos_de_50"] += 1
                    continue
                dia = dt.day if precisao == "dia" else None
                tags = lista(g.get("tags"))
                mc = numero(g.get("metacritic_score"), True)
                jogo = dict(appid=app, nome=texto(g["name"]),
                            lancamento=dt.isoformat() if dia else dt.strftime("%Y-%m"),
                            precisao_data=precisao, ano=dt.year, mes=dt.month, dia=dia,
                            preco_usd=preco, faixa_preco_usd=FAIXAS[bisect.bisect_left(LIMITES, preco)],
                            positivas=pos, negativas=neg, avaliacoes=total, aprovacao_pct=round(100*pos/total, 6),
                            indie=int(any(v.casefold() == "indie" for v in generos)),
                            generos=generos, tags=tags, categorias=lista(g.get("categories")),
                            desenvolvedores=lista(g.get("developers")), publishers=editores,
                            idiomas=lista(g.get("supported_languages")),
                            windows=g.get("windows"), mac=g.get("mac"), linux=g.get("linux"),
                            proprietarios_estimados=texto(g.get("estimated_owners")),
                            pico_simultaneos=numero(g.get("peak_ccu"), True),
                            metacritic=mc if mc and mc <= 100 else None,
                            tempo_medio_min=numero(g.get("average_playtime_forever"), True))
                jogos.append(jogo)
    if not jogos:
        raise ValueError("Nenhum jogo passou nos filtros. Verifique a edição de entrada.")
    destino.parent.mkdir(parents=True, exist_ok=True)
    parcial = destino.with_suffix(".parcial")
    with parcial.open("w", encoding="utf-8-sig", newline="") as out:
        writer = None
        for jogo in sorted(jogos, key=lambda j: j["appid"]):
            n = max((portfolio[p.casefold()] for p in jogo["publishers"]), default=None)
            jogo["portfolio_publisher_max"] = n
            jogo["porte_publisher"] = ("desconhecido" if n is None else "1" if n == 1
                                       else "2-19" if n < 20 else "20+")
            if writer is None:
                writer = csv.DictWriter(out, fieldnames=list(jogo))
                writer.writeheader()
            writer.writerow({k: serializar(v) if isinstance(v, list) else v for k, v in jogo.items()})
    motivos["retidos"] = len(jogos)
    excluidos = sum(n for k, n in motivos.items() if k not in ("lidos", "retidos"))
    assert motivos["lidos"] == motivos["retidos"] + excluidos
    fonte["appids_comuns"] = len(chaves_csv & chaves_json)
    fonte["appids_so_json"] = len(chaves_json - chaves_csv)
    fonte["appids_so_csv"] = len(chaves_csv - chaves_json)
    parcial.replace(destino)
    rel = dict(fonte=fonte, contagem=motivos, datas_so_mes=sum(j["dia"] is None for j in jogos),
               jogos_com_tags=sum(bool(j["tags"]) for j in jogos),
               tempo_zero=sum(j["tempo_medio_min"] == 0 for j in jogos))
    auditoria.parent.mkdir(parents=True, exist_ok=True)
    auditoria.write_text(json.dumps(rel, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(rel, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("pacote", type=Path)
    p.add_argument("destino", type=Path)
    p.add_argument("--auditoria", type=Path, default=Path("auditoria.json"))
    a = p.parse_args()
    executar(a.pacote, a.destino, a.auditoria)


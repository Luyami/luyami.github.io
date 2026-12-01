"""Confronta os índices do HTML final com o CSV que o usuário recebe, jogo a jogo."""
import argparse
import base64
import csv
import gzip
import hashlib
import json
import re
from collections import Counter
from pathlib import Path


def exigir(condicao, mensagem):
    if not condicao:
        raise ValueError(mensagem)


def conferir(arquivo, pagina):
    html = pagina.read_text(encoding="utf-8")
    bloco = re.search(r'<script id="dataset" type="application/octet-stream">([^<]+)</script>', html)
    exigir(bloco, "O HTML não contém a base incorporada.")
    dados = json.loads(gzip.decompress(base64.b64decode(bloco[1], validate=True)))
    exigir(dados["csv_sha256"] == hashlib.sha256(arquivo.read_bytes()).hexdigest(),
           "A impressão digital do CSV diverge da gravada no HTML.")
    indices = [dict(genero=[], tag=[]) for _ in dados["titulos"]]
    for campo, grupos in dados["grupos"].items():
        for valor, membros in grupos:
            for i in membros:
                if campo in ("genero", "tag"):
                    indices[i][campo].append(valor)
                else:
                    exigir(campo not in indices[i], f"{campo} repetido para o jogo {i}")
                    indices[i][campo] = valor
    mensal, anual, ids = Counter(), Counter(), set()
    faixas = ["(0,5]", "(5,10]", "(10,20]", "(20,40]", "(40,60]", "(60,+inf)"]
    with arquivo.open(encoding="utf-8-sig", newline="") as f:
        for i, linha in enumerate(csv.DictReader(f)):
            app = int(linha["appid"])
            exigir(app not in ids, f"AppID repetido: {app}")
            ids.add(app)
            exigir(dados["titulos"][i] == [app, linha["nome"]], f"Identidade divergente: {app}")
            pos, neg = int(linha["positivas"]), int(linha["negativas"])
            total, preco = int(linha["avaliacoes"]), float(linha["preco_usd"])
            exigir(total == pos + neg and total >= 50 and preco > 0, f"Recorte inválido: {app}")
            exigir(abs(float(linha["aprovacao_pct"]) - 100 * pos / total) < 1e-6, f"Aprovação: {app}")
            item = indices[i]
            esperados = dict(data=linha["lancamento"], preco=preco, positivas=pos, negativas=neg,
                             faixa=faixas.index(linha["faixa_preco_usd"]))
            for k, v in esperados.items():
                exigir(item[k] == v, f"Valor de {k} divergente: {app}")
            for k, coluna in [("minutos", "tempo_medio_min"), ("portfolio", "portfolio_publisher_max")]:
                exigir(str(item.get(k, "")) == linha[coluna], f"{k} divergente: {app}")
            for k, coluna in [("genero", "generos"), ("tag", "tags")]:
                esperado = sorted(json.loads(linha[coluna]))
                rotulos = sorted(dados[coluna][j] for j in item[k])
                exigir(rotulos == esperado and len(rotulos) == len(set(rotulos)), f"{coluna}: {app}")
            ano = int(linha["ano"])
            mensal[(ano, int(linha["mes"]))] += 1
            anual[(ano, int(linha["indie"]))] += 1
    for chave, esperado in [("mensal", mensal), ("anual", anual)]:
        exigir({(a, b): n for a, b, n in dados[chave]} == esperado, f"Agregação {chave} divergente")
    cont = dados["auditoria"]["contagem"]
    exigir(len(ids) == len(indices) == cont["retidos"], "Alguns jogos ficaram de fora.")
    perdas = sum(n for k, n in cont.items() if k not in ("retidos", "lidos"))
    exigir(cont["lidos"] == perdas + len(ids), "O total de exclusões não fecha.")
    print(f"Conferidos {len(ids):,} jogos, seus atributos de análise e os agregados anuais e mensais.")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("csv", type=Path)
    p.add_argument("html", type=Path)
    args = p.parse_args()
    conferir(args.csv, args.html)


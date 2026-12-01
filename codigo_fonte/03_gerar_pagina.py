"""Valida o CSV, agrega os dados e incorpora D3, fontes e visualizações em um HTML offline."""
import argparse
import base64
import gzip
import hashlib
import json
from collections import defaultdict
from pathlib import Path

import pandas as pd

WEB = Path(__file__).resolve().parent / "web"
FAIXAS = ["(0,5]", "(5,10]", "(10,20]", "(20,40]", "(40,60]", "(60,+inf)"]


def carregar(csv_path, rel):
    df = pd.read_csv(csv_path, keep_default_na=False, encoding="utf-8-sig")
    assert len(df) == rel["contagem"]["retidos"] and df.appid.is_unique
    assert (df.preco_usd > 0).all() and (df.avaliacoes >= 50).all()
    assert (df.avaliacoes == df.positivas + df.negativas).all()
    assert (df.aprovacao_pct - df.positivas * 100 / df.avaliacoes).abs().max() < 0.000001
    assert set(df.faixa_preco_usd) <= set(FAIXAS)
    for col in ["generos", "tags"]:
        df[col] = df[col].map(json.loads)
    assert df.generos.map(bool).all()
    assert (df.indie == df.generos.map(lambda g: int("indie" in [x.casefold() for x in g]))).all()
    dc = pd.to_datetime(df.lancamento.str[:7], format="%Y-%m")
    assert (dc.dt.month == df.mes).all() and (dc.dt.year == df.ano).all()
    return df


def preparar(df, rel):
    # Normalização das listas em índices de pertinência: 1 jogo contribui uma vez
    # por rótulo, independentemente da quantidade de gêneros ou de tags.
    generos = sorted(df.generos.explode().dropna().unique())
    tags = sorted(df.tags.explode().dropna().unique())
    ig = {g: i for i, g in enumerate(generos)}
    it = {t: i for i, t in enumerate(tags)}
    mensal = df.groupby(["ano", "mes"]).size()
    anual = df.groupby(["ano", "indie"]).size()
    # Cada valor ou rótulo aponta para os jogos que o compartilham. Assim as
    # interseções de filtros preservam a unidade jogo sem enviar o CSV ao site.
    indice = {k: defaultdict(list) for k in
              ("data", "preco", "positivas", "negativas", "minutos", "portfolio", "faixa", "genero", "tag")}
    titulos = []
    for i, j in enumerate(df.itertuples(index=False)):
        titulos.append([j.appid, j.nome])
        atributos = dict(data=j.lancamento, preco=j.preco_usd, positivas=j.positivas,
                         negativas=j.negativas, minutos=j.tempo_medio_min,
                         portfolio=j.portfolio_publisher_max, faixa=FAIXAS.index(j.faixa_preco_usd))
        for k, v in atributos.items():
            if v != "":
                indice[k][v].append(i)
        for g in j.generos:
            indice["genero"][ig[g]].append(i)
        for t in j.tags:
            indice["tag"][it[t]].append(i)
    grupos = {k: list(tabela.items()) for k, tabela in indice.items()}
    return dict(generos=generos, tags=tags, titulos=titulos, grupos=grupos, auditoria=rel,
                mensal=[[int(a), int(m), int(v)] for (a, m), v in mensal.items()],
                anual=[[int(a), int(i), int(v)] for (a, i), v in anual.items()])


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("csv", type=Path)
    p.add_argument("html", type=Path)
    p.add_argument("--auditoria", type=Path, default=Path(__file__).with_name("auditoria.json"))
    a = p.parse_args()
    rel = json.loads(a.auditoria.read_text(encoding="utf-8"))
    dados = preparar(carregar(a.csv, rel), rel)
    dados["csv_sha256"] = hashlib.sha256(a.csv.read_bytes()).hexdigest()
    def fonte(nome):
        return "data:font/woff2;base64," + base64.b64encode((WEB/nome).read_bytes()).decode("ascii")

    css = (WEB/"estilo.css").read_text(encoding="utf-8").replace("@DISPLAY@", fonte("display.woff2"))
    css = css.replace("@BODY@", fonte("body.woff2"))
    base = json.dumps(dados, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")
    packed = base64.b64encode(gzip.compress(base, mtime=0)).decode("ascii")
    modelo = (WEB/"pagina.html").read_text(encoding="utf-8")
    licencas = "\n\n".join((WEB/n).read_text(encoding="utf-8") for n in
                         ("LICENCA-D3.txt", "LICENCA-Barlow.txt", "LICENCA-DMSans.txt"))
    for chave, valor in (("{{CSS}}", css), ("{{LICENCAS}}", licencas), ("{{D3}}", (WEB/"d3.min.js").read_text(encoding="utf-8")),
                         ("{{JS}}", "\n".join((WEB/n).read_text(encoding="utf-8") for n in
                                              ("graficos.js", "exploracao.js"))), ("{{DADOS}}", packed)):
        modelo = modelo.replace(chave, valor)
    a.html.parent.mkdir(parents=True, exist_ok=True)
    parcial = a.html.with_suffix(".parcial")
    parcial.write_text(modelo, encoding="utf-8")
    parcial.replace(a.html)
    print(f"{len(dados['titulos'])} jogos validados. HTML com {a.html.stat().st_size:,} bytes.")


if __name__ == "__main__":
    main()


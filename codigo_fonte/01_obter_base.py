"""Baixa a edição analisada do Kaggle e verifica a integridade do pacote."""
import argparse
import hashlib
import shutil
import urllib.request
from pathlib import Path

URL = "https://www.kaggle.com/api/v1/datasets/download/fronkongames/steam-games-dataset?datasetVersionNumber=62"
SHA256 = "60cdc64861dead39f43f8e1840934a29a28b5fdb11fce2071f79337c3094f846"


def verificar(arquivo):
    h = hashlib.sha256()
    with arquivo.open("rb") as entrada:
        for bloco in iter(lambda: entrada.read(1024 * 1024), b""):
            h.update(bloco)
    if h.hexdigest() != SHA256:
        raise ValueError("O SHA-256 difere da edição 62 analisada.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("arquivo", type=Path, nargs="?", default=Path("steam-v62.zip"))
    destino = parser.parse_args().arquivo
    destino.parent.mkdir(parents=True, exist_ok=True)
    if destino.exists():
        verificar(destino)
    else:
        parcial = destino.with_suffix(".baixando")
        req = urllib.request.Request(URL, headers={"User-Agent": "steam-atlas/1.0"})
        with urllib.request.urlopen(req, timeout=180) as origem, parcial.open("wb") as saida:
            shutil.copyfileobj(origem, saida, 1024 * 1024)
        verificar(parcial)
        parcial.replace(destino)
    print(f"Edição 62 verificada: {destino} ({destino.stat().st_size:,} bytes).")


if __name__ == "__main__":
    main()


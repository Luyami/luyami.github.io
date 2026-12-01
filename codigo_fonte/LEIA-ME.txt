DO INDIE AO BLOCKBUSTER
Código da limpeza e da apresentação interativa | Steam Games Dataset, edição 62

PARA APRESENTAR
Abra o index.html entregue em um navegador atual. D3 7.9.0, as fontes e os dados necessários estão no próprio arquivo. Percorra as seções pela rolagem. O link da fonte e os links das lojas dos jogos são externos.

RECORTE
O CSV entregue reúne 26.519 AppIDs únicos, de 1997 a 2026. A página abre em 2015–2025, período usado na figura da proposta, com 23.659 jogos. Limpar filtros exibe todos os anos. O calendário abre em 2024, o ano com mais lançamentos no recorte inicial. A arte de capa retrata o período fixo de 2015–2025.

REPRODUÇÃO
Extraia este ZIP mantendo a pasta web ao lado dos scripts. Em um terminal, a partir da pasta extraída, execute os comandos abaixo. Testado com Python 3.12 e pandas 3.0.1. Apenas o download da fonte e a primeira instalação do pandas precisam de internet.

python -m pip install -r requirements.txt
python 01_obter_base.py steam-v62.zip
python 02_limpar.py steam-v62.zip steam_jogos_limpos.csv --auditoria auditoria.json
python 03_gerar_pagina.py steam_jogos_limpos.csv index.html --auditoria auditoria.json
python 04_conferir.py steam_jogos_limpos.csv index.html

EFEITO DE CADA SCRIPT
01_obter_base.py baixa a versão 62 e confere o SHA-256 do pacote antes de disponibilizá-lo. Se o ZIP já existe, apenas o verifica.
02_limpar.py inspeciona o cabeçalho e as larguras das linhas do CSV bruto e compara os AppIDs dos dois formatos. Lê o JSON por blocos e normaliza nomes, listas, datas e valores numéricos. Calcula o portfólio de cada editora antes dos filtros de gênero, preço e avaliações. Aplica uma sequência exclusiva de descartes, deriva indicadores e grava um único CSV e a auditoria JSON.
03_gerar_pagina.py reabre e valida o CSV em pandas. Expande gêneros e tags em índices de associação, agrupa os atributos dos filtros e gera contagens anuais e mensais. Incorpora os índices, o dicionário de títulos, as fontes e o D3 no HTML. A busca e as coordenadas paralelas usam o dicionário de títulos. Medianas, coocorrências e interseções respondem à seleção do usuário.
04_conferir.py lê o HTML distribuído de volta. Verifica o hash do CSV, os registros pelo AppID, gêneros, tags, valores das medidas, bandas de preço e todos os totais temporais. Confere também se os descartes e os retidos somam os registros de origem.

PROCEDÊNCIA
Steam Games Dataset, mantido por Martin Bustos / Fronkon Games. Steam e SteamSpy são as fontes informadas pelo autor. Edição 62, publicada em 28/11/2026. A ficha desta edição no Kaggle indica licença MIT. Fonte: https://www.kaggle.com/datasets/fronkongames/steam-games-dataset/versions/62
SHA-256 do ZIP: 60cdc64861dead39f43f8e1840934a29a28b5fdb11fce2071f79337c3094f846
SHA-256 do CSV entregue: 8d753703fe51f9653b16d51d7c3828a4265c6708dc1c38d5bd0a11a7689db0d3

O cabeçalho original tem 39 nomes. As 125.855 linhas possuem 40 campos. O rótulo DiscountDLC count funde desconto e quantidade de DLCs. O JSON traz campos nomeados e 152.809 registros, incluindo os 125.855 AppIDs do CSV e 26.954 adicionais. O arquivo bruto CSV é apenas inspecionado dentro do ZIP. O CSV final retém os atributos analíticos da proposta. Descrições longas, mídias, URLs e outros metadados fora da análise ficam no pacote original.

REGRAS E UNIDADES
• AppID é a unidade de análise. Em duplicatas válidas o primeiro AppID identificado é mantido. Uma data futura em relação à edição é inválida. Datas com apenas mês e ano mantêm dia ausente e são excluídas somente das análises diárias. Todos os retidos desta edição têm precisão diária.
• Registros sem gênero, sem preço/avaliações válidos, com preço zero ou com menos de 50 avaliações são excluídos nessa ordem, após validar identificação e data. Cada exclusão entra em uma única categoria da auditoria. Um jogo gratuito sem gênero, por exemplo, aparece em “sem gênero”.
• A média ou mediana de aprovação dá peso igual a cada jogo. A aprovação individual equivale a 100 × positivas / (positivas + negativas). O CSV registra seis casas decimais. O painel calcula a partir das contagens originais e arredonda apenas para exibição.
• Gêneros e tags são listas JSON dentro de uma célula CSV. Separá-los em linhas no arquivo mestre repetiria jogos. O processamento gera uma associação por AppID e rótulo em memória. Tags ponderadas no original contribuem por presença, independentemente dos votos. Um jogo multigênero conta uma vez em cada gênero, mas apenas uma vez nos totais.
• Faixas em US$: (0,5], (5,10], (10,20], (20,40], (40,60] e (60,+infinito). O preço é o observado na fonte, em dólares; a data é a de lançamento informada no cadastro. O preço histórico no lançamento e o orçamento do jogo não estão disponíveis.
• Portfólio é a quantidade de jogos únicos no JSON com identificação e data válidas associados à editora, considerando também gratuitos e títulos com poucas avaliações. Em copublicações vale o maior portfólio entre as editoras. As classes são 1, 2–19, 20+ e desconhecido. A comparação visual agrupa as duas primeiras em 1–19. O limite de 20 é uma escolha deste trabalho. Um jogo indie pode pertencer a uma grande editora segundo esse critério.
• A rede usa as 16 tags mais frequentes ou os seis gêneros e as dez tags mais frequentes. Cada nó indica até duas ligações com maior Jaccard e contagem positiva. Jaccard = jogos em comum / jogos com pelo menos um dos dois rótulos. A união das escolhas pode produzir mais de duas ligações incidentes por nó. O desenho mostra relações selecionadas e não testa estatisticamente a hipótese de comunidades.
• Coordenadas paralelas usam cinco medidas e até 140 títulos de uma amostra estável por hash de AppID. Um título pesquisado pode aparecer como uma linha adicional. O filtro por eixo considera todos os títulos com valor naquele eixo. O desenho das linhas requer os cinco valores. Os 7.147 jogos com tempo médio zero permanecem no CSV e nas demais visões.
• A concorrência diária é a quantidade de lançamentos elegíveis no mesmo dia e ano do calendário, sob os filtros. As avaliações são acumuladas até a observação da fonte. Associação entre concorrência, preço ou aprovação é descritiva. O filtro de 50 avaliações favorece jogos com maior visibilidade e mais tempo no mercado. 2026 é parcial.

COLUNAS DO CSV
Identidade: appid, nome.
Tempo: lancamento (AAAA-MM-DD ou AAAA-MM), precisao_data, ano, mes, dia.
Preço: preco_usd, faixa_preco_usd.
Avaliações: positivas, negativas, avaliacoes, aprovacao_pct.
Classificação: indie (0/1), generos, tags, categorias.
Créditos: desenvolvedores, publishers, portfolio_publisher_max, porte_publisher.
Disponibilidade: idiomas, windows, mac, linux. Plataformas usam True/False.
Alcance: proprietarios_estimados preserva a faixa textual da fonte, incluindo “0 - 0”; pico_simultaneos é a contagem fornecida pelo dataset.
Outras medidas: metacritic (1 a 100; ausente ou zero na origem vira vazio), tempo_medio_min (média histórica em minutos na origem).
Codificação UTF-8 com BOM, delimitador vírgula, ponto decimal e cabeçalho na primeira linha. Use um leitor de CSV que respeite aspas, pois listas e nomes podem conter vírgulas.

ARQUIVOS DE INTERFACE
web/pagina.html define a estrutura; web/estilo.css, a aparência; web/graficos.js e web/exploracao.js implementam os gráficos e suas interações. As fontes e o D3 estão incluídos com suas licenças. Edite esses arquivos e execute o terceiro script para reconstruir a apresentação.


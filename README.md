# Mapa das Obras · Transição RN

Mapa web temático das **obras informadas pelos órgãos do Governo do Rio Grande do Norte** no Relatório Consolidado Setorial da transição 2026 (art. 4º da IN). Usa os mesmos dados do [Monitor da Transição RN](https://felipemechatronics.github.io/monitor-transicao-rn/) e segue o mesmo layout visual, mas é um produto separado e dedicado às obras.

**Acesso:** <https://sousapfe-data.github.io/mapa-obras-rn/> (depois de ativar o GitHub Pages; veja abaixo)

## O que o mapa faz

- **423 obras** de 37 órgãos, agregadas por município em **símbolos proporcionais** (área ∝ valor) divididos em **setores** que mostram a composição.
- **Filtros facetados** (cada opção mostra quantas obras ficariam no recorte):
  eixo · órgão responsável · situação · área temática · tipo de intervenção · faixa de execução física · prazo (intervalo, vencidos/a vencer) · valor total · município · abrangência territorial · busca livre (objeto, órgão, município, SEI, nº do contrato).
- **Recortes prontos:** entregas possíveis até mar/2027 (75%+ de execução), paralisadas/inacabadas, prazo vencido, não iniciadas.
- **Simbolização escolhida pelo usuário:**
  - tamanho do símbolo: nº de obras, valor total, valor pago ou saldo;
  - setores: situação, eixo, área temática, faixa de execução ou tipo de intervenção;
  - fundo coroplético **apenas com variáveis relativas**: execução física média ponderada, % paralisadas/inacabadas, % com prazo vencido;
  - rótulos: municípios-polo, municípios com obras ou nenhum; escala de símbolos fixa (comparável entre recortes) ou ajustada.
- **Elementos cartográficos completos:** moldura com coordenadas geográficas, graticula adaptativa, escala gráfica e numérica, norte verdadeiro corrigido pela convergência meridiana, legenda com círculos aninhados, mapa de localização, sistema de referência, fontes, notas e autoria.
- **Exportação em PDF vetorial ou JPEG** (A4/A3, paisagem/retrato; 150–300 dpi) com o recorte e a simbolização da tela, estado inteiro ou vista atual. O PDF pode levar em anexo a **lista completa das obras do recorte**.
- **Dados do recorte para download:** CSV (todas as colunas, padrão Excel pt-BR) e GeoJSON (municípios agregados).
- **Link do recorte:** filtros e simbolização ficam na URL (`#...`), então o link copiado reabre o mesmo mapa.
- Ficha completa de cada obra na tabela (clique na linha) e painel do município (clique no mapa).
- Coordenadas do cursor em graus e em metros (Albers/SIRGAS 2000).

## Documentação

| Documento | Conteúdo |
|---|---|
| [docs/METODOLOGIA.md](docs/METODOLOGIA.md) | Critérios cartográficos: projeção, datum, generalização, simbolização, classificação, localização, rateio, classificações derivadas e limitações |
| [docs/DICIONARIO_DE_DADOS.md](docs/DICIONARIO_DE_DADOS.md) | Todos os campos de `data/*.json` e dos arquivos baixados (CSV, GeoJSON) |
| [docs/GUIA_DE_USO.md](docs/GUIA_DE_USO.md) | Como filtrar, ler o mapa e exportar |
| [docs/ATUALIZACAO.md](docs/ATUALIZACAO.md) | Como gerar os dados de novo quando o painel for atualizado |
| [docs/INTEGRACAO_PAINEL.md](docs/INTEGRACAO_PAINEL.md) | Opções para incluir o mapa no Monitor da Transição |
| [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) | Bibliotecas e bases de terceiros e suas licenças |

## Como abrir localmente

A página lê os arquivos de `data/`, então precisa ser servida por HTTP (abrir o `index.html` direto do disco não funciona):

```bash
python3 -m http.server 8000
# abra http://localhost:8000
```

Não há etapa de build: HTML, CSS e JavaScript puros. As bibliotecas ficam em `vendor/`, sem dependência de CDN. Só a fonte Inter da interface vem do Google Fonts; sem conexão, o navegador usa a fonte do sistema. O mapa exportado usa Helvetica/Arial e não depende dela.

## Publicar no GitHub Pages

Settings → Pages → *Build and deployment*: **Deploy from a branch**, branch `main`, pasta `/ (root)`. O arquivo `.nojekyll` já está no repositório.

## Estrutura

```
index.html                 página
css/mapa.css               estilos (tokens do Monitor da Transição)
js/config.js               projeção, paletas, classes, formatação
js/dados.js                carga, filtros facetados, agregação por município, estado na URL
js/carto.js                motor cartográfico (tela e exportação usam o mesmo código)
js/exportar.js             layout de impressão, PDF vetorial e JPEG
js/app.js                  interface, mapa interativo, tabela e downloads
data/obras.json            obras (campos do painel + campos derivados)
data/municipios.json       167 municípios: código IBGE, nome, ponto de referência, área
data/base.json             camadas de base (municípios, UF, vizinhas, Brasil)
data/meta.json             data de leitura, eixos, órgãos, contagens, fontes
scripts/build_data.py      gera data/ a partir do painel e da malha do IBGE
vendor/                    d3, proj4, jsPDF, svg2pdf.js, jspdf-autotable
assets/logo-control.png    logotipo (o mesmo do painel)
docs/                      documentação
```

## Dados e cuidado na divulgação

- Leitura dos formulários: **04/12/2026** (a mesma do painel). Alterações posteriores só aparecem depois de rodar `scripts/build_data.py` de novo.
- O arquivo de obras traz o objeto dos contratos, nº do SEI, valores e, em alguns casos, nomes de empresas contratadas (como no painel). Não traz dados pessoais dos responsáveis pelos formulários: o script descarta `pastas.json`, que contém esses nomes, e aproveita só a sigla e o nome de cada órgão.
- O próprio README do painel recomenda manter o repositório privado enquanto a divulgação não estiver autorizada. A mesma recomendação vale aqui. Observação: no plano gratuito do GitHub, o GitHub Pages só publica a partir de repositório público.

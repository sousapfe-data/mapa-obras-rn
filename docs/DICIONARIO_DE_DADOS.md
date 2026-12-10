# Dicionário de dados

Todos os arquivos estão em UTF-8. Coordenadas geográficas em graus decimais, SIRGAS 2000.

## data/obras.json

Lista com uma entrada por obra. Os campos de **origem** vêm do `obras.json` do Monitor da Transição sem alteração; os campos **derivados** são criados por `scripts/build_data.py`.

| Campo | Tipo | Origem | Descrição |
|---|---|---|---|
| `id` | texto | painel | Identificador da obra no painel (`PASTA-O###`) |
| `pasta` | texto | painel | Sigla do órgão responsável (pasta do formulário) |
| `numero` | texto | painel | Nº do contrato/instrumento informado |
| `objeto` | texto | painel | Objeto da obra, como informado |
| `municipio_informado` | texto | painel | Município(s) como escrito(s) pelo órgão |
| `municipio` | texto | painel | Município principal reconhecido pelo painel |
| `lat`, `lon` | número | painel | Coordenadas da sede do município principal |
| `situacao_informada` | texto | painel | Situação no texto do órgão |
| `situacao` | texto | painel | Situação agrupada: Em andamento, Concluída, Não iniciada, Paralisada, Inacabada, Outro, Não informado |
| `execucao_pct` | número | painel | Execução física (%) informada |
| `valor_total`, `valor_pago`, `saldo` | número | painel | Valores em R$ |
| `prazo` | texto | painel | Prazo como informado (geralmente dd/mm/aaaa) |
| `motivo_paralisacao` | texto | painel | Motivo da paralisação, quando houver |
| `providencia` | texto | painel | Providência informada |
| `sei` | texto | painel | Nº do processo SEI |
| `orgao_nome` | texto | derivado | Nome completo do órgão (`pastas.json`/`eixos.json`) |
| `eixos` | lista de inteiros | derivado | Eixo(s) do órgão, conforme a planilha "UGs por eixo" |
| `municipios` | lista de textos | derivado | Códigos IBGE de todos os municípios da obra: o município principal primeiro, depois os demais reconhecidos em `mun_refs.json` |
| `abrangencia` | texto | derivado | Um município · Vários municípios · Não localizada |
| `tema` | texto | derivado | Área temática (regras em `TEMAS`) |
| `intervencao` | texto | derivado | Tipo de intervenção (regras em `INTERVENCOES`) |
| `faixa_execucao` | texto | derivado | 0 a 24,9% · 25 a 49,9% · 50 a 74,9% · 75 a 99,9% · 100% (fisicamente concluída) · Sem informação |
| `prazo_iso` | texto | derivado | Prazo em AAAA-MM-DD quando o texto é uma data válida; senão `null` |

## data/municipios.json

| Campo | Descrição |
|---|---|
| `codigo` | Código IBGE (7 dígitos) |
| `nome` | Nome oficial |
| `lon`, `lat` | Ponto de referência onde o símbolo é desenhado |
| `origem_ponto` | `sede (coordenada do painel)` ou `ponto interior do polígono` |
| `area_km2` | Área geodésica (elipsoide GRS 80) do polígono, em km² |

## data/base.json

Objeto com quatro *FeatureCollections* GeoJSON (coordenadas geográficas):

| Chave | Conteúdo | Propriedades |
|---|---|---|
| `municipios_rn` | 167 municípios do RN | `codigo`, `nome` |
| `uf_rn` | Contorno do RN (dissolvido da malha municipal) | `sigla`, `nome` |
| `uf_vizinhas` | CE, PB e PE recortados em torno do RN | `sigla`, `nome` |
| `uf_brasil` | 27 UFs simplificadas (mapa de localização) | `sigla` |

## data/meta.json

`data_leitura` (data da cópia lida pelo painel), `gerado_em`, `eixos` (nº → nome), `orgaos` (sigla → nome), `totais`, `contagens` por campo derivado e `fontes`.

## Download "CSV" (tabela do recorte)

Separador `;`, decimal com vírgula, codificação UTF-8 com BOM (abre direto no Excel em português). Listas separadas por `|`.

Colunas: `id; pasta; orgao_nome; eixos; numero; objeto; municipio_informado; municipios_ibge; municipios_nomes; abrangencia; situacao_informada; situacao; execucao_pct; faixa_execucao; valor_total; valor_pago; saldo; prazo; prazo_iso; motivo_paralisacao; providencia; sei; tema; intervencao; lat; lon`.

## Download "GeoJSON (municípios)"

Pontos (CRS84) dos municípios com obra no recorte. Propriedades:

| Campo | Descrição |
|---|---|
| `codigo_ibge`, `municipio` | Identificação |
| `obras` | Nº de obras que abrangem o município |
| `obras_multimunicipais` | Quantas dessas abrangem também outros municípios |
| `valor_total_rateado`, `valor_pago_rateado`, `saldo_rateado` | Valores com rateio igual entre os municípios de cada obra |
| `execucao_media_ponderada` | Execução física média ponderada pelo valor (%) |
| `paralisadas_inacabadas` | Nº de obras paralisadas ou inacabadas |
| `prazo_vencido`, `obras_com_prazo` | Nº com prazo vencido na data de leitura / nº com prazo informado |
| `ids` | IDs das obras, separados por `|` |

O objeto `metadata` do arquivo registra a data de leitura, os filtros aplicados e a regra de rateio.

# Guia de uso

## Filtrar

- **Recortes prontos** (topo da coluna de filtros): um clique aplica um conjunto de filtros.
  - *Entregas possíveis até mar/2027*: execução física de 75% ou mais e prazo entre 01/12/2026 e 31/03/2027.
  - *Paralisadas ou inacabadas*, *Prazo vencido na data de leitura* e *Não iniciadas*.
- **Filtros combinados:** todos os grupos se somam (E lógico); dentro de cada grupo, as opções marcadas se somam (OU lógico).
- **Números ao lado das opções:** quantas obras ficariam no recorte se aquela opção estivesse marcada, mantidos os demais filtros (contagem facetada). Opções esmaecidas não teriam obras.
- **Busca:** procura em objeto, órgão, municípios, nº do contrato, SEI, situação informada e providência. Ignora acentos e maiúsculas, e várias palavras precisam aparecer todas.
- **Prazo:** "Vencidos" e "A vencer" usam como referência a **data de leitura** (04/12/2026). Obras sem prazo entram enquanto "Incluir obras sem prazo informado" estiver marcado. Com "Vencidos" ou "A vencer" elas saem do recorte, porque não há data para comparar.
- **Município:** escolha na lista ou clique no mapa (clique de novo para soltar). O município fica **em destaque**: a tabela, os indicadores e o CSV passam a mostrar só as obras dele, e o mapa continua mostrando o recorte inteiro para não perder o contexto. No PDF, a lista anexa traz as obras do município em destaque.
- **Limpar** volta tudo ao padrão.

## Ler o mapa

- Cada círculo é um **município**. A área do círculo é proporcional à grandeza escolhida em *Tamanho do símbolo*, e os setores mostram como ela se divide pela variável de *Setores do símbolo*.
- *Fundo dos municípios* pinta os municípios com uma taxa (execução média, % paralisadas, % vencidas). Municípios em tom neutro não têm obra no recorte.
- Passe o cursor sobre um símbolo para ver os números. Clique para pôr o município em destaque e ver as obras dele.
- Arraste para mover e use a roda do mouse ou os botões + e − para aproximar. ⤢ volta ao estado inteiro.
- A barra inferior mostra as coordenadas do cursor (graus e metros) e a escala aproximada da tela.

## Tabela

- Clique no cabeçalho para ordenar e clique numa linha para abrir a ficha completa da obra.
- **Baixar CSV:** todas as obras do recorte, com todas as colunas.
- **Baixar GeoJSON:** municípios do recorte com os totais (para QGIS/ArcGIS).

## Exportar o mapa

1. Monte o recorte e a simbolização na tela.
2. Clique em **Exportar PDF / JPEG**.
3. Escolha formato, papel, extensão (estado inteiro ou a vista atual, se houver zoom), resolução (JPEG), título, autoria e uma nota opcional. A pré-visualização se atualiza sozinha.
4. **Gerar arquivo.** O PDF é vetorial e pode levar a lista das obras do recorte nas páginas seguintes.

A escala numérica impressa vale para a impressão no papel escolhido **sem redução** ("tamanho real" na caixa de impressão).

## Compartilhar um recorte

Os filtros e a simbolização ficam no endereço da página. **Copiar link do recorte** copia esse endereço, e quem abrir o link verá o mesmo mapa.

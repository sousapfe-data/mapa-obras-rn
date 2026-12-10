# Metodologia cartográfica

Este documento registra as decisões técnicas do Mapa das Obras, para que o mapa possa ser auditado, reproduzido e citado. Os parâmetros numéricos estão em `js/config.js` e as regras de derivação em `scripts/build_data.py`.

## 1. Fontes

| Camada | Fonte | Observação |
|---|---|---|
| Obras | Monitor da Transição RN, arquivos `obras.json`, `eixos.json`, `mun_refs.json`, `pastas.json` | Formulários do Relatório Consolidado Setorial (art. 4º da IN). Leitura de **04/12/2026** |
| Limites municipais do RN | IBGE, malha municipal (repositório *geodata-br*, CC0 1.0) | 167 municípios, códigos IBGE de 7 dígitos |
| Limites estaduais (RN, CE, PB, PE) e Brasil | IBGE, malha municipal do Brasil dissolvida por UF (mesma fonte) | Mesma fonte da malha do RN, então as divisas coincidem sem lacunas nem sobreposições |
| Ponto de referência dos municípios | Coordenadas da sede já usadas pelo painel; para 7 municípios sem coordenada no painel, ponto interior do polígono (*representative point*) | Campo `origem_ponto` em `data/municipios.json` |

## 2. Sistema de referência

- **Datum horizontal:** SIRGAS 2000 (elipsoide GRS 80), o sistema geodésico oficial do Brasil (IBGE, R.PR 1/2005). As coordenadas de origem estão em graus decimais. Para fins cartográficos, a diferença em relação ao WGS 84 é desprezível (abaixo de 1 m), e por isso a transformação usa parâmetros nulos.
- **Projeção do mapa principal:** **Cônica Equivalente de Albers**, ajustada ao RN.
  - Paralelos-padrão: 5°11′ S e 6°37′ S. Foram obtidos pela regra de 1/6 de Kavrayskiy sobre a extensão do estado em latitude (4,83° S a 6,98° S).
  - Meridiano central: 36°46′ W (centro da extensão em longitude). Latitude de origem: 5°54′ S. Falsa origem: E = 500 000 m, N = 500 000 m.
  - String PROJ: `+proj=aea +lat_0=-5.9 +lon_0=-36.77 +lat_1=-5.19 +lat_2=-6.62 +x_0=500000 +y_0=500000 +ellps=GRS80 +units=m`
  - **Por que equivalente:** símbolos proporcionais e mapas coropléticos pressupõem comparação visual de áreas. Uma projeção que preserva áreas evita que municípios de latitudes diferentes pareçam maiores ou menores do que são. Com os paralelos escolhidos, a deformação linear máxima no estado é de cerca de 0,01% (calculada com `pyproj.Proj.get_factors` numa grade de 900 pontos sobre o RN), então distâncias e formas também ficam praticamente exatas. A deformação de área é nula.
  - **Por que não UTM:** o RN cruza os fusos 24 e 25 (meridiano 36° W). Uma projeção UTM única deformaria a parte do estado no outro fuso.
- **Mapa de localização:** Albers equivalente do IBGE para o Brasil (`+proj=aea +lat_0=-12 +lon_0=-54 +lat_1=-2 +lat_2=-22`).
- A projeção é calculada no navegador com **proj4js** (fórmulas elipsoidais). A tela e a exportação aplicam depois só uma transformação afim (escala, translação e inversão do eixo *y*), então as coordenadas planas mostradas na barra de status são as da projeção.

## 3. Generalização da base

- Malha municipal simplificada com Douglas–Peucker, tolerância de 0,0004° (cerca de 44 m), preservando a topologia. Abaixo da acuidade visual nas escalas de uso (1:500 000 a 1:2 500 000; 0,2 mm a 1:2 200 000 equivale a 440 m).
- Contorno estadual: dissolução da própria malha municipal, o que garante coincidência com os limites dos municípios.
- UFs vizinhas: recortadas a um retângulo em torno do RN e simplificadas (0,002°). Servem apenas de contexto.
- Brasil (mapa de localização): simplificação forte (intervalo de 4 km), adequada à escala de cerca de 1:60 000 000.

## 4. Localização das obras

- **Nível de localização: município.** Os formulários não trazem coordenadas da obra. Por isso, cada obra é representada no ponto de referência (sede) do município informado. O mapa **não** indica o lugar exato da obra, e isso aparece nas notas de todo mapa exportado.
- Os municípios de cada obra vêm de `mun_refs.json`, a mesma regra de reconhecimento de nomes usada pelo painel. Assim, uma obra com "Mossoró e Santana do Matos" conta nos dois municípios.
- **Obras multimunicipais:** a obra conta como 1 obra em cada município. Os **valores monetários são rateados igualmente** entre os municípios (valor ÷ n), de modo que a soma dos símbolos reproduz o total do recorte sem dupla contagem de recursos. A tabela e o CSV trazem sempre o valor integral da obra.
- **Obras sem município reconhecível** (ex.: "Diversos municípios (28 barragens)", "Zona Rural – Oeste", "Abrangência estadual"): ficam **fora do mapa**, entram nos indicadores e na tabela, e são declaradas nos indicadores (KPI) e nas notas do mapa exportado, com quantidade e valor.

## 5. Simbolização

### 5.1 Símbolos proporcionais (variável principal)

- Implantação pontual no ponto de referência do município.
- **Área proporcional ao valor** (raio ∝ √valor). Não se aplica a correção perceptiva de Flannery, para que a legenda tenha relação matemática exata com os símbolos.
- Raio mínimo de visibilidade: 2,5 px na tela e 0,9 mm na impressão. Valores muito pequenos ficam ligeiramente superdimensionados, o que é aceitável e usual.
- Ordem de desenho: do maior para o menor, para que os símbolos pequenos fiquem visíveis sobre os grandes. Contorno escuro de 0,6 pt para separar símbolos sobrepostos.
- **Escala ajustada ou fixa:** por padrão, o maior símbolo do recorte recebe o raio máximo (melhor leitura do recorte). Com "Escala fixa entre recortes", a referência passa a ser o máximo do conjunto completo de obras, o que permite comparar mapas de recortes diferentes.
- **Legenda:** círculos aninhados com três valores de referência arredondados (máximo arredondado, cerca de 1/4 e cerca de 1/20), com linhas de chamada.

### 5.2 Setores (variável secundária)

Cada símbolo é dividido em setores proporcionais à **mesma grandeza do tamanho**: se o tamanho é o valor total, os setores mostram a divisão do valor; se é o nº de obras, a divisão das obras. Variáveis disponíveis: situação, eixo, área temática, faixa de execução e tipo de intervenção. As categorias têm ordem fixa (igual à da legenda) e as paletas são categóricas e distinguíveis por pessoas com daltonismo (base Okabe–Ito e paleta do painel). Para a faixa de execução, que é ordinal, a paleta é sequencial.

### 5.3 Fundo coroplético

Para os polígonos municipais **só se admitem variáveis relativas** (médias, taxas, proporções). Valores absolutos (nº de obras, R$) nunca são representados por cor de área. É uma regra básica da cartografia temática, porque municípios grandes pareceriam ter "mais" do fenômeno só pelo tamanho.

| Fundo | Cálculo | Classes (intervalos fixos) |
|---|---|---|
| Execução física média | média da execução física ponderada pelo valor total (rateado) das obras do município; média simples quando não há valor | 0–25 · 25–50 · 50–75 · 75–90 · 90–100% |
| % paralisadas ou inacabadas | obras com situação "Paralisada" ou "Inacabada" ÷ obras do município | 0 · até 20 · 20–40 · 40–60 · 60–100% |
| % com prazo vencido | obras com prazo anterior à data de leitura e não concluídas ÷ obras do município **que têm prazo** | idem |

Os intervalos são fixos, e não quantis ou quebras naturais, para que a legenda tenha o mesmo significado em qualquer recorte. Municípios sem obra no recorte recebem tom neutro, explicado na legenda ("sem obra no recorte ou sem dado"). As paletas são sequenciais de matiz única (ColorBrewer), com luminosidade crescente com o valor.

### 5.4 Base e convenções

| Elemento | Representação |
|---|---|
| Oceano | azul-acinzentado claro |
| UFs vizinhas | cinza quente claro com limite cinza |
| Municípios do RN | branco (ou cor do coroplético) com limite cinza claro de 0,45 pt |
| Limite estadual do RN | cinza-escuro de 1,1 pt |
| Graticula | tracejada azul-acinzentada de 0,4 pt |
| Município selecionado | contorno verde-azulado de 2,2 pt |

Hierarquia visual: os símbolos têm o maior contraste, a base fica em tons baixos e os textos de referência (oceano, UFs) em cinza ou itálico.

## 6. Elementos do mapa

Todo mapa exportado tem:

1. **Título** (editável) e **subtítulo** com o recorte aplicado, nº de obras, valor e execução média.
2. **Moldura** com **coordenadas geográficas** nas bordas (graus e minutos, com hemisfério) e graticula adaptativa: 1° no estado inteiro, até 5′ com zoom. O intervalo é escolhido para que as linhas fiquem a uma distância constante no papel.
3. **Escala gráfica** em km, com divisões em números redondos (1, 2, 2,5 ou 5 × 10ⁿ).
4. **Escala numérica** exata para o papel escolhido. O denominador é arredondado para cima (múltiplos de 25 000, 50 000 ou 100 000) e a extensão é recentralizada, por isso a escala impressa vale de fato na impressão sem redução. Na tela, a barra de status mostra uma escala aproximada (supõe 96 pixels por polegada).
5. **Indicação do norte verdadeiro**, girada pela **convergência meridiana** calculada no centro do mapa. Em projeção cônica os meridianos convergem e o norte de quadrícula não coincide com o verdadeiro fora do meridiano central; o valor da convergência vai impresso.
6. **Legenda** completa: símbolos proporcionais, setores (só as categorias presentes no recorte), fundo coroplético e convenções da base.
7. **Mapa de localização** (Brasil com o RN em destaque e o retângulo da área mapeada).
8. **Sistema de referência** (projeção, parâmetros e datum), **fontes**, **notas técnicas** (localização por sede, rateio, obras fora do mapa, classificações derivadas), **autoria** e **data de geração**.

## 7. Toponímia e rótulos

- Rótulos de municípios em sans-serif com halo branco. Posição preferida à direita do símbolo; alternativas à esquerda, acima e abaixo, nessa ordem.
- Colocação gulosa com prevenção de sobreposição: a prioridade é o maior símbolo (ou a lista de municípios-polo), e os rótulos que colidiriam com outro rótulo ou símbolo são omitidos.
- Feições de referência: oceano em itálico azul e UFs em versal cinza espaçado. É a convenção usual para separar hidrografia de unidades administrativas.

## 8. Classificações derivadas

Os formulários não têm campo de área temática nem de tipo de intervenção. Esses dois campos são **derivados por regras de texto** aplicadas ao objeto da obra (sem acentos, em maiúsculas). Quando nenhuma regra se aplica, a área temática usa o órgão responsável como reserva. As regras completas estão em `scripts/build_data.py` (`TEMAS` e `INTERVENCOES`). São classificações auxiliares de navegação: podem conter erros pontuais e não substituem a informação do órgão.

- **Área temática** (a ordem importa, vale a primeira correspondência): Habitação → Educação → Saúde → Segurança, sistema prisional e socioeducativo → Cultura, esporte e turismo → Recursos hídricos e saneamento → Desenvolvimento econômico, rural e inovação → Rodovias e mobilidade → Edificações administrativas e outros. Os equipamentos (escola, hospital, presídio…) vêm antes da infraestrutura genérica: por exemplo, "esgoto da penitenciária" é classificado como Segurança.
- **Tipo de intervenção:** Projeto (só elaboração de projeto) → Fiscalização e supervisão → Manutenção → Reforma, ampliação ou recuperação → Construção ou implantação → Outros serviços.
- **Faixa de execução:** 0–24,9 · 25–49,9 · 50–74,9 · 75–99,9 · 100% · sem informação.
- **Situação:** é o agrupamento já feito pelo painel (`situacao`). O texto original do órgão fica em `situacao_informada`.
- **Eixo:** vem do órgão responsável (planilha "UGs por eixo" do painel). Obras executadas pela SIN para outras secretarias ficam no Eixo 4, porque o órgão responsável pelo contrato é a SIN.

## 9. Indicadores

- Execução física média do recorte: média ponderada pelo valor total; obras sem valor ou sem execução ficam fora da média.
- "Prazo vencido": prazo anterior à **data de leitura** (04/12/2026), e não à data de hoje, com situação diferente de "Concluída". Assim o indicador reflete o momento em que os dados foram informados.

## 10. Exportação

- **PDF:** vetorial. O layout é um SVG desenhado em milímetros e convertido para PDF por *svg2pdf.js* e *jsPDF*. Textos e linhas continuam editáveis em programas de desenho vetorial. Fontes-padrão PDF (Helvetica). Caracteres fora do conjunto WinAnsi presentes em alguns objetos (letras cirílicas digitadas por engano, por exemplo) são trocados pelo equivalente latino no PDF.
- **JPEG:** o mesmo SVG rasterizado a 150, 200 ou 300 dpi, qualidade 0,93.
- **Lista anexa (PDF):** todas as obras do recorte, com ID, órgão, eixo, objeto, municípios, situação informada, execução, valor, saldo, prazo, SEI e providência/motivo da paralisação.

## 11. Limitações

1. Localização por sede municipal: o mapa não mostra onde a obra está dentro do município.
2. Dados declaratórios: valores, percentuais e prazos são os informados pelos órgãos, sem auditoria nesta etapa. Há campos vazios e formatos livres (ex.: prazo "NÃO APLICAVEL").
3. 25 obras não têm município reconhecível e ficam fora do mapa.
4. Área temática e tipo de intervenção são heurísticas de texto.
5. Rateio igual entre municípios é uma convenção. A distribuição real do recurso pode ser diferente.
6. Os dados refletem a leitura de 04/12/2026. Mudanças posteriores nas planilhas exigem rodar o script de novo (ver [ATUALIZACAO.md](ATUALIZACAO.md)).

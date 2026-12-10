/* Mapa das Obras — Transição RN
 * config.js — parâmetros cartográficos, paletas e rótulos.
 * Tudo o que define a aparência e a matemática do mapa está aqui, para ser auditável num só lugar.
 */
(function () {
  'use strict';

  const MO = (window.MO = window.MO || {});

  /* Repositório do projeto (links para documentação) */
  MO.REPO = 'https://github.com/sousapfe-data/mapa-obras-rn';

  /* ------------------------------------------------------------------ Sistema de referência
   * Projeção Cônica Equivalente de Albers ajustada ao RN (regra de 1/6 de Kavrayskiy para os
   * paralelos-padrão sobre a extensão em latitude do estado: 4,83° S a 6,98° S).
   * Equivalente (preserva áreas): adequada a símbolos proporcionais e a mapas coropléticos.
   * Datum: SIRGAS 2000 (elipsoide GRS 80; parâmetros de transformação para WGS 84 nulos).
   * Unidades planas: metros. Coordenadas fictícias para evitar valores negativos.
   */
  MO.CRS = {
    proj4: '+proj=aea +lat_0=-5.9 +lon_0=-36.77 +lat_1=-5.19 +lat_2=-6.62 +x_0=500000 +y_0=500000 ' +
           '+ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs',
    nome: 'Projeção Cônica Equivalente de Albers',
    parametros: "Paralelos-padrão 5°11' S e 6°37' S · Meridiano central 36°46' W · Latitude de origem 5°54' S",
    datum: 'Datum horizontal SIRGAS 2000 (elipsoide GRS 80)',
    lon0: -36.77,
  };
  /* Projeção do mapa de localização (Brasil): Albers equivalente do IBGE para o território nacional */
  MO.CRS_BR = '+proj=aea +lat_0=-12 +lon_0=-54 +lat_1=-2 +lat_2=-22 +x_0=5000000 +y_0=10000000 +ellps=GRS80 +units=m +no_defs';

  /* ------------------------------------------------------------------ Cores da base */
  MO.BASE = {
    mar: '#dde9f1',
    vizinho: '#ecebe6',
    rn: '#ffffff',
    limiteMun: '#c9c9c3',
    limiteUf: '#4d5156',
    limiteVizinho: '#a9a9a3',
    graticula: '#9fb3c2',
    rotuloMar: '#5b7d95',
    rotuloUf: '#7a7a74',
    texto: '#1d1f22',
    textoSuave: '#5d6268',
    selecao: '#0e7c7c',
  };

  /* ------------------------------------------------------------------ Variáveis visuais
   * Cada "composição" define as categorias (ordem fixa = ordem da legenda) e as cores.
   * Paletas categóricas escolhidas para distinguibilidade em daltonismo (base Okabe–Ito e paleta do painel).
   */
  MO.COMPOSICOES = {
    situacao: {
      rotulo: 'Situação',
      campo: (o) => o.situacao,
      cats: [
        ['Em andamento', '#2f62a8'],
        ['Concluída', '#2f8f55'],
        ['Não iniciada', '#a3a39c'],
        ['Paralisada', '#c8473a'],
        ['Inacabada', '#7b3f8f'],
        ['Outro', '#d9a441'],
        ['Não informado', '#dcdcd6'],
      ],
    },
    eixo: {
      rotulo: 'Eixo',
      campo: (o) => (o.eixos && o.eixos.length ? 'Eixo ' + o.eixos[0] : 'Sem eixo'),
      cats: [
        ['Eixo 1', '#2f62a8'],
        ['Eixo 2', '#c2742a'],
        ['Eixo 3', '#4f9468'],
        ['Eixo 4', '#8b5aa8'],
        ['Eixo 5', '#b5485d'],
        ['Eixo 6', '#3c8d9c'],
        ['Sem eixo', '#dcdcd6'],
      ],
    },
    tema: {
      rotulo: 'Área temática',
      campo: (o) => o.tema,
      cats: [
        ['Educação', '#0072b2'],
        ['Saúde', '#d55e00'],
        ['Segurança, sistema prisional e socioeducativo', '#4b3a8c'],
        ['Cultura, esporte e turismo', '#cc79a7'],
        ['Recursos hídricos e saneamento', '#56b4e9'],
        ['Habitação', '#e69f00'],
        ['Rodovias e mobilidade', '#7f6a3a'],
        ['Desenvolvimento econômico, rural e inovação', '#009e73'],
        ['Edificações administrativas e outros', '#a3a39c'],
      ],
    },
    faixa: {
      rotulo: 'Execução física',
      campo: (o) => o.faixa_execucao,
      cats: [
        ['0 a 24,9%', '#deebf7'],
        ['25 a 49,9%', '#9ecae1'],
        ['50 a 74,9%', '#4f9bd1'],
        ['75 a 99,9%', '#2166ac'],
        ['100% (fisicamente concluída)', '#0b2f63'],
        ['Sem informação', '#ffffff'],
      ],
    },
    intervencao: {
      rotulo: 'Tipo de intervenção',
      campo: (o) => o.intervencao,
      cats: [
        ['Construção ou implantação', '#0072b2'],
        ['Reforma, ampliação ou recuperação', '#e69f00'],
        ['Manutenção', '#009e73'],
        ['Projeto', '#cc79a7'],
        ['Fiscalização e supervisão', '#56b4e9'],
        ['Outros serviços', '#a3a39c'],
        ['Não informado', '#dcdcd6'],
      ],
    },
  };

  /* Tamanho do símbolo proporcional (área ∝ valor; raio ∝ √valor — escala de Flannery não aplicada,
   * para manter a relação matemática exata com a legenda). */
  MO.TAMANHOS = {
    n: { rotulo: 'Nº de obras', unidade: 'obras', campo: () => 1, fmt: (v) => MO.fmt.int(v) },
    valor_total: { rotulo: 'Valor total', unidade: 'R$', campo: (o) => +o.valor_total || 0, fmt: (v) => MO.fmt.brlC(v) },
    valor_pago: { rotulo: 'Valor pago', unidade: 'R$', campo: (o) => +o.valor_pago || 0, fmt: (v) => MO.fmt.brlC(v) },
    saldo: { rotulo: 'Saldo a pagar', unidade: 'R$', campo: (o) => +o.saldo || 0, fmt: (v) => MO.fmt.brlC(v) },
  };

  /* Fundo coroplético: apenas variáveis RELATIVAS (taxas, médias, proporções) — valores absolutos
   * não são representados por cor de área, regra básica da cartografia temática. Classes de intervalos fixos. */
  MO.COROPLETAS = {
    nenhum: { rotulo: 'Nenhum' },
    exec: {
      rotulo: 'Execução física média (ponderada pelo valor)',
      curto: 'Execução física média ponderada',
      quebras: [0, 25, 50, 75, 90, 100.0001],
      rotulosClasses: ['0 a 25%', '25 a 50%', '50 a 75%', '75 a 90%', '90 a 100%'],
      cores: ['#f7fcf0', '#ccebc5', '#7bccc4', '#2b8cbe', '#084081'],
    },
    paralisadas: {
      rotulo: '% de obras paralisadas ou inacabadas',
      curto: '% paralisadas ou inacabadas',
      quebras: [0, 0.0001, 20, 40, 60, 100.0001],
      rotulosClasses: ['0%', 'até 20%', '20 a 40%', '40 a 60%', '60 a 100%'],
      cores: ['#fff5eb', '#fdd0a2', '#fd8d3c', '#d94801', '#7f2704'],
    },
    vencidas: {
      rotulo: '% de obras com prazo vencido na data de leitura',
      curto: '% com prazo vencido',
      quebras: [0, 0.0001, 20, 40, 60, 100.0001],
      rotulosClasses: ['0%', 'até 20%', '20 a 40%', '40 a 60%', '60 a 100%'],
      cores: ['#fcfbfd', '#dadaeb', '#9e9ac8', '#6a51a3', '#3f007d'],
    },
  };
  MO.SEM_DADO = '#f3f3f0';

  /* Municípios-polo usados como rótulos de referência */
  MO.POLOS = ['Natal', 'Mossoró', 'Caicó', 'Pau dos Ferros', 'Parnamirim', 'Currais Novos', 'Assú', 'Açu', 'Macau',
    'João Câmara', 'Santa Cruz', 'Apodi', 'Nova Cruz', 'Ceará-Mirim', 'Macaíba', 'São Miguel', 'Angicos', 'Santo Antônio'];

  /* ------------------------------------------------------------------ Formatação pt-BR */
  const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  MO.fmt = {
    int: (v) => nf0.format(v),
    pct: (v) => (v == null || isNaN(v) ? '—' : nf1.format(v) + '%'),
    brl: (v) => (v == null || isNaN(v) ? '—' : 'R$ ' + nf2.format(v)),
    brlC: (v) => {
      if (v == null || isNaN(v)) return '—';
      const a = Math.abs(v);
      if (a >= 1e9) return 'R$ ' + nf1.format(v / 1e9) + ' bi';
      if (a >= 1e6) return 'R$ ' + nf1.format(v / 1e6) + ' mi';
      if (a >= 1e3) return 'R$ ' + nf0.format(v / 1e3) + ' mil';
      return 'R$ ' + nf0.format(v);
    },
    data: (iso) => (iso ? iso.split('-').reverse().join('/') : '—'),
    escala: (n) => '1:' + nf0.format(n),
    /* graus decimais -> 36°30' W */
    gms: (v, eixo) => {
      const h = eixo === 'lon' ? (v < 0 ? 'W' : 'E') : v < 0 ? 'S' : 'N';
      let a = Math.abs(v), g = Math.floor(a + 1e-9), m = Math.round((a - g) * 60);
      if (m === 60) { g += 1; m = 0; }
      return g + '°' + (m ? String(m).padStart(2, '0') + "'" : '') + ' ' + h;
    },
  };
})();

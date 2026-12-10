/* dados.js — carga, filtros facetados e agregação por município */
(function () {
  'use strict';
  const MO = window.MO;

  MO.D = { obras: [], municipios: [], munPorCod: new Map(), base: null, meta: null };

  MO.carregar = async function () {
    const v = '?v=' + (window.MO_VERSAO || '1');
    const get = (n) => fetch('data/' + n + '.json' + v).then((r) => {
      if (!r.ok) throw new Error('Falha ao ler data/' + n + '.json');
      return r.json();
    });
    const [obras, municipios, base, meta] = await Promise.all([get('obras'), get('municipios'), get('base'), get('meta')]);
    const P = proj4('EPSG:4326', MO.CRS.proj4);
    MO.P = P;
    for (const m of municipios) {
      const [x, y] = P.forward([m.lon, m.lat]);
      m.x = x; m.y = y;
      MO.D.munPorCod.set(m.codigo, m);
    }
    // Pré-projeta a base (coordenadas planas em metros)
    const projGeom = (g, PP) => {
      const f = (c) => (typeof c[0] === 'number' ? PP.forward(c) : c.map(f));
      return { type: g.type, coordinates: f(g.coordinates) };
    };
    const projFC = (fc, PP) => ({ type: 'FeatureCollection', features: fc.features.map((ft) => ({ type: 'Feature', properties: ft.properties, geometry: projGeom(ft.geometry, PP) })) });
    MO.D.basePlana = {
      municipios: projFC(base.municipios_rn, P),
      rn: projFC(base.uf_rn, P),
      vizinhas: projFC(base.uf_vizinhas, P),
    };
    const PB = proj4('EPSG:4326', MO.CRS_BR);
    MO.D.baseBR = projFC(base.uf_brasil, PB);
    MO.D.rnBR = projFC(base.uf_rn, PB);
    MO.PBR = PB;
    MO.D.base = base;
    for (const o of obras) {
      o._munNomes = o.municipios.map((c) => (MO.D.munPorCod.get(c) || {}).nome).filter(Boolean);
      o._busca = [o.id, o.pasta, o.orgao_nome, o.objeto, o.municipio_informado, o._munNomes.join(' '), o.numero, o.sei, o.situacao_informada, o.providencia, o.motivo_paralisacao]
        .join(' ').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    }
    MO.D.obras = obras;
    MO.D.municipios = municipios;
    MO.D.meta = meta;
    return MO.D;
  };

  /* ------------------------------------------------------------------ Estado dos filtros */
  MO.filtroPadrao = function () {
    const meta = MO.D.meta;
    return {
      eixos: new Set(Object.keys(meta.eixos).filter((k) => k !== '0').map(Number)),
      orgaos: new Set(Object.keys(meta.orgaos)),
      situacoes: new Set(MO.COMPOSICOES.situacao.cats.map((c) => c[0])),
      temas: new Set(MO.COMPOSICOES.tema.cats.map((c) => c[0])),
      intervencoes: new Set(MO.COMPOSICOES.intervencao.cats.map((c) => c[0])),
      abrangencias: new Set(['Um município', 'Vários municípios', 'Não localizada']),
      execMin: 0, execMax: 100, execSemInfo: true,
      prazoDe: '', prazoAte: '', prazoSem: true, prazoVencido: 'todos', // todos | vencidos | a_vencer
      valorMin: null, valorMax: null,
      municipio: '',
      busca: '',
    };
  };

  /* Teste de cada faceta. `exceto` permite calcular contagens facetadas. */
  MO.testes = {
    eixos: (o, F) => (o.eixos.length ? o.eixos.some((e) => F.eixos.has(e)) : true),
    orgaos: (o, F) => F.orgaos.has(o.pasta),
    situacoes: (o, F) => F.situacoes.has(o.situacao),
    temas: (o, F) => F.temas.has(o.tema),
    intervencoes: (o, F) => F.intervencoes.has(o.intervencao),
    abrangencias: (o, F) => F.abrangencias.has(o.abrangencia),
    exec: (o, F) => {
      const p = o.execucao_pct;
      if (p == null) return F.execSemInfo;
      return p >= F.execMin && p <= F.execMax;
    },
    prazo: (o, F) => {
      const d = o.prazo_iso;
      if (!d) return F.prazoSem && F.prazoVencido === 'todos'; // sem prazo não pode ser comparado a datas
      if (F.prazoDe && d < F.prazoDe) return false;
      if (F.prazoAte && d > F.prazoAte) return false;
      const ref = MO.D.meta.data_leitura;
      if (F.prazoVencido === 'vencidos' && !(d < ref && o.situacao !== 'Concluída')) return false;
      if (F.prazoVencido === 'a_vencer' && !(d >= ref)) return false;
      return true;
    },
    valor: (o, F) => {
      const v = o.valor_total;
      if (F.valorMin == null && F.valorMax == null) return true;
      if (v == null) return false;
      if (F.valorMin != null && v < F.valorMin) return false;
      if (F.valorMax != null && v > F.valorMax) return false;
      return true;
    },
    municipio: (o, F) => !F.municipio || o.municipios.includes(F.municipio),
    busca: (o, F) => {
      if (!F.busca) return true;
      const termos = F.busca.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/\s+/).filter(Boolean);
      return termos.every((t) => o._busca.includes(t));
    },
  };

  MO.filtrar = function (F, exceto) {
    const ts = Object.entries(MO.testes).filter(([k]) => k !== exceto);
    return MO.D.obras.filter((o) => ts.every(([, t]) => t(o, F)));
  };

  /* Contagem facetada: quantas obras cada opção teria, mantidos os demais filtros */
  MO.contarFaceta = function (F, faceta, chave) {
    const base = MO.filtrar(F, faceta);
    const m = new Map();
    for (const o of base) {
      const ks = chave(o);
      for (const k of Array.isArray(ks) ? ks : [ks]) m.set(k, (m.get(k) || 0) + 1);
    }
    return m;
  };

  /* ------------------------------------------------------------------ Agregação por município
   * Regra de atribuição: uma obra que abrange n municípios conta 1 obra em cada um deles,
   * e seus valores monetários são rateados igualmente (valor/n) — assim a soma dos símbolos
   * reproduz o total do recorte sem dupla contagem de recursos. */
  MO.agregar = function (obras, tamanho, composicao) {
    const T = MO.TAMANHOS[tamanho], C = MO.COMPOSICOES[composicao];
    const porMun = new Map();
    const semLocal = { n: 0, valor: 0 };
    const ref = MO.D.meta.data_leitura;
    for (const o of obras) {
      const ms = o.municipios;
      if (!ms.length) { semLocal.n++; semLocal.valor += +o.valor_total || 0; continue; }
      const frac = 1 / ms.length;
      const vSize = tamanho === 'n' ? 1 : T.campo(o) * frac;
      const cat = C.campo(o);
      for (const cod of ms) {
        let a = porMun.get(cod);
        if (!a) {
          a = { cod, mun: MO.D.munPorCod.get(cod), n: 0, nMulti: 0, valor: 0, pago: 0, saldo: 0, tam: 0, comp: new Map(),
                execPeso: 0, execSoma: 0, execN: 0, execNSoma: 0, paral: 0, venc: 0, comPrazo: 0, obras: [] };
          porMun.set(cod, a);
        }
        a.n++;
        if (ms.length > 1) a.nMulti++;
        a.valor += (+o.valor_total || 0) * frac;
        a.pago += (+o.valor_pago || 0) * frac;
        a.saldo += (+o.saldo || 0) * frac;
        a.tam += vSize;
        a.comp.set(cat, (a.comp.get(cat) || 0) + vSize);
        if (o.execucao_pct != null) {
          const w = (+o.valor_total || 0) * frac;
          if (w > 0) { a.execPeso += w; a.execSoma += w * o.execucao_pct; }
          a.execN++; a.execNSoma += o.execucao_pct;
        }
        if (o.situacao === 'Paralisada' || o.situacao === 'Inacabada') a.paral++;
        if (o.prazo_iso) { a.comPrazo++; if (o.prazo_iso < ref && o.situacao !== 'Concluída') a.venc++; }
        a.obras.push(o);
      }
    }
    for (const a of porMun.values()) {
      a.execMedia = a.execPeso > 0 ? a.execSoma / a.execPeso : a.execN ? a.execNSoma / a.execN : null;
      a.pctParal = (100 * a.paral) / a.n;
      a.pctVenc = a.comPrazo ? (100 * a.venc) / a.comPrazo : null;
    }
    return { porMun, semLocal };
  };

  MO.resumo = function (obras) {
    const s = { n: obras.length, valor: 0, pago: 0, saldo: 0, execPeso: 0, execSoma: 0, muns: new Set(), semLocal: 0, paral: 0 };
    for (const o of obras) {
      s.valor += +o.valor_total || 0; s.pago += +o.valor_pago || 0; s.saldo += +o.saldo || 0;
      if (o.execucao_pct != null && o.valor_total > 0) { s.execPeso += +o.valor_total; s.execSoma += o.valor_total * o.execucao_pct; }
      o.municipios.forEach((m) => s.muns.add(m));
      if (!o.municipios.length) s.semLocal++;
      if (o.situacao === 'Paralisada' || o.situacao === 'Inacabada') s.paral++;
    }
    s.exec = s.execPeso ? s.execSoma / s.execPeso : null;
    return s;
  };

  /* Texto curto descrevendo os filtros ativos (vai para o subtítulo e o rodapé do mapa exportado) */
  MO.descreverFiltros = function (F, semMunicipio) {
    const P = MO.filtroPadrao();
    const out = [];
    const lista = (atual, todos, nome, fmt) => {
      if (atual.size === todos.size) return;
      const v = [...atual].map(fmt || ((x) => x));
      out.push(nome + ': ' + (v.length ? v.join(', ') : 'nenhum'));
    };
    lista(F.eixos, P.eixos, 'Eixos', (e) => 'Eixo ' + e);
    lista(F.orgaos, P.orgaos, 'Órgãos');
    lista(F.situacoes, P.situacoes, 'Situação');
    lista(F.temas, P.temas, 'Área temática');
    lista(F.intervencoes, P.intervencoes, 'Intervenção');
    lista(F.abrangencias, P.abrangencias, 'Abrangência');
    if (F.execMin > 0 || F.execMax < 100 || !F.execSemInfo)
      out.push('Execução física: ' + F.execMin + '% a ' + F.execMax + '%' + (F.execSemInfo ? ' (inclui sem informação)' : ''));
    if (F.prazoDe || F.prazoAte) out.push('Prazo: ' + (F.prazoDe ? 'de ' + MO.fmt.data(F.prazoDe) + ' ' : '') + (F.prazoAte ? 'até ' + MO.fmt.data(F.prazoAte) : ''));
    if (F.prazoVencido === 'vencidos') out.push('Somente prazos vencidos em ' + MO.fmt.data(MO.D.meta.data_leitura));
    if (F.prazoVencido === 'a_vencer') out.push('Somente prazos a vencer após ' + MO.fmt.data(MO.D.meta.data_leitura));
    if (!F.prazoSem) out.push('Exclui obras sem prazo informado');
    if (F.valorMin != null || F.valorMax != null) out.push('Valor total: ' + (F.valorMin != null ? 'a partir de ' + MO.fmt.brlC(F.valorMin) + ' ' : '') + (F.valorMax != null ? 'até ' + MO.fmt.brlC(F.valorMax) : ''));
    if (F.municipio && !semMunicipio) out.push('Município: ' + MO.D.munPorCod.get(F.municipio).nome);
    if (F.busca) out.push('Busca: "' + F.busca + '"');
    return out;
  };

  /* ------------------------------------------------------------------ Estado na URL (#...) */
  MO.filtroParaHash = function (F, vis) {
    const P = MO.filtroPadrao(), q = new URLSearchParams();
    const set = (k, s, p) => { if (s.size !== p.size || [...s].some((x) => !p.has(x))) q.set(k, [...s].join('|')); };
    set('eixo', F.eixos, P.eixos); set('org', F.orgaos, P.orgaos); set('sit', F.situacoes, P.situacoes);
    set('tema', F.temas, P.temas); set('int', F.intervencoes, P.intervencoes); set('abr', F.abrangencias, P.abrangencias);
    if (F.execMin) q.set('emin', F.execMin); if (F.execMax !== 100) q.set('emax', F.execMax); if (!F.execSemInfo) q.set('esem', '0');
    if (F.prazoDe) q.set('pde', F.prazoDe); if (F.prazoAte) q.set('pate', F.prazoAte); if (!F.prazoSem) q.set('psem', '0');
    if (F.prazoVencido !== 'todos') q.set('pv', F.prazoVencido);
    if (F.valorMin != null) q.set('vmin', F.valorMin); if (F.valorMax != null) q.set('vmax', F.valorMax);
    if (F.municipio) q.set('mun', F.municipio); if (F.busca) q.set('q', F.busca);
    if (vis) for (const [k, v] of Object.entries(vis)) q.set('v_' + k, v);
    return q.toString();
  };
  MO.hashParaFiltro = function (hash) {
    const F = MO.filtroPadrao(), vis = {};
    const q = new URLSearchParams((hash || '').replace(/^#/, ''));
    const lst = (k) => (q.has(k) ? q.get(k).split('|').filter((x) => x !== '') : null);
    let v;
    if ((v = lst('eixo'))) F.eixos = new Set(v.map(Number));
    if ((v = lst('org'))) F.orgaos = new Set(v);
    if ((v = lst('sit'))) F.situacoes = new Set(v);
    if ((v = lst('tema'))) F.temas = new Set(v);
    if ((v = lst('int'))) F.intervencoes = new Set(v);
    if ((v = lst('abr'))) F.abrangencias = new Set(v);
    if (q.has('emin')) F.execMin = +q.get('emin');
    if (q.has('emax')) F.execMax = +q.get('emax');
    if (q.get('esem') === '0') F.execSemInfo = false;
    if (q.has('pde')) F.prazoDe = q.get('pde');
    if (q.has('pate')) F.prazoAte = q.get('pate');
    if (q.get('psem') === '0') F.prazoSem = false;
    if (q.has('pv')) F.prazoVencido = q.get('pv');
    if (q.has('vmin')) F.valorMin = +q.get('vmin');
    if (q.has('vmax')) F.valorMax = +q.get('vmax');
    if (q.has('mun')) F.municipio = q.get('mun');
    if (q.has('q')) F.busca = q.get('q');
    for (const [k, val] of q.entries()) if (k.startsWith('v_')) vis[k.slice(2)] = val;
    return { F, vis };
  };
})();

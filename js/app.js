/* app.js — interface: filtros, mapa interativo, legenda, indicadores, tabela e downloads */
(function () {
  'use strict';
  const MO = window.MO;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let F, V, zoomT = d3.zoomIdentity, projBase, ultimo = {}, ordem = { campo: 'prazo_iso', dir: 1 }, abertos = new Set();
  MO.estado = () => ({ F, V, zoomT, projBase, ultimo });

  const PRESETS = [
    { id: 'todas', rotulo: 'Todas as obras', f: () => ({}) },
    { id: 'entregas', rotulo: 'Entregas possíveis até mar/2027 (75%+ de execução)',
      f: () => ({ execMin: 75, execMax: 100, execSemInfo: false, prazoDe: '2026-12-01', prazoAte: '2027-03-31', prazoSem: false }) },
    { id: 'paralisadas', rotulo: 'Paralisadas ou inacabadas', f: () => ({ situacoes: new Set(['Paralisada', 'Inacabada']) }) },
    { id: 'vencidas', rotulo: 'Prazo vencido na data de leitura', f: () => ({ prazoVencido: 'vencidos', prazoSem: false }) },
    { id: 'nao_iniciadas', rotulo: 'Não iniciadas', f: () => ({ situacoes: new Set(['Não iniciada']) }) },
  ];

  /* ------------------------------------------------------------------ Inicialização */
  MO.carregar().then(iniciar).catch((e) => {
    console.error(e);
    $('#carregando').textContent = 'Não foi possível ler os dados. Abra a página por um servidor HTTP (veja o README). ' + e.message;
  });

  function iniciar() {
    const h = MO.hashParaFiltro(location.hash);
    F = h.F;
    V = Object.assign({ tamanho: 'n', composicao: 'situacao', coropleta: 'nenhum', rotulos: 'polos', fixa: '0' }, h.vis);
    $('#carregando').hidden = true;
    $('#app').hidden = false;
    const meta = MO.D.meta;
    $('#chips').innerHTML = [
      'leitura · ' + MO.fmt.data(meta.data_leitura),
      MO.fmt.int(meta.totais.obras) + ' obras · ' + Object.keys(meta.orgaos).length + ' órgãos',
      'SIRGAS 2000 · Albers equivalente',
    ].map((t) => `<span class="chip">${t}</span>`).join('');
    $('#f-pref').textContent = 'Vencido = prazo anterior a ' + MO.fmt.data(meta.data_leitura) + ' (data de leitura), exceto concluídas.';
    document.querySelectorAll('[data-doc]').forEach((a) => (a.href = MO.REPO + '/blob/main/' + a.dataset.doc));
    montarControles();
    montarMapa();
    window.addEventListener('resize', debounce(() => { montarMapa(); render(); }, 150));
    render();
  }

  function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

  /* ------------------------------------------------------------------ Controles */
  function montarControles() {
    const sel = (id, obj) => { $(id).innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${k}">${esc(v.rotulo)}</option>`).join(''); };
    sel('#v-tamanho', MO.TAMANHOS);
    sel('#v-composicao', MO.COMPOSICOES);
    sel('#v-coropleta', MO.COROPLETAS);
    $('#v-tamanho').value = V.tamanho; $('#v-composicao').value = V.composicao; $('#v-coropleta').value = V.coropleta;
    $('#v-rotulos').value = V.rotulos; $('#v-fixa').checked = V.fixa === '1';
    for (const id of ['tamanho', 'composicao', 'coropleta', 'rotulos']) $('#v-' + id).addEventListener('change', (e) => { V[id] = e.target.value; render(); });
    $('#v-fixa').addEventListener('change', (e) => { V.fixa = e.target.checked ? '1' : '0'; render(); });

    $('#presets').innerHTML = PRESETS.map((p) => `<button class="btn" type="button" data-p="${p.id}">${esc(p.rotulo)}</button>`).join('');
    $('#presets').addEventListener('click', (e) => {
      const b = e.target.closest('[data-p]'); if (!b) return;
      const p = PRESETS.find((x) => x.id === b.dataset.p);
      F = Object.assign(MO.filtroPadrao(), p.f());
      render();
    });
    $('#btn-limpar').addEventListener('click', () => { F = MO.filtroPadrao(); render(); });

    $('#f-busca').addEventListener('input', debounce((e) => { F.busca = e.target.value.trim(); render(); }, 200));
    const num = (id, campo, conv) => $(id).addEventListener('change', (e) => {
      const v = e.target.value === '' ? null : +e.target.value;
      F[campo] = conv ? conv(v) : v; render();
    });
    num('#f-emin', 'execMin', (v) => (v == null ? 0 : Math.max(0, Math.min(100, v))));
    num('#f-emax', 'execMax', (v) => (v == null ? 100 : Math.max(0, Math.min(100, v))));
    $('#f-emin-r').addEventListener('input', (e) => { F.execMin = +e.target.value; if (F.execMax < F.execMin) F.execMax = 100; render(); });
    $('#f-esem').addEventListener('change', (e) => { F.execSemInfo = e.target.checked; render(); });
    $('#f-pde').addEventListener('change', (e) => { F.prazoDe = e.target.value; render(); });
    $('#f-pate').addEventListener('change', (e) => { F.prazoAte = e.target.value; render(); });
    $('#f-psem').addEventListener('change', (e) => { F.prazoSem = e.target.checked; render(); });
    $('#f-pv').addEventListener('change', (e) => { F.prazoVencido = e.target.value; render(); });
    num('#f-vmin', 'valorMin', (v) => (v == null ? null : v * 1e6));
    num('#f-vmax', 'valorMax', (v) => (v == null ? null : v * 1e6));
    $('#f-mun').addEventListener('change', (e) => { F.municipio = e.target.value; render(); });

    // listas de checkboxes (delegação)
    for (const k of ['eixos', 'orgaos', 'situacoes', 'temas', 'intervencoes', 'abrangencias']) {
      $('#f-' + k).addEventListener('change', (e) => {
        const c = e.target; if (c.type !== 'checkbox') return;
        const val = k === 'eixos' ? +c.value : c.value;
        c.checked ? F[k].add(val) : F[k].delete(val);
        render();
      });
    }
    document.querySelectorAll('[data-all],[data-none]').forEach((a) => a.addEventListener('click', () => {
      const k = a.dataset.all || a.dataset.none, P = MO.filtroPadrao();
      F[k] = a.dataset.all ? P[k] : new Set();
      render();
    }));

    $('#btn-link').addEventListener('click', () => {
      navigator.clipboard && navigator.clipboard.writeText(location.href).then(() => {
        const b = $('#btn-link'), t = b.textContent; b.textContent = 'Link copiado'; setTimeout(() => (b.textContent = t), 1500);
      });
    });
    $('#btn-csv').addEventListener('click', baixarCSV);
    $('#btn-geojson').addEventListener('click', baixarGeoJSON);
    $('#btn-exportar').addEventListener('click', () => MO.abrirExportacao());

    $('#tabela').addEventListener('click', (e) => {
      const th = e.target.closest('th[data-c]');
      if (th) { const c = th.dataset.c; ordem = { campo: c, dir: ordem.campo === c ? -ordem.dir : 1 }; desenharTabela(); return; }
      const tr = e.target.closest('tr.lin');
      if (tr) { const id = tr.dataset.id; abertos.has(id) ? abertos.delete(id) : abertos.add(id); desenharTabela(); }
    });

    const P = MO.filtroPadrao();
    const munOpts = MO.D.municipios.map((m) => `<option value="${m.codigo}">${esc(m.nome)}</option>`).join('');
    $('#f-mun').innerHTML = '<option value="">Todos os municípios</option>' + munOpts;
    void P;
  }

  /* Lista de opções com contagem facetada */
  function lista(id, faceta, opcoes, chave, cores) {
    const cont = MO.contarFaceta(F, faceta, chave);
    const el = $('#f-' + faceta);
    el.innerHTML = opcoes.map((op) => {
      if (op.grupo) return `<div class="grp">${esc(op.grupo)}</div>`;
      const n = cont.get(op.v) || 0;
      const sw = cores && cores.get(op.k || op.v) ? `<i class="sw" style="background:${cores.get(op.k || op.v)}"></i>` : '';
      return `<label class="opt${n ? '' : ' zero'}"><input type="checkbox" value="${esc(op.v)}" ${F[faceta].has(op.v) ? 'checked' : ''}>${sw}<span class="lb">${esc(op.r)}</span><span class="ct">${n}</span></label>`;
    }).join('');
  }

  function atualizarControles() {
    const meta = MO.D.meta;
    const corEixo = new Map(MO.COMPOSICOES.eixo.cats);
    lista('#f-eixos', 'eixos', Object.entries(meta.eixos).filter(([k]) => k !== '0').map(([k, v]) => ({ v: +k, k: 'Eixo ' + k, r: v.replace(/^Eixo \d – /, k + ' · ') })),
      (o) => o.eixos, corEixo);
    // órgãos agrupados por eixo
    const porEixo = new Map();
    for (const o of MO.D.obras) { const e = o.eixos[0] || 0; if (!porEixo.has(e)) porEixo.set(e, new Set()); porEixo.get(e).add(o.pasta); }
    const opOrg = [];
    for (const e of [...porEixo.keys()].sort()) {
      opOrg.push({ grupo: e ? 'Eixo ' + e : 'Sem eixo' });
      for (const p of [...porEixo.get(e)].sort()) opOrg.push({ v: p, r: p + ' — ' + (meta.orgaos[p] || '') });
    }
    lista('#f-orgaos', 'orgaos', opOrg, (o) => o.pasta);
    const cats = (k) => MO.COMPOSICOES[k].cats.map(([c]) => ({ v: c, r: c }));
    lista('#f-situacoes', 'situacoes', cats('situacao'), (o) => o.situacao, new Map(MO.COMPOSICOES.situacao.cats));
    lista('#f-temas', 'temas', cats('tema'), (o) => o.tema, new Map(MO.COMPOSICOES.tema.cats));
    lista('#f-intervencoes', 'intervencoes', cats('intervencao'), (o) => o.intervencao, new Map(MO.COMPOSICOES.intervencao.cats));
    lista('#f-abrangencias', 'abrangencias', ['Um município', 'Vários municípios', 'Não localizada'].map((v) => ({ v, r: v })), (o) => o.abrangencia);

    $('#f-busca').value !== F.busca && ($('#f-busca').value = F.busca);
    $('#f-emin').value = F.execMin; $('#f-emax').value = F.execMax; $('#f-emin-r').value = F.execMin; $('#f-esem').checked = F.execSemInfo;
    $('#f-pde').value = F.prazoDe; $('#f-pate').value = F.prazoAte; $('#f-psem').checked = F.prazoSem;
    document.querySelectorAll('#f-pv input').forEach((r) => (r.checked = r.value === F.prazoVencido));
    $('#f-vmin').value = F.valorMin == null ? '' : F.valorMin / 1e6; $('#f-vmax').value = F.valorMax == null ? '' : F.valorMax / 1e6;
    // municípios com contagem facetada
    const cm = MO.contarFaceta(F, 'municipio', (o) => o.municipios);
    const sm = $('#f-mun');
    [...sm.options].forEach((op) => { if (op.value) { const m = MO.D.munPorCod.get(op.value); const n = cm.get(op.value) || 0; op.textContent = m.nome + (n ? ' (' + n + ')' : ''); } });
    sm.value = F.municipio;
    // preset ativo
    const hashAtual = MO.filtroParaHash(F);
    document.querySelectorAll('#presets .btn').forEach((b) => {
      const p = PRESETS.find((x) => x.id === b.dataset.p);
      b.classList.toggle('on', MO.filtroParaHash(Object.assign(MO.filtroPadrao(), p.f())) === hashAtual);
    });
  }

  /* ------------------------------------------------------------------ Mapa */
  const svg = d3.select('#mapa');
  let gMapa, W, H;
  const zoom = d3.zoom().scaleExtent([1, 24]).on('zoom', (ev) => { zoomT = ev.transform; agendar(); });
  let raf = 0;
  const agendar = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; desenharMapa(); }); };

  function montarMapa() {
    const box = $('#mapbox');
    W = Math.max(320, box.clientWidth || 900);
    H = Math.round(Math.max(W < 600 ? 250 : 380, Math.min(W * 0.62, window.innerHeight * 0.78)));
    svg.attr('viewBox', `0 0 ${W} ${H}`).attr('height', H);
    svg.selectAll('*').remove();
    gMapa = svg.append('g');
    projBase = MO.projTela(MO.D.basePlana.rn, 0, 0, W, H, Math.max(28, W * 0.04));
    zoom.extent([[0, 0], [W, H]]).translateExtent([[-W * 0.5, -H * 0.5], [W * 1.5, H * 1.5]]);
    svg.call(zoom).on('dblclick.zoom', null);
    svg.call(zoom.transform, zoomT);
    svg.on('mousemove.coord', (ev) => {
      const [px, py] = d3.pointer(ev);
      const proj = MO.projComZoom(projBase, zoomT);
      const xy = proj.invert([px, py]), ll = MO.P.inverse(xy);
      const gms = (v, e) => { const a = Math.abs(v), g = Math.floor(a), mf = (a - g) * 60, m = Math.floor(mf), s = Math.round((mf - m) * 60); return `${g}°${String(m).padStart(2, '0')}'${String(s % 60).padStart(2, '0')}" ${e === 'lon' ? 'W' : 'S'}`; };
      $('#coord').textContent = `φ ${gms(ll[1], 'lat')} · λ ${gms(ll[0], 'lon')}   |   E ${MO.fmt.int(xy[0])} m · N ${MO.fmt.int(xy[1])} m (Albers/SIRGAS 2000)`;
    });
    $('#z-mais').onclick = () => svg.transition().duration(250).call(zoom.scaleBy, 1.6);
    $('#z-menos').onclick = () => svg.transition().duration(250).call(zoom.scaleBy, 1 / 1.6);
    $('#z-reset').onclick = () => svg.transition().duration(300).call(zoom.transform, d3.zoomIdentity);
  }

  function vRef(tamanho) {
    if (V.fixa === '1') {
      const all = MO.agregar(MO.D.obras, tamanho, V.composicao);
      return d3.max([...all.porMun.values()], (a) => a.tam) || 1;
    }
    return d3.max([...ultimo.agg.porMun.values()], (a) => a.tam) || 1;
  }
  MO.vRef = vRef;

  function desenharMapa() {
    const proj = MO.projComZoom(projBase, zoomT);
    const rMax = Math.max(16, Math.min(34, W / 32)) * Math.sqrt(Math.min(zoomT.k, 4));
    const ref = vRef(V.tamanho);
    const escala = MO.escalaRaio(ref, rMax);
    const r = MO.desenharMapa(gMapa, {
      u: 1, quadro: { x: 0, y: 0, w: W, h: H }, proj, agg: ultimo.agg, tamanho: V.tamanho, composicao: V.composicao,
      coropleta: V.coropleta, escala, rMin: 2.5, rotulos: V.rotulos, selecionado: F.municipio, interativo: true,
      gradeFora: false, idClip: 'clip-tela', fonteRotulo: 11, fonteGrade: 10, espacoGrade: 170,
      aoClicar: (cod) => { F.municipio = F.municipio === cod ? '' : cod; render(); },
      aoPassar: dica, aoSair: () => ($('#tip').hidden = true),
    });
    // escala gráfica e norte, no canto inferior direito
    const ge = gMapa.append('g').attr('pointer-events', 'none');
    const fundo = ge.append('rect').attr('fill', 'rgba(255,255,255,.9)').attr('rx', 5);
    const bx = W - 200, by = H - 50;
    const eg = MO.escalaGrafica(ge, { x: bx, y: by, mpu: r.mpu, largAlvo: 120, u: 1, fonte: 10 });
    fundo.attr('x', bx - 8).attr('y', by - 6).attr('width', eg.largura + 16).attr('height', eg.altura + 12);
    const ang = MO.convergencia(proj, W - 40, 48);
    MO.setaNorte(gMapa.append('g').attr('pointer-events', 'none'), { x: W - 34, y: 44, tamanho: 13, angulo: ang, u: 1 });
    // escala numérica aproximada na tela (96 px por polegada)
    const n = r.mpu / (0.0254 / 96);
    $('#escala-txt').textContent = `Escala aproximada na tela ${MO.fmt.escala(Math.round(n / 1000) * 1000)} · gráfica ${eg.km} km · graticula de ${r.intervalo >= 1 ? r.intervalo + '°' : Math.round(r.intervalo * 60) + "'"}`;
    // legenda
    const lg = d3.select('#legenda'); lg.selectAll('*').remove();
    const presentes = new Set();
    for (const a of ultimo.agg.porMun.values()) for (const [k, v] of a.comp) if (v > 0) presentes.add(k);
    const hL = MO.legenda(lg.append('g'), { x: 2, y: 0, larg: 230, u: 1, fonte: 11, tamanho: V.tamanho, composicao: V.composicao, coropleta: V.coropleta,
      vRef: ref, escala, rMin: 2.5, catsPresentes: presentes, escalaFixa: V.fixa === '1' });
    lg.attr('height', hL + 6).attr('viewBox', `0 0 240 ${hL + 6}`);
    ultimo.escala = escala; ultimo.rMaxTela = rMax;
  }

  function dica(cod, ev) {
    const a = ultimo.agg.porMun.get(cod), m = MO.D.munPorCod.get(cod), t = $('#tip');
    const C = MO.COMPOSICOES[V.composicao], T = MO.TAMANHOS[V.tamanho];
    let h = `<h4>${esc(m.nome)}</h4>`;
    if (!a) h += '<div class="muted">Nenhuma obra no recorte</div>';
    else {
      const tot = [...a.comp.values()].reduce((s, v) => s + v, 0) || 1;
      h += `<div class="bar">${C.cats.map(([k, c]) => (a.comp.get(k) ? `<i style="width:${(100 * a.comp.get(k)) / tot}%;background:${c}"></i>` : '')).join('')}</div>`;
      h += '<table>' + [
        ['Obras', MO.fmt.int(a.n) + (a.nMulti ? ` (${a.nMulti} em vários municípios)` : '')],
        ['Valor total', MO.fmt.brlC(a.valor)], ['Valor pago', MO.fmt.brlC(a.pago)], ['Saldo', MO.fmt.brlC(a.saldo)],
        ['Execução média ponderada', MO.fmt.pct(a.execMedia)], ['Paralisadas/inacabadas', MO.fmt.int(a.paral)],
        ['Prazo vencido', a.comPrazo ? `${a.venc} de ${a.comPrazo}` : '—'],
      ].map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('') + '</table>';
      h += '<div style="margin-top:6px">' + C.cats.filter(([k]) => a.comp.get(k)).map(([k, c]) => `<div class="pill"><i style="background:${c}"></i>${esc(k)}: ${T.fmt(a.comp.get(k))}</div>`).join('<br>') + '</div>';
      h += '<div class="muted" style="margin-top:4px">Clique para ver a lista de obras</div>';
    }
    t.innerHTML = h; t.hidden = false;
    const x = Math.min(ev.clientX + 14, window.innerWidth - t.offsetWidth - 8), y = Math.min(ev.clientY + 14, window.innerHeight - t.offsetHeight - 8);
    t.style.left = x + 'px'; t.style.top = y + 'px';
  }

  /* ------------------------------------------------------------------ Render geral */
  function render() {
    // O município escolhido é um "foco": filtra tabela, indicadores e downloads de obras,
    // mas o mapa continua mostrando o recorte inteiro (com o município em destaque) para não perder o contexto.
    const obras = MO.filtrar(F);
    ultimo.obras = obras;
    ultimo.obrasMapa = F.municipio ? MO.filtrar(F, 'municipio') : obras;
    ultimo.agg = MO.agregar(ultimo.obrasMapa, V.tamanho, V.composicao);
    atualizarControles();
    desenharMapa();
    desenharKpis(obras);
    desenharDetalhe();
    desenharTabela();
    const h = MO.filtroParaHash(F, { tamanho: V.tamanho, composicao: V.composicao, coropleta: V.coropleta, rotulos: V.rotulos, fixa: V.fixa });
    try { history.replaceState(null, '', h ? '#' + h : location.pathname + location.search); } catch (e) { /* file:// */ }
    $('#rodape').innerHTML = rodape();
  }
  MO.render = render;

  function desenharKpis(obras) {
    const s = MO.resumo(obras), tot = MO.D.obras.length;
    $('#kpis').innerHTML = [
      [MO.fmt.int(s.n), `obras no recorte (de ${tot})`],
      [MO.fmt.brlC(s.valor), 'valor total'],
      [MO.fmt.brlC(s.pago), 'valor pago'],
      [MO.fmt.brlC(s.saldo), 'saldo a pagar'],
      [MO.fmt.pct(s.exec), 'execução física média (ponderada pelo valor)'],
      [MO.fmt.int(s.muns.size), 'municípios com obra'],
      [MO.fmt.int(s.paral), 'paralisadas ou inacabadas'],
      [MO.fmt.int(s.semLocal), 'obras sem município (fora do mapa)'],
    ].map(([b, t]) => `<div class="kpi"><b>${b}</b><span>${t}</span></div>`).join('');
  }

  function desenharDetalhe() {
    const el = $('#detalhe');
    if (!F.municipio) { el.hidden = true; return; }
    const m = MO.D.munPorCod.get(F.municipio), a = ultimo.agg.porMun.get(F.municipio);
    el.hidden = false;
    el.innerHTML = `<span class="eyebrow"><i></i>Município selecionado</span><h2>${esc(m.nome)} <span class="muted">· IBGE ${m.codigo} · ${MO.fmt.int(m.area_km2 || 0)} km²</span></h2>
      <div class="stats">${a ? [
        ['Obras', MO.fmt.int(a.n)], ['Valor total (rateado)', MO.fmt.brl(a.valor)], ['Pago', MO.fmt.brl(a.pago)], ['Saldo', MO.fmt.brl(a.saldo)],
        ['Execução média ponderada', MO.fmt.pct(a.execMedia)], ['Paralisadas/inacabadas', a.paral], ['Prazo vencido', a.comPrazo ? a.venc + ' de ' + a.comPrazo : '—'],
      ].map(([k, v]) => `<span><span class="muted">${k}</span> <b>${v}</b></span>`).join('') : '<span class="muted">Nenhuma obra no recorte atual.</span>'}</div>
      <button class="btn sm" type="button" id="btn-desmarcar">Remover filtro de município</button>
      <p class="muted" style="margin:8px 0 0">Valores rateados: obras que abrangem mais de um município têm o valor dividido igualmente entre eles. A tabela abaixo mostra o valor integral de cada obra.</p>`;
    $('#btn-desmarcar').onclick = () => { F.municipio = ''; render(); };
  }

  /* ------------------------------------------------------------------ Tabela */
  const COLS = [
    ['id', 'ID'], ['pasta', 'Órgão'], ['eixos', 'Eixo'], ['objeto', 'Objeto'], ['_munNomes', 'Município(s)'], ['situacao', 'Situação'],
    ['execucao_pct', 'Exec. física', 'n'], ['valor_total', 'Valor total', 'n'], ['valor_pago', 'Pago', 'n'], ['saldo', 'Saldo', 'n'],
    ['prazo_iso', 'Prazo', 'n'], ['tema', 'Área temática'],
  ];
  function desenharTabela() {
    const obras = ultimo.obras.slice();
    const c = ordem.campo, d = ordem.dir;
    obras.sort((a, b) => {
      let x = a[c], y = b[c];
      if (Array.isArray(x)) x = x.join(', '); if (Array.isArray(y)) y = y.join(', ');
      if (x == null || x === '') return 1; if (y == null || y === '') return -1;
      return (x > y ? 1 : x < y ? -1 : 0) * d;
    });
    $('#tbl-titulo').textContent = `Obras no recorte (${MO.fmt.int(obras.length)})`;
    const corSit = new Map(MO.COMPOSICOES.situacao.cats);
    const th = COLS.map(([k, t, n]) => `<th data-c="${k}" class="${n || ''}" ${ordem.campo === k ? `aria-sort="${d > 0 ? 'ascending' : 'descending'}"` : ''}>${t}</th>`).join('');
    const linhas = obras.map((o) => {
      const tr = `<tr class="lin" data-id="${esc(o.id)}">
        <td style="font-family:var(--mono);font-size:11px;white-space:nowrap">${esc(o.id)}</td>
        <td>${esc(o.pasta)}</td><td>${o.eixos.join(', ') || '—'}</td>
        <td class="obj">${esc(o.objeto || '—')}</td>
        <td>${esc(o._munNomes.join(', ') || o.municipio_informado || '—')}</td>
        <td><span class="pill"><i style="background:${corSit.get(o.situacao) || '#ccc'}"></i>${esc(o.situacao)}</span></td>
        <td class="n">${o.execucao_pct == null ? '—' : MO.fmt.pct(o.execucao_pct) + `<span class="meter"><i style="width:${Math.min(100, o.execucao_pct)}%"></i></span>`}</td>
        <td class="n">${MO.fmt.brl(o.valor_total)}</td><td class="n">${MO.fmt.brl(o.valor_pago)}</td><td class="n">${MO.fmt.brl(o.saldo)}</td>
        <td class="n">${o.prazo_iso ? MO.fmt.data(o.prazo_iso) : esc(o.prazo || '—')}</td><td>${esc(o.tema)}</td></tr>`;
      if (!abertos.has(o.id)) return tr;
      const ficha = [
        ['Órgão', o.pasta + ' — ' + o.orgao_nome], ['Eixo(s)', o.eixos.map((e) => MO.D.meta.eixos[e]).join('; ') || '—'],
        ['Nº do contrato/instrumento', o.numero], ['Processo SEI', o.sei], ['Situação informada pelo órgão', o.situacao_informada],
        ['Situação (agrupada)', o.situacao], ['Execução física', MO.fmt.pct(o.execucao_pct)], ['Faixa de execução', o.faixa_execucao],
        ['Valor total', MO.fmt.brl(o.valor_total)], ['Valor pago', MO.fmt.brl(o.valor_pago)], ['Saldo', MO.fmt.brl(o.saldo)],
        ['Prazo', o.prazo], ['Município informado', o.municipio_informado], ['Municípios reconhecidos (IBGE)', o.municipios.map((c) => MO.D.munPorCod.get(c).nome + ' (' + c + ')').join('; ')],
        ['Abrangência', o.abrangencia], ['Área temática (derivada)', o.tema], ['Tipo de intervenção (derivado)', o.intervencao],
        ['Motivo da paralisação', o.motivo_paralisacao], ['Providência', o.providencia],
      ].map(([k, v]) => `<div><b>${k}</b>${esc(v == null || v === '' ? '—' : v)}</div>`).join('');
      return tr + `<tr class="ext"><td colspan="${COLS.length}"><div style="margin-bottom:6px"><b>Objeto:</b> ${esc(o.objeto || '—')}</div><div class="ficha">${ficha}</div></td></tr>`;
    }).join('');
    $('#tabela').innerHTML = `<thead><tr>${th}</tr></thead><tbody>${linhas || `<tr><td colspan="${COLS.length}" class="muted" style="padding:20px">Nenhuma obra atende aos filtros.</td></tr>`}</tbody>`;
  }

  /* ------------------------------------------------------------------ Downloads de dados */
  function baixar(nome, conteudo, tipo) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    a.download = nome; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  MO.baixar = baixar;
  MO.carimbo = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '').replace(/^(\d{8})(\d{4})$/, '$1_$2');
  const CAMPOS_CSV = ['id', 'pasta', 'orgao_nome', 'eixos', 'numero', 'objeto', 'municipio_informado', 'municipios', '_munNomes', 'abrangencia', 'situacao_informada',
    'situacao', 'execucao_pct', 'faixa_execucao', 'valor_total', 'valor_pago', 'saldo', 'prazo', 'prazo_iso', 'motivo_paralisacao', 'providencia', 'sei', 'tema', 'intervencao', 'lat', 'lon'];
  function baixarCSV() {
    const q = (v) => { if (v == null) return ''; if (Array.isArray(v)) v = v.join('|'); if (typeof v === 'number') return String(v).replace('.', ','); v = String(v); return /[;"\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const cab = CAMPOS_CSV.map((c) => (c === '_munNomes' ? 'municipios_nomes' : c === 'municipios' ? 'municipios_ibge' : c));
    const linhas = ultimo.obras.map((o) => CAMPOS_CSV.map((c) => q(o[c])).join(';'));
    baixar(`obras_rn_recorte_${MO.carimbo()}.csv`, '﻿' + [cab.join(';'), ...linhas].join('\r\n'), 'text/csv;charset=utf-8');
  }
  function baixarGeoJSON() {
    const feats = [...ultimo.agg.porMun.values()].map((a) => ({
      type: 'Feature', geometry: { type: 'Point', coordinates: [a.mun.lon, a.mun.lat] },
      properties: { codigo_ibge: a.cod, municipio: a.mun.nome, obras: a.n, obras_multimunicipais: a.nMulti, valor_total_rateado: +a.valor.toFixed(2),
        valor_pago_rateado: +a.pago.toFixed(2), saldo_rateado: +a.saldo.toFixed(2), execucao_media_ponderada: a.execMedia == null ? null : +a.execMedia.toFixed(2),
        paralisadas_inacabadas: a.paral, prazo_vencido: a.venc, obras_com_prazo: a.comPrazo, ids: a.obras.map((o) => o.id).join('|') },
    }));
    const fc = { type: 'FeatureCollection', name: 'obras_rn_por_municipio',
      crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:OGC:1.3:CRS84' } },
      metadata: { data_leitura: MO.D.meta.data_leitura, filtros: MO.descreverFiltros(F, true), regra: 'valores rateados igualmente entre os municípios de obras multimunicipais' }, features: feats };
    baixar(`obras_rn_municipios_${MO.carimbo()}.geojson`, JSON.stringify(fc, null, 1), 'application/geo+json');
  }

  function rodape() {
    const m = MO.D.meta;
    return `<b>Fontes:</b> obras — Monitor da Transição RN (formulários do Relatório Consolidado Setorial, art. 4º da IN), leitura de ${MO.fmt.data(m.data_leitura)};
      malha municipal e limites estaduais — IBGE (via geodata-br, CC0). <b>Sistema de referência:</b> ${MO.CRS.nome}; ${MO.CRS.parametros}; ${MO.CRS.datum}.
      Obras localizadas pela sede municipal (não pelo endereço da obra). Área temática e tipo de intervenção são classificações derivadas do texto do objeto.
      Detalhes na <a href="${MO.REPO}/blob/main/docs/METODOLOGIA.md" target="_blank" rel="noopener">metodologia</a> · código e dados em <a href="${MO.REPO}" target="_blank" rel="noopener">${MO.REPO.replace('https://', '')}</a>.`;
  }
})();

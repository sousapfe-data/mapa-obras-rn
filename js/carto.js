/* carto.js — motor cartográfico comum à tela e à exportação.
 * Todas as medidas são dadas em "pontos" e multiplicadas por `u` (unidades do desenho por ponto):
 *   tela:       u = 1      (1 pt ≈ 1 px)
 *   exportação: u = 0,3528 (1 pt = 0,3528 mm, pois o SVG de exportação é desenhado em milímetros)
 */
(function () {
  'use strict';
  const MO = window.MO;
  const B = MO.BASE;
  const FONTE = 'Helvetica, Arial, "Liberation Sans", sans-serif';
  MO.FONTE = FONTE;

  /* ------------------------------------------------------------------ Projeção de tela
   * Os dados já estão em coordenadas planas (metros, Albers/SIRGAS 2000). A projeção de tela é
   * apenas uma transformação afim (escala uniforme + translação + inversão do eixo y). */
  MO.projTela = function (fc, x0, y0, w, h, pad) {
    return d3.geoIdentity().reflectY(true).fitExtent([[x0 + pad, y0 + pad], [x0 + w - pad, y0 + h - pad]], fc);
  };
  MO.projComZoom = function (base, t) {
    const [tx, ty] = base.translate();
    return d3.geoIdentity().reflectY(true).scale(base.scale() * t.k).translate([tx * t.k + t.x, ty * t.k + t.y]);
  };
  /* metros representados por uma unidade de desenho */
  MO.metrosPorUnidade = (proj) => 1 / proj.scale();

  /* ------------------------------------------------------------------ Graticula */
  MO.intervaloGrade = function (mpu, alvoUnid) {
    // escolhe o intervalo (em graus) para que as linhas fiquem a ~alvoUnid unidades de desenho
    const grausAlvo = (alvoUnid * mpu) / 111320;
    const opcoes = [5 / 60, 10 / 60, 15 / 60, 0.5, 1, 2];
    return opcoes.find((o) => o >= grausAlvo) || 2;
  };
  MO.linhasGrade = function (intervalo) {
    const lon0 = -40, lon1 = -33, lat0 = -9, lat1 = -3.5, passo = 0.02, out = [];
    const r = (v) => Math.round(v / intervalo) * intervalo;
    for (let lon = r(lon0); lon <= lon1 + 1e-9; lon += intervalo) {
      const c = [];
      for (let lat = lat0; lat <= lat1 + 1e-9; lat += passo) c.push(MO.P.forward([lon, lat]));
      out.push({ tipo: 'lon', valor: +lon.toFixed(6), coords: c });
    }
    for (let lat = r(lat0); lat <= lat1 + 1e-9; lat += intervalo) {
      const c = [];
      for (let lon = lon0; lon <= lon1 + 1e-9; lon += passo) c.push(MO.P.forward([lon, lat]));
      out.push({ tipo: 'lat', valor: +lat.toFixed(6), coords: c });
    }
    return out;
  };
  /* Intersecções de uma polilinha (em unidades de desenho) com os lados do quadro */
  function cortesQuadro(pts, q) {
    const res = [];
    const lados = [
      ['topo', [q.x, q.y], [q.x + q.w, q.y]],
      ['base', [q.x, q.y + q.h], [q.x + q.w, q.y + q.h]],
      ['esq', [q.x, q.y], [q.x, q.y + q.h]],
      ['dir', [q.x + q.w, q.y], [q.x + q.w, q.y + q.h]],
    ];
    for (let i = 1; i < pts.length; i++) {
      const [x1, y1] = pts[i - 1], [x2, y2] = pts[i];
      for (const [nome, [x3, y3], [x4, y4]] of lados) {
        const d = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
        if (Math.abs(d) < 1e-12) continue;
        const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / d;
        const s = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / d;
        if (t >= 0 && t <= 1 && s >= 0 && s <= 1) res.push({ lado: nome, x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1) });
      }
    }
    return res;
  }

  /* ------------------------------------------------------------------ Símbolos */
  MO.escalaRaio = function (vRef, rMax) {
    return d3.scaleSqrt().domain([0, Math.max(vRef, 1e-9)]).range([0, rMax]);
  };

  function corComp(composicao) {
    const m = new Map(MO.COMPOSICOES[composicao].cats);
    return (k) => m.get(k) || '#cccccc';
  }

  /* ------------------------------------------------------------------ Desenho do mapa
   * g: seleção d3 de um <g>; o: opções (ver app.js e exportar.js) */
  MO.desenharMapa = function (g, o) {
    const u = o.u, q = o.quadro, proj = o.proj, path = d3.geoPath(proj);
    const D = MO.D.basePlana;
    g.selectAll('*').remove();
    const idc = o.idClip || 'clip-' + Math.random().toString(36).slice(2);
    g.append('defs').append('clipPath').attr('id', idc).append('rect').attr('x', q.x).attr('y', q.y).attr('width', q.w).attr('height', q.h);
    const m = g.append('g').attr('clip-path', 'url(#' + idc + ')');

    // 1. Mar e UFs vizinhas
    m.append('rect').attr('x', q.x).attr('y', q.y).attr('width', q.w).attr('height', q.h).attr('fill', B.mar);
    m.append('g').selectAll('path').data(D.vizinhas.features).join('path')
      .attr('d', path).attr('fill', B.vizinho).attr('stroke', B.limiteVizinho).attr('stroke-width', 0.5 * u).attr('stroke-linejoin', 'round');

    // 2. Municípios do RN (com ou sem fundo coroplético)
    const agg = o.agg.porMun, cor = o.coropleta && o.coropleta !== 'nenhum' ? MO.COROPLETAS[o.coropleta] : null;
    const valorCoro = (a) => (!a ? null : o.coropleta === 'exec' ? a.execMedia : o.coropleta === 'paralisadas' ? a.pctParal : a.pctVenc);
    const classe = (v) => { if (v == null) return null; for (let i = 0; i < cor.quebras.length - 1; i++) if (v >= cor.quebras[i] && v < cor.quebras[i + 1]) return i; return cor.cores.length - 1; };
    const preenche = (f) => {
      if (!cor) return B.rn;
      const v = valorCoro(agg.get(f.properties.codigo));
      const c = classe(v);
      return c == null ? MO.SEM_DADO : cor.cores[c];
    };
    const munSel = m.append('g').attr('class', 'mo-mun').selectAll('path').data(D.municipios.features).join('path')
      .attr('d', path).attr('fill', preenche).attr('stroke', B.limiteMun).attr('stroke-width', 0.45 * u).attr('stroke-linejoin', 'round');
    if (o.interativo) {
      munSel.style('cursor', 'pointer')
        .on('click', (ev, f) => o.aoClicar && o.aoClicar(f.properties.codigo, ev))
        .on('mousemove', (ev, f) => o.aoPassar && o.aoPassar(f.properties.codigo, ev, 'mun'))
        .on('mouseleave', () => o.aoSair && o.aoSair());
    }
    // contorno estadual
    m.append('g').selectAll('path').data(D.rn.features).join('path')
      .attr('d', path).attr('fill', 'none').attr('stroke', B.limiteUf).attr('stroke-width', 1.1 * u).attr('stroke-linejoin', 'round')
      .attr('pointer-events', 'none');
    // município selecionado
    if (o.selecionado) {
      const f = D.municipios.features.find((x) => x.properties.codigo === o.selecionado);
      if (f) m.append('path').attr('d', path(f)).attr('fill', 'none').attr('stroke', B.selecao).attr('stroke-width', 2.2 * u).attr('pointer-events', 'none');
    }

    // 3. Graticula
    const mpu = MO.metrosPorUnidade(proj);
    const intervalo = o.intervaloGrade || MO.intervaloGrade(mpu, (o.espacoGrade || 150) * u);
    const linhas = MO.linhasGrade(intervalo).map((l) => ({ ...l, pts: l.coords.map((c) => proj(c)) }));
    const linha = d3.line();
    m.append('g').attr('pointer-events', 'none').selectAll('path').data(linhas).join('path')
      .attr('d', (l) => linha(l.pts)).attr('fill', 'none').attr('stroke', B.graticula).attr('stroke-width', 0.4 * u)
      .attr('stroke-dasharray', `${2 * u},${2 * u}`).attr('opacity', 0.9);

    // 4. Rótulos de feições de referência (UFs vizinhas, oceano)
    const ref = m.append('g').attr('pointer-events', 'none').attr('font-family', FONTE);
    const rotRef = (lonlat, txt, cor2, tam, italico, esp) => {
      const p = proj(MO.P.forward(lonlat));
      if (p[0] < q.x || p[0] > q.x + q.w || p[1] < q.y || p[1] > q.y + q.h) return;
      ref.append('text').attr('x', p[0]).attr('y', p[1]).attr('text-anchor', 'middle').attr('font-size', tam * u)
        .attr('fill', cor2).attr('font-style', italico ? 'italic' : 'normal').attr('letter-spacing', (esp || 0) * u).text(txt);
    };
    rotRef([-36.35, -4.86], 'OCEANO ATLÂNTICO', B.rotuloMar, 8.5, true, 1.6);
    rotRef([-38.42, -5.0], 'CEARÁ', B.rotuloUf, 8, false, 1.4);
    rotRef([-35.62, -6.86], 'PARAÍBA', B.rotuloUf, 8, false, 1.4);

    // 5. Símbolos proporcionais (setores = composição)
    const T = MO.TAMANHOS[o.tamanho], C = MO.COMPOSICOES[o.composicao], cc = corComp(o.composicao);
    const itens = [...agg.values()].filter((a) => a.tam > 0 && a.mun).map((a) => ({ a, p: proj([a.mun.x, a.mun.y]), r: Math.max(o.rMin * u, o.escala(a.tam)) }))
      .sort((x, y) => y.r - x.r);
    const pie = d3.pie().sort(null).value((d) => d[1]);
    const arco = d3.arc().innerRadius(0);
    const sg = m.append('g').attr('class', 'mo-simb');
    for (const it of itens) {
      const gg = sg.append('g').attr('transform', `translate(${it.p[0]},${it.p[1]})`);
      const fat = C.cats.map(([k]) => [k, it.a.comp.get(k) || 0]).filter((d) => d[1] > 0);
      if (fat.length <= 1) {
        gg.append('circle').attr('r', it.r).attr('fill', fat.length ? cc(fat[0][0]) : '#ccc');
      } else {
        gg.selectAll('path').data(pie(fat)).join('path').attr('d', (d) => arco.outerRadius(it.r)(d)).attr('fill', (d) => cc(d.data[0]))
          .attr('stroke', '#ffffff').attr('stroke-width', 0.5 * u).attr('stroke-linejoin', 'round');
      }
      gg.append('circle').attr('r', it.r).attr('fill', 'none').attr('stroke', '#2b2d30').attr('stroke-width', 0.6 * u).attr('stroke-opacity', 0.85);
      if (o.selecionado === it.a.cod) gg.append('circle').attr('r', it.r + 2 * u).attr('fill', 'none').attr('stroke', B.selecao).attr('stroke-width', 1.6 * u);
      if (o.interativo) {
        gg.style('cursor', 'pointer')
          .on('click', (ev) => o.aoClicar && o.aoClicar(it.a.cod, ev))
          .on('mousemove', (ev) => o.aoPassar && o.aoPassar(it.a.cod, ev, 'simb'))
          .on('mouseleave', () => o.aoSair && o.aoSair());
      }
    }

    // 6. Rótulos de municípios com prevenção simples de sobreposição
    if (o.rotulos && o.rotulos !== 'nenhum') {
      const fs = (o.fonteRotulo || 7.5) * u;
      const ocup = [];
      const colide = (b) => ocup.some((c) => !(b.x2 < c.x1 || b.x1 > c.x2 || b.y2 < c.y1 || b.y1 > c.y2));
      // símbolos ocupam espaço
      for (const it of itens) ocup.push({ x1: it.p[0] - it.r, x2: it.p[0] + it.r, y1: it.p[1] - it.r, y2: it.p[1] + it.r, simb: true });
      let cand;
      if (o.rotulos === 'polos') cand = MO.D.municipios.filter((mm) => MO.POLOS.includes(mm.nome)).map((mm) => ({ mun: mm, r: (itens.find((i) => i.a.mun === mm) || {}).r || 0, peso: 1e12 }));
      else cand = itens.map((it) => ({ mun: it.a.mun, r: it.r, peso: it.a.tam }));
      if (o.selecionado) { const ms = MO.D.munPorCod.get(o.selecionado); if (ms) cand.unshift({ mun: ms, r: (itens.find((i) => i.a.mun === ms) || {}).r || 0, peso: Infinity }); }
      cand.sort((a, b) => b.peso - a.peso);
      const lg = m.append('g').attr('font-family', FONTE).attr('pointer-events', 'none');
      const feitos = new Set();
      for (const c of cand) {
        if (feitos.has(c.mun.codigo)) continue;
        const p = proj([c.mun.x, c.mun.y]);
        if (p[0] < q.x || p[0] > q.x + q.w || p[1] < q.y || p[1] > q.y + q.h) continue;
        const w = c.mun.nome.length * fs * 0.52, h = fs;
        const off = c.r + 2 * u;
        const pos = [
          { x: p[0] + off, y: p[1] + h * 0.35, a: 'start' },
          { x: p[0] - off, y: p[1] + h * 0.35, a: 'end' },
          { x: p[0], y: p[1] - off - 1 * u, a: 'middle' },
          { x: p[0], y: p[1] + off + h, a: 'middle' },
        ];
        for (const ps of pos) {
          const x1 = ps.a === 'start' ? ps.x : ps.a === 'end' ? ps.x - w : ps.x - w / 2;
          const b = { x1, x2: x1 + w, y1: ps.y - h, y2: ps.y + 0.2 * h };
          const fora = b.x1 < q.x || b.x2 > q.x + q.w || b.y1 < q.y || b.y2 > q.y + q.h;
          if (fora || colide(b)) continue;
          ocup.push(b); feitos.add(c.mun.codigo);
          if (!c.r) lg.append('circle').attr('cx', p[0]).attr('cy', p[1]).attr('r', 1.3 * u).attr('fill', B.texto);
          MO.textoHalo(lg, { x: ps.x, y: ps.y, anchor: ps.a, fs, peso: o.selecionado === c.mun.codigo ? 700 : 400, halo: 2.2 * u }, c.mun.nome);
          break;
        }
      }
    }

    // 7. Quadro (moldura) e coordenadas da graticula
    g.append('rect').attr('x', q.x).attr('y', q.y).attr('width', q.w).attr('height', q.h).attr('fill', 'none')
      .attr('stroke', B.texto).attr('stroke-width', 0.8 * u).attr('pointer-events', 'none');
    const fsg = (o.fonteGrade || 6.5) * u;
    const gl = g.append('g').attr('font-family', FONTE).attr('font-size', fsg).attr('fill', B.textoSuave).attr('pointer-events', 'none');
    const fora = o.gradeFora; // true: rótulos fora da moldura (exportação); false: dentro, com halo (tela)
    const tick = 3 * u;
    for (const l of linhas) {
      const ints = cortesQuadro(l.pts, q);
      for (const it of ints) {
        if (l.tipo === 'lon' && (it.lado === 'esq' || it.lado === 'dir')) continue;
        if (l.tipo === 'lat' && (it.lado === 'topo' || it.lado === 'base')) continue;
        const txt = MO.fmt.gms(l.valor, l.tipo);
        // na tela o rótulo fica dentro da moldura com halo (duas camadas de texto: halo branco e texto)
        const camadas = fora ? [gl.append('text').text(txt)] : [gl.append('text').text(txt).attr('fill', '#fff').attr('stroke', '#fff').attr('stroke-width', 2 * u).attr('stroke-linejoin', 'round'), gl.append('text').text(txt)];
        for (const t of camadas) {
        if (it.lado === 'topo') t.attr('x', it.x).attr('y', fora ? it.y - tick - 1 * u : it.y + fsg + 2 * u).attr('text-anchor', 'middle');
        if (it.lado === 'base') t.attr('x', it.x).attr('y', fora ? it.y + tick + fsg : it.y - 3 * u).attr('text-anchor', 'middle');
        if (it.lado === 'esq') {
          if (fora) t.attr('transform', `translate(${it.x - tick - 1.5 * u},${it.y}) rotate(-90)`).attr('text-anchor', 'middle');
          else t.attr('x', it.x + 3 * u).attr('y', it.y - 2 * u).attr('text-anchor', 'start');
        }
        if (it.lado === 'dir') {
          if (fora) t.attr('transform', `translate(${it.x + tick + fsg},${it.y}) rotate(-90)`).attr('text-anchor', 'middle');
          else t.attr('x', it.x - 3 * u).attr('y', it.y - 2 * u).attr('text-anchor', 'end');
        }
        }
        if (fora) {
          const [dx, dy] = { topo: [0, -tick], base: [0, tick], esq: [-tick, 0], dir: [tick, 0] }[it.lado];
          gl.append('line').attr('x1', it.x).attr('y1', it.y).attr('x2', it.x + dx).attr('y2', it.y + dy).attr('stroke', B.texto).attr('stroke-width', 0.5 * u);
        }
      }
    }
    return { itens, mpu, intervalo };
  };

  /* Texto com halo branco desenhado como duas camadas (compatível com PDF vetorial, que ignora paint-order) */
  MO.textoHalo = function (g, o, txt) {
    const base = (t) => t.attr('x', o.x).attr('y', o.y).attr('text-anchor', o.anchor || 'start').attr('font-size', o.fs).attr('font-weight', o.peso || 400).text(txt);
    base(g.append('text')).attr('fill', '#ffffff').attr('stroke', '#ffffff').attr('stroke-width', o.halo).attr('stroke-linejoin', 'round');
    return base(g.append('text')).attr('fill', o.cor || B.texto);
  };

  /* ------------------------------------------------------------------ Escala gráfica */
  MO.escalaGrafica = function (g, o) {
    // o: {x, y, mpu (metros por unidade), largAlvo (unidades), u}
    const u = o.u, kmAlvo = (o.largAlvo * o.mpu) / 1000;
    const pot = Math.pow(10, Math.floor(Math.log10(kmAlvo)));
    const passos = [1, 2, 2.5, 5, 10].map((x) => x * pot);
    const km = passos.filter((p) => p <= kmAlvo).pop() || passos[0];
    const L = (km * 1000) / o.mpu;
    const nSeg = km / pot === 2.5 ? 5 : 4;
    const h = 3.2 * u, gg = g.append('g').attr('transform', `translate(${o.x},${o.y})`).attr('font-family', FONTE);
    for (let i = 0; i < nSeg; i++) gg.append('rect').attr('x', (i * L) / nSeg).attr('y', 0).attr('width', L / nSeg).attr('height', h)
      .attr('fill', i % 2 ? '#ffffff' : B.texto).attr('stroke', B.texto).attr('stroke-width', 0.5 * u);
    const fs = (o.fonte || 6.5) * u;
    const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
    [0, nSeg / 2, nSeg].forEach((i) => gg.append('text').attr('x', (i * L) / nSeg).attr('y', h + fs + 1.2 * u).attr('text-anchor', 'middle')
      .attr('font-size', fs).attr('fill', B.texto).text(nf.format((km * i) / nSeg)));
    const dx = nf.format(km).length * fs * 0.3 + 2.5 * u;
    gg.append('text').attr('x', L + dx).attr('y', h + fs + 1.2 * u).attr('font-size', fs).attr('fill', B.texto).text('km');
    return { largura: L + dx + fs * 1.4, altura: h + fs + 2 * u, km };
  };

  /* ------------------------------------------------------------------ Indicação do norte
   * O norte verdadeiro é calculado no ponto onde o símbolo é desenhado (convergência meridiana):
   * em projeções cônicas os meridianos convergem e o norte de quadrícula difere do norte verdadeiro. */
  MO.convergencia = function (proj, px, py) {
    const inv = proj.invert([px, py]);
    const ll = MO.P.inverse(inv);
    const a = proj(MO.P.forward(ll)), b = proj(MO.P.forward([ll[0], ll[1] + 0.05]));
    return (Math.atan2(b[0] - a[0], a[1] - b[1]) * 180) / Math.PI; // graus, horário
  };
  MO.setaNorte = function (g, o) {
    const u = o.u, s = o.tamanho * u;
    const gg = g.append('g').attr('transform', `translate(${o.x},${o.y}) rotate(${o.angulo || 0})`).attr('font-family', FONTE);
    gg.append('path').attr('d', `M0,${-s} L${s * 0.32},${s * 0.42} L0,${s * 0.2} Z`).attr('fill', B.texto);
    gg.append('path').attr('d', `M0,${-s} L${-s * 0.32},${s * 0.42} L0,${s * 0.2} Z`).attr('fill', '#ffffff').attr('stroke', B.texto).attr('stroke-width', 0.6 * u).attr('stroke-linejoin', 'round');
    gg.append('text').attr('x', 0).attr('y', -s - 2.2 * u).attr('text-anchor', 'middle').attr('font-size', 8 * u).attr('font-weight', 700).attr('fill', B.texto).text('N');
    return { altura: s * 1.42 + 10 * u };
  };

  /* ------------------------------------------------------------------ Legenda
   * Desenha a legenda a partir de (x, y) com largura `larg`. Retorna a altura usada. */
  MO.legenda = function (g, o) {
    const u = o.u, fs = (o.fonte || 7) * u, fsT = fs * 1.12, lh = fs * 1.55;
    const gg = g.append('g').attr('transform', `translate(${o.x},${o.y})`).attr('font-family', FONTE).attr('fill', B.texto);
    let y = 0;
    const titulo = (t) => { y += fsT; gg.append('text').attr('x', 0).attr('y', y).attr('font-size', fsT).attr('font-weight', 700).text(t); y += fs * 0.55; };
    const T = MO.TAMANHOS[o.tamanho], C = MO.COMPOSICOES[o.composicao];

    // Símbolos proporcionais: círculos aninhados
    titulo(T.rotulo + ' por município');
    const vMax = o.vRef;
    if (vMax > 0) {
      const nice = (v) => { const p = Math.pow(10, Math.floor(Math.log10(v))); const f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
      let refs = [nice(vMax)];
      if (refs[0] < vMax * 0.6) refs[0] = vMax; // usa o máximo real quando o arredondamento ficaria muito abaixo
      const v2 = nice(refs[0] / 4), v3 = nice(refs[0] / 20);
      if (v2 < refs[0]) refs.push(v2);
      if (v3 < v2 && (o.tamanho !== 'n' || v3 >= 1)) refs.push(v3);
      if (o.tamanho === 'n') refs = [...new Set(refs.map((v) => Math.max(1, Math.round(v))))];
      const rMax = Math.max(o.rMin * u, o.escala(refs[0]));
      const cx = rMax + 1 * u, base = y + rMax * 2 + 2 * u;
      let ultimoY = -Infinity;
      for (const v of refs) {
        const r = Math.max(o.rMin * u, o.escala(v));
        const yTopo = base - 2 * r, yRot = Math.max(yTopo, ultimoY + fs * 1.15); // evita sobreposição dos rótulos
        ultimoY = yRot;
        gg.append('circle').attr('cx', cx).attr('cy', base - r).attr('r', r).attr('fill', 'none').attr('stroke', B.texto).attr('stroke-width', 0.6 * u);
        gg.append('path').attr('d', `M${cx},${yTopo}H${cx + rMax + 2 * u}L${cx + rMax + 5 * u},${yRot}`).attr('fill', 'none').attr('stroke', B.texto).attr('stroke-width', 0.4 * u).attr('stroke-dasharray', `${1 * u},${1 * u}`);
        gg.append('text').attr('x', cx + rMax + 7 * u).attr('y', yRot + fs * 0.35).attr('font-size', fs).text(T.fmt(v));
      }
      y = Math.max(base, ultimoY + fs * 0.4) + 3 * u;
      gg.append('text').attr('x', 0).attr('y', y + fs).attr('font-size', fs * 0.88).attr('fill', B.textoSuave)
        .text(o.escalaFixa ? 'Escala fixa: comparável entre recortes' : 'Escala ajustada ao recorte; área proporcional ao valor');
      y += fs * 1.6;
    } else {
      gg.append('text').attr('x', 0).attr('y', y + fs).attr('font-size', fs).attr('fill', B.textoSuave).text('Nenhuma obra localizada no recorte');
      y += lh;
    }

    // Composição dos setores
    y += fs * 0.6;
    titulo('Setores: ' + C.rotulo.toLowerCase());
    const presentes = o.catsPresentes;
    const sq = fs * 1.05;
    for (const [k, c] of C.cats) {
      if (presentes && !presentes.has(k)) continue;
      const linhas = quebraTexto(k, o.larg - sq - 4 * u, fs);
      gg.append('rect').attr('x', 0).attr('y', y + 1 * u).attr('width', sq).attr('height', sq).attr('fill', c).attr('stroke', '#55595e').attr('stroke-width', 0.4 * u);
      linhas.forEach((ln, i) => gg.append('text').attr('x', sq + 4 * u).attr('y', y + fs * 0.92 + 1 * u + i * fs * 1.15).attr('font-size', fs).text(ln));
      y += Math.max(lh, linhas.length * fs * 1.15 + fs * 0.45);
    }

    // Coropleta
    if (o.coropleta && o.coropleta !== 'nenhum') {
      const K = MO.COROPLETAS[o.coropleta];
      y += fs * 0.6;
      const lns = quebraTexto('Fundo: ' + K.curto, o.larg, fsT);
      lns.forEach((ln, i) => gg.append('text').attr('x', 0).attr('y', y + fsT * (i + 1) * 1.1).attr('font-size', fsT).attr('font-weight', 700).text(ln));
      y += fsT * lns.length * 1.1 + fs * 0.55;
      K.cores.forEach((c, i) => {
        gg.append('rect').attr('x', 0).attr('y', y + 1 * u).attr('width', sq * 1.6).attr('height', sq).attr('fill', c).attr('stroke', '#55595e').attr('stroke-width', 0.4 * u);
        gg.append('text').attr('x', sq * 1.6 + 4 * u).attr('y', y + fs * 0.92 + 1 * u).attr('font-size', fs).text(K.rotulosClasses[i]);
        y += lh;
      });
      gg.append('rect').attr('x', 0).attr('y', y + 1 * u).attr('width', sq * 1.6).attr('height', sq).attr('fill', MO.SEM_DADO).attr('stroke', '#55595e').attr('stroke-width', 0.4 * u);
      gg.append('text').attr('x', sq * 1.6 + 4 * u).attr('y', y + fs * 0.92 + 1 * u).attr('font-size', fs).text('Sem obra no recorte ou sem dado');
      y += lh;
    }

    // Elementos de base
    y += fs * 0.6;
    titulo('Convenções');
    const conv = [
      ['linha', B.limiteUf, 1.1, 'Limite estadual'],
      ['linha', B.limiteMun, 0.6, 'Limite municipal'],
      ['tracejada', B.graticula, 0.5, 'Coordenadas geográficas'],
      ['area', B.vizinho, 0, 'Unidades da Federação vizinhas'],
      ['area', B.mar, 0, 'Oceano Atlântico'],
    ];
    for (const [tp, c, w, t] of conv) {
      if (tp === 'area') gg.append('rect').attr('x', 0).attr('y', y + 1 * u).attr('width', sq * 1.6).attr('height', sq).attr('fill', c).attr('stroke', '#a9a9a3').attr('stroke-width', 0.4 * u);
      else gg.append('line').attr('x1', 0).attr('x2', sq * 1.6).attr('y1', y + 1 * u + sq / 2).attr('y2', y + 1 * u + sq / 2).attr('stroke', c).attr('stroke-width', w * u)
        .attr('stroke-dasharray', tp === 'tracejada' ? `${2 * u},${2 * u}` : null);
      gg.append('text').attr('x', sq * 1.6 + 4 * u).attr('y', y + fs * 0.92 + 1 * u).attr('font-size', fs).text(t);
      y += lh;
    }
    return y;
  };

  function quebraTexto(t, larg, fs) {
    const max = Math.max(8, Math.floor(larg / (fs * 0.5)));
    const out = []; let cur = '';
    for (const w of String(t).split(/\s+/)) {
      if ((cur + ' ' + w).trim().length > max && cur) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
    }
    if (cur) out.push(cur);
    return out;
  }
  MO.quebraTexto = quebraTexto;

  /* ------------------------------------------------------------------ Mapa de localização */
  MO.mapaLocalizacao = function (g, o) {
    // o: {x, y, w, h, u, retangulo: [[lon,lat]...] (extensão do mapa principal)}
    const u = o.u;
    const proj = d3.geoIdentity().reflectY(true).fitExtent([[o.x + 2 * u, o.y + 2 * u], [o.x + o.w - 2 * u, o.y + o.h - 2 * u]], MO.D.baseBR);
    const path = d3.geoPath(proj);
    const gg = g.append('g');
    gg.append('rect').attr('x', o.x).attr('y', o.y).attr('width', o.w).attr('height', o.h).attr('fill', B.mar);
    gg.append('g').selectAll('path').data(MO.D.baseBR.features).join('path').attr('d', path)
      .attr('fill', (f) => (f.properties.sigla === 'RN' ? '#c8473a' : '#f4f3ef')).attr('stroke', '#9a9a94').attr('stroke-width', 0.3 * u);
    if (o.retangulo) {
      const pts = o.retangulo.map((ll) => proj(MO.PBR.forward(ll)));
      gg.append('path').attr('d', d3.line()(pts) + 'Z').attr('fill', 'none').attr('stroke', B.texto).attr('stroke-width', 0.7 * u);
    }
    gg.append('rect').attr('x', o.x).attr('y', o.y).attr('width', o.w).attr('height', o.h).attr('fill', 'none').attr('stroke', B.texto).attr('stroke-width', 0.6 * u);
    const fs = 5.6 * u;
    gg.append('text').attr('x', o.x + 3 * u).attr('y', o.y + o.h - 3 * u).attr('font-family', FONTE).attr('font-size', fs).attr('fill', B.textoSuave).text('Brasil · RN em destaque');
  };
})();

/* exportar.js — composição do layout cartográfico e geração de PDF (vetorial) e JPEG.
 * O layout é um SVG em milímetros com todos os elementos obrigatórios de um mapa temático:
 * título, subtítulo (recorte), mapa com moldura e coordenadas, legenda, escala gráfica e numérica,
 * indicação do norte (corrigida pela convergência meridiana), mapa de localização, sistema de
 * referência, fontes, notas técnicas, autoria e data.
 */
(function () {
  'use strict';
  const MO = window.MO;
  const $ = (s) => document.querySelector(s);
  const B = MO.BASE;
  const PT = 0.3528; // mm por ponto tipográfico
  const PAPEIS = { A4L: [297, 210], A4P: [210, 297], A3L: [420, 297], A3P: [297, 420] };
  const NS = 'http://www.w3.org/2000/svg';

  /* Caracteres fora do conjunto WinAnsi (fontes-padrão do PDF) são trocados pelo equivalente latino */
  const TROCA = { 'Е': 'E', 'е': 'e', 'І': 'I', 'і': 'i', 'А': 'A', 'О': 'O', 'о': 'o', 'С': 'C', 'с': 'c', 'Р': 'P', 'р': 'p', 'Н': 'H', 'К': 'K', 'М': 'M', 'Т': 'T', 'Х': 'X', 'В': 'B',
    '≥': '>=', '≤': '<=', '−': '-', '‐': '-', ' ': ' ', ' ': ' ', ' ': ' ', '\t': ' ', 'φ': 'lat.', 'λ': 'long.' };
  const WINANSI = /^[\x20-\x7E -ÿ€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]$/;
  MO.limparPDF = (s) => String(s == null ? '' : s).split('').map((c) => {
    if (WINANSI.test(c) || c === '\n') return c;
    if (TROCA[c]) return TROCA[c];
    const d = c.normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (d && WINANSI.test(d[0])) return d.normalize('NFC');
    return '';
  }).join('');

  function arredondaEscala(N) {
    // denominador "redondo" imediatamente superior (o mapa cabe no quadro)
    const passo = N > 2e6 ? 100000 : N > 5e5 ? 50000 : N > 1e5 ? 25000 : N > 2e4 ? 5000 : 1000;
    return Math.ceil(N / passo) * passo;
  }

  /* ------------------------------------------------------------------ Composição */
  MO.comporLayout = function (opc) {
    const { F, V, zoomT, projBase, ultimo } = MO.estado();
    const [W, H] = PAPEIS[opc.papel];
    const paisagem = W > H, grande = Math.max(W, H) > 400;
    const u = PT, m = 8;
    const svg = d3.select(document.createElementNS(NS, 'svg'))
      .attr('xmlns', NS).attr('width', W + 'mm').attr('height', H + 'mm').attr('viewBox', `0 0 ${W} ${H}`)
      .attr('font-family', MO.FONTE);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#ffffff');
    const T = (s) => (opc.pdf ? MO.limparPDF(s) : s);

    // Moldura externa (linha de esquadria)
    svg.append('rect').attr('x', m).attr('y', m).attr('width', W - 2 * m).attr('height', H - 2 * m).attr('fill', 'none').attr('stroke', B.texto).attr('stroke-width', 0.35);

    // Título e subtítulo
    const fsTit = (grande ? 18 : 14) * u, fsSub = (grande ? 8.5 : 7.2) * u;
    const ti = svg.append('g');
    ti.append('text').attr('x', m + 5).attr('y', m + 5 + fsTit).attr('font-size', fsTit).attr('font-weight', 700).attr('fill', B.texto).text(T(opc.titulo));
    const filtros = MO.descreverFiltros(F, true);
    const res = MO.resumo(ultimo.obrasMapa);
    let sub = (filtros.length ? 'Recorte: ' + filtros.join(' · ') : 'Todas as obras informadas') +
      ` — ${MO.fmt.int(res.n)} obras · ${MO.fmt.brlC(res.valor)} · execução física média ponderada ${MO.fmt.pct(res.exec)}`;
    if (F.municipio) sub += ` · Em destaque: ${MO.D.munPorCod.get(F.municipio).nome} (${MO.fmt.int(ultimo.obras.length)} obras)`;
    const subL = MO.quebraTexto(T(sub), W - 2 * m - 10, fsSub).slice(0, 3);
    subL.forEach((l, i) => ti.append('text').attr('x', m + 5).attr('y', m + 5 + fsTit + 2.2 + fsSub * (i + 1) * 1.25).attr('font-size', fsSub).attr('fill', B.textoSuave).text(l));
    const topo = m + 5 + fsTit + 2.2 + fsSub * subL.length * 1.25 + 3.5;
    svg.append('line').attr('x1', m).attr('x2', W - m).attr('y1', topo).attr('y2', topo).attr('stroke', B.texto).attr('stroke-width', 0.25);

    // Áreas: mapa e coluna (paisagem) ou faixa inferior (retrato)
    const gradeEsp = 5.5; // espaço para rótulos de coordenadas fora da moldura
    let quadro, col;
    if (paisagem) {
      const largCol = grande ? 100 : 74;
      quadro = { x: m + gradeEsp + 1, y: topo + gradeEsp + 1, w: W - 2 * m - largCol - 2 * gradeEsp - 4, h: H - m - topo - 2 * gradeEsp - 2 };
      col = { x: W - m - largCol + 2, y: topo + 3, w: largCol - 6, h: H - m - topo - 6 };
    } else {
      const altInf = grande ? 140 : 100;
      quadro = { x: m + gradeEsp + 1, y: topo + gradeEsp + 1, w: W - 2 * m - 2 * gradeEsp - 2, h: H - m - topo - altInf - 2 * gradeEsp - 2 };
      if (!(opc.ext === 'vista' && zoomT.k > 1.001)) {
        // no retrato, o quadro acompanha a proporção do estado e o espaço restante vai para a legenda
        const bb = d3.geoPath(d3.geoIdentity()).bounds(MO.D.basePlana.rn), asp = (bb[1][1] - bb[0][1]) / (bb[1][0] - bb[0][0]);
        quadro.h = Math.min(quadro.h, quadro.w * asp * 1.18 + 6);
      }
      const yInf = quadro.y + quadro.h + gradeEsp + 3;
      col = { x: m + 4, y: yInf + 2, w: W - 2 * m - 8, h: H - m - yInf - 6 };
      svg.append('line').attr('x1', m).attr('x2', W - m).attr('y1', yInf).attr('y2', yInf).attr('stroke', B.texto).attr('stroke-width', 0.25);
    }
    if (paisagem) svg.append('line').attr('x1', col.x - 3).attr('x2', col.x - 3).attr('y1', topo).attr('y2', H - m).attr('stroke', B.texto).attr('stroke-width', 0.25);

    // Projeção do quadro: estado inteiro ou vista da tela, com escala numérica arredondada
    let alvo;
    if (opc.ext === 'vista' && zoomT.k > 1.001) {
      const pt = MO.projComZoom(projBase, zoomT), box = d3.select('#mapa').attr('viewBox').split(' ').map(Number);
      const cs = [[0, 0], [box[2], 0], [box[2], box[3]], [0, box[3]]].map((p) => pt.invert(p));
      alvo = { type: 'Polygon', coordinates: [[...cs, cs[0]]] };
    } else alvo = MO.D.basePlana.rn;
    const p0 = MO.projTela(alvo, quadro.x, quadro.y, quadro.w, quadro.h, opc.ext === 'vista' && zoomT.k > 1.001 ? 0 : 3);
    const N0 = 1000 / p0.scale(), N = arredondaEscala(N0);
    const c0 = p0.invert([quadro.x + quadro.w / 2, quadro.y + quadro.h / 2]);
    const proj = d3.geoIdentity().reflectY(true).scale(1000 / N);
    const pc = proj(c0); proj.translate([quadro.x + quadro.w / 2 - pc[0], quadro.y + quadro.h / 2 - pc[1]]);

    // Símbolos: mesma proporção visual da tela (raio da tela convertido para a largura do quadro)
    const W0 = +d3.select('#mapa').attr('viewBox').split(' ')[2];
    const fator = (quadro.w / W0) * (opc.ext === 'vista' && zoomT.k > 1.001 ? 1 : 1 / Math.sqrt(Math.min(zoomT.k, 4)));
    const rMax = Math.min(grande ? 13 : 9.5, Math.max(4, ultimo.rMaxTela * fator)), rMin = 0.9;
    const ref = MO.vRef(V.tamanho), escala = MO.escalaRaio(ref, rMax);

    const gm = svg.append('g');
    const r = MO.desenharMapa(gm, {
      u, quadro, proj, agg: ultimo.agg, tamanho: V.tamanho, composicao: V.composicao, coropleta: V.coropleta, escala, rMin: rMin / u,
      rotulos: V.rotulos, selecionado: F.municipio, interativo: false, gradeFora: true, idClip: 'clip-exp-' + opc.papel,
      fonteRotulo: grande ? 7.5 : 6.2, fonteGrade: grande ? 6.5 : 5.6, espacoGrade: grande ? 120 : 95,
    });

    // Coluna lateral / faixa inferior
    const gC = svg.append('g');
    const fsTx = (grande ? 6.4 : 5.3) * u, lhTx = fsTx * 1.32;
    const textoBloco = (x, y, larg, titulo, linhas, seco) => {
      let yy = y;
      if (seco) { if (titulo) yy += fsTx * 1.1 + 0.8; for (const l of linhas) yy += lhTx * MO.quebraTexto(T(l), larg, fsTx).length; return yy + 1.6; }
      if (titulo) { yy += fsTx * 1.1; gC.append('text').attr('x', x).attr('y', yy).attr('font-size', fsTx * 1.08).attr('font-weight', 700).attr('fill', B.texto).text(T(titulo)); yy += 0.8; }
      for (const l of linhas) for (const ln of MO.quebraTexto(T(l), larg, fsTx)) { yy += lhTx; gC.append('text').attr('x', x).attr('y', yy).attr('font-size', fsTx).attr('fill', B.texto).text(ln); }
      return yy + 1.6;
    };

    const presentes = new Set();
    for (const a of ultimo.agg.porMun.values()) for (const [k, v] of a.comp) if (v > 0) presentes.add(k);
    const legOpts = (fonte, x, y, larg) => ({ x, y, larg, u, fonte, tamanho: V.tamanho, composicao: V.composicao, coropleta: V.coropleta, vRef: ref, escala, rMin: rMin / u, catsPresentes: presentes, escalaFixa: V.fixa === '1' });
    // mede a legenda com fontes decrescentes até caber
    const medir = (fonte, larg) => { const t = d3.select(document.createElementNS(NS, 'g')); return MO.legenda(t, legOpts(fonte, 0, 0, larg)); };

    const meta = MO.D.meta;
    const notas = [
      `Obras localizadas pela sede do município informado (não pelo endereço da obra). Obras em mais de um município aparecem em cada um deles, com valores rateados igualmente.`,
      res.semLocal ? `${res.semLocal} obra(s) do recorte sem município identificável não aparecem no mapa (${MO.fmt.brlC(ultimo.obrasMapa.filter((o) => !o.municipios.length).reduce((s, o) => s + (+o.valor_total || 0), 0))}).` : 'Todas as obras do recorte têm município identificado.',
      `Área temática e tipo de intervenção: classificação derivada do texto do objeto (ver metodologia).`,
    ];
    if (opc.nota) notas.push(opc.nota);
    const srcTxt = [`Obras: Monitor da Transição RN — formulários do Relatório Consolidado Setorial (art. 4º da IN), leitura de ${MO.fmt.data(meta.data_leitura)}.`,
      'Limites municipais e estaduais: IBGE (malha municipal; via geodata-br, CC0).'];
    const sistTxt = [MO.CRS.nome + '.', MO.CRS.parametros + '.', MO.CRS.datum + '.'];
    const agora = new Date();
    const autoria = [(opc.autor ? 'Elaboração: ' + opc.autor + '. ' : '') + 'Gerado em ' + agora.toLocaleDateString('pt-BR') + ' ' + agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + ' pelo Mapa das Obras · Transição RN.'];

    const desenharEscalaNorte = (x, y, larg) => {
      const ang = MO.convergencia(proj, quadro.x + quadro.w / 2, quadro.y + quadro.h / 2);
      const sn = MO.setaNorte(gC, { x: x + 5, y: y + 9, tamanho: grande ? 20 : 15, angulo: ang, u });
      const x2 = x + 15;
      const eg = MO.escalaGrafica(gC, { x: x2, y: y + 3, mpu: r.mpu, largAlvo: Math.min(larg - 24, 52), u, fonte: grande ? 6.6 : 5.8 });
      let yy = y + 3 + eg.altura + fsTx * 1.4;
      gC.append('text').attr('x', x2).attr('y', yy).attr('font-size', fsTx * 1.15).attr('font-weight', 700).attr('fill', B.texto).text('Escala ' + MO.fmt.escala(N));
      yy += fsTx * 1.35;
      gC.append('text').attr('x', x2).attr('y', yy).attr('font-size', fsTx * 0.92).attr('fill', B.textoSuave).text(T(`Válida na impressão em ${opc.papel.slice(0, 2)} sem redução`));
      yy = Math.max(yy, y + sn.altura) + fsTx * 0.4;
      for (const ln of MO.quebraTexto(T(`Norte verdadeiro no centro do mapa; convergência meridiana ${Math.abs(ang) < 0.005 ? '0,00' : (ang > 0 ? '+' : '') + ang.toFixed(2).replace('.', ',')}°`), larg, fsTx * 0.92)) {
        yy += fsTx * 1.15;
        gC.append('text').attr('x', x).attr('y', yy).attr('font-size', fsTx * 0.92).attr('fill', B.textoSuave).text(ln);
      }
      return yy + fsTx * 0.9;
    };
    const retangulo = () => {
      const cs = [[quadro.x, quadro.y], [quadro.x + quadro.w, quadro.y], [quadro.x + quadro.w, quadro.y + quadro.h], [quadro.x, quadro.y + quadro.h]];
      const out = [];
      for (let i = 0; i < 4; i++) { const a = cs[i], b = cs[(i + 1) % 4]; for (let t = 0; t < 1; t += 0.1) out.push(MO.P.inverse(proj.invert([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]))); }
      out.push(out[0]);
      return out;
    };

    const blocos = [['Sistema de referência', sistTxt], ['Fontes', srcTxt], ['Notas', notas], [null, autoria]];
    const altTextos = (larg) => blocos.reduce((y, [t, l]) => textoBloco(0, y, larg, t, l, true), 0);
    if (paisagem) {
      let y = desenharEscalaNorte(col.x, col.y, col.w);
      const hTx = altTextos(col.w);
      const altLoc = Math.min(col.w * 0.7, Math.max(28, (col.y + col.h - y - hTx) * 0.4));
      const dispLeg = col.y + col.h - y - hTx - altLoc - 4;
      let fonte = grande ? 7.8 : 6.8;
      while (fonte > 4.4 && medir(fonte, col.w) > dispLeg) fonte -= 0.2;
      const hL = MO.legenda(gC, legOpts(fonte, col.x, y, col.w));
      // a localização ocupa o espaço que sobrar entre a legenda e os textos
      const yLoc = y + hL + 3, hLoc = Math.min(col.w * 0.78, col.y + col.h - hTx - yLoc - 2);
      if (hLoc >= 18) {
        const wLoc = Math.min(col.w, hLoc / 0.92);
        MO.mapaLocalizacao(gC, { x: col.x, y: yLoc, w: wLoc, h: hLoc, u, retangulo: retangulo() });
        y = yLoc + hLoc + 1;
      } else y = yLoc; // sem espaço útil: o mapa de localização é omitido para não sobrepor os textos
      for (const [t, l] of blocos) y = textoBloco(col.x, y, col.w, t, l);
    } else {
      const c1 = { x: col.x, w: col.w * 0.4 }, c2 = { x: col.x + col.w * 0.44, w: col.w * 0.56 };
      let fonte = grande ? 7.8 : 6.8;
      while (fonte > 4.4 && medir(fonte, c1.w) > col.h) fonte -= 0.2;
      MO.legenda(gC, legOpts(fonte, c1.x, col.y, c1.w));
      const lw = c2.w * 0.42, lh = lw * 0.92;
      let y = desenharEscalaNorte(c2.x, col.y, c2.w - lw - 3);
      MO.mapaLocalizacao(gC, { x: c2.x + c2.w - lw, y: col.y, w: lw, h: lh, u, retangulo: retangulo() });
      y = Math.max(y, col.y + lh + 1);
      for (const [t, l] of blocos) y = textoBloco(c2.x, y, c2.w, t, l);
    }
    if (opc.pdf) svg.selectAll('text').each(function () { this.textContent = MO.limparPDF(this.textContent); });
    return { svg: svg.node(), W, H, N, quadro };
  };

  /* ------------------------------------------------------------------ Diálogo */
  let prevTimer;
  MO.abrirExportacao = function () {
    const d = $('#dlg-exp');
    if (!$('#e-titulo').value) $('#e-titulo').value = 'Obras do Governo do Rio Grande do Norte por município';
    try { $('#e-autor').value = $('#e-autor').value || localStorage.getItem('mo-autor') || ''; } catch (e) { /* sem storage */ }
    const atualizarCampos = () => {
      const jpg = $('#e-formato').value === 'jpeg';
      $('#e-dpi-l').hidden = !jpg; $('#e-tab-l').hidden = jpg;
      $('#e-ext').querySelector('[value=vista]').disabled = MO.estado().zoomT.k <= 1.001;
      if (MO.estado().zoomT.k <= 1.001) $('#e-ext').value = 'estado';
    };
    atualizarCampos();
    const prever = () => {
      clearTimeout(prevTimer);
      prevTimer = setTimeout(() => {
        const L = MO.comporLayout(opcoes());
        const el = $('#e-prev'); el.innerHTML = '';
        L.svg.setAttribute('width', '100%'); L.svg.removeAttribute('height');
        L.svg.style.maxHeight = '72vh';
        el.appendChild(L.svg);
        $('#e-status').textContent = `Escala do mapa: ${MO.fmt.escala(L.N)} · ${MO.fmt.int(MO.estado().ultimo.obrasMapa.length)} obras no mapa` + (MO.estado().F.municipio ? ` · lista anexa: ${MO.estado().ultimo.obras.length} obras do município em destaque` : '');
      }, 120);
    };
    d.querySelectorAll('select,input,textarea').forEach((el) => { el.oninput = () => { atualizarCampos(); prever(); }; });
    $('#e-gerar').onclick = gerar;
    d.showModal();
    prever();
  };

  function opcoes() {
    return { formato: $('#e-formato').value, papel: $('#e-papel').value, ext: $('#e-ext').value, dpi: +$('#e-dpi').value,
      titulo: $('#e-titulo').value.trim() || 'Obras do Governo do Rio Grande do Norte por município', autor: $('#e-autor').value.trim(),
      nota: $('#e-nota').value.trim(), tabela: $('#e-tabela').checked };
  }

  async function gerar() {
    const o = opcoes(), btn = $('#e-gerar'), st = $('#e-status');
    try { localStorage.setItem('mo-autor', o.autor); } catch (e) { /* sem storage */ }
    btn.disabled = true; st.textContent = 'Gerando…';
    try {
      const nome = 'mapa_obras_rn_' + MO.carimbo();
      if (o.formato === 'pdf') await gerarPDF(o, nome); else await gerarJPEG(o, nome);
      st.textContent = 'Arquivo gerado.';
    } catch (e) {
      console.error(e); st.textContent = 'Erro ao gerar: ' + e.message;
    } finally { btn.disabled = false; }
  }

  async function gerarPDF(o, nome) {
    const L = MO.comporLayout(Object.assign({}, o, { pdf: true }));
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-99999px;top:0;width:10px;height:10px;overflow:hidden';
    host.appendChild(L.svg); document.body.appendChild(host);
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: L.W > L.H ? 'landscape' : 'portrait', unit: 'mm', format: [L.W, L.H], compress: true });
    doc.setProperties({ title: MO.limparPDF(o.titulo), subject: 'Mapa das obras por município — Transição RN', author: MO.limparPDF(o.autor || 'Mapa das Obras · Transição RN'),
      keywords: 'obras, Rio Grande do Norte, transição, mapa', creator: 'Mapa das Obras · Transição RN (d3, jsPDF, svg2pdf.js)' });
    try { await doc.svg(L.svg, { x: 0, y: 0, width: L.W, height: L.H }); } finally { host.remove(); }
    if (o.tabela) anexarTabela(doc, o);
    doc.save(nome + '.pdf');
  }

  function anexarTabela(doc, o) {
    const { ultimo, F } = MO.estado();
    const obras = ultimo.obras.slice().sort((a, b) => (a.pasta + a.id).localeCompare(b.pasta + b.id));
    const C = (s) => MO.limparPDF(s == null || s === '' ? '—' : s);
    doc.addPage('a4', 'landscape');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
    doc.text(C((F.municipio ? 'Obras em ' + MO.D.munPorCod.get(F.municipio).nome : 'Lista de obras do recorte') + ' (' + obras.length + ')'), 10, 12);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7);
    const filtros = MO.descreverFiltros(F);
    doc.text(doc.splitTextToSize(C(filtros.length ? 'Recorte: ' + filtros.join(' · ') : 'Todas as obras informadas'), 277), 10, 16.5);
    doc.autoTable({
      startY: 21, margin: { left: 8, right: 8, top: 10, bottom: 12 }, theme: 'grid',
      styles: { font: 'helvetica', fontSize: 6.2, cellPadding: 1, overflow: 'linebreak', lineColor: [220, 220, 216], lineWidth: 0.1, textColor: [29, 31, 34] },
      headStyles: { fillColor: [247, 247, 245], textColor: [29, 31, 34], fontStyle: 'bold' },
      columnStyles: { 0: { cellWidth: 17 }, 1: { cellWidth: 13 }, 2: { cellWidth: 8, halign: 'center' }, 3: { cellWidth: 66 }, 4: { cellWidth: 26 }, 5: { cellWidth: 18 },
        6: { cellWidth: 11, halign: 'right' }, 7: { cellWidth: 23, halign: 'right' }, 8: { cellWidth: 21, halign: 'right' }, 9: { cellWidth: 14, halign: 'right' }, 10: { cellWidth: 21 }, 11: { cellWidth: 'auto' } },
      head: [['ID', 'Órgão', 'Eixo', 'Objeto', 'Município(s)', 'Situação', 'Exec.', 'Valor total', 'Saldo', 'Prazo', 'SEI', 'Providência / motivo da paralisação'].map(C)],
      body: obras.map((x) => [x.id, x.pasta, x.eixos.join(','), x.objeto, x._munNomes.join(', ') || x.municipio_informado, x.situacao_informada || x.situacao,
        x.execucao_pct == null ? '—' : MO.fmt.pct(x.execucao_pct), MO.fmt.brl(x.valor_total), MO.fmt.brl(x.saldo), x.prazo_iso ? MO.fmt.data(x.prazo_iso) : x.prazo, x.sei,
        [x.motivo_paralisacao ? 'Paralisação: ' + x.motivo_paralisacao : '', x.providencia].filter(Boolean).join(' | ')].map(C)),
      didDrawPage: () => {
        const n = doc.internal.getNumberOfPages();
        doc.setFontSize(6.5); doc.setTextColor(93, 98, 104);
        doc.text(C(`Fonte: Monitor da Transição RN, leitura de ${MO.fmt.data(MO.D.meta.data_leitura)} · página ${n}`), 8, 205);
        doc.setTextColor(29, 31, 34);
      },
    });
  }

  async function gerarJPEG(o, nome) {
    const L = MO.comporLayout(o);
    const pxW = Math.round((L.W / 25.4) * o.dpi), pxH = Math.round((L.H / 25.4) * o.dpi);
    L.svg.setAttribute('width', pxW); L.svg.setAttribute('height', pxH);
    const xml = new XMLSerializer().serializeToString(L.svg);
    const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      const img = await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error('falha ao rasterizar o SVG')); i.src = url; });
      const cv = document.createElement('canvas'); cv.width = pxW; cv.height = pxH;
      const ctx = cv.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, pxW, pxH); ctx.drawImage(img, 0, 0, pxW, pxH);
      const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.93));
      if (!blob) throw new Error('o navegador não gerou o JPEG (tamanho excessivo?) — tente uma resolução menor');
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome + '.jpg'; document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
    } finally { URL.revokeObjectURL(url); }
  }
})();

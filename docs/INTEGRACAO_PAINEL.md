# Integração com o Monitor da Transição RN

O mapa foi feito separado do painel, mas com os mesmos tokens visuais (cores, fontes, raios, chips), para que a inclusão futura seja simples. Há três caminhos, do mais simples ao mais integrado.

## Opção A — link (sem mudar o código)

Um botão "Mapa das obras ↗" no cabeçalho do painel ou na seção de obras de cada eixo. Como os filtros ficam na URL, o link pode já abrir o recorte certo:

| No painel | Link |
|---|---|
| Aba do Eixo 4 | `https://sousapfe-data.github.io/mapa-obras-rn/#eixo=4` |
| Pasta SESAP | `.../#org=SESAP` |
| Município Caicó | `.../#mun=2402006` |
| Paralisadas | `.../#sit=Paralisada|Inacabada` |

Parâmetros aceitos: `eixo`, `org`, `sit`, `tema`, `int`, `abr` (listas separadas por `|`), `emin`, `emax`, `esem=0`, `pde`, `pate` (AAAA-MM-DD), `psem=0`, `pv` (`vencidos` ou `a_vencer`), `vmin`, `vmax` (R$), `mun` (código IBGE), `q` (busca) e, para a simbolização, `v_tamanho`, `v_composicao`, `v_coropleta`, `v_rotulos` e `v_fixa`.

## Opção B — incorporado com `<iframe>`

Numa nova seção do `index.html` do painel:

```html
<section class="tx-card tx-sec" id="mapa-obras">
  <span class="tx-eyebrow">Obras</span><h2>Mapa das obras</h2>
  <iframe src="https://sousapfe-data.github.io/mapa-obras-rn/#eixo=4"
          title="Mapa das obras" loading="lazy"
          style="width:100%;height:1400px;border:0;border-radius:14px"></iframe>
</section>
```

Para sincronizar com a aba do eixo, troque o `src` quando o eixo mudar (`iframe.src = base + '#eixo=' + n`). A exportação em PDF/JPEG funciona dentro do iframe.

## Opção C — fusão no mesmo repositório

1. Copie `js/`, `css/mapa.css`, `vendor/` e os arquivos de `data/` gerados para uma pasta `mapa/` do painel (o painel já tem d3; os demais vendors só são carregados nessa página).
2. Inclua `scripts/build_data.py` no processo que gera o `data/` do painel, para que os dois sejam atualizados juntos.
3. Ajuste `MO.REPO` em `js/config.js` e os links de documentação.

Nos três casos, lembre a recomendação do README do painel sobre a divulgação dos dados.

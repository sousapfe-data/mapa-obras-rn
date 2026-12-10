# Atualização dos dados

Os arquivos de `data/` são gerados por `scripts/build_data.py` a partir de duas entradas:

1. a pasta `data/` do **Monitor da Transição RN** (`obras.json`, `eixos.json`, `mun_refs.json`, `pastas.json` e, para as coordenadas das sedes, `patrimonio.json`, `contratos.json` e `convenios.json`);
2. a **malha municipal do IBGE** em GeoJSON (`geojs-24-mun.json` para o RN e `geojs-100-mun.json` para o Brasil), do repositório [tbrugz/geodata-br](https://github.com/tbrugz/geodata-br) (CC0).

## Requisitos

```bash
pip install shapely pyproj      # shapely >= 2
npm install -g mapshaper        # usado para dissolver as UFs e simplificar o Brasil
```

## Passo a passo

```bash
# 1. dados do painel (versão mais recente)
git clone --depth 1 https://github.com/felipemechatronics/monitor-transicao-rn ../monitor-transicao-rn

# 2. malha do IBGE (só os dois arquivos necessários)
git clone --depth 1 --filter=blob:none --sparse https://github.com/tbrugz/geodata-br ../geodata-br
git -C ../geodata-br sparse-checkout set --no-cone /geojson/geojs-24-mun.json /geojson/geojs-100-mun.json

# 3. gerar
python3 scripts/build_data.py \
  --painel   ../monitor-transicao-rn/data \
  --malha-rn ../geodata-br/geojson/geojs-24-mun.json \
  --malha-br ../geodata-br/geojson/geojs-100-mun.json \
  --saida    data
```

O script imprime os totais e as contagens das classificações derivadas. Confira se o número de obras bate com o painel.

## Depois de gerar

1. Atualize `DATA_LEITURA` no início de `scripts/build_data.py` para a data da nova leitura (está em `index.html` do painel, no chip "leitura · dd/mm/aaaa") e rode o script de novo.
2. Atualize `window.MO_VERSAO` e os parâmetros `?v=` em `index.html`, para que os navegadores não usem a versão antiga em cache.
3. Se surgirem órgãos ou tipos de objeto novos, revise as regras `TEMAS` e `INTERVENCOES`. Elas imprimem a contagem por categoria; uma alta inesperada em "Edificações administrativas e outros" ou "Outros serviços" indica regra faltando.
4. Faça *commit* de `data/` e publique.

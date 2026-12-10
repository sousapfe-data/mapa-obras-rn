#!/usr/bin/env python3
"""
Gera os dados do Mapa das Obras a partir dos arquivos do Monitor da Transição RN
e da malha municipal do IBGE.

Uso:
    python3 scripts/build_data.py \
        --painel  /caminho/monitor-transicao-rn/data \
        --malha-rn /caminho/geodata-br/geojson/geojs-24-mun.json \
        --malha-br /caminho/geodata-br/geojson/geojs-100-mun.json \
        --saida   data

Requer: Python 3.9+, shapely >= 2 e mapshaper (npm i -g mapshaper) no PATH.

Saídas em data/:
    obras.json        obras com campos originais + campos derivados (ver docs/DICIONARIO_DE_DADOS.md)
    municipios.json   167 municípios do RN: código IBGE, nome, ponto de referência (sede) e região
    base.json         camadas de base em GeoJSON (WGS84 / SIRGAS 2000, graus decimais):
                      municipios_rn, uf_rn, uf_vizinhas (recorte), uf_brasil (simplificada, para o mapa de localização)
    meta.json         metadados: data de leitura, fontes, contagens e regras de derivação
"""
import argparse, json, os, re, subprocess, tempfile, unicodedata, collections, datetime

from shapely.geometry import shape, mapping, box
from shapely.ops import unary_union

DATA_LEITURA = "2026-12-04"   # data da cópia lida pelo painel (index.html: "leitura · 04/12/2026")


def norm(s):
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode()
    s = re.sub(r"[\t\r\n]+", " ", s)
    return re.sub(r"\s+", " ", s).strip().upper()


def key_mun(s):
    s = norm(s).replace("'", "").replace("-", " ")
    return re.sub(r"\s+", " ", s)


# ---------------------------------------------------------------- classificação temática
TEMAS = [
    # A ordem importa: o primeiro padrão encontrado no objeto define o tema.
    # Equipamentos (escola, hospital, presídio...) vêm antes da infraestrutura genérica,
    # para que "esgoto da penitenciária" fique em Segurança e não em Saneamento.
    ("Habitação", r"HABITAC|\bMCMV\b|MINHA CASA|PRO[ -]*MORADIA|\b\d+ ?UH\b", {"CEHAB"}),
    ("Educação", r"ESCOLA|\bE\. ?E\.|\bEE\b|\bE\. ?E\. ?T\. ?I|EDUCACAO|\bUERN\b|CAMPUS|\bCAPF\b|IFESP|ENSINO", {"SEEC", "UERN", "IFESP"}),
    ("Saúde", r"HOSPITAL|POLICLINICA|SAUDE|HEMOCENTRO|HEMATOLOG|SOROLOGIA|MATERNIDADE|CLINIC|CRI/CRA|ORTOPED|\bUPA\b|LACEN|OBITO|QUEIMAD", {"SESAP"}),
    ("Segurança, sistema prisional e socioeducativo",
     r"PENITENCI|PRISIONAL|PRESIDIO|CADEIA|BATALHAO|\bBPM\b|POLICIA|DELEGACIA|BOMBEIRO|\bCBM|DEGEPOL|\bITEP\b|SOCIOEDUC|\bCASE\b|\bPEA\b|\bPEP\b|PERCM|CONVIVE",
     {"SEAP", "PC/RN", "PM-RN", "CBM/RN", "ITEP", "SESED", "FUNDASE"}),
    ("Cultura, esporte e turismo",
     r"CULTURA|TEATRO|PINACOTECA|MUSEU|CENTRO DE CONVENC|MUSICA|\bCEDOC\b|ESPORT|GINASIO|ARENA|CASTELO|AUDITORIO WILMA|\bTCP\b|\bTAM\b|CAJUEIRO",
     {"FJA", "SECULT", "EMPROTUR", "SETUR"}),
    ("Recursos hídricos e saneamento",
     r"ESGOT|\bETE\b|ADUTOR|ABASTEC|BARRAGE|\bPOCOS?\b|CANAL D|SANEAMENTO|DESSALIN|OITICICA",
     {"CAERN", "SEMARH", "IGARN"}),
    ("Desenvolvimento econômico, rural e inovação",
     r"PARQUE CIENTIFICO|ARMAZEM|CEASA|\bGAS\b|AGROPEC|\bUDPC\b|PROCESSAMENTO DE CARNES|TECNOLOGIC",
     {"SEDRAF", "SAPE", "EMATER", "CEASA", "POTIGAS", "IDIARN", "SEDEC"}),
    ("Rodovias e mobilidade", r"RODOVI|RECAPEAMENTO|PASSAGEM MOLHADA|BUEIRO|\bPONTES?\b", {"DER"}),
]
TEMA_OUTROS = "Edificações administrativas e outros"


def tema_de(obj, pasta):
    t = norm(obj)
    for nome, rx, _ in TEMAS:
        if t and re.search(rx, t):
            return nome
    for nome, _, pastas in TEMAS:
        if pasta in pastas:
            return nome
    return TEMA_OUTROS


INTERVENCOES = [
    ("Projeto", lambda t: re.search(r"ELABORACAO D[OE]S? (ESTUDOS TECNICOS E )?PROJETOS?|^PROJETOS? EXECUTIVOS?|PROJETOS DE ENGENHARIA", t)
                          and not re.search(r"EXECUCAO D[AO]S? OBRA|CONSTRUCAO D|E CONSTRUCAO", t)),
    ("Fiscalização e supervisão", lambda t: re.search(r"^(CONTRATACAO D[EA] [^,]{0,60})?(CONSULTORIA|FISCALIZACAO|SUPERVISAO|GERENCIAMENTO)|FISCALIZACAO, SUPERVISAO", t)),
    ("Manutenção", lambda t: re.search(r"^(SERVICOS? (COMUNS )?DE )?MANUTENCAO|^MANUTENCAO|MANUTENCAO PREDIAL|CONSERVACAO E MANUTENCAO|\bPODA\b|COLETA, TRANSPORTE|REFORMA, MANUTENCAO", t)
                            and not re.search(r"COM REFORMA E AMPLIACAO", t)),
    ("Reforma, ampliação ou recuperação", lambda t: re.search(r"REFORMA|AMPLIA|RECUPERA|RESTAURA|REQUALIF|REVITALIZ|ADEQUA|RECAPEAMENTO|READEQUA|REESTRUTURA|MODERNIZ|COMPLEMENTA|REMANESCENTE|REPARA|CONTENCAO", t)),
    ("Construção ou implantação", lambda t: re.search(r"CONSTRU|IMPLANTA|EXECUCAO|PERFURA|INSTALA|PAVIMENTA|CONCLUSAO DA OBRA|OBRAS E SERVICOS DE ENGENHARIA|\bMURO\b", t)),
]


def intervencao_de(obj):
    t = norm(obj)
    if not t:
        return "Não informado"
    for nome, f in INTERVENCOES:
        if f(t):
            return nome
    return "Outros serviços"


def faixa_exec(p):
    if p is None:
        return "Sem informação"
    if p >= 100:
        return "100% (fisicamente concluída)"
    if p >= 75:
        return "75 a 99,9%"
    if p >= 50:
        return "50 a 74,9%"
    if p >= 25:
        return "25 a 49,9%"
    return "0 a 24,9%"


def prazo_iso(s):
    m = re.match(r"^\s*(\d{1,2})/(\d{1,2})/(\d{4})\s*$", s or "")
    if not m:
        return None
    d, mo, y = map(int, m.groups())
    try:
        return datetime.date(y, mo, d).isoformat()
    except ValueError:
        return None


def run_mapshaper(args):
    subprocess.run(["mapshaper", *args, "-quiet"], check=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--painel", required=True)
    ap.add_argument("--malha-rn", required=True)
    ap.add_argument("--malha-br", required=True)
    ap.add_argument("--saida", default="data")
    a = ap.parse_args()
    os.makedirs(a.saida, exist_ok=True)
    P = lambda n: json.load(open(os.path.join(a.painel, n + ".json"), encoding="utf-8"))

    obras, eixos, refs, pastas = P("obras"), P("eixos"), P("mun_refs"), P("pastas")

    # ------------------------------------------------ municípios: malha IBGE + ponto de referência
    rn = json.load(open(a.malha_rn, encoding="utf-8"))
    muns = {}
    for f in rn["features"]:
        cod, nome = f["properties"]["id"], f["properties"]["name"]
        g = shape(f["geometry"])
        muns[key_mun(nome)] = {"codigo": cod, "nome": nome, "geom": g}

    # Sedes: coordenadas que o painel já usa (obras e demais registros com lat/lon por município)
    sedes = {}
    for nome in ("obras", "patrimonio", "contratos", "convenios"):
        try:
            rows = P(nome)
        except FileNotFoundError:
            continue
        for r in rows if isinstance(rows, list) else []:
            m, la, lo = r.get("municipio"), r.get("lat"), r.get("lon")
            if m and la is not None and lo is not None:
                sedes.setdefault(key_mun(m), (round(lo, 5), round(la, 5)))

    municipios = []
    for k, m in sorted(muns.items(), key=lambda kv: kv[1]["nome"]):
        if k in sedes:
            lon, lat, orig = sedes[k][0], sedes[k][1], "sede (coordenada do painel)"
            if not m["geom"].buffer(0.02).contains(shape({"type": "Point", "coordinates": [lon, lat]})):
                pt = m["geom"].representative_point(); lon, lat, orig = round(pt.x, 5), round(pt.y, 5), "ponto interior do polígono"
        else:
            pt = m["geom"].representative_point(); lon, lat, orig = round(pt.x, 5), round(pt.y, 5), "ponto interior do polígono"
        m.update(lon=lon, lat=lat, origem_ponto=orig)
        municipios.append({"codigo": m["codigo"], "nome": m["nome"], "lon": lon, "lat": lat,
                           "origem_ponto": orig, "area_km2": None})

    # área geodésica aproximada (para referência) via projeção equivalente local
    try:
        from pyproj import Geod
        geod = Geod(ellps="GRS80")
        for mm in municipios:
            g = muns[key_mun(mm["nome"])]["geom"]
            mm["area_km2"] = round(abs(geod.geometry_area_perimeter(g)[0]) / 1e6, 1)
    except Exception:
        pass

    # ------------------------------------------------ eixos e nomes das pastas
    eixos_por_pasta = collections.defaultdict(set)
    nome_ug = {}
    for e in eixos:
        p = e.get("pasta") or e["sigla"]
        eixos_por_pasta[p].add(e["eixo_num"])
        nome_ug.setdefault(p, e.get("ug"))
    eixo_nome = {e["eixo_num"]: e["eixo"].rstrip(".") for e in eixos}
    for p in pastas:
        nome_ug[p["pasta"]] = p.get("nome") or nome_ug.get(p["pasta"])

    # ------------------------------------------------ municípios de cada obra (mun_refs, como o painel)
    refs_obra = collections.defaultdict(list)
    for r in refs:
        if r["fonte"] == "obras":
            k = key_mun(r["municipio"])
            if k in muns and muns[k]["codigo"] not in refs_obra[r["ref"]]:
                refs_obra[r["ref"]].append(muns[k]["codigo"])

    out = []
    sem_mun = 0
    for o in obras:
        cods = list(refs_obra.get(o["id"], []))
        if o.get("municipio"):
            k = key_mun(o["municipio"])
            if k in muns and muns[k]["codigo"] not in cods:
                cods.insert(0, muns[k]["codigo"])
            elif k in muns:  # município principal primeiro
                cods.remove(muns[k]["codigo"]); cods.insert(0, muns[k]["codigo"])
        if not cods:
            sem_mun += 1
        ex = sorted(eixos_por_pasta.get(o["pasta"], []))
        pi = prazo_iso(o.get("prazo"))
        rec = dict(o)
        rec.update({
            "orgao_nome": nome_ug.get(o["pasta"]) or o["pasta"],
            "eixos": ex,
            "municipios": cods,
            "abrangencia": "Não localizada" if not cods else ("Um município" if len(cods) == 1 else "Vários municípios"),
            "tema": tema_de(o.get("objeto"), o["pasta"]),
            "intervencao": intervencao_de(o.get("objeto")),
            "faixa_execucao": faixa_exec(o.get("execucao_pct")),
            "prazo_iso": pi,
        })
        out.append(rec)

    # ------------------------------------------------ camadas de base
    tmp = tempfile.mkdtemp()
    # UF RN: dissolução da malha municipal (mesma fonte => limites coerentes)
    rn_outline = unary_union([m["geom"].buffer(0) for m in muns.values()]).buffer(0.0005).buffer(-0.0005)
    # Malha BR: dissolver por UF (2 primeiros dígitos do código IBGE)
    run_mapshaper(["-i", a.malha_br, "-each", "uf=id.slice(0,2)", "-dissolve", "uf",
                   "-o", os.path.join(tmp, "ufs.json"), "format=geojson"])
    ufs = json.load(open(os.path.join(tmp, "ufs.json"), encoding="utf-8"))
    SIG = {"11": "RO", "12": "AC", "13": "AM", "14": "RR", "15": "PA", "16": "AP", "17": "TO", "21": "MA", "22": "PI", "23": "CE",
           "24": "RN", "25": "PB", "26": "PE", "27": "AL", "28": "SE", "29": "BA", "31": "MG", "32": "ES", "33": "RJ", "35": "SP",
           "41": "PR", "42": "SC", "43": "RS", "50": "MS", "51": "MT", "52": "GO", "53": "DF"}
    NOME = {"CE": "Ceará", "PB": "Paraíba", "PE": "Pernambuco"}
    # Recorte das UFs vizinhas a um retângulo em torno do RN (folga de ~0,8°)
    minx, miny, maxx, maxy = rn_outline.bounds
    clip = box(minx - 1.2, miny - 0.9, maxx + 0.9, maxy + 0.6)
    viz = []
    for f in ufs["features"]:
        s = SIG.get(f["properties"]["uf"])
        if s in ("CE", "PB", "PE"):
            g = shape(f["geometry"]).buffer(0).intersection(clip)
            if not g.is_empty:
                viz.append({"type": "Feature", "properties": {"sigla": s, "nome": NOME[s]}, "geometry": mapping(g.simplify(0.002))})
    with open(os.path.join(tmp, "ufs_in.json"), "w") as fh:
        json.dump(ufs, fh)
    run_mapshaper(["-i", os.path.join(tmp, "ufs_in.json"), "-simplify", "dp", "interval=4000", "keep-shapes",
                   "-filter-slivers", "min-area=200km2", "-o", os.path.join(tmp, "ufs_s.json"), "format=geojson", "precision=0.001"])
    br = json.load(open(os.path.join(tmp, "ufs_s.json"), encoding="utf-8"))
    for f in br["features"]:
        f["properties"] = {"sigla": SIG.get(f["properties"]["uf"], "")}

    def rnd(geom, nd=5):
        def r(c):
            return [round(c[0], nd), round(c[1], nd)] if isinstance(c[0], (int, float)) else [r(x) for x in c]
        geom["coordinates"] = r(geom["coordinates"])
        return geom

    base = {
        "municipios_rn": {"type": "FeatureCollection", "features": [
            {"type": "Feature", "properties": {"codigo": m["codigo"], "nome": m["nome"]},
             "geometry": rnd(mapping(m["geom"].simplify(0.0004, preserve_topology=True)))} for m in muns.values()]},
        "uf_rn": {"type": "FeatureCollection", "features": [
            {"type": "Feature", "properties": {"sigla": "RN", "nome": "Rio Grande do Norte"},
             "geometry": rnd(mapping(rn_outline.simplify(0.0004)))}]},
        "uf_vizinhas": {"type": "FeatureCollection", "features": [dict(f, geometry=rnd(f["geometry"], 4)) for f in viz]},
        "uf_brasil": br,
    }
    json.dump(base, open(os.path.join(a.saida, "base.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    json.dump(out, open(os.path.join(a.saida, "obras.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    json.dump(municipios, open(os.path.join(a.saida, "municipios.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

    cnt = lambda k: dict(collections.Counter(r[k] for r in out).most_common())
    meta = {
        "data_leitura": DATA_LEITURA,
        "gerado_em": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
        "eixos": {str(k): v for k, v in sorted(eixo_nome.items())},
        "orgaos": {p: nome_ug.get(p) for p in sorted({r["pasta"] for r in out})},
        "totais": {"obras": len(out), "nao_localizadas": sem_mun,
                   "varios_municipios": sum(1 for r in out if len(r["municipios"]) > 1)},
        "contagens": {k: cnt(k) for k in ("situacao", "tema", "intervencao", "faixa_execucao", "abrangencia")},
        "fontes": {
            "obras": "Monitor da Transição RN — data/obras.json, eixos.json, mun_refs.json, pastas.json (formulários do Relatório Consolidado Setorial, art. 4º da IN)",
            "malha_municipal": "IBGE — malha municipal do RN (geodata-br, tbrugz, CC0 1.0)",
            "ufs": "IBGE — malha municipal do Brasil dissolvida por UF (geodata-br, tbrugz, CC0 1.0)",
        },
    }
    json.dump(meta, open(os.path.join(a.saida, "meta.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(meta["totais"], ensure_ascii=False), json.dumps(meta["contagens"], ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()

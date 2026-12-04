"""Extract physical copper artwork from MNT's September 2024 KiCad 8 motherboard.
Usage: python copper.py path/to/nref-motherboard.kicad_pcb .algoverse-dev/home-qa/assets/v41
The optional zones are intentionally omitted to expose the routed signal traces.
"""
import json
import math
from pathlib import Path
import re
import sys
import zipfile

source = Path(sys.argv[1])
output = Path(sys.argv[2])
board = source.read_text(encoding="utf-8")
layers = ["F.Cu", "In1.Cu", "In2.Cu", "In3.Cu", "In4.Cu", "B.Cu"]
names = dict(re.findall(r'^\t\(net (\d+) "([^"]*)"\)', board, re.M))
def items(name):
    return re.findall(r'^\t\(' + name + r'(?: |\n)(.*?)^\t\)', board, re.M | re.S)
def numbers(body, key):
    hit = re.search(r'\(' + key + r' ([\d. -]+)\)', body)
    return [float(n) for n in hit[1].split()]
def data(body, key):
    return re.search(r'\(' + key + r' "?([^")]+)"?\)', body)[1]
routes = []
for seg in items("segment"):
    routes.append([*numbers(seg,"start"), *numbers(seg,"end"), numbers(seg,"width")[0],
                   layers.index(data(seg,"layer")), int(data(seg,"net"))])
vias = [[*numbers(v,"at"), numbers(v,"size")[0], numbers(v,"drill")[0], int(data(v,"net"))]
        for v in items("via")]
pads = []
legends = []
contacts = {}
for fp in items("footprint"):
    placement = numbers(fp, "at")
    a = math.radians(placement[2] if len(placement)>2 else 0)
    ref = re.search(r'\(property "Reference" "([^"]+)"', fp)[1]
    side = 0 if data(fp,"layer") == "F.Cu" else 5
    legends.append([round(placement[0],2),round(placement[1],2),ref,side])
    for pad in re.findall(r'^\t\t\(pad (.*?)^\t\t\)', fp, re.M | re.S):
        layer = re.search(r'\(layers ([^)]*)\)',pad)[1]
        if "F.Cu" not in layer and "B.Cu" not in layer and "*.Cu" not in layer:
            continue
        local = numbers(pad,"at")
        x=placement[0]+local[0]*math.cos(a)+local[1]*math.sin(a)
        y=placement[1]-local[0]*math.sin(a)+local[1]*math.cos(a)
        size=numbers(pad,"size")
        net = re.search(r'\(net (\d+)',pad)
        n = int(net[1]) if net else 0
        for side in ([0,5] if "*.Cu" in layer else [0 if "F.Cu" in layer else 5]):
            pads.append([round(x,4),round(y,4),*size, local[2] if len(local)>2 else 0,side,n])
        if names.get(str(n),"").startswith("PCIE2_TX_"):
            contacts.setdefault(str(n),[]).append([ref,round(x,4),round(y,4)])
assert not items("arc"), "Curved routed copper needs tessellation."
outline = next(x for x in items("gr_poly") if '"Edge.Cuts"' in x)
perimeter = [list(map(float,p)) for p in re.findall(r'\(xy ([\d.-]+) ([\d.-]+)\)',outline)]
(output/"copper.json").write_text(json.dumps(dict(routes=routes,vias=vias,pads=pads,layers=layers,
    perimeter=perimeter,names=names,contacts=contacts,legends=legends),separators=(",",":")),encoding="utf-8")
with zipfile.ZipFile("public/explore-v41/mainboard-layout-source.zip","w",zipfile.ZIP_DEFLATED) as archive:
    archive.writestr("nref-motherboard.kicad_pcb",source.read_bytes())
print(len(routes),"tracks",len(vias),"vias",len(pads),"pad faces",contacts)

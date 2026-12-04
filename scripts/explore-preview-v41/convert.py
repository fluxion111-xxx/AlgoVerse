"""Tessellate MNT's original millimetre STEP assembly with the original part tree and placements.
Requires cadquery-ocp-novtk 7.9.3.1.1. Usage: python convert.py source.step assembly.glb
"""
import sys
from pathlib import Path

from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.IFSelect import IFSelect_RetDone
from OCP.Message import Message_ProgressRange
from OCP.RWGltf import RWGltf_CafWriter
from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.TCollection import TCollection_AsciiString, TCollection_ExtendedString
from OCP.TColStd import TColStd_IndexedDataMapOfStringString
from OCP.TDF import TDF_LabelSequence
from OCP.TDocStd import TDocStd_Document
from OCP.XCAFDoc import XCAFDoc_DocumentTool

def convert(source: Path, output: Path) -> None:
    reader = STEPCAFControl_Reader()
    reader.SetColorMode(True)
    reader.SetNameMode(True)
    document = TDocStd_Document(TCollection_ExtendedString("document"))
    if reader.ReadFile(str(source)) != IFSelect_RetDone or not reader.Transfer(document):
        raise ValueError("Unable to read the STEP assembly")
    tools = XCAFDoc_DocumentTool.ShapeTool_s(document.Main())
    roots = TDF_LabelSequence()
    tools.GetFreeShapes(roots)
    for index in range(1, roots.Length() + 1):
        BRepMesh_IncrementalMesh(tools.GetShape_s(roots.Value(index)), 0.085, False, 0.30, True)
    writer = RWGltf_CafWriter(TCollection_AsciiString(str(output)), True)
    if not writer.Perform(document, TColStd_IndexedDataMapOfStringString(), Message_ProgressRange()):
        raise ValueError("Unable to write the GLB")

if __name__ == "__main__":
    convert(Path(sys.argv[1]), Path(sys.argv[2]))


"""Make a fast-neural-style ONNX model accept arbitrary input sizes.

The ONNX Model Zoo fast-neural-style models are exported with a fixed
1x3x224x224 input. The underlying network is fully convolutional, so we can
mark the height/width axes as dynamic and then run at any resolution.

Usage (run with the project venv's python):
    python -I scripts/make_dynamic.py src.onnx dst.onnx
"""

import sys
import onnx


def make_dynamic(src: str, dst: str) -> None:
    model = onnx.load(src)
    for value_info in (model.graph.input[0], model.graph.output[0]):
        dims = value_info.type.tensor_type.shape.dim  # [N, C, H, W]
        for axis, name in ((2, "H"), (3, "W")):
            dims[axis].ClearField("dim_value")
            dims[axis].dim_param = name
    onnx.save(model, dst)
    print(f"wrote {dst}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("usage: make_dynamic.py <src.onnx> <dst.onnx>")
    make_dynamic(sys.argv[1], sys.argv[2])

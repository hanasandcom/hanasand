"""Expose Indium's LOD sampler overloads through Darling Metal."""
from pathlib import Path

for stage in ("Fragment", "Vertex", ""):
    encoder = "MTL" + ("Render" if stage else "Compute") + "CommandEncoder"
    method = f"set{stage}SamplerState"
    for prefix, suffix in (("include", ".h"), ("src", ".mm")):
        path = Path(prefix, "Metal", encoder + suffix)
        text = path.read_text()
        start = f"- (void){method}:"
        if text.count(start) != 1:
            raise ValueError(f"unexpected {method} declarations in {path}")
        signature = (f"{start} (id<MTLSamplerState>)sampler\n"
                     "            lodMinClamp: (float)minimum\n"
                     "            lodMaxClamp: (float)maximum\n"
                     "                atIndex: (NSUInteger)index")
        body = ";" if suffix == ".h" else (
            "\n{\n\t_encoder->" + method + "("
            "sampler ? ((MTLSamplerStateInternal*)sampler).state : nullptr, "
            "minimum, maximum, index);\n}")
        path.write_text(text.replace(start, signature + body + "\n\n" + start))

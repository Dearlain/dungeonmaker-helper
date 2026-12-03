"""Parse Data*.Param ScriptableObject tables from raw MonoBehaviour dumps using dump.cs field layouts."""
import sys, os, re, struct, json

dump_cs, raw_dir, out_dir = sys.argv[1:4]
os.makedirs(out_dir, exist_ok=True)

src = open(dump_cs, encoding="utf-8").read()
classes = {}
for m in re.finditer(r"public class (Data\w+)\.Param // TypeDefIndex: \d+\n\{\n\t// Fields\n(.*?)\n\n", src, re.S):
    fields = []
    for line in m.group(2).splitlines():
        fm = re.match(r"\tpublic (?!const|static)([\w<>\[\]\.]+) (\w+); // 0x", line)
        if fm:
            fields.append((fm.group(1), fm.group(2)))
    classes[m.group(1)] = fields

enum_types = set(re.findall(r"public enum (\w+)", src))


class R:
    def __init__(self, d):
        self.d, self.p = d, 0

    def align(self):
        self.p = (self.p + 3) & ~3

    def i32(self):
        v = struct.unpack_from("<i", self.d, self.p)[0]
        self.p += 4
        return v

    def f32(self):
        v = struct.unpack_from("<f", self.d, self.p)[0]
        self.p += 4
        return round(v, 5)

    def i64(self):
        v = struct.unpack_from("<q", self.d, self.p)[0]
        self.p += 8
        return v

    def s(self):
        n = self.i32()
        if n < 0 or n > len(self.d):
            raise ValueError("bad string len %d at %d" % (n, self.p))
        v = self.d[self.p:self.p + n].decode("utf-8")
        self.p += n
        self.align()
        return v

    def b(self):
        v = self.d[self.p] != 0
        self.p += 1
        self.align()
        return v


def read_type(r, t):
    if t == "string":
        return r.s()
    if t == "bool":
        return r.b()
    if t in ("int", "uint") or t in enum_types:
        return r.i32()
    if t == "float":
        return r.f32()
    if t in ("long", "ulong"):
        return r.i64()
    if t == "double":
        v = struct.unpack_from("<d", r.d, r.p)[0]
        r.p += 8
        return v
    m = re.match(r"List<(.+)>$", t) or re.match(r"(.+)\[\]$", t)
    if m:
        n = r.i32()
        return [read_type(r, m.group(1)) for _ in range(n)]
    raise NotImplementedError(t)


def parse(name, data):
    fields = classes["Data" + name]
    r = R(data)
    r.p = 12 + 4 + 12  # m_GameObject, m_Enabled, m_Script
    r.s()  # m_Name
    sheets = {}
    for _ in range(r.i32()):
        sname = r.s()
        rows = []
        for _ in range(r.i32()):
            rows.append({fn: read_type(r, ft) for ft, fn in fields})
        sheets[sname] = rows
    if r.p != len(data):
        raise ValueError("%s: consumed %d of %d" % (name, r.p, len(data)))
    return sheets


for fn in sorted(os.listdir(raw_dir)):
    if not fn.endswith(".bin"):
        continue
    name = fn[:-4]
    if "Data" + name not in classes:
        print("skip (no class)", name)
        continue
    try:
        sheets = parse(name, open(os.path.join(raw_dir, fn), "rb").read())
    except Exception as e:
        print("FAIL", name, e)
        continue
    json.dump(sheets, open(os.path.join(out_dir, name + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("ok", name, {k: len(v) for k, v in sheets.items()})

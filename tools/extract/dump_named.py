import sys, os, UnityPy

src, outdir = sys.argv[1], sys.argv[2]
want = set(sys.argv[3].split(",")) if len(sys.argv) > 3 else None
os.makedirs(outdir, exist_ok=True)
env = UnityPy.load(src)
for obj in env.objects:
    if obj.type.name != "MonoBehaviour":
        continue
    name = obj.peek_name()
    if not name or (want and name not in want):
        continue
    raw = obj.get_raw_data()
    with open(os.path.join(outdir, name + ".bin"), "wb") as f:
        f.write(raw)
    has_tt = False
    try:
        tt = obj.read_typetree()
        has_tt = True
    except Exception as e:
        tt = None
    print(name, len(raw), "typetree" if has_tt else "no-typetree")

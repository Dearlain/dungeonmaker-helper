"""Export one sprite per wanted name. When a name has several sprites, keep the one whose
texture is shared by the most other wanted sprites (i.e. the facility-icon atlas).
Optional 4th argument "largest": keep the biggest sprite instead (event illustrations also have small copies)."""
import sys, os, json, collections, UnityPy

src, names_json, outdir = sys.argv[1:4]
largest = sys.argv[4:5] == ["largest"]
os.makedirs(outdir, exist_ok=True)
want = set(json.load(open(names_json, encoding="utf-8")))
env = UnityPy.load(src)
found = collections.defaultdict(list)
for obj in env.objects:
    if obj.type.name == "Sprite" and obj.peek_name() in want:
        sp = obj.read()
        atlas = getattr(sp, "m_SpriteAtlas", None)
        tex_id = (atlas.m_FileID, atlas.m_PathID) if atlas is not None else None
        tex_id = (tex_id, tuple(getattr(sp, "m_AtlasTags", []) or []))
        found[sp.m_Name].append((sp, tex_id))

tex_votes = collections.Counter(t for objs in found.values() for _, t in objs)
for n, objs in sorted(found.items()):
    def clear_frac(o):
        a = o[0].image.convert("RGBA").getchannel("A")
        return sum(1 for v in a.getdata() if v < 16) / (a.width * a.height)
    # facility icons: in the shared atlas, and a frame drawing with lots of transparent space
    if largest:
        sp, tex = max(objs, key=lambda o: o[0].m_Rect.width * o[0].m_Rect.height)
    else:
        sp, tex = max(objs, key=lambda o: (tex_votes[o[1]], clear_frac(o)))
    if len(objs) > 1:
        print("  candidates", n, [(tex_votes[o[1]], round(clear_frac(o), 2)) for o in objs])
    img = sp.image
    img.save(os.path.join(outdir, n + ".png"))
    if len(objs) > 1:
        print("dup", n, "->", tex, img.size, [tex_votes[t] for _, t in objs])
missing = sorted(want - set(found))
print("exported", len(found), "missing", missing)

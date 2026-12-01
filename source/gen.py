from PIL import Image
import os

PALETTE = {
    ".": None,
    "K": (24, 24, 28, 255),      # outline
    "T": (232, 237, 242, 255),   # steel highlight
    "S": (195, 204, 214, 255),   # steel
    "s": (139, 149, 161, 255),   # steel shade
    "B": (138, 90, 43, 255),     # wood brown
    "b": (94, 58, 26, 255),      # dark brown
    "G": (45, 45, 52, 255),      # guard black
    "D": (52, 56, 61, 255),      # dark grey handle
    "M": (140, 148, 156, 255),   # metal grey (scope/pivot)
    "A": (58, 160, 200, 255),    # butterfly handle blue
    "V": (107, 122, 69, 255),    # olive green
    "v": (71, 82, 31, 255),      # dark olive
    "F": (255, 210, 63, 255),    # flash yellow
}

NOMAD = [
    ".............KK.",
    "...........KTsK.",
    "..........KSSsK.",
    ".........KSSsK..",
    "........KSSsK...",
    ".......KSSsK....",
    "......KSSsK.....",
    ".....KSSsK......",
    "..KKKBSsK.......",
    ".KBBBBK.........",
    ".KBBBK..........",
    "..KBBK..........",
    "..KbBK..........",
    ".KBBBK..........",
    "..KKK...........",
    "................",
]

FOLDING = [
    "................",
    "..........KKK...",
    ".........KTSK...",
    "........KSSsK...",
    ".......KSSsK....",
    "......KSSsK.....",
    ".KKKKKSSsK......",
    ".KDDDDDDK.......",
    ".KDDDDDK........",
    ".KDMDDDK........",
    ".KDDDDK.........",
    ".KDDDK..........",
    "..KKK...........",
    "................",
    "................",
    "................",
]

BAYONET = [
    "............KK..",
    "...........KTSK.",
    "..........KSSsK.",
    ".........KSssK..",
    "........KSssK...",
    ".......KSssK....",
    "......KSssK.....",
    ".....KSssK......",
    "....KSssK.......",
    ".KK.KSsK........",
    ".KDKKSsK........",
    "..KDKsK.........",
    ".KDDDK..........",
    ".KDDK...........",
    "..KK............",
    "................",
]

BUTTERFLY = [
    "............KK..",
    "...........KTSK.",
    "..........KSSsK.",
    ".........KSSsK..",
    "........KSSsK...",
    ".......KSSsK....",
    "......KSSsK.....",
    ".....KSsK.......",
    "..KKKKSsK.......",
    ".KAAAKK.........",
    ".KAAAK..........",
    ".KAAAK..........",
    ".KAAAK..........",
    "..KAAK..........",
    "...KK...........",
    "................",
]

AWP = [
    "................",
    "...........KK...",
    "..........KGGK..",
    ".........KGGK...",
    "........KGGK....",
    ".......KGGK.....",
    "..KKK.KGGK......",
    ".KMMKKGDK.......",
    "..KMMKGK........",
    "...KKKVK........",
    "..KVVVKK........",
    ".KVVvK..........",
    "KKvvK...........",
    "KvVK............",
    ".KK.............",
    "................",
]

def build(grid, extra_flash=None):
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    px = img.load()
    for y, row in enumerate(grid):
        assert len(row) == 16, (len(row), row)
        for x, ch in enumerate(row):
            c = PALETTE[ch]
            if c is not None:
                px[x, y] = c
    if extra_flash:
        for (x, y) in extra_flash:
            px[x, y] = PALETTE["F"]
    return img

out = "pack/assets/minecraft/textures/item"
os.makedirs(out, exist_ok=True)

build(NOMAD).save(f"{out}/wooden_sword.png")
build(FOLDING).save(f"{out}/stone_sword.png")
build(BAYONET).save(f"{out}/iron_sword.png")
build(BUTTERFLY).save(f"{out}/diamond_sword.png")
build(AWP).save(f"{out}/bow.png")
build(AWP, extra_flash=[(2, 7)]).save(f"{out}/bow_pulling_0.png")
build(AWP, extra_flash=[(2, 7), (3, 7)]).save(f"{out}/bow_pulling_1.png")
build(AWP, extra_flash=[(2, 7), (3, 7), (12, 0), (13, 0), (14, 0), (14, 1), (15, 2)]).save(f"{out}/bow_pulling_2.png")

# pack icon: butterfly knife scaled up on dark background
icon = build(BUTTERFLY).resize((128, 128), Image.NEAREST)
bg = Image.new("RGBA", (128, 128), (30, 32, 36, 255))
bg.alpha_composite(icon)
bg.convert("RGB").save("pack/pack.png")

# preview contact sheet
names = ["wooden_sword (Nomad)", "stone_sword (Folding)", "iron_sword (Bayonet)",
         "diamond_sword (Butterfly)", "bow (AWP)", "bow_pulling_2"]
imgs = [build(NOMAD), build(FOLDING), build(BAYONET), build(BUTTERFLY), build(AWP),
        build(AWP, extra_flash=[(2, 7), (3, 7), (12, 0), (13, 0), (14, 0), (14, 1), (15, 2)])]
sheet = Image.new("RGBA", (6 * 140, 160), (60, 60, 70, 255))
from PIL import ImageDraw
d = ImageDraw.Draw(sheet)
for i, im in enumerate(imgs):
    sheet.alpha_composite(im.resize((128, 128), Image.NEAREST), (i * 140 + 6, 20))
    d.text((i * 140 + 6, 4), names[i], fill=(255, 255, 255, 255))
sheet.convert("RGB").save("preview.png")
print("done")

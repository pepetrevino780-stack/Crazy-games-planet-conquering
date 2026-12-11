"""cast.py — renders every 64x64 portrait for A Friend of Ours (Port Haven, 1970s).

Run:  python3 cast.py   ->  out/portraits/<key>.png  +  out/portraits_sheet_x4.png
Faction backdrops: Ferro = felt green, Bellini = night blue, Varela = red,
Saints = wood brown, law & city hall = gray.
"""
import os
import numpy as np
from PIL import Image
from pixelkit import Canvas, upscale
from outfits import background, body, neck, hat
from faces import head70, hair70, eyewear, jewelry

S, CX = 64, 32
FERRO, BELLINI, VARELA, SAINTS, LAW, HOME = ("felt", (0.07, 0.2)), ("night", (0.1, 0.26)), ("red", (0.07, 0.22)), \
    ("wood", (0.09, 0.22)), ("gray", (0.12, 0.24)), ("wood", (0.12, 0.26))

CAST = {
    # ---------------- main cast (official) ----------------
    "sal": dict(bg=FERRO, skin="skinA", age="old", face="square", eyes="heavy", brows="flat", brow_ramp="silver", brow_lv=0.32,
                nose="big", mouth="neutral", mustache="chevron", facial_ramp="silver", facial_lv=0.32,
                hair="combedback", hair_ramp="silver", body="suit70", suit="wood", suit_lv=0.04, shirt="cream",
                tie="red", tie_pattern="dots", pocket_square=True),
    "tommy": dict(bg=FERRO, skin="skinA", age="middle", face="narrow", eyes="narrow", iris="dark", brows="flat", brow_w=1,
                  nose="hooked", mouth="stern", hair="sidepart", hair_ramp="hair", gray_temples=True, sideburns="short",
                  glasses="square", frame="ink", body="suit70", suit="gray", shirt="night", tie="wood"),
    "lou": dict(bg=BELLINI, skin="skinA", face="round", eyes="bright", brows="arched", nose="broad", mouth="grin",
                mustache="horseshoe", hair="shaggy", hair_ramp="hair", sideburns="long", body="leatherjacket", shirt="amber"),
    "frankie": dict(bg=BELLINI, skin="skinA", face="oval", eyes="narrow", brows="angry", nose="straight", mouth="smirk",
                    hair="feathered", hair_ramp="hair", sideburns="long", stubble=True, scar=True,
                    body="opencollar", suit="ink", shirt="red", chain=True),
    "doyle": dict(bg=LAW, skin="skinL", age="middle", face="heavy", iris="blue", brows="flat", brow_ramp="blond",
                  nose="big", mouth="smirk", mustache="chevron", facial_ramp="blond", facial_lv=0.42,
                  hair="bald_sides", hair_ramp="blond", hat="police", body="uniform", suit="night", shirt="night"),
    "whitaker": dict(bg=LAW, skin="skinL", age="old", face="long", iris="blue", brows="arched", brow_ramp="silver", brow_lv=0.4,
                     nose="straight", mouth="smile", hair="sidepart", hair_ramp="silver",
                     body="suit70", suit="night", shirt="cream", tie="red", tie_pattern="stripe", flag_pin=True),
    # ---------------- rival bosses ----------------
    "velvet": dict(bg=BELLINI, skin="skinA", age="middle", face="square", brows="arched", nose="straight", mouth="smirk",
                   hair="pompadour", hair_ramp="hair", gray_temples=True, sideburns="long",
                   glasses="aviator", tint="gray", frame="gold",
                   body="suit70", suit="red", lapel="ink", shirt="cream", tie="gold", tie_pattern="dots", pocket_square=True),
    "sunny": dict(bg=VARELA, skin="skinB", face="oval", eyes="bright", brows="arched", nose="straight", mouth="grin",
                  mustache="pencil", hair="slick", hair_ramp="hair", sideburns="short",
                  body="opencollar", suit="cream", suit_lv=-0.08, shirt="amber", chain=True),
    "preacher": dict(bg=SAINTS, skin="skinL", age="old", face="long", eyes="narrow", iris="gray", brows="flat", brow_ramp="silver",
                     nose="big", mouth="stern", beard="full", facial_ramp="silver", hair="longbiker", hair_ramp="silver",
                     body="denimvest", shirt="cream"),
    # ---------------- supporting cast ----------------
    "weiss": dict(bg=LAW, skin="skinL", fem=True, face="narrow", iris="green", brows="flat", brow_w=1, nose="small",
                  mouth="neutral", hair="longstraight", hair_ramp="hair", glasses="wire", frame="gold",
                  body="turtleneck", shirt="cream"),
    "mama": dict(bg=HOME, skin="skinA", fem=True, age="old", face="round", brows="worried", brow_ramp="silver", nose="straight",
                 mouth="smile", hair="setcurls", hair_ramp="silver", body="shawl", suit="ink", cross=True),
    "hal": dict(bg=LAW, skin="skinL", face="long", eyes="bright", iris="blue", brows="arched", brow_ramp="blond", nose="straight",
                mouth="grin", mustache="horseshoe", facial_ramp="blond", hair="shaggy", hair_ramp="blond", sideburns="long",
                body="turtleneck", shirt="ink", blazer=True, suit="wood", suit_lv=0.05),
    "kid_tony": dict(bg=HOME, skin="skinA", age="young", face="oval", eyes="bright", brows="flat", brow_w=1, nose="small",
                     mouth="neutral", look=-1, hair="feathered", hair_ramp="hair", body="leatherjacket", shirt="cream"),
    "kid_driver": dict(bg=BELLINI, skin="skinC", age="young", face="oval", eyes="bright", brows="arched", nose="broad",
                       mouth="smirk", mustache="pencil", hair="afro", hair_ramp="hair",
                       body="turtleneck", shirt="amber", blazer=True, suit="ink", suit_lv=0.06),
    "rios": dict(bg=VARELA, skin="skinB", age="middle", face="square", eyes="narrow", brows="angry", nose="hooked", mouth="stern",
                 mustache="chevron", stubble=True, hair="buzz", hair_ramp="hair", body="fieldjacket", shirt="felt"),
    "marisol": dict(bg=VARELA, skin="skinB", fem=True, face="oval", iris="dark", brows="arched", nose="straight", mouth="neutral",
                    lipstick=True, hair="longstraight", hair_ramp="hair", hoops=True, body="opencollar", suit="night", shirt="cream"),
    "boone": dict(bg=SAINTS, skin="skinL", face="square", iris="blue", brows="angry", brow_ramp="blond", nose="broad",
                  mouth="neutral", beard="full", facial_ramp="blond", hair="longbiker", hair_ramp="blond",
                  body="denimvest", shirt="red"),
    "dottie": dict(bg=SAINTS, skin="skinL", fem=True, age="middle", face="round", iris="hazel", brows="arched", brow_ramp="blond",
                   nose="small", mouth="smile", lipstick=True, hair="setcurls", hair_ramp="blond", hoops=True,
                   body="cardigan", suit="red", shirt="cream"),
    "courier": dict(bg=("ink", (0.05, 0.18)), skin="skinA", face="narrow", eyes="narrow", nose="straight", mouth="neutral",
                    hair="slick", hair_ramp="hair", hat="fedora", hat_ramp="gray", shadow_face=True, body="trench", suit="gray"),
    # ---------------- generic templates (names come from pools) ----------------
    "civilian_generic": dict(bg=LAW, skin="skinA", age="old", face="round", brows="worried", brow_ramp="silver", nose="big",
                             mouth="frown", hair="receding", hair_ramp="silver", glasses="square", frame="wood",
                             body="cardigan", suit="wood", shirt="cream"),
    "official_generic": dict(bg=LAW, skin="skinA", age="middle", face="round", brows="flat", nose="straight", mouth="smile",
                             hair="sidepart", hair_ramp="hair", sideburns="short", body="suit70", suit="wood", shirt="cream", tie="gold"),
    "the_fed": dict(bg=LAW, skin="skinL", age="middle", face="long", eyes="narrow", iris="gray", brows="flat", brow_w=1,
                    nose="straight", mouth="neutral", hair="buzz", hair_ramp="wood", glasses="square", frame="ink",
                    body="suit", suit="gray", suit_lv=-0.04, shirt="cream", tie="night"),
    "fed_generic": dict(bg=LAW, skin="skinL", face="square", eyes="narrow", iris="gray", brows="flat", nose="straight",
                        mouth="stern", hair="sidepart", hair_ramp="wood", body="suit", suit="gray", shirt="cream", tie="ink"),
    "crew_generic": dict(bg=FERRO, skin="skinA", face="square", brows="flat", nose="big", mouth="neutral", stubble=True,
                         hair="combedback", hair_ramp="hair", sideburns="short", body="leatherjacket", shirt="cream"),
}


def shepherd_hands(cv):
    """The Shepherd is never seen: an old hand on a crook-handled cane, a ring, a cuff."""
    background(cv, "felt", (0.03, 0.12))
    # cane: shaft + crook
    shaft = cv.rect(27, 27, 30, 63)
    crook = cv.ellipse(13, 12, 30, 29) & ~cv.ellipse(17, 16, 26, 25) & (cv.yy < 22)
    crook |= cv.rect(13, 20, 16, 30)
    cv.paint(shaft | crook, "wood", cv.sphere(22, 18, 14, 40, base=0.18, k=0.62), outline=0.25)
    cv.detail(cv.rect(28, 27, 28, 63), add=0.1)
    cv.paint(cv.rect(12, 29, 17, 31), "gold", cv.hgrad(12, 17, 0.75, 0.4), outline=0.2)          # tip cap
    cv.paint(cv.rect(26, 50, 31, 52), "gold", cv.hgrad(26, 31, 0.8, 0.4), outline=0.2)           # collar
    # sleeve and cuff from lower right
    sleeve = cv.poly([(63, 40), (63, 63), (40, 63), (41, 56), (52, 47)])
    cv.paint(sleeve, "night", cv.sphere(48, 50, 22, 18, base=0.12, k=0.35), outline=0.25)
    cuff = cv.poly([(38, 50), (47, 43), (52, 47), (43, 56)])
    cv.paint(cuff, "cream", cv.vgrad(43, 56, 0.72, 0.45), outline=0.25)
    cv.paint(cv.rect(45, 49, 46, 50), "gold", 0.85, outline=0.0)
    # back of the hand (fist around the shaft)
    sk = "skinA"
    back = cv.poly([(31, 29), (40, 27), (46, 33), (45, 44), (38, 52), (31, 47)])
    cv.paint(back, sk, cv.sphere(36, 33, 13, 16, base=0.24, k=0.55), outline=0.3)
    for (x0, y0, x1, y1) in ((36, 33, 43, 37), (35, 38, 42, 42), (36, 43, 41, 47)):                # tendons / wrinkles
        cv.detail(cv.line([(x0, y0), (x1, y1)]) & back, add=-0.06)
    rng = np.random.default_rng(3)
    for _ in range(7):                                                                              # age spots
        x, y = int(rng.integers(33, 44)), int(rng.integers(30, 46))
        if back[y, x]: cv.detail(cv.rect(x, y, x, y), add=-0.08)
    # curled fingers crossing in front of the shaft
    for k, (y0, x0) in enumerate(((30, 22), (35, 22), (40, 23), (45, 24))):
        f = cv.rrect(x0, y0, 34, y0 + 4, 2)
        cv.paint(f, sk, cv.sphere(x0 + 5, y0, 10, 5, base=0.26, k=0.55) - 0.02 * k, outline=0.3)
        cv.detail(cv.rect(31, y0, 34, y0 + 1) & f, add=0.1)                                         # knuckle light
        cv.detail(cv.rect(x0 + 4, y0 + 1, x0 + 4, y0 + 3) & f, add=-0.08)                           # middle joint crease
    # thumb over the top
    thumb = cv.poly([(39, 27), (33, 26), (26, 27), (24, 29), (27, 30), (34, 30), (40, 30)])
    cv.paint(thumb, sk, cv.vgrad(26, 30, 0.62, 0.38), outline=0.3)
    cv.paint(cv.rect(24, 27, 26, 28), "cream", 0.6, outline=0.0)                                   # thumbnail
    # gold signet ring on the ring finger
    cv.paint(cv.rect(29, 40, 30, 44), "gold", cv.vgrad(40, 44, 0.85, 0.45), outline=0.15)
    cv.paint(cv.rect(29, 41, 30, 42), "ink", 0.3, outline=0.0)
    cv.px(29, 41, "#5e1c17")
    cv.ambient = 0.5
    cv.light(8, 6, 70, 0.5, gamma=1.2)


def render(name, p):
    cv = Canvas(S, S); cv.ambient = 0.55
    if name == "shepherd_hands":
        shepherd_hands(cv)
        return cv.render(transparent_bg=False)
    background(cv, *p["bg"])
    body(cv, p); neck(cv, p)
    head70(cv, p); hair70(cv, p); jewelry(cv, p); eyewear(cv, p); hat(cv, p)
    cv.light(10, 6, 80, 0.55, gamma=1.2)
    cv.light(62, 24, 22, 0.18, gamma=1.0)      # soft rim from the window side
    return cv.render(transparent_bg=False)


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    os.makedirs("out/portraits", exist_ok=True)
    for f in os.listdir("out/portraits"):
        os.remove(os.path.join("out/portraits", f))
    cast = dict(CAST); cast["shepherd_hands"] = {}
    imgs = []
    for name, p in cast.items():
        im = render(name, p); im.save(f"out/portraits/{name}.png"); imgs.append((name, im))
    cols = 6; rows = (len(imgs) + cols - 1) // cols
    sheet = Image.new("RGBA", (cols * 68 + 4, rows * 68 + 4), (11, 11, 14, 255))
    for i, (n, im) in enumerate(imgs):
        sheet.paste(im, (4 + (i % cols) * 68, 4 + (i // cols) * 68))
    upscale(sheet, 4).save("out/portraits_sheet_x4.png")
    print(len(imgs), "portraits:", ", ".join(n for n, _ in imgs))

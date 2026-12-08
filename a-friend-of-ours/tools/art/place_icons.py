"""place_icons.py — 16x16 map markers for the 19 places (gold-rimmed badge + 10x10 pictogram)."""
import os
from PIL import Image
from pixelkit import RAMPS, upscale

C = {"w": RAMPS["cream"][4], "y": RAMPS["gold"][5], "r": RAMPS["red"][4], "g": RAMPS["felt"][5], "b": RAMPS["cyan"][3],
     "k": RAMPS["ink"][0], "n": RAMPS["wood"][4], "s": RAMPS["silver"][4], "p": RAMPS["pink"][3]}
SYM = {
 "cab_stand": ["..........", "..........", "...yyyy...", "..ywwwwy..", ".yyyyyyyy.", ".ykyyyyky.", ".yyyyyyyy.", "..kk..kk..", "..........", ".........."],
 "mamas_house": ["....rr....", "...rrrr...", "..rrrrrr..", ".rrrrrrrr.", "..wwwwww..", "..wyywnw..", "..wyywnw..", "..wwwwnw..", "..........", ".........."],
 "st_anthony": ["....ww....", "....ww....", "..wwwwww..", "..wwwwww..", "....ww....", "....ww....", "....ww....", "....ww....", "..........", ".........."],
 "union_hall": ["..........", "....yy....", "..yyyyyy..", ".yyyyyyyy.", ".yyywyyyy.", "yyyyyyyyyy", "yyyyyyyyyy", "..........", "..........", ".........."],
 "pier_9": ["....ss....", "...s..s...", "....ss....", "....ss....", ".ssssssss.", "....ss....", "s...ss...s", "ss..ss..ss", ".ssssssss.", "...ssss..."],
 "marina": ["....w.....", "....ww....", "....www...", "....wwww..", "....wwwww.", "....w.....", ".nnnnnnnn.", "..nnnnnn..", ".bbbbbbbb.", ".........."],
 "starlight_room": ["....pp....", "....pp....", "pppppppppp", ".pppppppp.", "..pppppp..", "..pppppp..", ".ppp..ppp.", ".pp....pp.", "..........", ".........."],
 "steam_baths": ["..b...b...", ".b...b....", "..b...b...", "...b...b..", "..b...b...", "..........", ".wwwwwwww.", "..wwwwww..", "..........", ".........."],
 "ballpark": ["...wwww...", "..wwwwww..", ".wrwwwwrw.", ".wwrwwrww.", ".wwrwwrww.", ".wrwwwwrw.", "..wwwwww..", "...wwww...", "..........", ".........."],
 "city_hall": ["....gg....", "...gggg...", "..gggggg..", ".wwwwwwww.", "..w.w.w.w.", "..w.w.w.w.", "..w.w.w.w.", ".wwwwwwww.", "..........", ".........."],
 "courthouse": ["....yy....", "yyyyyyyyyy", ".y..yy..y.", "y.y.yy.y.y", "yyy.yy.yyy", "....yy....", "....yy....", "..yyyyyy..", "..........", ".........."],
 "precinct": ["....ss....", "..ssssss..", ".ssbbbbss.", ".ssbyybss.", ".ssbyybss.", "..ssbbss..", "...ssss...", "....ss....", "..........", ".........."],
 "dr_weiss": ["..........", ".wwwwwwww.", "wwwwwwwwww", "wwkwwkwwkw", "wwwwwwwwww", ".wwwwwwww.", "...ww.....", "...w......", "..........", ".........."],
 "the_avenue": ["...bbbb...", "..bbwwbb..", "...bbbb...", "....yy....", "..yy..yy..", ".y......y.", ".y......y.", "..yy..yy..", "....yy....", ".........."],
 "heights_motors": ["..........", "...gggg...", "..gwwwwg..", ".gggggggg.", ".gyggggyg.", ".gggggggg.", "..kk..kk..", "..........", "..........", ".........."],
 "country_club": ["...rrr....", "...rrrr...", "...rrrrr..", "...w......", "...w......", "...w......", "...w......", ".ggggggg..", "gggggggggg", ".........."],
 "route9_motel": ["..........", ".yyy......", "y...y.....", "y...yyyyyy", "y...y..y.y", ".yyy...y..", "..........", "..........", "..........", ".........."],
 "roadhouse": ["..w..w....", "...w..w...", "..........", ".wwwwww...", ".wnnnnwww.", ".wnnnnw.w.", ".wnnnnwww.", "..wwww....", ".wwwwwwww.", ".........."],
 "animal_dealer": ["..n....n..", ".nnn..nnn.", "..n....n..", "....nn....", ".n.nnnn.n.", "...nnnn...", "..nnnnnn..", "..nnnnnn..", "...nnnn...", ".........."],
}
RIM, RIM_D, FILL = RAMPS["gold"][4], RAMPS["gold"][2], RAMPS["night"][1]

def hexrgb(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (255,)

def badge(sym):
    im = Image.new("RGBA", (16, 16), (0, 0, 0, 0)); px = im.load()
    for y in range(16):
        for x in range(16):
            d = ((x - 7.5) ** 2 + (y - 7.5) ** 2) ** 0.5
            if d <= 7.6:
                px[x, y] = hexrgb(RIM if (d > 6.4 and (x + y) < 15) else RIM_D if d > 6.4 else FILL)
    for y, row in enumerate(sym):
        for x, ch in enumerate(row):
            if ch != ".":
                px[x + 3, y + 3] = hexrgb(C[ch])
    return im

if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    os.makedirs("out/icons", exist_ok=True)
    sheet = Image.new("RGBA", (len(SYM) * 18 + 2, 20), (21, 22, 28, 255))
    for i, (k, s) in enumerate(SYM.items()):
        assert len(s) == 10 and all(len(r) == 10 for r in s), k
        b = badge(s); b.save(f"out/icons/place_{k}.png"); sheet.alpha_composite(b, (2 + i * 18, 2))
    upscale(sheet, 5).save("out/place_icons_x5.png")
    print(len(SYM), "place markers")

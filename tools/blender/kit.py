"""A line-up of the building kit on bare ground, for checking shapes. Usage: python kit.py out.png [width] [samples] [view]"""
import sys, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from common import *
from build import *

out = sys.argv[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 960; S = int(sys.argv[3]) if len(sys.argv) > 3 else 24; view = int(sys.argv[4]) if len(sys.argv) > 4 else 0
sc = setup(W, W * 9 // 16, S); rng = np.random.default_rng(3)
cam = camera([(0., -34., 5.5), (-21., -17., 3.2), (22., -16., 3.4)][view], [(0., 10., 3.2), (-14., 6., 2.4), (15., 8., 4.)][view], lens=[30, 34, 32][view])
sun((.42, .5, -.76), energy=5.6, color='#fff0d2', angle=.02); world_gradient([(0, '#e6eef0'), (.3, '#6aa8e2'), (1, '#2c6cc0')], 1.1)
gx, gy = np.meshgrid(np.linspace(-200, 200, 40), np.linspace(-80, 400, 40)); grid('ground', gx, gy, np.zeros_like(gx), np.tile(np.array(hexl('#c8a878')), gx.shape + (1,)), mat_vcol('ground'))
M = mat_vcol('kit', rough=.9); K = Kit('kit', M, mat_vcol('lamp', emit=4.), rng); M_water = mat_water('water', '#bfe2f2', rough=.05); M_foam = mat_vcol('foam', rough=.4, emit=.25)
K.at(-17., 4., 0, .25); ghar(K, rng, veranda=True, stairs=True, yard=True)
K.at(-7., 8., 0, -.1); ghar(K, rng, w=6.8, veranda=False, stairs=False, yard=True, lit=True, night=True)
K.at(-27., 12., 0, .4); ghar(K, rng, w=5.2, veranda=True, stairs=False, yard=False)
K.at(8., 22., 0, 0.); masjid(K, rng)
K.at(27., 10., 0, -.3); mazar(K, rng)
K.at(-12., -8., 0, .2); t = tubewell(K, rng, M_water, M_foam); K.at(0, 0, 0); p2 = bijli(K, (-30., 0., 0)); wires(K, t['pole'], p2)
K.at(2., -4., 0, 0.); kupp(K, rng); K.at(5.5, -3., 0, 0., .8); kupp(K, rng)
K.at(11., -7., 0, .5); gadda(K, rng); K.at(-2., -10., 0, .3); manji(K); K.at(-.6, -10.6, 0); huqqa(K); K.at(17., -4., 0); nalka(K); K.at(20., -9., 0, .2); khurli(K); K.at(6., -11., 0); bagla(K, 5, rng)
K.flush(); render(out)

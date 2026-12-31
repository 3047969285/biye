"""Resample the Copernicus GLO-30 DSM around Poly Haven's Alps Field camera.
Usage: python3 scripts/bake-alps.py Copernicus_DSM_COG_10_N46_00_E009_00_DEM.tif
Requires Pillow, NumPy and SciPy. Run offline from ruoyi-ui.
"""
import hashlib
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

source = Path(sys.argv[1])
if hashlib.sha256(source.read_bytes()).hexdigest() != '6a7eccb6d198f01a1fdfcca0e1cef837ef294456fb7243ec4d0966e089b1e7fc':
    raise ValueError('Unexpected GLO-30 tile')
dem = np.asarray(Image.open(source))
lat, lon = 46.609194, 9.429675
# Local WGS84 tangent plane. Fit azimuth to the photographic skyline.
bearing = np.deg2rad(np.arange(384) * 360 / 384 - 85)
radius = np.geomspace(450, 24000, 145)[:, None]
row = (47 - lat) * 3600 - radius * np.cos(bearing) / 30.88
col = (lon - 9) * 3600 + radius * np.sin(bearing) / 21.28
heights = map_coordinates(dem, [row, col], order=1)
if not (0 < heights.min() < heights.max() < 5000):
    raise ValueError('Missing elevation samples')
np.rint(heights * 10).astype('<u2').tofile('public/atlas/alps.dem')
print(heights.shape, heights.min(), heights.max())

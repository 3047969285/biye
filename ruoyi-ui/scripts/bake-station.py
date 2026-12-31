"""Extract a local DEM from authorized offline GLO-30 tiles. No network calls.
python3 scripts/bake-station.py <directory> <longitude> <latitude> <output.dem>
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates


def sample(folder, lon, lat):
    if not (70 <= lon <= 140 and 0 < lat < 56):
        raise ValueError('Expected WGS84 longitude then latitude')
    angle = np.arange(384) * math.pi / 192
    radius = np.geomspace(450, 24000, 145)[:, None]
    xs = np.r_[lon, (lon + radius * np.sin(angle) / (111320 * math.cos(math.radians(lat)))).ravel()]
    ys = np.r_[lat, (lat + radius * np.cos(angle) / 110975).ravel()]
    result = np.full(xs.size, np.nan)
    for x in range(math.floor(xs.min()), math.floor(xs.max())+1):
        for y in range(math.floor(ys.min()), math.floor(ys.max())+1):
            mask = (xs >= x) & (xs < x+1) & (ys > y) & (ys <= y+1)
            if not mask.any():
                continue
            path = folder / f'Copernicus_DSM_COG_10_N{y:02}_00_E{x:03}_00_DEM.tif'
            with Image.open(path) as src:
                dx, dy, _ = src.tag_v2[33550]
                if src.tag_v2[33922][3:5] != (x, y+1) or abs(dy*3600-1) > .001:
                    raise ValueError('Unexpected GeoTIFF reference')
                u, v = (xs[mask]-x)/dx, (y+1-ys[mask])/dy
                result[mask] = map_coordinates(np.asarray(src), [v, u], order=1, mode='nearest')
    if not np.isfinite(result).all() or result.min() < -500 or result.max() > 9000:
        raise ValueError('Missing or invalid elevation')
    return np.rint(result).astype('<i2')


if __name__ == '__main__':
    _, folder, longitude, latitude, output = sys.argv
    values = sample(Path(folder), float(longitude), float(latitude))
    print('base, min, max (m)', values[0], values.min(), values.max())
    values.tofile(output)

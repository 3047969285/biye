"""Offline regional previews. Run from ruoyi-ui with a temporary tile directory."""
import json
import math
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

cache = Path(sys.argv[1])
cache.mkdir(parents=True, exist_ok=True)
source = Path('src/gridAtlas')
result = Path('public/atlas/regions')
result.mkdir(exist_ok=True)
areas = {}
for feature in json.loads((source / 'china.json').read_text())['features']:
    p = feature['properties']
    if not p.get('name') or not p.get('center'):
        continue
    name, code = p['name'], str(p['adcode'])
    areas[name, ''] = (code, p['center'])
    path = source / 'cities' / (code + '.json')
    if path.exists():
        for city in json.loads(path.read_text()):
            c = city['properties']
            if c.get('name') and c.get('center'):
                areas[name, c['name']] = (str(c['adcode']), c['center'])


def origin(lon, lat):
    scale = 65536 / (40075016.686 * math.cos(math.radians(lat)))
    return (lon / 360 + .5) * 65536, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * 32768, scale


def tiles(x, y, scale):
    r = 48000 * scale + 2
    return [(i, j) for i in range(int((x-r)//256), int((x+r)//256)+1)
            for j in range(int((y-r)//256), int((y+r)//256)+1)]


def download(key):
    i, j = key
    dest = cache / f'{i}-{j}.png'
    if dest.exists():
        return
    for host in ('s3.amazonaws.com/elevation-tiles-prod', 'elevation-tiles-prod.s3.amazonaws.com'):
        url = f'https://{host}/terrarium/8/{i}/{j}.png'
        if subprocess.run(['curl', '-fsL', '--max-time', '22', url, '-o', str(dest)]).returncode == 0:
            if Image.open(dest).size == (256, 256):
                return
    dest.unlink(missing_ok=True)
    print('Missing', key, flush=True)


keys = sorted({k for _, p in areas.values() for k in tiles(*origin(*p))})
print(len(areas), len(keys), flush=True)
with ThreadPoolExecutor(max_workers=6) as pool:
    list(pool.map(download, keys))


def samples(point):
    x, y, scale = origin(*point)
    cells = tiles(x, y, scale)
    left, top = cells[0]
    right, bottom = cells[-1]
    grid = np.zeros(((bottom-top+1)*256, (right-left+1)*256), dtype=float)
    for i, j in cells:
        px = np.array(Image.open(cache / f'{i}-{j}.png').convert('RGB'), dtype=float)
        dx, dy = (i-left)*256, (j-top)*256
        grid[dy:dy+256, dx:dx+256] = px[:,:,0]*256+px[:,:,1]+px[:,:,2]/256-32768
    # Terrarium includes bathymetry and isolated negative spikes. Replace
    # extreme cells with the local median, using sea level over deep water.
    ybad, xbad = np.nonzero(grid < -500)
    if ybad.size:
        padded = np.pad(grid, 1, mode='edge')
        windows = np.lib.stride_tricks.sliding_window_view(padded, (3, 3))
        median = np.median(windows[ybad, xbad], axis=(1, 2))
        grid[ybad, xbad] = np.where(median < -500, 0, median)
    r = np.geomspace(450, 48000, 49)[:,None] * scale
    az = np.arange(96)*math.pi/48
    u, v = x-left*256-.5, y-top*256-.5
    sample = map_coordinates(grid, [v-r*np.cos(az), u+r*np.sin(az)], order=1)
    base = map_coordinates(grid, [[v], [u]], order=1)[0]
    return np.rint(np.r_[base, sample.ravel()]).astype('<i2').tobytes()


manifest = {}
for (region, city), (code, center) in areas.items():
    (result / (code + '.dem')).write_bytes(samples(center))
    manifest[region + '/' + city] = code
(result / 'index.json').write_text(json.dumps(manifest, ensure_ascii=False, separators=(',', ':')))

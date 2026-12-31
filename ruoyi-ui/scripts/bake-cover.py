"""Aggregate original ESA WorldCover v200 GeoTIFFs into a Qingdao context map."""
import sys
import zlib
from pathlib import Path
import numpy as np
from PIL import Image

# Decode intersecting 1024px deflate blocks only. Source tiles are 36000 square.
Image.MAX_IMAGE_PIXELS = 36000**2
folder = Path(sys.argv[1])
lon, lat = 120.355173, 36.082982
axis = (np.arange(6144)+.5-3072)*48000/6144
xs = lon + axis/(111320*np.cos(np.radians(lat)))
ys = lat - axis/110975
classes = np.zeros((axis.size,axis.size), np.uint8)
for x in [117,120]:
    for y in [33,36]:
        path = folder / f'ESA_WorldCover_10m_2021_v200_N{y}E{x}_Map.tif'
        with Image.open(path) as src, path.open('rb') as raw:
            tag = src.tag_v2
            assert src.size==(36000,36000) and tag[259]==8 and tag[317]==1
            assert tag[322]==tag[323]==1024 and tag[33922][3:5]==(x,y+3)
            col = np.floor((xs-x)*12000).astype(int)
            row = np.floor((y+3-ys)*12000).astype(int)
            for i in np.unique(row[(row>=0)&(row<36000)]//1024):
                for j in np.unique(col[(col>=0)&(col<36000)]//1024):
                    k = i*36+j
                    raw.seek(tag[324][k])
                    tile = np.frombuffer(zlib.decompress(raw.read(tag[325][k])),np.uint8).reshape(1024,1024)
                    v = np.where((row//1024==i)&(row<36000))[0]
                    u = np.where((col//1024==j)&(col<36000))[0]
                    classes[np.ix_(v,u)] = tile[np.ix_(row[v]%1024,col[u]%1024)]
if not classes.all():
    raise ValueError('Incomplete coverage')
print(np.unique(classes,return_counts=True))
# Fractional cover of trees, water and built-up areas in each 93.75 m cell.
def fraction(code):
    return np.rint((classes==code).reshape(512,12,512,12).mean(axis=(1,3))*255).astype(np.uint8)
Image.fromarray(np.stack([fraction(k) for k in [10,80,50]],axis=2)).save('public/atlas/qingdao-cover.png')

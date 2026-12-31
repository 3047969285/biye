"""Reduce Calders et al. TLS point clouds to connected branch paths and leaf anchors."""
import json
import sys
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse.csgraph import dijkstra

def paths(tree):
    with (Path(sys.argv[1])/f'wytham_winter_{tree}.ply').open('rb') as stream:
        header = iter(stream.readline,b'')
        lines = []
        for line in header:
            if line.strip()==b'end_header':
                break
            lines.append(line.strip())
        assert [l for l in lines if l.startswith(b'property')] == [b'property float '+k for k in [b'x',b'y',b'z']]
        cloud = np.fromfile(stream,'<f4').reshape(-1,3)
    cloud[:,2] -= cloud[:,2].min()
    cloud[:,:2] -= np.median(cloud[cloud[:,2]<.5,:2],axis=0)
    cloud /= cloud[:,2].max()
    nodes = np.unique(np.rint(cloud*45),axis=0)/45
    start = np.linalg.norm(nodes,axis=1).argmin()
    kd = cKDTree(nodes)
    graph = kd.sparse_distance_matrix(kd,.085,output_type='coo_matrix').tocsr()
    graph.data **= 1.55
    cost,prev = dijkstra(graph,indices=start,return_predecessors=True)
    # Maximin sampling retains isolated crown tips, including lateral branches.
    nearest = np.linalg.norm(nodes,axis=1)
    mask = np.isfinite(cost)&(nodes[:,2]>.36)
    edges = {}
    tips = []
    for i in range(82):
        k = np.where(mask,nearest,0).argmax()
        if nearest[k]<.055:
            break
        tips.append(k)
        nearest = np.minimum(nearest,np.linalg.norm(nodes-nodes[k],axis=1))
        while k!=start:
            parent = prev[k]
            edges[k] = edges.get(k,0)+1
            k = parent
    assert len(tips)>30
    keys = [start]+list(edges)
    lookup = {k:j for j,k in enumerate(keys)}
    return [[*np.rint(nodes[k,[0,2,1]]*1000).astype(int).tolist(),lookup.get(prev[k],-1),edges.get(k,0),int(k in tips)] for k in keys]

data={key:paths(key) for key in ['833','325','8138b']}
print({k:len(v) for k,v in data.items()})
Path('src/gridAtlas/wood.js').write_text('export default '+json.dumps(data,separators=(',',':'))+'\n')

"""Private BGE index. Only the owning Java process can access the pipe."""
import json
import base64
import re
import os
import sqlite3
import sys
from functools import lru_cache

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

os.umask(0o077)
os.makedirs("data", exist_ok=True)
tokenizer = Tokenizer.from_file("bge/tokenizer.json")
tokenizer.enable_padding()
tokenizer.enable_truncation(max_length=512)
opts = ort.SessionOptions()
opts.intra_op_num_threads = 2
opts.inter_op_num_threads = 1
session = ort.InferenceSession("bge/model_quantized.onnx", opts, providers=["CPUExecutionProvider"])
db = sqlite3.connect("data/bge-zh-v15.sqlite")
db.execute("pragma journal_mode=wal")
db.execute("""create table if not exists chunks(
    owner integer, doc text, seq integer, title text, body text, vector blob,
    primary key(owner,doc,seq))""")


db.execute("""create table if not exists manuals(
    owner integer, doc text, digest text, title text, pages integer, parts integer, skipped integer,
    primary key(owner,doc), unique(owner,digest))""")
db.execute("""create table if not exists pages(
    owner integer, doc text, first_seq integer, location text, content text, image blob,
    primary key(owner,doc,first_seq))""")


def source(owner, doc, seq):
    row = db.execute("""select c.title,c.body,p.location,p.content,p.image from chunks c join pages p
        on p.owner=c.owner and p.doc=c.doc and p.first_seq<=c.seq
        where c.owner=? and c.doc=? and c.seq=? order by p.first_seq desc limit 1""",
                     (owner, doc, seq-1)).fetchone()
    if not row:
        return {"missing": True}
    title, body, location, content, image = row
    return dict(title=title, body=body, location=location, content=content,
                image=base64.b64encode(image).decode() if image else "")


def encode(texts):
    batch = tokenizer.encode_batch(texts)
    fields = {"input_ids": "ids", "attention_mask": "attention_mask", "token_type_ids": "type_ids"}
    inputs = {node.name: np.asarray([getattr(item, fields[node.name]) for item in batch], dtype=np.int64)
              for node in session.get_inputs()}
    vectors = session.run(None, inputs)[0][:, 0, :]
    return vectors / np.maximum(np.linalg.norm(vectors, axis=1, keepdims=True), 1e-12)


@lru_cache(maxsize=128)
def query_vector(text):
    return encode(["为这个句子生成表示以用于检索相关文章：" + text])[0]


def update(owner, req):
    action = req["action"]
    with db:
        if action == "clear":
            db.execute("delete from chunks where owner=?", (owner,))
            db.execute("delete from pages where owner=?", (owner,))
            db.execute("delete from manuals where owner=?", (owner,))
        elif action == "delete":
            db.execute("delete from chunks where owner=? and doc=?", (owner, req["doc"]))
            db.execute("delete from pages where owner=? and doc=?", (owner, req["doc"]))
            db.execute("delete from manuals where owner=? and doc=?", (owner, req["doc"]))
        elif action == "add":
            parts = []
            text = req["text"].strip()
            for start in range(0, len(text), 320):
                parts.append(text[start:start+380])
                if start + 380 >= len(text):
                    break
            title = req["title"][:80]
            for i in range(0, len(parts), 8):
                vectors = encode([title + " " + part for part in parts[i:i+8]])
                db.executemany("insert into chunks values(?,?,?,?,?,?)",
                               [(owner, req["doc"], i+j, title, parts[i+j], v.tobytes())
                                for j, v in enumerate(vectors)])
        else:
            raise ValueError()
    return {}


def run(req):
    owner = req["owner"]
    if req["action"] == "source":
        return source(owner, req["doc"], req["seq"])
    if req["action"] == "manuals":
        rows = db.execute("select doc,title,pages,parts,skipped from manuals where owner=? order by rowid desc", (owner,))
        return {"items": [dict(id=d, title=t, pages=p, parts=n, skipped=k) for d,t,p,n,k in rows]}
    if req["action"] == "status":
        count = db.execute("select count(*) from chunks where owner=?", (owner,)).fetchone()[0]
        return {"chunks": count, "embeddingEnabled": True, "ragMode": "local_bge", "vectorStoreType": "BGE-small-zh-v1.5"}
    if req["action"] != "search":
        return update(owner, req)
    with db:
        db.execute("begin")
        return {"hits": search(owner, req["query"], req["limit"])}


def search(owner, question, limit):
    # One read snapshot, bounded shortlist and a single lookup for the text and page labels.
    query = query_vector(question)
    candidates = []
    cursor = db.execute("select rowid,vector from chunks where owner=?", (owner,))
    while rows := cursor.fetchmany(512):
        vectors = np.stack([np.frombuffer(row[1], dtype=np.float32) for row in rows])
        scores = vectors @ query
        candidates.extend((float(scores[j]), rows[j][0]) for j in scores.argsort()[-20:])
        candidates = sorted(candidates, reverse=True)[:20]
    if not candidates:
        return []
    scores = {key: score for score, key in candidates}
    marks = ",".join("?" for _ in scores)
    rows = db.execute(f"""select c.rowid,c.doc,c.seq,c.title,c.body,
        (select location from pages where owner=c.owner and doc=c.doc and first_seq<=c.seq
         order by first_seq desc limit 1) from chunks c where c.owner=? and c.rowid in ({marks})""",
                      (owner, *scores))
    terms = set(re.findall(r"[a-z]+[-_]?\d+[a-z0-9-]*", question.lower()))
    phrases = set(re.findall(r"(?=([一-鿿]{3}))", question))
    ranked = []
    for key, doc, seq, title, body, location in rows:
        score = scores[key]
        if score < (0.4 if terms else 0.55):
            continue
        if terms and not all(re.search(r"(?<![a-z0-9])" + re.escape(t) + r"(?![a-z0-9])",
                                       (title + " " + body).lower()) for t in terms):
            continue
        overlap = sum(word in body for word in phrases) / max(1, len(phrases))
        hit = dict(title=title, body=body, score=round(score,3), id=doc, seq=seq+1, location=location or "")
        ranked.append((score + overlap*0.18, hit))
    ranked.sort(key=lambda pair: pair[0], reverse=True)
    return [hit for rank, hit in ranked[:limit] if rank >= ranked[0][0] - 0.075]


if len(sys.argv) == 1:
    for line in sys.stdin:
        try:
            print(json.dumps(run(json.loads(line)), ensure_ascii=False), flush=True)
        except (ValueError, KeyError, sqlite3.Error, RuntimeError, TypeError):
            print('{"error":true}', flush=True)

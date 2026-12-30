"""Private BGE index. Only the owning Java process can access the pipe."""
import json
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
db.execute("""create table if not exists chunks(
    owner integer, doc text, seq integer, title text, body text, vector blob,
    primary key(owner,doc,seq))""")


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
        elif action == "delete":
            db.execute("delete from chunks where owner=? and doc=?", (owner, req["doc"]))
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
    if req["action"] == "status":
        count = db.execute("select count(*) from chunks where owner=?", (owner,)).fetchone()[0]
        return {"chunks": count, "embeddingEnabled": True, "ragMode": "local_bge", "vectorStoreType": "BGE-small-zh-v1.5"}
    if req["action"] != "search":
        return update(owner, req)
    query = query_vector(req["query"])
    candidates = []
    cursor = db.execute("select doc,seq,vector from chunks where owner=?", (owner,))
    while rows := cursor.fetchmany(512):
        vectors = np.stack([np.frombuffer(row[2], dtype=np.float32) for row in rows])
        scores = vectors @ query
        candidates.extend((float(scores[j]), *rows[j][:2]) for j in scores.argsort()[-req["limit"]:])
    result = []
    for score, doc, seq in sorted(candidates, reverse=True)[:req["limit"]]:
        if score < 0.55:
            continue
        title, body = db.execute("select title,body from chunks where owner=? and doc=? and seq=?",
                                 (owner, doc, seq)).fetchone()
        result.append({"title": title, "body": body, "score": round(score, 3), "id": doc, "seq": seq+1})
    return {"hits": result}


for line in sys.stdin:
    try:
        print(json.dumps(run(json.loads(line)), ensure_ascii=False), flush=True)
    except (ValueError, KeyError, sqlite3.Error, RuntimeError, TypeError):
        print('{"error":true}', flush=True)

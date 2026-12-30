"""Private BGE index. Only the owning Java process can access the pipe."""
import json
import base64
import re
import os
import sqlite3
import time
import unicodedata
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
# WAL mode changes require an exclusive lock even on the first empty DB.
for attempt in range(8):
    try:
        db.execute("pragma journal_mode=wal").fetchone()
        break
    except sqlite3.OperationalError as error:
        if "locked" not in str(error) or attempt == 7:
            raise
        time.sleep(0.025 * (attempt + 1))
db.execute("""create table if not exists chunks(
    owner integer, doc text, seq integer, title text, body text, vector blob,
    primary key(owner,doc,seq))""")


db.execute("""create table if not exists manuals(
    owner integer, doc text, digest text, title text, pages integer, parts integer, skipped integer,
    primary key(owner,doc), unique(owner,digest))""")
db.execute("""create table if not exists pages(
    owner integer, doc text, first_seq integer, location text, content text, image blob,
    primary key(owner,doc,first_seq))""")



db.executescript("""
create table if not exists manual_tags(
 owner integer,doc text,seq integer,model text,part text,family text,
 primary key(owner,doc,seq,model,part));
create index if not exists by_part on manual_tags(owner,part,model,doc,seq);
create index if not exists by_model on manual_tags(owner,model,part,doc,seq);
create table if not exists regions(
 owner integer,doc text,first_seq integer,boxes text,primary key(owner,doc,first_seq));
""")

# Model codes retain punctuation and voltage suffixes. A3 / B12 in sheets are cell addresses.
CODE = re.compile(r"(?<![A-Z0-9])(?:[A-Z]{1,12}[-_]?\d+[A-Z0-9]*|[A-Z]{2,12}-[A-Z0-9]*\d[A-Z0-9]*)(?:[./_-][A-Z0-9]+)*(?![A-Z0-9])")
FAMILIES = ("变压器 配电柜 风力发电机 发电机 输电铁塔 组合电器 电流互感器 避雷器 光伏组件 储能电池柜 断路器 隔离开关").split()
PARTS = """一次导杆 三柱铁芯 三相母排 主导体 插接触头 主断路器 主轴 轴承 仪表门 指示灯 偏航支承 储油柜 连管 光伏电池串
出线套管 出线电缆 二次端子箱 分接开关 分支开关 导轨 动静触头 喷口 叶片 变桨轴承 呼吸器 油管 塔筒 法兰 塔脚基础 增速齿轮箱
复合外套 夹件 拉杆 安装底座 定子 端部绕组 就地控制箱 悬垂绝缘子串 接线盒 引线 操作机构箱 操动机构 连杆 支撑底架 支架
机座 散热筋 机架 底座 机舱发电机 机舱罩 柜架 背板 格构塔身 横担 氧化锌阀片 油温表 检修梯 油箱 底架 泄漏电流监测器
测量铁芯 绕组 灭弧室 复合外套 电池管理单元 盆式绝缘子 端部金具 箱盖 密封法兰 绕组引线 绝缘支柱 绝缘背板 转轴 转子磁极
轮毂 整流罩 铝合金边框 防护门 百叶窗 隔离刀闸 顶部金属罩 高压套管 低压套管 散热器 电池簇 气室 端盖 轴承座 轴流风扇
套管安装法兰 绝缘伞裙 绝缘套 伞裙 接线端子 导电杆 铁芯 动触头 静触头 冷却风扇 绝缘子""".split()
ALIASES = {"高压侧套管": "高压套管", "低压侧套管": "低压套管", "油枕": "储油柜", "吸湿器": "呼吸器",
           "风电机组": "风力发电机", "风机叶片": "风力发电机叶片", "主变": "变压器", "齿轮箱": "增速齿轮箱",
           "高压瓷套管": "高压套管", "低压瓷套管": "低压套管", "BMS": "电池管理单元"}
PART_PATTERN = re.compile("|".join(sorted(set(PARTS), key=len, reverse=True)))


def normalize(value):
    text = unicodedata.normalize("NFKC", value).upper()
    return re.sub(r"\s*[-‐‑–—－/]\s*", lambda m: "/" if "/" in m[0] else "-", text)


def codes(value, sheet=False):
    value = normalize(value)
    if sheet:
        value = re.sub(r"(?m)(^| \| )[A-Z]{1,3}\d{1,5} (?=\S)", r"\1", value)
    # Codes printed on covers often identify the applicable standard, not the machine.
    value = re.sub(r"(?<![A-Z0-9])(?:IEC|ISO|IEEE|GB|DL|JB|NB|Q/GDW|EN)(?:/T)?\s*-?\s*\d+(?:[.-]\d+)*", " ", value)
    return {code for code in CODE.findall(value) if not re.fullmatch(r"IP\d{2}[A-Z]?", code)}


def identify(value):
    text = re.sub(r"\s+", "", normalize(value))
    for key, alias in ALIASES.items():
        text = text.replace(key, alias)
    family = next((f for f in FAMILIES if f in text), "")
    parts = set(PART_PATTERN.findall(text))
    for pair in ("高压套管", "低压套管", "出线套管"):
        if pair in text:
            parts.add(pair)
    return parts, family


def bind(owner, doc, title, chunks):
    sheet = title.lower().endswith((".xls", ".xlsx"))
    title = title.rsplit(".", 1)[0]
    title_parts, title_family = identify(title)
    title_codes = codes(title)
    models = [codes(chunk, sheet) for chunk in chunks]
    all_codes = title_codes.union(*models)
    common = next(iter(all_codes)) if len(all_codes) == 1 else ""
    rows = []
    for seq, body in enumerate(chunks):
        parts, family = identify(body)
        local = models[seq]
        model = common
        if len(all_codes) > 1:
            # Ambiguous paragraphs are never treated as model-independent evidence.
            model = next(iter(local)) if len(local) == 1 and not title_codes else "?"
        for part in parts or title_parts or {""}:
            rows.append((owner, doc, seq, model, part, title_family or family))
    db.executemany("insert or ignore into manual_tags values(?,?,?,?,?,?)", rows)


def migrate():
    # Rebuild derived tags only, retaining all documents, vectors and original citations.
    if db.execute("pragma user_version").fetchone()[0] < 3:
        with db:
            db.execute("delete from manual_tags")
            db.execute("pragma user_version=3")
    old = db.execute("""select m.owner,m.doc,m.title from manuals m where not exists
        (select 1 from manual_tags t where t.owner=m.owner and t.doc=m.doc)""").fetchall()
    for owner, doc, title in old:
        with db:
            chunks = db.execute("select body from chunks where owner=? and doc=? order by seq", (owner,doc))
            bind(owner, doc, title, [c[0] for c in chunks])


def related(owner, scope, ids_only=False):
    # The group is the binding key. A repeated mesh label alone cannot identify its parent.
    parts, _ = identify(scope["part"].split("·", 1)[0])
    if not parts:
        return []
    model = normalize(scope["model"]).strip()
    family = identify(scope["family"])[1] or scope["family"]
    marks = ",".join("?" for _ in parts)
    excluded = {"高压套管": "低压套管", "低压套管": "高压套管"}
    opposite = next((value for key,value in excluded.items() if key in parts), "")
    columns = "c.rowid,t.model" if ids_only else """c.rowid,t.model,c.doc,c.seq,c.title,c.body,
        (select location from pages where owner=c.owner and doc=c.doc and first_seq<=c.seq
        order by first_seq desc limit 1)"""
    return db.execute(f"""select distinct {columns} from manual_tags t
        join chunks c on c.owner=t.owner and c.doc=t.doc and c.seq=t.seq
        where t.owner=? and t.part in ({marks}) and t.model in ('',?) and t.model!='?'
        and (t.family='' or t.family=? or t.model!='')
        and not exists(select 1 from manual_tags x where x.owner=t.owner and x.doc=t.doc
            and x.seq=t.seq and x.part=? and t.part not in ('高压套管','低压套管'))
        order by t.model desc,c.doc,c.seq""", (owner,*parts,model,family,opposite)).fetchall()


def focus(body, question):
    query = re.sub(r"\s+", "", question.lower())
    pairs = set(zip(query, query[1:]))
    best = (-1, 0, len(body))
    for match in re.finditer(r"[^。！？\n]+[。！？]?", body):
        line = re.sub(r"\s+", "", match[0].lower())
        score = len(pairs.intersection(zip(line, line[1:])))
        if score > max(0, best[0]):
            best = (score, match.start(), match.end())
    return {"start": best[1], "end": best[2]}


def links(owner, scope):
    docs = {}
    child = scope["part"].partition("·")[2].strip()
    matches = related(owner, scope)
    if child:
        matches.sort(key=lambda row: (not row[1], child not in row[5]))
    for _, model, doc, seq, title, body, location in matches:
        if doc in docs:
            continue
        docs[doc] = dict(id=doc, seq=seq+1, label=f"《{title}》{location}", model=model,
                         **focus(body, scope["part"]))
    return {"items": list(docs.values())}


def list_manuals(owner):
    rows = db.execute("""select m.doc,m.title,m.pages,m.parts,m.skipped,
        group_concat(distinct case when t.model='?' and t.part='' then null else nullif(t.model,'') end),
        group_concat(distinct nullif(t.part,'')) from manuals m left join manual_tags t on t.owner=m.owner and t.doc=m.doc
        where m.owner=? group by m.doc order by m.rowid desc""", (owner,))
    return {"items": [dict(id=d, title=t, pages=p, parts=n, skipped=k, models=m or "", components=c or "")
                      for d,t,p,n,k,m,c in rows]}


if len(sys.argv) == 1:
    migrate()


def ocr(image, boxes):
    if sys.platform != "darwin":
        return ""
    try:
        import Vision
        from Foundation import NSData, NSDictionary
        request = Vision.VNRecognizeTextRequest.alloc().init()
        request.setRecognitionLanguages_(["zh-Hans", "en-US"])
        request.setRecognitionLevel_(Vision.VNRequestTextRecognitionLevelAccurate)
        data = NSData.dataWithBytes_length_(image, len(image))
        handler = Vision.VNImageRequestHandler.alloc().initWithData_options_(data, NSDictionary.dictionary())
        ok, _ = handler.performRequests_error_([request], None)
        if ok:
            lines = []
            for observation in request.results():
                if observation.topCandidates_(1):
                    value = str(observation.topCandidates_(1)[0].string())
                    (x,y),(w,h) = observation.boundingBox()
                    boxes.append([value,x,1-y-h,w,h])
                    lines.append(value)
            return "\n".join(lines)
    except (ImportError, AttributeError, ValueError, RuntimeError, TypeError):
        pass
    return ""


def source(owner, doc, seq):
    row = db.execute("""select c.title,c.body,p.location,p.content,p.image,p.first_seq from chunks c join pages p
        on p.owner=c.owner and p.doc=c.doc and p.first_seq<=c.seq
        where c.owner=? and c.doc=? and c.seq=? order by p.first_seq desc limit 1""",
                     (owner, doc, seq-1)).fetchone()
    if not row:
        return {"missing": True}
    title, body, location, content, image, first = row
    geometry = db.execute("select boxes from regions where owner=? and doc=? and first_seq=?",
                          (owner,doc,first)).fetchone()
    if image and not geometry and sys.platform == "darwin":
        # Legacy documents retain page images but no text positions. Resolve only the requested page.
        boxes = []
        ocr(image, boxes)
        geometry = (json.dumps(boxes, ensure_ascii=False),)
        if boxes:
            with db:
                db.execute("insert or ignore into regions values(?,?,?,?)", (owner,doc,first,geometry[0]))
    return dict(title=title, body=body, location=location, content=content,
                boxes=json.loads(geometry[0]) if geometry else [], offset=(seq-1-first)*320,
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
            db.execute("delete from manual_tags where owner=?", (owner,))
            db.execute("delete from regions where owner=?", (owner,))
        elif action == "delete":
            db.execute("delete from chunks where owner=? and doc=?", (owner, req["doc"]))
            db.execute("delete from pages where owner=? and doc=?", (owner, req["doc"]))
            db.execute("delete from manuals where owner=? and doc=?", (owner, req["doc"]))
            db.execute("delete from manual_tags where owner=? and doc=?", (owner, req["doc"]))
            db.execute("delete from regions where owner=? and doc=?", (owner, req["doc"]))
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
        return list_manuals(owner)
    if req["action"] == "related":
        return links(owner, req["scope"])
    if req["action"] == "status":
        count = db.execute("select count(*) from chunks where owner=?", (owner,)).fetchone()[0]
        return {"chunks": count, "embeddingEnabled": True, "ragMode": "local_bge", "vectorStoreType": "BGE-small-zh-v1.5"}
    if req["action"] != "search":
        return update(owner, req)
    with db:
        db.execute("begin")
        return {"hits": search(owner, req["query"], req["limit"], req.get("scope"))}


def pool(owner, scope, terms, question):
    # Filter by the indexed part and full model code before picking the nearest vectors.
    if scope:
        return dict(related(owner, scope, ids_only=True))
    if not terms:
        return None
    parts, _ = identify(question)
    if len(terms) > 16:
        return {}
    part_filter = "and t.part in (" + ",".join("?" for _ in parts) + ")" if parts else ""
    models = ",".join("?" for _ in terms)
    rows = db.execute(f"""select c.rowid,t.model from manual_tags t join chunks c
        on c.owner=t.owner and c.doc=t.doc and c.seq=t.seq
        where t.owner=? and t.model in ({models}) {part_filter}""", (owner,*terms,*parts))
    return dict(rows)


def shortlist(owner, allowed, query):
    if allowed is None:
        cursor = db.execute("select rowid,vector from chunks where owner=?", (owner,))
    else:
        cursor = db.execute("""select rowid,vector from chunks c where c.owner=?
            and (not exists(select 1 from manuals m where m.owner=c.owner and m.doc=c.doc)
            or c.rowid in (select value from json_each(?)))""", (owner, json.dumps(list(allowed))))
    candidates = []
    while rows := cursor.fetchmany(512):
        vectors = np.stack([np.frombuffer(row[1], dtype=np.float32) for row in rows])
        scores = vectors @ query
        candidates.extend((float(scores[j]), rows[j][0]) for j in scores.argsort()[-20:])
        candidates = sorted(candidates, reverse=True)[:20]
    return {key: score for score,key in candidates}


def search(owner, question, limit, scope=None):
    # One read snapshot, bounded shortlist and a single lookup for the text and page labels.
    query = query_vector(question)
    terms = codes(question)
    allowed = pool(owner, scope, terms, question)
    scores = shortlist(owner, allowed, query)
    if not scores:
        return []
    allowed = allowed or {}
    marks = ",".join("?" for _ in scores)
    rows = db.execute(f"""select c.rowid,c.doc,c.seq,c.title,c.body,
        (select location from pages where owner=c.owner and doc=c.doc and first_seq<=c.seq
         order by first_seq desc limit 1) from chunks c where c.owner=? and c.rowid in ({marks})""",
                      (owner, *scores))
    phrases = set(re.findall(r"(?=([一-鿿]{3}))", question))
    ranked = []
    for key, doc, seq, title, body, location in rows:
        score = scores[key]
        if score < (0.40 if terms else 0.55):
            continue
        known = codes(title.rsplit(".",1)[0]) | codes(body, title.lower().endswith((".xls", ".xlsx")))
        if allowed.get(key):
            known.add(allowed[key])
        if terms and not terms.issubset(known):
            continue
        if scope and known and normalize(scope["model"]) not in known:
            continue
        overlap = sum(word in body for word in phrases) / max(1, len(phrases))
        hit = dict(title=title, body=body, score=round(score,3), id=doc, seq=seq+1,
                   location=location or "", **focus(body, question))
        ranked.append((score + overlap*0.18 + (0.10 if allowed.get(key) else 0), hit))
    ranked.sort(key=lambda pair: pair[0], reverse=True)
    return [hit for rank, hit in ranked[:limit] if rank >= ranked[0][0] - 0.075]


if len(sys.argv) == 1:
    for line in sys.stdin:
        try:
            print(json.dumps(run(json.loads(line)), ensure_ascii=False), flush=True)
        except (ValueError, KeyError, sqlite3.Error, RuntimeError, TypeError):
            print('{"error":true}', flush=True)

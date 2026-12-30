"""Appended to grid_index.py in a dedicated, short-lived importer."""
from pathlib import Path
import hashlib
import io
import subprocess
import tempfile
import shutil
import zipfile


def check_archive(path):
    with zipfile.ZipFile(path) as archive:
        entries = archive.infolist()
        if len(entries) > 5000 or sum(entry.file_size for entry in entries) > 64000000:
            raise ValueError("压缩包展开后过大")
        main = "word/document.xml" if path.suffix == ".docx" else "xl/workbook.xml"
        if main not in archive.namelist():
            raise ValueError("文件内容与扩展名不符")
        if any("vbaproject" in e.filename.lower() for e in entries):
            raise ValueError("不接受含宏的文档")


def convert_word(path):
    if path.suffix == ".docx":
        check_archive(path)
    profile = path.parent / "profile"
    user = profile / "user"
    user.mkdir(parents=True)
    (user / "registrymodifications.xcu").write_text(
        '<oor:items xmlns:oor="http://openoffice.org/2001/registry">'
        '<item oor:path="/org.openoffice.Office.Common/Security/Scripting">'
        '<prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop>'
        '<prop oor:name="DisableMacrosExecution" oor:op="fuse"><value>true</value></prop>'
        '</item></oor:items>', encoding="utf-8")
    env = dict(os.environ, HOME=str(profile))
    app = shutil.which("soffice")
    if not app:
        raise ValueError("请先将 LibreOffice 的 soffice 加入服务 PATH")
    if sys.platform == "darwin":
        fonts = profile / "fonts"
        fonts.mkdir()
        for font in ("STHeiti Light.ttc", "Supplemental/Arial.ttf"):
            target = Path("/System/Library/Fonts") / font
            if target.exists():
                (fonts / target.name).symlink_to(target)
        config = profile / "fonts.conf"
        config.write_text(f"<fontconfig><dir>{fonts}</dir><cachedir>{profile}/cache</cachedir></fontconfig>")
        env["FONTCONFIG_FILE"] = str(config)
        env["TMPDIR"] = str(profile)
        policy = "(version 1)(allow default)(deny network*)(deny file-write* (require-not (subpath (param \"TMP\"))))"
        runtime = Path(app).resolve().parent
        if runtime.name == "override":
            runtime = runtime.parent.parent
        policy += '(deny file-read-data (require-all (require-any (subpath "/Users") (subpath "/Volumes"))'
        policy += ' (require-not (subpath (param "APP"))) (require-not (subpath (param "TMP")))))'
        command = ["sandbox-exec", "-D", f"TMP={path.parent}", "-D", f"APP={runtime}", "-p", policy, app]
    elif sys.platform == "linux" and shutil.which("bwrap"):
        command = ["bwrap", "--unshare-all", "--die-with-parent", "--new-session",
                   "--ro-bind", "/usr", "/usr", "--proc", "/proc", "--dev", "/dev", "--tmpfs", "/tmp"]
        for root in ("/lib", "/lib64", "/bin", "/etc/fonts", "/etc/ld.so.cache"):
            if Path(root).exists():
                command.extend(["--ro-bind", root, root])
        command.extend(["--bind", str(path.parent), str(path.parent), "--chdir", str(path.parent), app])
    else:
        raise ValueError("未配置 Word 转换沙箱，请转为 PDF 后上传")
    try:
        subprocess.run(command + [ "-env:UserInstallation=" + profile.as_uri(), "--headless",
                        "--norestore", "--convert-to", "pdf:writer_pdf_Export", "--outdir",
                        str(path.parent), str(path)], env=env, cwd=path.parent, timeout=40, check=True, stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL)
    except FileNotFoundError:
        raise ValueError("请先将 LibreOffice 的 soffice 加入服务 PATH") from None
    output = path.with_suffix(".pdf")
    if not output.exists() or output.stat().st_size > 64000000:
        raise ValueError("Word 排版失败，请检查文件或改用 PDF")
    return output


def rectangles(page, text_page):
    # PDFium rectangles use bottom-left coordinates. Convert to normalized image coordinates.
    left, bottom, right, top = page.get_bbox()
    width, height = right-left, top-bottom
    boxes = []
    for i in range(min(text_page.count_rects(), 1200)):
        x1, y1, x2, y2 = text_page.get_rect(i)
        text = text_page.get_text_bounded(x1,y1,x2,y2).strip()
        if not text or x2 <= x1 or y2 <= y1:
            continue
        x,y,w,h = (x1-left)/width, (top-y2)/height, (x2-x1)/width, (y2-y1)/height
        for _ in range(page.get_rotation() // 90):
            x,y,w,h = 1-y-h,x,h,w
        boxes.append([text[:1000],x,y,w,h])
    return boxes


def pdf_pages(path):
    import pypdfium2 as pdf
    word = path.suffix != ".pdf"
    with pdf.PdfDocument(convert_word(path) if word else path) as document:
        if len(document) > 300:
            raise ValueError("文件超过 300 页，请分册上传")
        for i in range(len(document)):
            page = document[i]
            text_page = page.get_textpage()
            boxes = rectangles(page, text_page)
            text = text_page.get_text_bounded().strip().replace("\r\n", "\n")
            width, height = page.get_size()
            scanned = any(abs((x2-x1)*(y2-y1)) > width*height*0.45 for x1,y1,x2,y2 in
                          (item.get_bounds() for item in page.get_objects(filter=[pdf.raw.FPDF_PAGEOBJ_IMAGE])))
            bitmap = page.render(scale=min(3, 1550 / max(page.get_size())))
            data = io.BytesIO()
            bitmap.to_pil().convert("RGB").save(data, "JPEG", quality=83)
            image = data.getvalue()
            bitmap.close()
            page.close()
            label = ("Word 预览" if word else "") + f"第{i+1}页"
            if not text or scanned:
                recognized = ocr(image, boxes)
                if recognized:
                    text = "\n".join(dict.fromkeys((text + "\n" + recognized).strip().splitlines()))
                    label += " · OCR"
                elif scanned and text:
                    label += " · 图片未识别"
            yield label, text, image, boxes


def sheets(path):
    if path.suffix == ".xlsx":
        check_archive(path)
        from openpyxl import load_workbook
        book = load_workbook(path, read_only=True, data_only=True, keep_links=False)
        try:
            for sheet in book:
                if sheet.sheet_state == "visible":
                    if (sheet.max_column or 0) > 256 or (sheet.max_row or 0) > 50000:
                        raise ValueError("单表超过 256 列或 50000 行")
                    yield sheet.title, sheet.values
        finally:
            book.close()
    else:
        import xlrd
        with xlrd.open_workbook(path, on_demand=True) as book:
            for sheet in book.sheets():
                if not sheet.visibility:
                    yield sheet.name, (sheet.row_values(i) for i in range(sheet.nrows))


def excel_pages(path):
    from openpyxl.utils import get_column_letter
    for name, rows in sheets(path):
        header = ""
        for n, row in enumerate(rows, 1):
            if n > 50000 or len(row) > 256:
                raise ValueError("单表超过 256 列或 50000 行")
            cells = [f"{get_column_letter(j)}{n} {value}" for j, value in enumerate(row, 1)
                     if value is not None and str(value).strip()]
            if not cells:
                continue
            line = " | ".join(cells)
            if not header:
                header = line
                first = n
                continue
            yield f"{name} · 第{n}行", header[:150] + "\n" + line, (header + "\n" + line)
        if header:
            yield f"{name} · 第{first}行", header, header


def collect(path):
    is_sheet = path.suffix in (".xls", ".xlsx")
    pages = excel_pages(path) if is_sheet else pdf_pages(path)
    chunks, snapshots = [], []
    size = skipped = 0
    geometry = []
    for label, text, preview, *coords in pages:
        if not text.strip():
            skipped += 1
            continue
        if label.endswith("图片未识别"):
            skipped += 1
        size += len(preview)
        if size > 64000000 or len(text) > 100000:
            raise ValueError("预览或单页内容过大，请分册上传")
        content, image = (preview, None) if is_sheet else (text, preview)
        if coords:
            geometry.append((len(chunks),json.dumps(coords[0],ensure_ascii=False)))
        snapshots.append((len(chunks), label, content, image))
        for start in range(0, len(text), 320):
            chunks.append(text[start:start+380])
            if len(chunks) > 3000:
                raise ValueError("文件超过 3000 个检索片段，请分册上传")
            if start + 380 >= len(text):
                break
    if not chunks:
        raise ValueError("没有识别出文字，请检查扫描质量或先进行 OCR")
    return chunks, snapshots, skipped, geometry


def ingest(req):
    owner, doc, title = req["owner"], req["doc"], req["title"]
    raw = sys.stdin.buffer.read(10485761)
    magic = {"pdf": b"%PDF-", "doc": b"\xd0\xcf\x11\xe0", "xls": b"\xd0\xcf\x11\xe0",
             "docx": b"PK\x03\x04", "xlsx": b"PK\x03\x04"}
    if not raw.startswith(magic[req["ext"]]):
        raise ValueError("文件内容与扩展名不符")
    digest = hashlib.sha256(raw).hexdigest()
    prior = db.execute("select doc,pages,parts,skipped from manuals where owner=? and digest=?",
                       (owner,digest)).fetchone()
    if prior:
        return dict(id=prior[0], pages=prior[1], parts=prior[2], skipped=prior[3], duplicate=True)
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder).resolve() / ("manual." + req["ext"])
        path.write_bytes(raw)
        chunks, snapshots, skipped, geometry = collect(path)
    vectors = []
    for start in range(0, len(chunks), 8):
        batch = chunks[start:start+8]
        vectors.extend(v.tobytes() for v in encode([title + " " + part for part in batch]))
    with db:
        db.execute("insert into manuals values(?,?,?,?,?,?,?)",
                   (owner,doc,digest,title,len(snapshots),len(chunks),skipped))
        bind(owner, doc, title, chunks)
        db.executemany("insert into regions values(?,?,?,?)", ((owner, doc, *row) for row in geometry))
        db.executemany("insert into pages values(?,?,?,?,?,?)",
                       ((owner,doc,*row) for row in snapshots))
        db.executemany("insert into chunks values(?,?,?,?,?,?)",
                       ((owner,doc,n,title,body,vectors[n]) for n,body in enumerate(chunks)))
    return dict(id=doc, pages=len(snapshots), parts=len(chunks), skipped=skipped, duplicate=False)


try:
    print(json.dumps(ingest(json.loads(sys.stdin.buffer.readline()))))
except ValueError as error:
    print(json.dumps(dict(failure=str(error) if str(error)[:1] in "文单压不预没有请W未" else "文件无法解析")))
except Exception:
    print(json.dumps(dict(failure="解析失败，请确认格式正确、未加密且文件完整")))

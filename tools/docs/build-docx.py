#!/usr/bin/env python3
"""
tools/docs/build-docx.py — генератор и экстрактор Word-документов (.docx)
для живых спецификаций «Колдовство v2.0» (без внешних зависимостей).

Режимы:
  python3 tools/docs/build-docx.py --import-all
      Конвертирует загруженные .txt из Google Docs в структурированный Markdown
      в docs/v2-specs/ и собирает из них оформленные .docx файлы Word.

  python3 tools/docs/build-docx.py --build
      Пересобирает все .docx файлы в docs/v2-specs/ из актуальных .md исходников.

  python3 tools/docs/build-docx.py --extract <path/to/file.docx>
      Извлекает текст и таблицы из отредактированного Word-файла (.docx) в Markdown.

  python3 tools/docs/build-docx.py --check
      Проверяет валидность ZIP/OOXML и полноту заголовков и таблиц в .docx файлах.
"""

from __future__ import annotations

import datetime
import os
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parents[2]
SPECS_DIR = ROOT / "docs" / "v2-specs"

DOCS_MANIFEST = [
    {
        "slug": "koldovstvo-unified-tz-v2.0",
        "md": SPECS_DIR / "koldovstvo-unified-tz-v2.0.md",
        "docx": SPECS_DIR / "Колдовство — Единое ТЗ v2.0.docx",
        "gdocs_src": Path("/home/antigravity/upload/Колдовство_—_Единое_ТЗ_v2.0_(Мастер-спецификация_для_ИИ-разработки).txt"),
        "title": "Колдовство — Единое ТЗ v2.0 (Мастер-спецификация для ИИ-разработки)",
    },
    {
        "slug": "koldovstvo-art-tz-prompts-narrative-v2.0",
        "md": SPECS_DIR / "koldovstvo-art-tz-prompts-narrative-v2.0.md",
        "docx": SPECS_DIR / "Колдовство — Арт-ТЗ, промпт-пак и нарратив v2.0.docx",
        "gdocs_src": Path("/home/antigravity/upload/Колдовство_—_Арт-ТЗ,_промпт-пак_и_нарратив_v2.0_(для_ChatGPT_и_Claude_Code).txt"),
        "title": "Колдовство — Арт-ТЗ, промпт-пак и нарратив v2.0 (для ChatGPT и Claude Code)",
    },
]

# Точное число колонок для каждой таблицы из экспорта Google Docs (по паре первых заголовков)
TABLE_COL_RULES: list[tuple[tuple[str, str], int]] = [
    (("Файл", "Назначение"), 3),
    (("Файл", "Объект"), 5),
    (("Префикс", "Фамильяр"), 5),
    (("Что есть в povelitel-tayn", "Решение для v2.0"), 3),
    (("ID", "Фамильяр"), 6),
    (("«Пас» на цели", "Заклинание героя"), 4),
    (("ID", "Зелье"), 5),
    (("Звезда", "Осколки (Базовый / Мифический)"), 4),
    (("Категория", "Ценовой ряд"), 4),
    (("ID", "Боец"), 10),
    (("ID", "Стихия"), 6),
    (("ID", "Враг"), 8),
    (("Локация", "Бесплатный урожай (1 цикл = 12 ч)"), 4),
    (("Ранг (переход)", "Прибавка за 6 слотов"), 5),
    (("ID", "Название"), 6),
    (("ID", "Амулет"), 5),
    (("Место", "Ежедневно в 20:00 (Арена)"), 3),
    (("SKU", "Название"), 5),
    (("Уровень", "Очки (₽)"), 3),
]

RE_H1 = re.compile(r"^(Раздел\s+\d+\.|Приложение\s+[А-ЯA-Z]\.)")
RE_H2 = re.compile(r"^(\d+\.\d+\.|[А-Я]\.\d+\.)\s+")
RE_SUBHEAD = re.compile(
    r"^(Сцена\s+\d+\s+—|Готовые промпты|Новые промпты|Активные заклинания главного героя|"
    r"Каталог SKU магазина|Пороги Статуса Архимага|Серверные правила обновления локаций:|"
    r"Две карточки выбора на экране|Финал главы|Правила подачи текста во всей игре:)"
)


def detect_table_cols(cells: list[str]) -> int:
    if len(cells) >= 2:
        pair = (cells[0], cells[1])
        for rule_pair, cols in TABLE_COL_RULES:
            if pair == rule_pair and len(cells) % cols == 0:
                return cols
    # Fallback: подбираем делитель из 3..10
    for cols in (5, 4, 3, 6, 8, 10):
        if len(cells) % cols == 0 and len(cells) // cols >= 2:
            return cols
    return 1


def md_escape_cell(text: str) -> str:
    return text.replace("|", "\\|").strip()


def format_heading_or_line(line: str, is_first_title: bool = False) -> str:
    s = line.strip()
    if not s:
        return ""
    if is_first_title:
        return f"# {s}"
    if RE_H1.match(s):
        return f"## {s}"
    if RE_H2.match(s):
        return f"### {s}"
    if s.startswith("* "):
        return "- " + s[2:]
    if re.match(r"^\s+\*\s+", line):
        return "  - " + s[2:]
    if re.match(r"^\s+\d+\.\s+", line):
        return s
    return s


def import_gdocs_txt_to_md(src_path: Path, out_md: Path) -> dict:
    raw = src_path.read_text(encoding="utf-8-sig")
    lines = raw.splitlines()
    out: list[str] = []
    i = 0
    in_code = False
    tables_count = 0

    while i < len(lines):
        line = lines[i]

        # Блоки кода Google Docs (\uec03 ... \uec02)
        if "\uec03" in line:
            cleaned = line.replace("\uec03", "").strip()
            out.append("")
            out.append("```json")
            if cleaned:
                out.append(cleaned)
            in_code = True
            i += 1
            continue
        if in_code:
            if "\uec02" in line:
                cleaned = line.replace("\uec02", "")
                if cleaned.strip():
                    out.append(cleaned)
                out.append("```")
                out.append("")
                in_code = False
            else:
                out.append(line)
            i += 1
            continue

        # Таблицы Google Docs: 1-я ячейка без \t, далее все ячейки начинаются с \t;
        # последняя строка с \t — текст/заголовок сразу после таблицы (или пустая строка).
        if (
            i + 1 < len(lines)
            and not line.startswith("\t")
            and line.strip()
            and lines[i + 1].startswith("\t")
        ):
            j = i + 1
            while j < len(lines) and lines[j].startswith("\t"):
                j += 1
            raw_cells = [line.strip()] + [lines[k][1:].strip() for k in range(i + 1, j)]
            tail = raw_cells[-1]
            table_cells = raw_cells[:-1]
            cols = detect_table_cols(table_cells)
            if cols > 1 and len(table_cells) % cols == 0:
                rows = [table_cells[r : r + cols] for r in range(0, len(table_cells), cols)]
                out.append("")
                out.append("| " + " | ".join(md_escape_cell(c) for c in rows[0]) + " |")
                out.append("| " + " | ".join("---" for _ in rows[0]) + " |")
                for row in rows[1:]:
                    out.append("| " + " | ".join(md_escape_cell(c) for c in row) + " |")
                out.append("")
                tables_count += 1
            else:
                for c in table_cells:
                    if c:
                        out.append(c)

            if tail:
                out.append(format_heading_or_line(tail, is_first_title=False))
                out.append("")
            i = j
            continue

        s = line.strip()
        if not s:
            if out and out[-1] != "":
                out.append("")
            i += 1
            continue

        # Выделяем готовые промпты BASE_STYLE в аккуратные блоки кода для копирования в ChatGPT
        if s.startswith("Highly detailed hand-painted 2D fantasy RPG") or s.startswith("[BASE_STYLE]."):
            out.append("")
            out.append("```text")
            out.append(s)
            out.append("```")
            out.append("")
            i += 1
            continue

        formatted = format_heading_or_line(line, is_first_title=(i == 0))
        if formatted.startswith("#"):
            if out and out[-1] != "":
                out.append("")
            out.append(formatted)
            out.append("")
        else:
            out.append(formatted)
        i += 1

    # Сжимаем подряд идущие пустые строки
    final_lines: list[str] = []
    for ln in out:
        if ln == "" and (not final_lines or final_lines[-1] == ""):
            continue
        final_lines.append(ln)

    out_md.parent.mkdir(parents=True, exist_ok=True)
    out_md.write_text("\n".join(final_lines).strip() + "\n", encoding="utf-8")
    return {"tables": tables_count, "lines": len(final_lines)}


# ---------------------------------------------------------------------------
# Генератор валидного Microsoft Word OOXML (.docx) без внешних библиотек
# ---------------------------------------------------------------------------

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"

CONTENT_TYPES_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>
"""

ROOT_RELS_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>
"""

DOC_RELS_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>
</Relationships>
"""

STYLES_XML = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="{W_NS}">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
        <w:color w:val="1F140E"/>
        <w:sz w:val="21"/>
        <w:szCs w:val="21"/>
        <w:lang w:val="ru-RU"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:after="100" w:line="264" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>

  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>

  <w:style w:type="paragraph" w:styleId="Title">
    <w:name w:val="Title"/>
    <w:basedOn w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="0" w:after="160"/>
      <w:pBdr><w:bottom w:val="single" w:sz="12" w:space="6" w:color="C87A42"/></w:pBdr>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:color w:val="2F5252"/>
      <w:sz w:val="36"/>
      <w:szCs w:val="36"/>
    </w:rPr>
  </w:style>

  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="280" w:after="110"/>
      <w:pBdr><w:bottom w:val="single" w:sz="6" w:space="3" w:color="D4A44C"/></w:pBdr>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:color w:val="2F5252"/>
      <w:sz w:val="28"/>
      <w:szCs w:val="28"/>
    </w:rPr>
  </w:style>

  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="200" w:after="80"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:color w:val="7D3243"/>
      <w:sz w:val="24"/>
      <w:szCs w:val="24"/>
    </w:rPr>
  </w:style>

  <w:style w:type="paragraph" w:styleId="Heading3">
    <w:name w:val="heading 3"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="140" w:after="60"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:color w:val="3B2316"/>
      <w:sz w:val="22"/>
      <w:szCs w:val="22"/>
    </w:rPr>
  </w:style>

  <w:style w:type="paragraph" w:styleId="CodeBlock">
    <w:name w:val="Code Block"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:shd w:val="clear" w:color="auto" w:fill="F6F1E7"/>
      <w:pBdr>
        <w:left w:val="single" w:sz="18" w:space="8" w:color="C87A42"/>
        <w:top w:val="single" w:sz="4" w:space="4" w:color="E2D5BE"/>
        <w:bottom w:val="single" w:sz="4" w:space="4" w:color="E2D5BE"/>
        <w:right w:val="single" w:sz="4" w:space="8" w:color="E2D5BE"/>
      </w:pBdr>
      <w:ind w:left="140" w:right="140"/>
      <w:spacing w:before="40" w:after="40" w:line="230" w:lineRule="auto"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>
      <w:color w:val="26160E"/>
      <w:sz w:val="17"/>
      <w:szCs w:val="17"/>
    </w:rPr>
  </w:style>
</w:styles>
"""

NUMBERING_XML = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="{W_NS}">
  <w:abstractNum w:abstractNumId="0">
    <w:lvl w:ilvl="0">
      <w:start w:val="1"/>
      <w:numFmt w:val="bullet"/>
      <w:lvlText w:val="•"/>
      <w:lvlJc w:val="left"/>
      <w:pPr><w:ind w:left="380" w:hanging="200"/></w:pPr>
    </w:lvl>
    <w:lvl w:ilvl="1">
      <w:start w:val="1"/>
      <w:numFmt w:val="bullet"/>
      <w:lvlText w:val="◦"/>
      <w:lvlJc w:val="left"/>
      <w:pPr><w:ind w:left="720" w:hanging="200"/></w:pPr>
    </w:lvl>
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="1">
    <w:lvl w:ilvl="0">
      <w:start w:val="1"/>
      <w:numFmt w:val="decimal"/>
      <w:lvlText w:val="%1."/>
      <w:lvlJc w:val="left"/>
      <w:pPr><w:ind w:left="420" w:hanging="240"/></w:pPr>
    </w:lvl>
  </w:abstractNum>
  <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
  <w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>
</w:numbering>
"""

APP_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
  <Application>Koldovstvo v2.0 Docx Builder</Application>
</Properties>
"""


def core_xml(title: str) -> str:
    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
  xmlns:dc="http://purl.org/dc/elements/1.1/"
  xmlns:dcterms="http://purl.org/dc/terms/"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>{escape(title)}</dc:title>
  <dc:creator>Колдовство v2.0</dc:creator>
  <dcterms:created xsi:type="dcterms:W3CDTF">{now}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">{now}</dcterms:modified>
</cp:coreProperties>
"""


INLINE_TOKEN_RE = re.compile(r"(\*\*[^*]+\*\*|`[^`]+`)")


def render_inline_runs(text: str, *, bold_all: bool = False, color: str | None = None, size: int | None = None) -> str:
    # Мягко выделяем жирным ведущий ярлык «Ключ: » в списках
    if not bold_all and "**" not in text:
        m = re.match(r"^([^:]{2,56}:)(\s+)(.+)$", text)
        if m and not m.group(1).startswith("http"):
            text = f"**{m.group(1)}**{m.group(2)}{m.group(3)}"

    parts = INLINE_TOKEN_RE.split(text)
    out: list[str] = []
    for part in parts:
        if not part:
            continue
        is_bold = bold_all
        is_code = False
        content = part
        if part.startswith("**") and part.endswith("**") and len(part) > 4:
            is_bold = True
            content = part[2:-2]
        elif part.startswith("`") and part.endswith("`") and len(part) > 2:
            is_code = True
            content = part[1:-1]

        rpr_bits: list[str] = []
        if is_bold:
            rpr_bits.append("<w:b/>")
        if is_code:
            rpr_bits.append('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>')
            rpr_bits.append('<w:shd w:val="clear" w:color="auto" w:fill="EFE7D8"/>')
        if color:
            rpr_bits.append(f'<w:color w:val="{color}"/>')
        if size:
            rpr_bits.append(f'<w:sz w:val="{size}"/><w:szCs w:val="{size}"/>')

        rpr = f"<w:rPr>{''.join(rpr_bits)}</w:rPr>" if rpr_bits else ""
        out.append(f'<w:r>{rpr}<w:t xml:space="preserve">{escape(content)}</w:t></w:r>')
    return "".join(out) or "<w:r><w:t/></w:r>"


def p_xml(text: str, *, style: str | None = None, num_id: int | None = None, ilvl: int = 0) -> str:
    ppr_bits: list[str] = []
    if style:
        ppr_bits.append(f'<w:pStyle w:val="{style}"/>')
    if num_id is not None:
        ppr_bits.append(f'<w:numPr><w:ilvl w:val="{ilvl}"/><w:numId w:val="{num_id}"/></w:numPr>')
        ppr_bits.append('<w:spacing w:after="65" w:line="252" w:lineRule="auto"/>')
    ppr = f"<w:pPr>{''.join(ppr_bits)}</w:pPr>" if ppr_bits else ""
    if style == "CodeBlock":
        runs = f'<w:r><w:t xml:space="preserve">{escape(text)}</w:t></w:r>'
    elif style in ("Title", "Heading1", "Heading2", "Heading3"):
        runs = f'<w:r><w:t xml:space="preserve">{escape(text)}</w:t></w:r>'
    else:
        runs = render_inline_runs(text)
    return f"<w:p>{ppr}{runs}</w:p>"


def table_xml(rows: list[list[str]]) -> str:
    if not rows:
        return ""
    ncols = max(len(r) for r in rows)
    page_w = 9866
    col_w = max(700, page_w // max(1, ncols))
    grid = "".join(f'<w:gridCol w:w="{col_w}"/>' for _ in range(ncols))

    tbl_pr = f"""<w:tblPr>
      <w:tblW w:w="{page_w}" w:type="dxa"/>
      <w:tblLayout w:type="autofit"/>
      <w:tblBorders>
        <w:top w:val="single" w:sz="6" w:space="0" w:color="BFA988"/>
        <w:left w:val="single" w:sz="4" w:space="0" w:color="D2C2A6"/>
        <w:bottom w:val="single" w:sz="8" w:space="0" w:color="2F5252"/>
        <w:right w:val="single" w:sz="4" w:space="0" w:color="D2C2A6"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="DDD1BC"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="DDD1BC"/>
      </w:tblBorders>
      <w:tblCellMar>
        <w:top w:w="70" w:type="dxa"/>
        <w:left w:w="100" w:type="dxa"/>
        <w:bottom w:w="70" w:type="dxa"/>
        <w:right w:w="100" w:type="dxa"/>
      </w:tblCellMar>
    </w:tblPr>"""

    tr_list: list[str] = []
    for r_idx, row in enumerate(rows):
        is_head = r_idx == 0
        tr_pr = "<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>" if is_head else "<w:trPr><w:cantSplit/></w:trPr>"
        fill = "2F5252" if is_head else ("F9F6F0" if r_idx % 2 == 0 else "FFFFFF")
        tcs: list[str] = []
        for c_idx in range(ncols):
            val = row[c_idx] if c_idx < len(row) else ""
            val = val.replace("\\|", "|")
            runs = render_inline_runs(
                val,
                bold_all=is_head,
                color="FFFFFF" if is_head else "1F140E",
                size=18 if ncols >= 6 else 19,
            )
            tcs.append(
                f'<w:tc><w:tcPr><w:tcW w:w="{col_w}" w:type="dxa"/>'
                f'<w:shd w:val="clear" w:color="auto" w:fill="{fill}"/>'
                f'<w:vAlign w:val="center"/></w:tcPr>'
                f'<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="230" w:lineRule="auto"/></w:pPr>{runs}</w:p></w:tc>'
            )
        tr_list.append(f"<w:tr>{tr_pr}{''.join(tcs)}</w:tr>")

    return f"<w:tbl>{tbl_pr}<w:tblGrid>{grid}</w:tblGrid>{''.join(tr_list)}</w:tbl><w:p><w:pPr><w:spacing w:before=\"0\" w:after=\"60\"/></w:pPr></w:p>"


def split_md_row(line: str) -> list[str]:
    inner = line.strip()
    if inner.startswith("|"):
        inner = inner[1:]
    if inner.endswith("|"):
        inner = inner[:-1]
    # Разбиваем по неэкранированным |
    parts = re.split(r"(?<!\\)\|", inner)
    return [p.strip().replace("\\|", "|") for p in parts]


def md_to_docx(md_path: Path, docx_path: Path, title: str) -> dict:
    lines = md_path.read_text(encoding="utf-8").splitlines()
    body_elems: list[str] = []
    i = 0
    stats = {"headings": 0, "tables": 0, "paragraphs": 0, "code_lines": 0}

    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        if not stripped:
            i += 1
            continue

        # Кодовый блок ```
        if stripped.startswith("```"):
            i += 1
            while i < len(lines) and not lines[i].strip().startswith("```"):
                body_elems.append(p_xml(lines[i], style="CodeBlock"))
                stats["code_lines"] += 1
                i += 1
            i += 1  # пропуск закрывающих ```
            continue

        # Markdown-таблица
        if stripped.startswith("|") and i + 1 < len(lines) and re.match(r"^\|[\s:\-\|]+\|$", lines[i + 1].strip()):
            rows = [split_md_row(stripped)]
            i += 2
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append(split_md_row(lines[i]))
                i += 1
            body_elems.append(table_xml(rows))
            stats["tables"] += 1
            continue

        # Заголовки
        if stripped.startswith("# "):
            body_elems.append(p_xml(stripped[2:].strip(), style="Title"))
            stats["headings"] += 1
            i += 1
            continue
        if stripped.startswith("## "):
            body_elems.append(p_xml(stripped[3:].strip(), style="Heading1"))
            stats["headings"] += 1
            i += 1
            continue
        if stripped.startswith("### "):
            body_elems.append(p_xml(stripped[4:].strip(), style="Heading2"))
            stats["headings"] += 1
            i += 1
            continue
        if stripped.startswith("#### "):
            body_elems.append(p_xml(stripped[5:].strip(), style="Heading3"))
            stats["headings"] += 1
            i += 1
            continue

        # Списки
        if line.startswith("  - ") or line.startswith("    - "):
            body_elems.append(p_xml(stripped[2:].strip(), num_id=1, ilvl=1))
            stats["paragraphs"] += 1
            i += 1
            continue
        if stripped.startswith("- "):
            body_elems.append(p_xml(stripped[2:].strip(), num_id=1, ilvl=0))
            stats["paragraphs"] += 1
            i += 1
            continue
        m_num = re.match(r"^(\d+)\.\s+(.+)$", stripped)
        if m_num:
            body_elems.append(p_xml(m_num.group(2).strip(), num_id=2, ilvl=0))
            stats["paragraphs"] += 1
            i += 1
            continue

        # Подзаголовки без решётки (Сцена 1 — ..., Готовые промпты...)
        if RE_SUBHEAD.match(stripped) and len(stripped) < 120:
            body_elems.append(p_xml(stripped, style="Heading3"))
            stats["headings"] += 1
            i += 1
            continue

        body_elems.append(p_xml(stripped))
        stats["paragraphs"] += 1
        i += 1

    sect_pr = (
        '<w:sectPr>'
        '<w:pgSz w:w="11906" w:h="16838"/>'
        '<w:pgMar w:top="1020" w:right="1020" w:bottom="1020" w:left="1020" w:header="708" w:footer="708" w:gutter="0"/>'
        '</w:sectPr>'
    )
    doc_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        f'<w:document xmlns:w="{W_NS}"><w:body>{"".join(body_elems)}{sect_pr}</w:body></w:document>'
    )

    docx_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(docx_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", CONTENT_TYPES_XML)
        zf.writestr("_rels/.rels", ROOT_RELS_XML)
        zf.writestr("docProps/core.xml", core_xml(title))
        zf.writestr("docProps/app.xml", APP_XML)
        zf.writestr("word/_rels/document.xml.rels", DOC_RELS_XML)
        zf.writestr("word/styles.xml", STYLES_XML)
        zf.writestr("word/numbering.xml", NUMBERING_XML)
        zf.writestr("word/document.xml", doc_xml)

    return stats


def extract_docx(docx_path: Path) -> str:
    ns = {"w": W_NS}
    with zipfile.ZipFile(docx_path, "r") as zf:
        root = ET.fromstring(zf.read("word/document.xml"))
    body = root.find("w:body", ns)
    out: list[str] = []
    for child in body:
        tag = child.tag.split("}")[-1]
        if tag == "p":
            txt = "".join(t.text or "" for t in child.findall(".//w:t", ns))
            pstyle_el = child.find("./w:pPr/w:pStyle", ns)
            st = pstyle_el.attrib.get(f"{{{W_NS}}}val") if pstyle_el is not None else ""
            if not txt.strip():
                continue
            if st == "Title":
                out.append(f"# {txt}")
            elif st == "Heading1":
                out.append(f"## {txt}")
            elif st == "Heading2":
                out.append(f"### {txt}")
            elif st == "Heading3":
                out.append(f"#### {txt}")
            else:
                out.append(txt)
        elif tag == "tbl":
            rows = []
            for tr in child.findall("./w:tr", ns):
                row = []
                for tc in tr.findall("./w:tc", ns):
                    row.append(" ".join("".join(t.text or "" for t in p.findall(".//w:t", ns)) for p in tc.findall("./w:p", ns)).strip())
                rows.append(row)
            if rows:
                out.append("| " + " | ".join(rows[0]) + " |")
                out.append("| " + " | ".join("---" for _ in rows[0]) + " |")
                for r in rows[1:]:
                    out.append("| " + " | ".join(r) + " |")
    return "\n".join(out)


def check_all() -> None:
    ns = {"w": W_NS}
    for item in DOCS_MANIFEST:
        docx_path: Path = item["docx"]
        md_path: Path = item["md"]
        assert md_path.exists(), f"Missing Markdown source: {md_path}"
        assert docx_path.exists(), f"Missing Word file: {docx_path}"
        with zipfile.ZipFile(docx_path, "r") as zf:
            names = set(zf.namelist())
            required = {"[Content_Types].xml", "_rels/.rels", "word/document.xml", "word/styles.xml", "word/numbering.xml"}
            missing = required - names
            assert not missing, f"{docx_path.name}: missing parts {missing}"
            for name in names:
                if name.endswith(".xml") or name.endswith(".rels"):
                    ET.fromstring(zf.read(name))
            doc = ET.fromstring(zf.read("word/document.xml"))
            tbls = doc.findall(".//w:tbl", ns)
            ps = doc.findall(".//w:p", ns)
            assert len(tbls) >= 3, f"{docx_path.name}: expected >=3 tables, got {len(tbls)}"
            assert len(ps) >= 50, f"{docx_path.name}: expected >=50 paragraphs, got {len(ps)}"
            size_kb = docx_path.stat().st_size / 1024
            print(f"  ✓ {docx_path.name}: валидный OOXML ({size_kb:.1f} КБ, {len(tbls)} таблиц, {len(ps)} абзацев)")


def main() -> None:
    args = sys.argv[1:]
    if "--import-all" in args:
        for item in DOCS_MANIFEST:
            src: Path = item["gdocs_src"]
            assert src.exists(), f"Source txt not found: {src}"
            imp = import_gdocs_txt_to_md(src, item["md"])
            st = md_to_docx(item["md"], item["docx"], item["title"])
            print(f"✓ Импортирован {item['md'].name} ({imp['tables']} таблиц) -> {item['docx'].name} (H={st['headings']}, T={st['tables']}, P={st['paragraphs']}, Code={st['code_lines']})")
        check_all()
    elif "--build" in args:
        for item in DOCS_MANIFEST:
            st = md_to_docx(item["md"], item["docx"], item["title"])
            print(f"✓ Собран {item['docx'].name} (H={st['headings']}, T={st['tables']}, P={st['paragraphs']}, Code={st['code_lines']})")
        check_all()
    elif "--extract" in args:
        idx = args.index("--extract")
        print(extract_docx(Path(args[idx + 1])))
    elif "--check" in args:
        check_all()
    else:
        print("Usage: build-docx.py [--import-all | --build | --check | --extract <file.docx>]")
        sys.exit(1)


if __name__ == "__main__":
    main()

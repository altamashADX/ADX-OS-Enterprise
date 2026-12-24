"""Pure-Python standards-compliant PDF 1.4 generator for quotations, BOQs, and reports."""

from __future__ import annotations


def _pdf_escape(text: str) -> str:
    ascii_safe = text.encode("latin-1", errors="replace").decode("latin-1")
    return (
        ascii_safe.replace("\\", "\\\\")
        .replace("(", "\\(")
        .replace(")", "\\)")
        .replace("\r", " ")
        .replace("\n", " ")
    )


def render_document_pdf(
    *,
    title: str,
    subtitle: str,
    metadata_lines: list[str],
    body_lines: list[str],
    footer_note: str = "ADX OS — AD Graphics & Company · Confidential Commercial Document",
) -> bytes:
    """Render a crisp single- or multi-page A4 PDF document with zero native binary deps."""
    all_lines: list[tuple[str, bool]] = [
        (title, True),
        (subtitle, False),
        ("-" * 88, False),
        *((line, False) for line in metadata_lines),
        ("-" * 88, False),
        *((line, False) for line in body_lines),
        ("-" * 88, False),
        (footer_note, False),
    ]

    lines_per_page = 46
    pages: list[list[tuple[str, bool]]] = [
        all_lines[i : i + lines_per_page]
        for i in range(0, max(1, len(all_lines)), lines_per_page)
    ]

    objects: list[bytes] = []
    # Obj 1: Catalog, Obj 2: Pages placeholder, Obj 3: Helvetica, Obj 4: Helvetica-Bold
    objects.append(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
    objects.append(b"")  # filled after page count known
    objects.append(
        b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n"
    )
    objects.append(
        b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>\nendobj\n"
    )

    page_obj_ids: list[int] = []
    next_id = 5
    for page_lines in pages:
        content_id = next_id
        page_id = next_id + 1
        next_id += 2
        page_obj_ids.append(page_id)

        ops: list[str] = ["BT", "/F2 11 Tf", "42 795 Td"]
        y_step = 15
        for idx, (txt, is_bold) in enumerate(page_lines):
            font_tag = "/F2 11 Tf" if is_bold else "/F1 9 Tf"
            ops.append(font_tag)
            if idx > 0:
                ops.append(f"0 -{y_step} Td")
            ops.append(f"({_pdf_escape(txt[:96])}) Tj")
        ops.append("ET")
        stream_bytes = ("\n".join(ops) + "\n").encode("latin-1", errors="replace")

        objects.append(
            f"{content_id} 0 obj\n<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii")
            + stream_bytes
            + b"endstream\nendobj\n"
        )
        objects.append(
            (
                f"{page_id} 0 obj\n"
                f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
                f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> "
                f"/Contents {content_id} 0 R >>\nendobj\n"
            ).encode("ascii")
        )

    kids = " ".join(f"{pid} 0 R" for pid in page_obj_ids)
    objects[1] = f"2 0 obj\n<< /Type /Pages /Kids [{kids}] /Count {len(page_obj_ids)} >>\nendobj\n".encode("ascii")

    chunks: list[bytes] = [b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"]
    offsets: list[int] = [0]
    for obj in objects:
        offsets.append(sum(len(c) for c in chunks))
        chunks.append(obj)

    xref_pos = sum(len(c) for c in chunks)
    chunks.append(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    chunks.append(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        chunks.append(f"{off:010d} 00000 n \n".encode("ascii"))
    chunks.append(
        (
            f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
            f"startxref\n{xref_pos}\n%%EOF\n"
        ).encode("ascii")
    )
    return b"".join(chunks)

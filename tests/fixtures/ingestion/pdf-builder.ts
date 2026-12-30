// Writes small synthetic PDFs for tests. Non-Latin text is mapped through a ToUnicode table with
// no embedded font: extraction works, but this says nothing about real government PDFs.
export type Cell = { x: number; y: number; text: string };
export type PageSpec = {
  lines?: string[];
  cells?: Cell[];
  unicodeLines?: string[];
  image?: boolean;
  linkUri?: string;
  annotations?: string[]; // raw annotation dictionary entries
  compressed?: Buffer; // a FlateDecode content stream supplied by the test
  damaged?: boolean; // the content stream claims compression it does not have
};

const escape = (text: string) => text.replace(/[\\()]/g, "\\$&");
const hex = (value: number) => value.toString(16).padStart(4, "0");

export function buildPdf(pages: PageSpec[], options: { encrypted?: boolean } = {}): Buffer {
  const objects: string[] = ["<</Type/Catalog/Pages 2 0 R>>", ""];
  const add = (body: string) => objects.push(body);
  const stream = (body: string, extra = "") =>
    add(`<<${extra}/Length ${Buffer.byteLength(body, "latin1")}>>\nstream\n${body}\nendstream`);

  // Glyph code -> character, shared by all pages.
  const glyphs = [...new Set(pages.flatMap((page) => [...(page.unicodeLines ?? []).join("")]))];
  const map = glyphs.map((char, i) => {
    const units = Array.from({ length: char.length }, (_, j) => hex(char.charCodeAt(j)));
    return `<${hex(i + 1)}> <${units.join("")}>`;
  });
  const latin = add("<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>");
  const toUnicode = stream(
    "/CIDInit /ProcSet findresource begin 12 dict begin begincmap " +
      "/CMapName /T def /CMapType 2 def 1 begincodespacerange <0000> <ffff> endcodespacerange " +
      `${map.length} beginbfchar\n${map.join("\n")}\nendbfchar endcmap ` +
      "CMapName currentdict /CMap defineresource pop end end",
  );
  const cid = add(
    "<</Type/Font/Subtype/CIDFontType2/BaseFont/Synthetic/DW 500" +
      "/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>>>",
  );
  const unicode = add(
    `<</Type/Font/Subtype/Type0/BaseFont/Synthetic/Encoding/Identity-H` +
      `/DescendantFonts[${cid} 0 R]/ToUnicode ${toUnicode} 0 R>>`,
  );

  const kids = pages.map((page) => {
    const parts: string[] = [];
    let y = 720;
    for (const line of page.lines ?? []) {
      parts.push(`BT /F1 12 Tf 72 ${y} Td (${escape(line)}) Tj ET`);
      y -= 20;
    }
    for (const line of page.unicodeLines ?? []) {
      const codes = [...line].map((char) => hex(glyphs.indexOf(char) + 1)).join("");
      parts.push(`BT /F2 12 Tf 72 ${y} Td <${codes}> Tj ET`);
      y -= 20;
    }
    for (const cell of page.cells ?? []) {
      parts.push(`BT /F1 12 Tf ${cell.x} ${cell.y} Td (${escape(cell.text)}) Tj ET`);
    }
    let image = "";
    if (page.image) {
      const id = stream(
        "\x80",
        "/Type/XObject/Subtype/Image/Width 1/Height 1/ColorSpace/DeviceGray/BitsPerComponent 8",
      );
      image = `/XObject<</I1 ${id} 0 R>>`;
      parts.push("q 400 0 0 600 100 100 cm /I1 Do Q");
    }
    const content = page.compressed
      ? stream(page.compressed.toString("latin1"), "/Filter/FlateDecode")
      : stream(parts.join("\n"), page.damaged ? "/Filter/FlateDecode" : "");
    const entries = [...(page.annotations ?? [])];
    if (page.linkUri) {
      const action = `/A<</S/URI/URI(${escape(page.linkUri)})>>`;
      entries.push(`/Type/Annot/Subtype/Link/Rect[0 0 612 792]${action}`);
    }
    const annots = entries.length ? `/Annots[${entries.map((e) => `<<${e}>>`).join("")}]` : "";
    return add(
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents ${content} 0 R${annots}` +
        `/Resources<</Font<</F1 ${latin} 0 R/F2 ${unicode} 0 R>>${image}>>>>`,
    );
  });
  objects[1] = `<</Type/Pages/Kids[${kids.map((id) => `${id} 0 R`).join(" ")}]/Count ${kids.length}>>`;

  let trailer = "";
  if (options.encrypted) {
    // Keys that no password matches.
    const id = add(`<</Filter/Standard/V 1/R 2/P -4/O<${"ab".repeat(32)}>/U<${"cd".repeat(32)}>>>`);
    trailer = `/Encrypt ${id} 0 R/ID[<${"11".repeat(16)}><${"11".repeat(16)}>]`;
  }

  let out = "%PDF-1.7\n";
  const offsets = objects.map((body, i) => {
    const offset = Buffer.byteLength(out, "latin1");
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = Buffer.byteLength(out, "latin1");
  const rows = offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  out +=
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${rows}` +
    `trailer\n<</Size ${objects.length + 1}/Root 1 0 R${trailer}>>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

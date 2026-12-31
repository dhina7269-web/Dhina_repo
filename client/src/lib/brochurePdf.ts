/**
 * Writes a product brochure as a PDF, without any PDF library: A4 pages, the
 * fonts every PDF reader has (Helvetica, Symbol for Greek letters, Dingbats
 * for ticks) and JPEG pictures. Pure code, so it can be tested on the server;
 * lib/brochure.ts collects the pictures and starts the download.
 */
export type Jpeg = { bytes: Uint8Array; width: number; height: number };
export type BrochureInput = {
  name: string;
  category: string;
  brand: string;
  code: string;
  price: string;
  description: string[];
  specs: [string, string][];
  extraTables: string[][][];
  additional: string[];
  company: { name: string; address: string; phone: string; email: string; website: string };
  logo?: Jpeg;
  photo?: Jpeg;
};

type Font = "F1" | "F2" | "F3" | "F4"; // regular, bold, Symbol, Dingbats
type Glyph = { font: Font; code: number; width: number };
type Color = [number, number, number];

const nums = (s: string) => s.split(" ").map(Number);
const DIGITS = "556 556 556 556 556 556 556 556 556 556";
// Letter widths of the two built-in fonts, from the space to "~".
const REGULAR = nums(
  `278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 ${DIGITS} 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584`
);
const BOLD = nums(
  `278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 ${DIGITS} 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584`
);
// Characters outside plain ASCII: [code, width] in the text fonts.
const EXTRA: Record<string, [number, number]> = {
  "€": [0x80, 556], "…": [0x85, 1000], "‘": [0x91, 222], "’": [0x92, 278], "“": [0x93, 333], "”": [0x94, 500],
  "•": [0x95, 350], "–": [0x96, 556], "—": [0x97, 1000], "™": [0x99, 1000], "\u00a0": [0x20, 278],
  "°": [0xb0, 400], "®": [0xae, 737], "©": [0xa9, 737], "±": [0xb1, 584], "×": [0xd7, 584], "÷": [0xf7, 584],
  "·": [0xb7, 278], "²": [0xb2, 333], "³": [0xb3, 333], "¹": [0xb9, 333], "½": [0xbd, 834], "¼": [0xbc, 834], "¾": [0xbe, 834],
};
const SYMBOL: Record<string, [number, number]> = {
  α: [0x61, 631], β: [0x62, 549], γ: [0x67, 411], δ: [0x64, 494], ε: [0x65, 439], θ: [0x71, 521], κ: [0x6b, 549],
  λ: [0x6c, 549], π: [0x70, 549], σ: [0x73, 603], ω: [0x77, 686], Δ: [0x44, 612], Ω: [0x57, 768],
  "≤": [0xa3, 549], "≥": [0xb3, 549], "∼": [0x7e, 549], "′": [0xa2, 247], "″": [0xb2, 411],
};
const SWAP: Record<string, string> = { "μ": "\u00b5", "；": ";", "：": ":", "，": ",", "\u2010": "-", "\u2011": "-", "−": "-" };

function glyphs(text: string, bold: boolean): Glyph[] {
  const out: Glyph[] = [];
  const font: Font = bold ? "F2" : "F1";
  const widths = bold ? BOLD : REGULAR;
  const add = (raw: string, last: boolean) => {
    const ch = SWAP[raw] ?? raw;
    const c = ch.codePointAt(0)!;
    if (c >= 32 && c < 127) out.push({ font, code: c, width: widths[c - 32] });
    else if (EXTRA[ch]) out.push({ font, code: EXTRA[ch][0], width: EXTRA[ch][1] });
    else if (SYMBOL[ch]) out.push({ font: "F3", code: SYMBOL[ch][0], width: SYMBOL[ch][1] });
    else if (ch === "✔" || ch === "✓") out.push({ font: "F4", code: 0x34, width: 846 });
    else if (c >= 0xa1 && c <= 0xff) out.push({ font, code: c, width: bold ? 611 : 556 });
    // Ligatures, Roman numerals and raised signs become plain letters.
    else if (!last) for (const part of ch.normalize("NFKD")) add(part, true);
  };
  for (const ch of text.replace(/\s+/g, " ")) add(ch, false);
  return out;
}

export const textWidth = (text: string, size: number, bold = false) =>
  (glyphs(text, bold).reduce((n, g) => n + g.width, 0) * size) / 1000;

/** Breaks a text into lines that fit; a word longer than the line is cut. */
export function wrapText(text: string, size: number, max: number, bold = false): string[] {
  const lines: string[] = [];
  let line = "";
  for (let word of text.trim().split(/\s+/)) {
    const joined = line ? `${line} ${word}` : word;
    if (textWidth(joined, size, bold) <= max) {
      line = joined;
      continue;
    }
    if (line) lines.push(line);
    while (textWidth(word, size, bold) > max) {
      let n = word.length - 1;
      while (n > 1 && textWidth(word.slice(0, n), size, bold) > max) n--;
      if (n < 1) break;
      lines.push(word.slice(0, n));
      word = word.slice(n);
    }
    line = word;
  }
  if (line) lines.push(line);
  return lines;
}

const W = 595;
const H = 842;
const M = 42;
const INNER = W - 2 * M;
const BOTTOM = 74; // the footer's space
const NAVY: Color = [0.043, 0.165, 0.278];
const BLUE: Color = [0.051, 0.278, 0.475];
const GREY: Color = [0.33, 0.4, 0.47];
const LINE: Color = [0.82, 0.87, 0.92];
const TINT: Color = [0.93, 0.96, 0.985];
const n2 = (n: number) => String(Math.round(n * 100) / 100);

export function brochurePdf(input: BrochureInput): Uint8Array {
  const pages: string[][] = [];
  let ops: string[] = [];
  let y = 0;

  const text = (s: string, x: number, at: number, size: number, bold = false, color = NAVY) => {
    let font = "";
    let hex = "";
    let body = "";
    const flush = () => {
      if (hex) body += `/${font} ${size} Tf <${hex}> Tj `;
      hex = "";
    };
    for (const g of glyphs(s, bold)) {
      if (g.font !== font) {
        flush();
        font = g.font;
      }
      hex += g.code.toString(16).padStart(2, "0");
    }
    flush();
    ops.push(`BT ${color.join(" ")} rg ${n2(x)} ${n2(at)} Td ${body}ET`);
  };
  const rect = (x: number, at: number, w: number, h: number, color: Color) =>
    ops.push(`${color.join(" ")} rg ${n2(x)} ${n2(at)} ${n2(w)} ${n2(h)} re f`);
  const picture = (name: string, p: Jpeg, x: number, at: number, w: number, h: number) => {
    const k = Math.min(w / p.width, h / p.height);
    const pw = p.width * k;
    const ph = p.height * k;
    ops.push(`q ${n2(pw)} 0 0 ${n2(ph)} ${n2(x + (w - pw) / 2)} ${n2(at + (h - ph) / 2)} cm /${name} Do Q`);
  };
  const newPage = () => {
    ops = [];
    pages.push(ops);
    if (input.logo) picture("Logo", input.logo, M, H - 88, 74, 60);
    else text("OPRL", M, H - 62, 22, true, BLUE);
    const right = (s: string, at: number, size: number, bold: boolean, color: Color) =>
      text(s, W - M - textWidth(s, size, bold), at, size, bold, color);
    right(input.company.name, H - 50, 12, true, NAVY);
    right("Product brochure", H - 66, 9.5, false, GREY);
    rect(M, H - 100, INNER, 2, BLUE);
    y = H - 124;
  };
  /** Starts a new page when the next piece does not fit. */
  const room = (h: number) => {
    if (y - h < BOTTOM) newPage();
  };
  const paragraph = (s: string, size = 10, color = NAVY) => {
    for (const l of wrapText(s, size, INNER)) {
      room(size * 1.5);
      y -= size * 1.5;
      text(l, M, y, size, false, color);
    }
    y -= 5;
  };
  const heading = (s: string) => {
    const lines = wrapText(s, 13, INNER, true);
    room(34 + lines.length * 17 + 24); // never alone at the foot of a page
    y -= 12;
    for (const l of lines) {
      y -= 17;
      text(l, M, y, 13, true, BLUE);
    }
    y -= 9;
  };
  const table = (rows: string[][], widths: number[], head: boolean) => {
    const size = 9.5;
    const row = (cells: string[], top: boolean) => {
      const wrapped = widths.map((w, i) => wrapText(cells[i] ?? "", size, w - 16, top || (!head && i === 0)));
      const count = Math.max(1, ...wrapped.map(c => c.length));
      const h = count * 13 + 9;
      if (y - h < BOTTOM && h < H - 124 - BOTTOM) {
        newPage();
        if (head && !top) row(rows[0], true);
      }
      if (top) rect(M, y - h, INNER, h, TINT);
      let x = M;
      wrapped.forEach((cell, i) => {
        cell.forEach((l, li) => text(l, x + 8, y - 15 - li * 13, size, top || (!head && i === 0)));
        x += widths[i];
      });
      rect(M, y - h, INNER, 0.6, LINE);
      y -= h;
    };
    rows.forEach((r, i) => row(r, head && i === 0));
  };

  newPage();

  // Name and price beside the photo.
  const photo = input.photo;
  const side = photo ? 190 : 0;
  const x = photo ? M + side + 22 : M;
  const max = W - M - x;
  const top = y;
  if (photo) {
    rect(M, top - side, side, side, LINE);
    rect(M + 0.8, top - side + 0.8, side - 1.6, side - 1.6, [1, 1, 1]);
    picture("Photo", photo, M + 8, top - side + 8, side - 16, side - 16);
  }
  let ty = top - 4;
  const block = (s: string, size: number, bold: boolean, color: Color, after: number) => {
    if (!s.trim()) return;
    for (const l of wrapText(s, size, max, bold)) {
      ty -= size * 1.22;
      text(l, x, ty, size, bold, color);
    }
    ty -= after;
  };
  block(input.category, 9.5, false, GREY, 8);
  block(input.name, input.name.length > 90 ? 15 : 19, true, NAVY, 10);
  block(input.brand && `Brand: ${input.brand}`, 10.5, false, NAVY, 3);
  block(input.code && `Item code: ${input.code}`, 10.5, false, NAVY, 3);
  ty -= 6;
  block(input.price, 13, true, BLUE, 0);
  y = Math.min(ty, top - side) - 6;

  const about = input.description.filter(d => d.trim());
  if (about.length) {
    heading("About this product");
    about.forEach(d => paragraph(d));
  }
  if (input.specs.length) {
    heading("Specifications");
    table(input.specs, [INNER * 0.38, INNER * 0.62], false);
  }
  for (const t of input.extraTables) {
    const rows = t.filter(r => r.some(c => c?.trim()));
    if (!rows.length) continue;
    const cols = Math.max(...rows.map(r => r.length));
    if (cols === 1) {
      // Some products have a whole paragraph here instead of a title.
      const long = rows[0][0].length > 70;
      if (long) y -= 10;
      else heading(rows[0][0]);
      rows.slice(long ? 0 : 1).forEach(r => paragraph(r[0]));
      continue;
    }
    y -= 16;
    // The widest texts get the widest columns.
    const need = Array.from({ length: cols }, (_, i) =>
      Math.min(300, Math.max(60, ...rows.map(r => textWidth(r[i] ?? "", 9.5, true) + 18)))
    );
    const sum = need.reduce((a, b) => a + b, 0);
    table(rows, need.map(w => (w / sum) * INNER), true);
  }
  const more = input.additional.filter(a => a.trim());
  if (more.length) {
    heading("Additional information");
    more.forEach(a => paragraph(a));
  }

  const c = input.company;
  pages.forEach((page, i) => {
    ops = page;
    rect(M, 54, INNER, 0.8, LINE);
    text(c.address, M, 40, 8, false, GREY);
    text([c.phone && `Phone: ${c.phone}`, c.email && `Email: ${c.email}`, c.website].filter(Boolean).join("   |   "), M, 27, 8, false, GREY);
    const count = `Page ${i + 1} of ${pages.length}`;
    text(count, W - M - textWidth(count, 8), 27, 8, false, GREY);
  });

  // The file itself: numbered objects, then a table of where each one starts.
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const write = (d: string | Uint8Array) => {
    const b = typeof d === "string" ? enc.encode(d) : d;
    parts.push(b);
    size += b.length;
  };
  const object = (body: () => void) => {
    offsets.push(size);
    write(`${offsets.length} 0 obj\n`);
    body();
    write("\nendobj\n");
  };
  const images = ([["Logo", input.logo], ["Photo", photo]] as const).filter((e): e is ["Logo" | "Photo", Jpeg] => !!e[1]);
  const firstPage = 8 + images.length;
  const title = [0xfeff, ...Array.from({ length: input.name.length }, (_, i) => input.name.charCodeAt(i))]
    .map(v => v.toString(16).padStart(4, "0"))
    .join("");
  write("%PDF-1.4\n");
  object(() => write("<< /Type /Catalog /Pages 2 0 R >>"));
  object(() => write(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${firstPage + i * 2} 0 R`).join(" ")}] >>`));
  for (const [f, encoding] of [["Helvetica", " /Encoding /WinAnsiEncoding"], ["Helvetica-Bold", " /Encoding /WinAnsiEncoding"], ["Symbol", ""], ["ZapfDingbats", ""]])
    object(() => write(`<< /Type /Font /Subtype /Type1 /BaseFont /${f}${encoding} >>`));
  object(() => write(`<< /Title <${title}> >>`));
  for (const [, p] of images)
    object(() => {
      write(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`);
      write(p.bytes);
      write("\nendstream");
    });
  const xobjects = images.map(([name], i) => `/${name} ${8 + i} 0 R`).join(" ");
  pages.forEach((page, i) => {
    object(() =>
      write(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> /XObject << ${xobjects} >> >> /Contents ${firstPage + i * 2 + 1} 0 R >>`)
    );
    const content = page.join("\n");
    object(() => write(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
  });
  const start = size;
  write(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map(o => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`);
  write(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${start}\n%%EOF\n`);

  const file = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    file.set(p, at);
    at += p.length;
  }
  return file;
}

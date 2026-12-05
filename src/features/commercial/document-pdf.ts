const encoder = new TextEncoder();
const pageWidth = 595;
const pageHeight = 842;
const margin = 48;
const logoPattern = /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;

export const commercialLogoLimit = 12000;

export function safeCommercialLogo(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    logoBytes(value);
    return true;
  } catch {
    return false;
  }
}

// Inspect dimensions before decoding the uploaded image. Only baseline and progressive JPEG and PNG are accepted.
function dimensions(bytes: Uint8Array, png: boolean): [number, number] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (png) {
    if (bytes.length >= 24 && view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a && view.getUint32(12) === 0x49484452) {
      return [view.getUint32(16), view.getUint32(20)];
    }
    throw new Error("Arquivo PNG inválido.");
  }

  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error("Arquivo JPEG inválido.");
  let offset = 2;
  while (offset + 4 <= bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1];
    if (marker === 0xff) { offset++; continue; }
    if (marker === 0xda || marker === 0xd9) break;
    const size = view.getUint16(offset + 2);
    if (size < 2 || offset + 2 + size > bytes.length) break;
    if ((marker === 0xc0 || marker === 0xc2) && size >= 8) return [view.getUint16(offset + 7), view.getUint16(offset + 5)];
    offset += size + 2;
  }
  throw new Error("Arquivo JPEG inválido.");
}

function logoBytes(value: string): Uint8Array<ArrayBuffer> {
  if (value.length > commercialLogoLimit || !logoPattern.test(value)) throw new Error("Use um logotipo PNG ou JPEG válido.");
  const bytes = Uint8Array.from(atob(value.split(",", 2)[1]), letter => letter.charCodeAt(0));
  const [width, height] = dimensions(bytes, value.startsWith("data:image/png"));
  if (width < 1 || height < 1 || width > 2048 || height > 2048) throw new Error("Use uma imagem com até 2048 pixels por lado.");
  return bytes;
}

async function rasterLogo(file: Blob): Promise<{value: string; width: number; height: number}> {
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 240 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Este navegador não conseguiu processar o logotipo.");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return {value: canvas.toDataURL("image/jpeg", 0.72), width: canvas.width, height: canvas.height};
  } finally {
    image.close();
  }
}

export async function resizeCommercialLogo(file: File) {
  if (!/^(image\/png|image\/jpeg)$/.test(file.type) || file.size > 300000) throw new Error("Escolha um PNG ou JPEG de até 300 KB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const [width, height] = dimensions(bytes, file.type === "image/png");
  if (width < 1 || height < 1 || width > 2048 || height > 2048) throw new Error("Use uma imagem com até 2048 pixels por lado.");
  const image = await rasterLogo(file);
  if (!safeCommercialLogo(image.value)) throw new Error("Escolha um logotipo mais simples para caber no documento.");
  return image.value;
}

type Paragraph = { text: string; size?: number; gap?: number };
type PdfLogo = { bytes: Uint8Array<ArrayBuffer>; width: number; height: number };

function pdfLiteral(text: string) {
  return text.replace(/[“”]/gu, '"').replace(/[‘’]/gu, "'").replace(/[–—]/gu, "-").replace(/…/gu, "...")
    .replace(/[^\x20-\x7e\xa0-\xff]/gu, "?").replace(/[\\()\xa0-\xff]/gu, letter => `\\${letter.charCodeAt(0).toString(8).padStart(3, "0")}`);
}

function wrap(line: string, width: number) {
  const result: string[] = [];
  let remaining = line.trim();
  while (remaining.length > width) {
    const breakAt = remaining.lastIndexOf(" ", width);
    const position = breakAt > 0 ? breakAt : width;
    result.push(remaining.slice(0, position));
    remaining = remaining.slice(position).trimStart();
  }
  result.push(remaining);
  return result;
}

// The document uses PDF's built-in fonts (WinAnsi) and stores only text and an optional raster logo.
export function createCommercialPdf(paragraphs: Paragraph[], logo?: PdfLogo): Blob {
  const pages: string[] = [];
  let content = "";
  let y = pageHeight - margin;
  if (logo) {
    const scale = Math.min(84 / logo.width, 50 / logo.height);
    const width = (logo.width * scale).toFixed(2);
    const height = logo.height * scale;
    content = `q ${width} 0 0 ${height.toFixed(2)} ${margin} ${(y - height).toFixed(2)} cm /Logo Do Q\n`;
    y -= height + 28;
  }
  for (const {text, size = 11, gap = 7} of paragraphs) {
    const heading = size >= 13;
    const width = Math.floor((pageWidth - margin * 2) / (size * (heading ? 1 : 0.6)));
    for (const line of text.replace(/\r\n?/g, "\n").split("\n").flatMap(line => wrap(line, width))) {
      if (y < margin) { pages.push(content); content = ""; y = pageHeight - margin; }
      content += `BT /${heading ? "Heading" : "Body"} ${size} Tf ${margin} ${y.toFixed(2)} Td (${pdfLiteral(line)}) Tj ET\n`;
      y -= size * 1.42;
    }
    y -= gap;
  }
  pages.push(content);

  const chunks: BlobPart[] = [];
  const offsets = [0];
  let offset = 0;
  function add(value: string | Uint8Array<ArrayBuffer>) {
    const bytes = typeof value === "string" ? encoder.encode(value) : value;
    chunks.push(bytes);
    offset += bytes.byteLength;
  }
  function object(body: string, stream?: string | Uint8Array<ArrayBuffer>) {
    const id = offsets.length;
    offsets.push(offset);
    add(`${id} 0 obj\n${body}\n`);
    if (stream !== undefined) {
      add("stream\n");
      add(stream);
      add("\nendstream\n");
    }
    add("endobj\n");
  }

  const firstPage = logo ? 6 : 5;
  const pageReferences = pages.map((_, index) => `${firstPage + index * 2} 0 R`).join(" ");
  add("%PDF-1.4\n");
  object("<< /Type /Catalog /Pages 2 0 R >>");
  object(`<< /Type /Pages /Count ${pages.length} /Kids [${pageReferences}] >>`);
  object("<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>");
  object("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  if (logo) object(`<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logo.bytes.byteLength} >>`, logo.bytes);
  for (const [index, page] of pages.entries()) {
    const streamId = firstPage + index * 2 + 1;
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /Body 3 0 R /Heading 4 0 R >> ${logo ? "/XObject << /Logo 5 0 R >>" : ""} >> /Contents ${streamId} 0 R >>`);
    object(`<< /Length ${encoder.encode(page).byteLength} >>`, page);
  }
  const rows = offsets.slice(1).map(position => `${String(position).padStart(10, "0")} 00000 n \n`).join("");
  add(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${rows}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`);
  return new Blob(chunks, {type:"application/pdf"});
}

export async function downloadCommercialPdf(paragraphs: Paragraph[], name: string, logo?: string) {
  let pdfLogo: PdfLogo | undefined;
  if (logo) {
    const bytes = logoBytes(logo);
    const image = await rasterLogo(new Blob([bytes], {type: logo.startsWith("data:image/png") ? "image/png" : "image/jpeg"}));
    pdfLogo = {width:image.width,height:image.height,bytes:logoBytes(image.value)};
  }
  const url = URL.createObjectURL(createCommercialPdf(paragraphs, pdfLogo));
  const anchor = document.createElement("a");
  anchor.download = `${name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0,72) || "documento"}.pdf`;
  anchor.href = url;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

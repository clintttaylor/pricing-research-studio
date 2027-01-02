import JSZip from "jszip";

const FORBIDDEN = [/grok/i, /xai/i, /openai/i, /anthropic/i, /chatgpt/i, /claude/i];

export function containsForbiddenVendor(text: string): boolean {
  return FORBIDDEN.some((pattern) => pattern.test(text));
}

export async function scrubPptxMetadata(buffer: Buffer): Promise<Buffer> {
  const zip = await JSZip.loadAsync(buffer);
  const replacements: Array<[string, string]> = [
    ["docProps/core.xml", "core"],
    ["docProps/app.xml", "app"],
  ];
  for (const [path] of replacements) {
    const file = zip.file(path);
    if (!file) continue;
    let xml = await file.async("string");
    xml = xml
      .replace(/<dc:creator>[\s\S]*?<\/dc:creator>/g, "<dc:creator>Pricing Research Studio</dc:creator>")
      .replace(/<cp:lastModifiedBy>[\s\S]*?<\/cp:lastModifiedBy>/g, "<cp:lastModifiedBy>Pricing Research Studio</cp:lastModifiedBy>")
      .replace(/<Application>[\s\S]*?<\/Application>/g, "<Application>Pricing Research Studio</Application>")
      .replace(/<Company>[\s\S]*?<\/Company>/g, "<Company>MaxDiff Studio, LLC</Company>");
    zip.file(path, xml);
  }
  const names = Object.keys(zip.files);
  for (const name of names) {
    const file = zip.file(name);
    if (!file || file.dir) continue;
    if (!name.endsWith(".xml") && !name.endsWith(".rels")) continue;
    const xml = await file.async("string");
    if (containsForbiddenVendor(xml)) {
      zip.file(name, xml.replace(/grok/gi, "").replace(/xai/gi, "").replace(/openai/gi, ""));
    }
  }
  const out = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  const asText = out.toString("utf8");
  if (containsForbiddenVendor(asText)) {
    throw new Error("Deck metadata still contains a forbidden vendor string.");
  }
  return out;
}

export function scrubPdfMetadata(buffer: Buffer): Buffer {
  let text = buffer.toString("latin1");
  text = text
    .replace(/\/Author\s*\([^)]*\)/g, "/Author (Pricing Research Studio)")
    .replace(/\/Creator\s*\([^)]*\)/g, "/Creator (Pricing Research Studio)")
    .replace(/\/Producer\s*\([^)]*\)/g, "/Producer (Pricing Research Studio)")
    .replace(/\/Title\s*\([^)]*\)/g, (match) => match);
  if (containsForbiddenVendor(text)) {
    text = text.replace(/grok/gi, "").replace(/xai/gi, "").replace(/openai/gi, "");
  }
  return Buffer.from(text, "latin1");
}

import PDFDocument from "pdfkit";
import type { StudyResultsPayload } from "@/lib/results/analyze-study";
import { buildDeckSlides } from "./slides";
import { scrubPdfMetadata } from "./scrub";

export async function buildPdfDeck(payload: StudyResultsPayload, generatedOn: string): Promise<Buffer> {
  const slides = buildDeckSlides(payload, generatedOn);
  const doc = new PDFDocument({ size: "LETTER", margin: 54, info: {
    Title: payload.study.title,
    Author: "Pricing Research Studio",
    Creator: "Pricing Research Studio",
    Producer: "Pricing Research Studio",
  } });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk) => chunks.push(chunk as Buffer));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  slides.forEach((slide, index) => {
    if (index > 0) doc.addPage();
    doc.fontSize(20).fillColor("#0f172a").text(slide.title, { align: "left" });
    doc.moveDown();
    doc.fontSize(11).fillColor("#334155");
    for (const bullet of slide.bullets) {
      doc.text(`• ${bullet}`, { paragraphGap: 6 });
    }
  });
  doc.end();
  return scrubPdfMetadata(await done);
}

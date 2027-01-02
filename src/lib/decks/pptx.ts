import PptxGenJS from "pptxgenjs";
import type { StudyResultsPayload } from "@/lib/results/analyze-study";
import { buildDeckSlides } from "./slides";
import { scrubPptxMetadata } from "./scrub";

export async function buildPptxDeck(payload: StudyResultsPayload, generatedOn: string): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.author = "Pricing Research Studio";
  pptx.company = "MaxDiff Studio, LLC";
  pptx.title = payload.study.title;
  pptx.subject = "Pricing study executive deck";
  const slides = buildDeckSlides(payload, generatedOn);
  for (const slide of slides) {
    const page = pptx.addSlide();
    page.addText(slide.title, { x: 0.5, y: 0.3, w: 9, h: 0.6, fontSize: 24, bold: true, color: "0F172A" });
    page.addText(slide.bullets.map((text) => ({ text, options: { bullet: false } })), {
      x: 0.5,
      y: 1.1,
      w: 9,
      h: 4.2,
      fontSize: 14,
      color: "334155",
      valign: "top",
    });
  }
  const output = (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
  return scrubPptxMetadata(Buffer.from(output));
}

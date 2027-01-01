import { readFile } from "node:fs/promises";
import path from "node:path";

export async function GET() {
  const file = await readFile(path.join(process.cwd(), "benchmarks/python_ground_truth.py"), "utf8");
  return new Response(file, {
    headers: {
      "content-type": "text/x-python; charset=utf-8",
      "content-disposition": "attachment; filename=python_ground_truth.py",
    },
  });
}

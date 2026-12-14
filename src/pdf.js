import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/build/pdf.mjs";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
GlobalWorkerOptions.workerSrc = worker;
export async function extract(pdf) {
  const task = getDocument({
    data: pdf,
    useSystemFonts: true,
    isEvalSupported: false,
  });
  try {
    const doc = await task.promise;
    let s = "";
    for (let i = 1; i <= Math.min(doc.numPages, 100); i++) {
      const p = await doc.getPage(i);
      const content = await p.getTextContent();
      s +=
        content.items
          .map((x) => (x.str || "") + (x.hasEOL ? "\n" : " "))
          .join("") + "\n";
    }
    return s.trim();
  } finally {
    await task.destroy();
  }
}

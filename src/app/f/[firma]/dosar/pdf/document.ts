import { readFile } from "node:fs/promises";
import { join } from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { degrees, PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";

const L = 595.28, H = 841.89, M = 40; // A4, margini
const GRI = rgb(0.75, 0.75, 0.75), NEGRU = rgb(0.1, 0.1, 0.1);
export type Coloana = { titlu: string; latime: number }; // lățimile însumează 1

// Un PDF simplu, A4, cu text, tabele și copiile documentelor la final.
export async function pdfNou() {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const dir = join(process.cwd(), "src/assets/fonts");
  const normal = await pdf.embedFont(await readFile(join(dir, "DejaVuSans.ttf")), { subset: true });
  const gras = await pdf.embedFont(await readFile(join(dir, "DejaVuSans-Bold.ttf")), { subset: true });
  let pg: PDFPage = pdf.addPage([L, H]);
  let y = H - M;

  const curat = (s: string) => s.replace(/[\u0000-\u001f\u00a0\u202f]+/g, " ");
  function randuri(text: string, f: PDFFont, m: number, latime: number): string[] {
    const r: string[] = [];
    let linie = "";
    for (let cuvant of curat(text).split(" ")) {
      const cu = linie ? `${linie} ${cuvant}` : cuvant;
      if (f.widthOfTextAtSize(cu, m) <= latime) { linie = cu; continue; }
      if (linie) r.push(linie);
      while (f.widthOfTextAtSize(cuvant, m) > latime && cuvant.length > 1) {
        let n = cuvant.length - 1;
        while (n > 1 && f.widthOfTextAtSize(cuvant.slice(0, n), m) > latime) n--;
        r.push(cuvant.slice(0, n));
        cuvant = cuvant.slice(n);
      }
      linie = cuvant;
    }
    return [...r, linie];
  }
  const loc = (h: number) => { if (y - h < M) { pg = pdf.addPage([L, H]); y = H - M; return true; } return false; };

  function text(t: string, o: { gras?: boolean; marime?: number; spatiu?: number } = {}) {
    const f = o.gras ? gras : normal, m = o.marime ?? 9;
    y -= o.spatiu ?? 0;
    for (const r of randuri(t, f, m, L - 2 * M)) {
      loc(m * 1.4);
      y -= m * 1.4;
      pg.drawText(r, { x: M, y: y + m * 0.3, size: m, font: f, color: NEGRU });
    }
  }

  function tabel(coloane: Coloana[], corp: string[][]) {
    const m = 7.5, pas = m * 1.35, pad = 3, W = L - 2 * M;
    const rand = (celule: string[], f: PDFFont, reia: boolean) => {
      const linii = celule.map((t, i) => t.split("\n").flatMap((x) => randuri(x, f, m, coloane[i].latime * W - 2 * pad)));
      const h = Math.max(...linii.map((l) => l.length)) * pas + 2 * pad;
      if (loc(h) && reia) cap();
      let x = M;
      linii.forEach((l, i) => {
        const w = coloane[i].latime * W;
        pg.drawRectangle({ x, y: y - h, width: w, height: h, borderColor: GRI, borderWidth: 0.5 });
        l.forEach((t, k) => pg.drawText(t, { x: x + pad, y: y - pad - (k + 1) * pas + m * 0.35, size: m, font: f, color: NEGRU }));
        x += w;
      });
      y -= h;
    };
    const cap = () => rand(coloane.map((c) => c.titlu), gras, false);
    y -= 4;
    loc(50);
    cap();
    corp.forEach((r) => rand(r, normal, true));
  }

  // Eticheta anexei stă într-o bandă adăugată deasupra paginii, ca să nu acopere documentul (și la pagini rotite).
  function eticheta(p: PDFPage, t: string) {
    const B = 18, m = 8, b = p.getCropBox(), rot = ((p.getRotation().angle % 360) + 360) % 360;
    const cutie = { ...b };
    let banda, poz;
    if (rot === 90) { cutie.x -= B; cutie.width += B; banda = { x: b.x - B, y: b.y, width: B, height: b.height }; poz = { x: b.x - 6, y: b.y + 10 }; }
    else if (rot === 180) { cutie.y -= B; cutie.height += B; banda = { x: b.x, y: b.y - B, width: b.width, height: B }; poz = { x: b.x + b.width - 10, y: b.y - 6 }; }
    else if (rot === 270) { cutie.width += B; banda = { x: b.x + b.width, y: b.y, width: B, height: b.height }; poz = { x: b.x + b.width + 6, y: b.y + b.height - 10 }; }
    else { cutie.height += B; banda = { x: b.x, y: b.y + b.height, width: b.width, height: B }; poz = { x: b.x + 10, y: b.y + b.height + 6 }; }
    p.setMediaBox(cutie.x, cutie.y, cutie.width, cutie.height);
    p.setCropBox(cutie.x, cutie.y, cutie.width, cutie.height);
    p.drawRectangle({ ...banda, color: rgb(0.93, 0.95, 0.93) });
    const lat = (rot % 180 === 0 ? b.width : b.height) - 20;
    p.drawText(randuri(t, gras, m, lat)[0], { ...poz, size: m, font: gras, color: NEGRU, rotate: degrees(rot) });
  }

  // Întoarce false dacă fișierul nu poate fi pus în PDF; atunci rămâne o pagină care o spune.
  async function copie(titlu: string, octeti: Uint8Array | null): Promise<boolean> {
    try {
      if (!octeti) throw new Error("lipsă");
      const semn = String.fromCharCode(...octeti.slice(0, 1024));
      if (semn.includes("%PDF-")) {
        const sursa = await PDFDocument.load(octeti);
        const pagini = await pdf.copyPages(sursa, sursa.getPageIndices());
        pagini.forEach((p, i) => { pdf.addPage(p); eticheta(p, pagini.length > 1 ? `${titlu} (pag. ${i + 1}/${pagini.length})` : titlu); });
        return true;
      }
      let img: PDFImage;
      if (octeti[0] === 0xff && octeti[1] === 0xd8) img = await pdf.embedJpg(octeti);
      else if (semn.startsWith("\x89PNG")) img = await pdf.embedPng(octeti);
      else throw new Error("format");
      const p = pdf.addPage([L, H - 18]);
      const s = img.scaleToFit(L - 2 * M, H - 18 - 2 * M);
      p.drawImage(img, { x: (L - s.width) / 2, y: (H - 18 - s.height) / 2, width: s.width, height: s.height });
      eticheta(p, titlu);
      return true;
    } catch {
      const p = pdf.addPage([L, H - 18]);
      eticheta(p, titlu);
      p.drawText("Copia nu a putut fi inclusă în PDF. Descarc-o separat din aplicație.", { x: M, y: H - 80, size: 10, font: normal, color: NEGRU });
      return false;
    }
  }

  return { text, tabel, copie, salveaza: () => pdf.save() };
}

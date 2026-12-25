// Reads a CV on this device. The PDF never leaves it: only its text does, and only after contact details are taken out.
window.CV = (() => {
  const LINES = /^\W*(permanent |current |home |postal |present )?(address|date of birth|d\.?\s?o\.?\s?b\.?|father('?s)?( name)?|mother('?s)?( name)?|gender|sex|marital status|nationality|religion|caste|category|aadhaa?r( no\.?| number)?|pan( no\.?| number)?|passport( no\.?| number)?|blood group|phone|mobile( no\.?)?|contact( no\.?)?|e-?mail)\s*[:\-–—].*$/i;
  function strip(text) {
    return text.split("\n").filter((l) => !LINES.test(l)).join("\n").replace(/\S+@\S+/g, " ").replace(/\b(https?:\/\/|www\.)\S+/gi, " ").replace(/\b[\w.-]+\.(com|in|org|net|io|me|app|dev)\/\S+/gi, " ")
      .replace(/\+?\(?\d[\d\s().\-–]{7,}\d/g, (m) => { const n = m.replace(/\D/g, "").length; return n < 10 || /(19|20)\d\d\D+(.*\D)?(19|20)\d\d/.test(m) ? m : " "; }).replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  }
  async function read(file) {
    if (file.size > 8e6) throw new Error("That file is over 8 MB. Save a smaller PDF and try again.");
    const data = new Uint8Array(await file.arrayBuffer()); if (!new TextDecoder("latin1").decode(data.slice(0, 1024)).includes("%PDF-")) throw new Error("That isn't a PDF. Save your CV as a PDF and try again.");
    let doc, text = "", linkedin = "";
    try {
      const pdf = await import("/pdf/pdf.js"); pdf.GlobalWorkerOptions.workerSrc = "/pdf/worker.js"; doc = await pdf.getDocument({ data, isEvalSupported: false, useWasm: false, disableFontFace: true }).promise;
      for (let i = 1; i <= Math.min(doc.numPages, 5); i++) { const p = await doc.getPage(i); for (const x of (await p.getTextContent()).items) text += (x.str || "") + (x.hasEOL ? "\n" : ""); text += "\n"; for (const a of await p.getAnnotations()) if (a.url) linkedin = linkedin || a.url; }
    } catch (e) { throw new Error(e && e.name === "PasswordException" ? "That PDF has a password. Save one without it and try again." : "We couldn't open that PDF. Try another, or fill this in yourself."); } finally { if (doc) doc.loadingTask.destroy(); }
    const m = `${text} ${linkedin}`.match(/linkedin\.com\/in\/[\w%-]+/i); text = strip(text);
    if (text.length < 150) throw new Error("This PDF looks like a picture, so there are no words to read. Export it again from Word or Google Docs, or fill this in yourself.");
    return { text: text.slice(0, 14000), linkedin: m ? "https://www." + m[0].replace(/^linkedin/i, "linkedin") : "" };
  }
  return { read, strip };
})();

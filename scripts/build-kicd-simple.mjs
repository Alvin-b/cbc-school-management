/* -------------------------------------------------------------
   build-kicd-simple.mjs
   - discovers every grade‑page and subject‑PDF on KICD using only
     the built‑in DOMParser (no cheerio/node-fetch needed).
   - writes one JSON per grade: kicd-subjects-GradeX.json
   ------------------------------------------------------------- */

import { writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';

// -----------------------------------------------------------------
// Helper: absolute URL
// -----------------------------------------------------------------
function absUrl(base, maybeRel) {
  try {
    return new URL(maybeRel, base).href;
  } catch {
    return maybeRel;
  }
}

// -----------------------------------------------------------------
// Fetch HTML string
// -----------------------------------------------------------------
async function fetchHtml(url) {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`HTTP ${resp.status} ${url}`);
  return resp.text();
}

// -----------------------------------------------------------------
// Parse HTML and return a document we can query
// -----------------------------------------------------------------
function parseHtml(html) {
  const parser = new DOMParser();
  return parser.parseFromString(html, 'text/html');
}

// -----------------------------------------------------------------
// 1. Grab the main navigation table
// -----------------------------------------------------------------
async function getNavigation() {
  const html = await fetchHtml('https://kicd.ac.ke/cbc-materials/curriculum-designs/regular-curriculum-designs/');
  const doc = parseHtml(html);
  const gradeMap = new Map();

  // The navigation table rows: we capture <td> text and the <a> href
  const rows = doc.querySelectorAll('table nav-table tbody tr'); // likely no class; use generic
  // Actually the table has no specific class in the markup we saw; we'll select all <tr> inside <table>
  const allRows = doc.querySelectorAll('table tr');
  for (const row of allRows) {
    const cells = row.querySelectorAll('td');
    if (cells.length < 2) continue;
    const titleEl = cells[0].querySelector('a');
    const linkEl = cells[1].querySelector('a');
    if (!titleEl || !linkEl) continue;
    const title = titleEl.textContent.trim();
    const href = linkEl.getAttribute('href');
    if (title && href) {
      gradeMap.set(title, absUrl('https://kicd.ac.ke', href));
    }
  }
  return gradeMap;
}

// -----------------------------------------------------------------
// 2. For a given grade page, collect subject PDF links
// -----------------------------------------------------------------
async function getSubjectsForGrade(gradeUrl) {
  const html = await fetchHtml(gradeUrl);
  const doc = parseHtml(html);
  const subjects = [];

  // The subject list appears to be <ul><li>…</li></ul> or similar.
  // We'll grab all <a> elements inside <li> elements.
  const listItems = doc.querySelectorAll('ul.subjects li, ol.subjects li, .subjects li, .design-list li');
  // fallback: just take all <li> in the page
  const allLis = doc.querySelectorAll('li');
  for (const li of allLis) {
    const anchors = li.querySelectorAll('a');
    if (anchors.length < 2) continue; // need at least name + download
    // Usually first <a> is the subject name, last <a> is the PDF download
    const nameAnchor = anchors[0];
    const pdfAnchor = anchors[anchors.length - 1];

    const subjectName = nameAnchor.textContent.trim();
    const pdfHref = pdfAnchor.getAttribute('href');
    if (!subjectName) continue;

    // Normalise subject id
    const normalized = subjectName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

    subjects.push({
      subjectId: normalized,
      subjectName: subjectName,
      pdfUrl: pdfHref ? absUrl(gradeUrl, pdfHref) : '',
    });
  }
  // Remove duplicates by subjectId
  const seen = new Set();
  return subjects.filter(s => {
    if (seen.has(s.subjectId)) return false;
    seen.add(s.subjectId);
    return true;
  });
}

// -----------------------------------------------------------------
// Main driver
// -----------------------------------------------------------------
(async () => {
  console.log('🔎 Fetching KICD navigation…');
  const gradeMap = await getNavigation();
  console.log(`🟢 Found ${gradeMap.size} grade pages`);

  for (const [gradeName, gradeUrl] of gradeMap) {
    console.log(`\n📂 Processing grade: ${gradeName}`);
    try {
      const subjects = await getSubjectsForGrade(gradeUrl);
      console.log(`   → ${subjects.length} subjects found`);

      const safeGrade = gradeName.replace(/\s+/g, '-').toLowerCase();
      const outPath = `kicd-subjects-${safeGrade}.json`;
      await writeFile(outPath, JSON.stringify(subjects, null, 2));
      console.log(`   ✔ saved → ${outPath}`);
    } catch (e) {
      console.error(`❌ Failed for ${gradeName}:`, e.message);
    }
  }

  console.log('\n🚀 Done. You now have PDF URL lists per grade.');
  console.log(
    'Next: optionally extract strand/sub‑strand from each PDF and merge into public/cbc-curriculum.json.'
  );
})();
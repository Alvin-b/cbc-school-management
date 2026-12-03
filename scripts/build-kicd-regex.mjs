/* -------------------------------------------------------------
   build-kicd-regex.mjs
   - discovers every grade‑page and subject‑PDF on KICD using
     simple regexes (no external DOM parser).
   - writes one JSON per grade: kicd-subjects-GradeX.json
   ------------------------------------------------------------- */

import { writeFile } from 'node:fs/promises';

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
// 1. Grab the main navigation table
// -----------------------------------------------------------------
async function getNavigation() {
  const html = await fetchHtml('https://kicd.ac.ke/cbc-materials/curriculum-designs/regular-curriculum-designs/');

  // regex to find <a href="...">...</a> inside <td> elements of a table
  // we look for patterns like <td>...</td> containing an <a>
  // Simple approach: find all <a> tags anywhere and keep those inside a <table>
  const aRegex = /<a\s+[^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/gi;
  const matches = [];
  let m;
  while ((m = aRegex.exec(html)) !== null) {
    matches.push({ href: m[1], text: m[2] });
  }

  // Now filter: we want links that are inside a <table> and the text
  // looks like a grade name (contains "Pre‑Primary", "Lower Primary", "Grade")
  // We'll reconstruct by checking if there is a <table> before the <a>.
  // Simpler: just collect all matches and later filter by known phrases.

  const gradeMap = new Map();
  const knownPhrases = [
    'Pre‑Primary', 'Lower Primary', 'Grade Four', 'Grade Five',
    'Grade Six', 'Grade Seven', 'Grade Eight', 'Grade Nine',
    'Grade Ten', 'Grade Eleven', 'Grade Twelve', 'Diploma'
  ];

  // For each match, check if the surrounding text contains a known phrase
  // We'll just take matches whose text matches any phrase.
  for (const { href, text } of matches) {
    const t = text.trim();
    for (const phrase of knownPhrases) {
      if (t.includes(phrase)) {
        // avoid duplicates: keep first occurrence
        if (!gradeMap.has(phrase)) {
          gradeMap.set(phrase, absUrl('https://kicd.ac.ke', href));
        }
        break;
      }
    }
  }
  return gradeMap;
}

// -----------------------------------------------------------------
// 2. For a given grade page, collect subject PDF links
// -----------------------------------------------------------------
async function getSubjectsForGrade(gradeUrl) {
  const html = await fetchHtml(gradeUrl);

  // regex to find all <a> href+text
  const aRegex = /<a\s+[^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/gi;
  const matches = [];
  let m;
  while ((m = aRegex.exec(html)) !== null) {
    matches.push({ href: m[1], text: m[2] });
  }

  // We need to pair subject name with PDF download link.
  // On the grade pages, each subject appears as:
  //   <li><a href="subject-page">Subject Name</a> <a href="pdf.pdf">Download</a></li>
  // Or sometimes just one <a> with pdf link.
  // We'll assume the last <a> in a contiguous group is the download.
  // We'll iterate through matches in order and build groups when
  // the href ends with .pdf or the text contains "Download".
  const subjects = [];
  const seen = new Set();

  for (let i = 0; i < matches.length; i++) {
    const { href, text } = matches[i];
    const t = text.trim();
    // skip empty
    if (!t) continue;

    // if this anchor is a PDF link (href ends with .pdf or text contains download)
    const isPdf = href.toLowerCase().endsWith('.pdf') || /download/i.test(t);

    if (isPdf) {
      // look backwards for a subject name anchor
      let j = i - 1;
      while (j >= 0) {
        const prev = matches[j];
        // stop if we hit another pdf anchor or a non-subject anchor
        if (prev.isPdf || /^\s*$/.test(prev.text.trim())) break;
        // use the first non-pdf anchor as subject name
        const subjName = prev.text.trim();
        if (subjName) {
          const normalized = subjName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
          if (!seen.has(normalized)) {
            seen.add(normalized);
            subjects.push({
              subjectId: normalized,
              subjectName: subjName,
              pdfUrl: absUrl(gradeUrl, href),
            });
          }
          break;
        }
        j--;
      }
    }
  }

  // Deduplicate by subjectId (already done via seen set)
  return subjects;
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
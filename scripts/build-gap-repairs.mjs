/**
 * Build the DB repair manifest from the PDF trace.
 *
 * Every recovered experience below is copied from the source curriculum-design
 * page named in curriculum-source/gap-evidence/<db-id>.txt. Rows marked
 * "remove" are table headers, header fragments or an appendix continuation,
 * not sub-strands.
 *
 * Run: node scripts/build-gap-repairs.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, 'curriculum-source', 'gap-evidence');
const OUT = path.join(ROOT, 'curriculum-source', 'gap-repairs.json');

const remove = {
  1102: {
    category: 'table-header',
    reason: 'Grade 8 English table header captured as a sub-strand: strand "Strand", sub-strand "Strand", outcomes "Sub strand".',
    evidence: 'English Grade 8, PDF pp. 102-103',
  },
  1507: {
    category: 'table-header',
    reason: 'Grade 6 English table header captured as a sub-strand: strand and sub-strand both "Listening and Speaking"; the real row is 9.1.1 Pronunciation and Speaking Fluency.',
    evidence: 'English Language Grade 6, PDF pp. 104-108',
  },
  2189: {
    category: 'table-header',
    reason: 'Grade 2 Kiswahili header fragment "Ndogo" (from "Mada Ndogo") captured as a sub-strand under Sarufi.',
    evidence: 'Kiswahili Grade 2, PDF p. 73',
  },
  2193: {
    category: 'table-header',
    reason: 'Grade 2 Kiswahili header fragment "Bora" captured as a sub-strand under Kuzungumza.',
    evidence: 'Kiswahili Grade 2, PDF p. 73',
  },
  2103: {
    category: 'table-header', grade: 'Grade 2', subject: 'Kiswahili',
    document: 'Kiswahili Grade 2 KICD Curriculum Design', pages: '73', strand: 'Sarufi', sub_strand: 'Ndogo',
    reason: 'Grade 2 Kiswahili header fragment "Ndogo" (from "Mada Ndogo") captured as a sub-strand under Sarufi.',
    evidence: 'Kiswahili Grade 2, PDF p. 73',
  },
  2107: {
    category: 'table-header', grade: 'Grade 2', subject: 'Kiswahili',
    document: 'Kiswahili Grade 2 KICD Curriculum Design', pages: '73', strand: 'Kuzungumza', sub_strand: 'Bora',
    reason: 'Grade 2 Kiswahili header fragment "Bora" captured as a sub-strand under Kuzungumza.',
    evidence: 'Kiswahili Grade 2, PDF p. 73',
  },
  308: {
    category: 'table-header', grade: 'Grade 4', subject: 'Christian Religious Education',
    document: 'CRE Grade 4 KICD Curriculum Design', pages: '49', strand: 'Strand 4.0', sub_strand: 'Strand',
    reason: 'Grade 4 CRE table header captured as a sub-strand: strand "Strand 4.0", sub-strand "Strand".',
    evidence: 'CRE Grade 4, PDF p. 49',
  },
  2973: {
    category: 'continuation-row',
    reason: 'Community Service Learning appendix continuation captured as a Data Handling sub-strand: the "sub-strand" is outcome (f) and the text is the CSL project plan, not curriculum-table content.',
    evidence: 'Mathematics Grade 9, PDF pp. 54-61 (printed pp. 45-46)',
  },
};

const manual = {
  // PDF p. 19-20: the last three experiences sit after the inquiry column.
  378: {
    pages: [19, 20],
    experiences: [
      'brainstorm on how their communities use natural resources',
      'in small groups, discuss how their communities have misused natural resources; write the points on charts and present to the class',
      'conduct an online or library search on how human beings have used and misused natural resources and make a PowerPoint presentation/posters to the class',
      'debate on the effects of destroying the environment',
      'read in turns Genesis 2:15, Exodus 23:10-11, Deuteronomy 20:19 and discuss the Biblical teachings on good use of God’s creation, write the points on charts and present to the class',
      'in pairs compose songs on the beauty of God’s creation',
      'engage in cleaning the school, as a way of conserving the environment',
    ],
  },
  // PDF p. 95: row is U-U, not U; recover the full heading, strand and outcomes.
  2339: {
    pages: [95, 96],
    sub_strand: 'Umoja na Wingi wa Nomino: Ngeli ya U-U',
    strand: 'Sarufi',
    outcomes: [
      'kutambua nomino katika ngeli ya U-U katika matini mbalimbali ili kuzibainisha',
      'kuandika nomino za ngeli ya U-U katika umoja na wingi',
      'kuandika umoja na wingi wa mafungu ya maneno katika ngeli ya U-U',
      'kuchangamkia kutumia nomino za ngeli ya U-U katika mawasiliano',
    ],
    experiences: [
      'atambue nomino katika ngeli ya U-U (k.m: uji, ugali, uhuru, ujanja, urafiki) kwenye kadi za maneno, mti wa maneno, tarakilishi au kapu la maneno akiwa peke yake, wawiliwawili au katika vikundi',
      'atambue nomino katika ngeli ya U-U katika sentensi',
      'atambue nomino katika ngeli ya U-U katika kifungu kifupi',
      'aandike daftarini mwake nomino katika ngeli ya U-U katika umoja na wingi',
      'asikize usomaji wa nomino za ngeli ya U-U kutoka kwenye tepurekoda au kinasasauti',
      'aandike mafungu ya maneno yenye nomino za ngeli ya U-U katika umoja na wingi',
      'ajaze mapengo kwa kutumia nomino za ngeli ya U-U kwa maandishi ya mkono au kwa tarakilishi',
    ],
  },
  1791: {
    pages: [29, 30],
    experiences: [
      'brainstorm ideas on the theme of safety at home',
      'write short notes on the theme',
      'collaborate to read written or online (or any other electronic sources) texts on the theme',
      'discuss the main points of the texts on the theme',
      'team up with peers to paraphrase the main points from each of the texts (not more than 80 words)',
      'exchange the written work with peers in class for review',
    ],
  },
  1797: {
    pages: [41, 42],
    experiences: [
      'take turns to narrate accounts of social events that they attended',
      'work jointly to outline key features of a narrative from a sample on a chart',
      'discuss features of a narrative',
      'compose a simple narrative about the theme on cultural diversity and read to peers for review',
      'keep the narrative created in the portfolio',
    ],
  },
  1802: {
    pages: [51, 52],
    experiences: [
      'study pictures of talents and gifts and discuss with peers',
      'take turns to read a text on talents and gifts',
      'work jointly with peers to pick out the main ideas in each paragraph',
      'work with others to answer comprehension questions',
      'work with peers to create a list of vocabulary from the reading text',
      'construct sentences using the vocabulary identified',
      'collaboratively peer review the sentences constructed',
      'conduct a reader’s theatre on a level appropriate reader',
    ],
  },
  1803: {
    pages: [53, 54],
    experiences: [
      'read varied paragraphs related to the theme with peers',
      'work with peers to discuss the parts of a paragraph',
      'prepare sentence strips to form a coherent paragraph',
      'work with peers to reorganise the jumbled up sentence strips to form a coherent paragraph',
      'use topic sentences to begin paragraphs and complete the story',
      'peer review each other’s topical paragraphs',
    ],
  },
  2832: {
    pages: [38, 44],
    experiences: [
      'use safe objects from the environment to recognise different shapes such as rectangles, triangles, circles, and oval',
      'make patterns of their choice using the three shapes',
      'make patterns, colour them and share with classmates',
    ],
  },
  2985: {
    pages: [34, 36],
    experiences: [
      'brainstorm and present the meaning of the terms ‘entrepreneur’ and ‘entrepreneurship’',
      'discuss and present on the importance of entrepreneurship to an individual and community',
      'download and watch a video clip or use available resources to search for information on qualities of an entrepreneur',
      'conduct self-assessment on entrepreneurial qualities',
      'use available resources to search for and present the meaning and sources of business ideas',
      'compile a list of business ideas and determine their viability as business opportunities',
      'read, analyse and present on a case study about the factors that enhance business success',
    ],
  },
  2999: { pages: [34, 35] },
  3000: {
    pages: [36, 37],
    experiences: [
      'discuss and present the meaning and importance of marketing',
      'interact with available resources on sources of information about the market and its potential customers',
      'read and analyse a case study on factors considered when selecting a suitable market for goods and services',
      'use print or digital media search and present information on ICT tools used in marketing of goods and services',
    ],
  },
  3159: {
    pages: [14, 15],
    experiences: [
      'brainstorm the meaning of a career path',
      'engage a resource person to discuss factors to consider in the selection of a pathway',
      'use digital devices/print materials to examine requirements for social science pathway',
      'create and display charts with pathways and their respective requirements',
      'create and display posters on pathways and their respective requirements using locally available resources',
      'choose and journal possible tracks in a given pathway for academic growth',
      'compose and recite poems on pathway choices',
    ],
  },
};

const files = fs.readdirSync(EVIDENCE).filter((name) => /^\d+\.txt$/.test(name));
const repairs = [];
for (const file of files) {
  const id = Number(file.replace('.txt', ''));
  if (remove[id]) continue;
  const text = fs.readFileSync(path.join(EVIDENCE, file), 'utf8');
  const match = text.match(/Proposed experiences:\s*(\[[\s\S]*?\])\nNote:/);
  let experiences = manual[id]?.experiences || [];
  if (!experiences.length && match) {
    try { experiences = JSON.parse(match[1]); } catch { experiences = []; }
  }
  if (!experiences.length) {
    throw new Error(`No experiences recovered for DB row ${id}`);
  }
  repairs.push({
    id,
    category: 'page-or-row-mapping',
    experiences,
    ...(manual[id] || {}),
  });
}

const DB = process.env.CURRICULUM_DB
  || 'C:/Users/NEXTGEN/Desktop/curriculum-data-integration/data/curriculum.db';
const ids = repairs.map((row) => row.id).join(',');
const raw = execFileSync('sqlite3', ['-json', DB, `
  SELECT ss.id, g.display AS grade, sub.name AS subject, d.title AS document,
         ss.page_start, ss.page_end, s.name AS strand, ss.name AS sub_strand
  FROM sub_strands ss
  LEFT JOIN grades g ON g.id = ss.grade_id
  LEFT JOIN documents d ON d.id = ss.document_id
  LEFT JOIN subjects sub ON sub.id = d.subject_id
  LEFT JOIN strands s ON s.id = ss.strand_id
  WHERE ss.id IN (${ids})
`], { maxBuffer: 16 * 1024 * 1024, encoding: 'utf8' }).trim();
const metadata = new Map((raw ? JSON.parse(raw) : []).map((row) => [row.id, row]));
for (const row of repairs) {
  Object.assign(row, metadata.get(row.id) || {});
  if (manual[row.id]) Object.assign(row, manual[row.id]);
}

const payload = {
  note: 'Recovered from the official KICD curriculum-design PDF pages recorded in gap-evidence. Applied to SQLite, then exported; no website JSON was hand-edited.',
  removed: Object.entries(remove).map(([id, value]) => ({ id: Number(id), ...value })),
  repairs,
};
fs.writeFileSync(OUT, JSON.stringify(payload, null, 2));
console.log(`Wrote ${OUT}: ${repairs.length} repairs, ${payload.removed.length} removals`);
for (const grade of ['Grade 1', 'Grade 2', 'Grade 3']) {
  console.log(`${grade}: ${repairs.filter((r) => r.grade === grade).length} repairs`);
}

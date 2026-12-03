# Schemes of Work — how CBC does it, and how ElimuTrack does it

Research notes and implementation spec for building term schemes of work from the
KICD curriculum designs. Written after the sample Grade 3 English scheme
(WK · LSN · STRAND · SUB-STRAND · LESSON LEARNING OUTCOMES · LEARNING EXPERIENCES ·
KEY INQUIRY QUESTIONS · LEARNING RESOURCES · ASSESSMENT METHODS · REFL).

## 1. The chain: design → scheme of work → lesson plan

CBC planning is three documents, each one narrower than the last.

| Document | Who publishes it | Grain | What it fixes |
|---|---|---|---|
| Curriculum design | KICD (per learning area, per grade) | Strand → sub-strand | What must be taught, the expected outcomes, suggested experiences, key inquiry questions, suggested resources, assessment guidance and a **suggested number of lessons** per sub-strand. |
| Scheme of work | The school / teacher | **Week → lesson** | When each sub-strand is taught in this term, in this timetable, for this class, and what evidence of learning will be collected. |
| Lesson plan | The teacher | One lesson | How that single period runs: introduction, development, conclusion, materials. |

So a scheme is not a copy of the design. It is the design *distributed over the
school's real teaching weeks and periods* — which is why two schools teaching the
same Grade 3 English design legitimately have different schemes.

## 2. Column by column

| Column | Holds | Where it comes from |
|---|---|---|
| **WK** | School-calendar week number of the term | School calendar, not a fixed 13 |
| **LSN** | Period number inside that week for this learning area | Timetable: the subject's nth lesson that week |
| **STRAND** | Broad heading, verbatim from the design | Design, copied word for word |
| **SUB-STRAND** | Narrower unit under the strand, verbatim | Design |
| **LESSON LEARNING OUTCOMES** | What learners can do by the end of *this* lesson | A selection from the design's specific learning outcomes — not the whole sub-strand's list pasted into every row |
| **LEARNING EXPERIENCES** | What learners actually do (listen, count, discuss, make, present) | Design's suggested experiences, adapted to time and materials |
| **KEY INQUIRY QUESTIONS** | Open questions that drive the inquiry | Design's questions, chosen to fit the lesson |
| **LEARNING RESOURCES** | Concrete materials, texts, equipment, local resources | Design's suggestions plus what the school has |
| **ASSESSMENT METHODS** | Observation, oral questions, written exercise, checklist, rubric, project | Design's assessment guidance, stated as a method |
| **REFL** | Filled in **after teaching**: covered or not, who struggled, what to change | Teacher |

Two conventions in the sample worth matching:

- **Rows are lessons, not weeks.** One week with five periods produces up to five
  rows, each with its own outcome and experiences.
- **Strand and sub-strand cells merge** across the consecutive lessons that share
  them, so a sub-strand taught over three lessons prints once with three outcome
  rows beside it.

## 3. The time arithmetic

A "lesson" is a scheduled period, and its length changes with the band:

| Band | Period length |
|---|---|
| Grades 1–3 | 30 minutes |
| Grades 4–6 | 35 minutes |
| Grades 7–9 | 40 minutes |

Rationalised periods per week (KICD rationalisation, PPI counted separately):

| Learning area | Gr 1–3 | Gr 4–6 | Gr 7–9 |
|---|---|---|---|
| English | 5 | 5 | 5 |
| Kiswahili / KSL | 4 | 4 | 4 |
| Mathematics | 5 | 5 | 5 |
| Religious Education | 3 | 3 | 4 |
| Environmental Activities | 4 | – | – |
| Science & Technology | – | 4 | – |
| Integrated Science | – | – | 5 |
| Social Studies | – | 3 | 4 |
| Agriculture (and Nutrition) | – | 4 | 4 |
| Pre-Technical Studies | – | – | 4 |
| Creative Activities / Creative Arts & Sports | 7 | 6 | 5 |
| Indigenous Language Activities | 2 | – | – |
| PPI | 1 | 1 | 1 |

Term capacity therefore is *teaching weeks × periods per week*: Grade 3 English at
5 periods across 13 teaching weeks is 65 lessons; Grade 8 Mathematics is the same
65 at 40 minutes each. The design's suggested lesson counts per sub-strand should
add up to roughly that; where they don't, the teacher trims or extends, and the
scheme records the decision.

Never hard-code 13 weeks: terms run 13 or 14 weeks and schools lose weeks to
exams, mid-terms and closures. The scheme needs a term start/end (or a week
count) configured per term, with non-teaching weeks skipped.

## 4. Where ElimuTrack stands today

### Data model

```
scheme_rows(id, tenant_id, staff_id, author, stream, subject_id, term, week,
            strand, sub_strand, outcomes, experiences, inquiry, resources,
            assessment, remarks, created_at, updated_at)
UNIQUE (tenant_id, stream, subject_id, term, week)
```

Mapping to the sample is almost complete already:

| Sample column | Our field | Status |
|---|---|---|
| WK | `week` | ✅ |
| LSN | — | ❌ **missing** |
| STRAND | `strand` | ✅ |
| SUB-STRAND | `sub_strand` | ✅ |
| LESSON LEARNING OUTCOMES | `outcomes` (newline-separated) | ✅ |
| LEARNING EXPERIENCES | `experiences` | ✅ |
| KEY INQUIRY QUESTIONS | `inquiry` | ✅ |
| LEARNING RESOURCES | `resources` | ✅ |
| ASSESSMENT METHODS | `assessment` | ✅ |
| REFL | `remarks` | ✅ (rename in UI to "Reflection") |

The blocking mismatch is grain: **our unique index is one row per week**, the
official format is one row per lesson. That single constraint is what forced the
`DUPLICATE_WEEK` behaviour now in the UI — a teacher cannot write the five lessons
of week 2.

### Curriculum data

The schemes page builds its strand list from `/api/kicd`, which reads
`kicd_curriculum_items` + `kicd_designs`. Measured on the live tenant:

- **Grade 1 Mathematics: 1 strand** ("Numbers", sub-strand "Whole Numbers") and
  **Grade 1 English: 1 strand** ("Listening & Speaking") — both seeded samples.
  Kiswahili, Environmental Activities, CRE and Creative Activities: 0.
- The rest of the library is the same five sample designs (Grades 1, 2, 4, 5).
- The local dev database holds the abandoned PDF import: 4,494 designs and 31,471
  items whose `strand` cells are often running text ("the learner should be able
  to: a) identity…"). The app filters them out rather than showing them.

So strand/sub-strand data must be imported per grade before any class can build a
scheme from the design.

Two defects were found while surveying this and are worth recording:

- **The seeds claim to be official.** `ensureKicdLibrary` writes five hand-written
  designs with `origin = 'kicd'`, so the page badges invented sample content
  "Official KICD". They should be `origin = 'sample'` (the schema and the page
  already support that value, and `listKicd` filters samples out unless
  `includeSample=1`, so both sides need to change together).
- **Seed subject ids did not match the catalogue.** The seeds store `english` and
  `math`, while a Grade 1 class asks for `eng_p` / `math_p`. Maths worked only by
  the coincidence of a `math ↔ math_p` alias; Grade 1 English resolved to zero
  designs. Fixed 2026-11-08 with `SUBJECT_ID_ALIASES` in `worker/src/index.js`,
  which now accepts `eng_p ↔ english ↔ eng`, `kis_p ↔ kiswahili ↔ kis ↔ ksl`,
  `cre ↔ rel_p ↔ reled`, `crt_p ↔ creative ↔ arts` and the rest.

### Printing

`ReportCard` and `Timetable` have print styles; `Schemes` has none. There is no
way to produce the sheet in the sample.

## 5. Verified strand structure (from KICD designs)

Verbatim headings confirmed against KICD-published designs. Grades are not
interchangeable — a Grade 5 list is not a Grade 4 list.

| Grade · learning area | Strands | Example sub-strands | Source |
|---|---|---|---|
| Gr 1 Mathematical Activities | Numbers; Measurement; Geometry | Pre-Number Activities, Whole Numbers, Addition, Subtraction; Length; Lines, Shapes | [design](https://doyenpublishers.com/wp-content/uploads/2025/04/Grade-1-Mathematics-Activities-Curriculum-Design.pdf) |
| Gr 1–3 English Language Activities | Listening and Speaking; Reading; Language Use; Writing | Pronunciation and Vocabulary; Pre-reading, Word Reading, Fluency, Comprehension | [design](https://freeexams.co.ke/wp-content/uploads/2024/11/GRADE-1-3-ENGLISH-LANGUAGE-ACTIVITIES.pdf) |
| Gr 3 Environmental Activities | Social Environment; Natural Environment; Resources in Our Environment | Weather, Soil, Heat, Water, Plants, Animals, Waste Materials | [design](https://freeexams.co.ke/wp-content/uploads/2024/11/GRADE-1-3-ENVIRONMENTAL-ACTIVITIES.pdf) |
| Gr 1–3 CRE Activities | Creation; The Holy Bible (further strands unverified) | Self awareness, My Family, Creation of Plants and Animals; The Word of God, Joseph and His Brothers | [design](https://freeexams.co.ke/wp-content/uploads/2024/11/GRADE-1-3-CRE.pdf) |
| Gr 5 Mathematics | Numbers; Measurement; Geometry; Data Handling | Whole Numbers; Area, Volume, Capacity, Mass, Time, Money; Lines, Angles, 3-D Objects; Data Representation | [design](https://freeexams.co.ke/wp-content/uploads/2024/11/GRADE-5-MATHEMATICS-Curriculum-Designs.pdf) |
| Gr 4 Science & Technology | Living Things and their Environment; Matter; Force and Energy | Plants; Properties of matter | [design](https://cbcelimu.com/wp-content/uploads/2024/12/GRADE.4.SCIENCE.pdf) |
| Gr 4 Agriculture and Nutrition | Conservation of Resources; Food Production Processes (further strands unverified) | Soil Conservation, Water Conservation, Fuel Conservation, Conserving Wild Animals | [design](https://cbcelimu.com/wp-content/uploads/2024/12/GRADE.4.AGRICULTURE.NUTRITION.16.1.2024.pdf) |
| Gr 4 Creative Arts | Creating and Executing; Performing and Displaying; Appreciation in Creative Arts | — | [design](https://freeexams.co.ke/wp-content/uploads/2024/11/GRADE-4-CREATIVE-ARTS-Curriculum-Designs.pdf) |
| Gr 8 Mathematics | Numbers; Algebra; Measurements; Geometry; Data Handling and Probability | Integers, Fractions, Decimals, Squares and Square Roots; Algebraic Expressions, Linear Equations; Geometrical Constructions; Probability | [design](https://freeexams.co.ke/wp-content/uploads/2024/11/Mathematics-Grade-8-Curriculum-Designs.pdf) |
| Gr 7 Integrated Science | Scientific Investigation; Mixtures, Elements and Compounds; Living Things and their Environment; Force and Energy | Human Reproductive System, Human Excretory System; Electrical Energy, Magnetism (design suggests 150 lessons) | [design](https://teacherspalace.co.ke/uploads/documents/integrated-science-grade-7-july-2024-unlocked-2025-01-05-RIjjdLHIsE.pdf) |
| Gr 7 Agriculture and Nutrition | Conservation of Resources; Food Production Processes; Hygiene Practices; Production Techniques | Controlling soil pollution, Conserving food nutrients, Sewing Skills: Knitting | [design](https://www.eeducationgroup.com/wp-content/uploads/2024/01/GRADE-7-AGRICULTURE-NUTRITION.pdf) |
| Gr 7 Social Studies | Social Studies and Personal Development; People and Relationships (further strands unverified) | Self-Exploration, Human Origin, Early Civilisation, Slavery and Servitude | [design](https://freeexams.co.ke/wp-content/uploads/2024/11/Social-Studies-Grade-7-Curriculum-Designs.pdf) |
| Gr 7 Creative Arts and Sports | Foundations of Creative Arts and Sports; Creating and Performing in Creative Arts and Sports (further strands unverified) | Introduction to Creative Arts and Sports, Components of Creative Arts and Sports | [design](https://freeexams.co.ke/wp-content/uploads/2024/11/Creative-Arts-Sports-Grade-7-Curriculum-Designs.pdf) |
| Gr 6 Social Studies | Natural and the Built Environments (further strands unverified) | Position and Size of Countries in Eastern Africa | [design](https://www.teacherspalace.co.ke/uploads/documents/grade-6-social-studies-revised-oct-1-unlocked-2025-01-05-9sliAQRfhA.pdf) |

### What is not verified, and must not be guessed

Complete verbatim lists are still missing for: Grades 1–3 Kiswahili, IRE, HRE,
Creative Activities and Indigenous Languages; Grades 4–6 Kiswahili, CRE/IRE/HRE,
and the full strand sets for English, Mathematics, Science & Technology,
Agriculture and Social Studies in each of Grades 4–6; Grades 7–9 English,
Kiswahili, Mathematics, Pre-Technical Studies, Social Studies, Creative Arts and
Sports, Religious Education and Integrated Science (Grades 8–9).

Each of those needs its own design PDF opened and its strand headings transcribed
for **that grade**. Do not carry a list across grades or from a pre-2024 design:
the rationalisation moved learning areas and content.

## 6. How we build it

### 6.1 Schema: one row per lesson

```sql
ALTER TABLE scheme_rows ADD COLUMN lesson INTEGER NOT NULL DEFAULT 1;
ALTER TABLE scheme_rows ADD COLUMN reflection TEXT NOT NULL DEFAULT '';  -- or reuse remarks
DROP INDEX idx_scheme_unique;
CREATE UNIQUE INDEX idx_scheme_unique
  ON scheme_rows (tenant_id, stream, subject_id, term, week, lesson);
```

Migration for existing rows: `lesson = 1`, so every current week keeps its meaning.
`remarks` already holds reflection in practice (the page pipes it into
`teacher_reflection` when generating a lesson plan); rename the UI label to
"Reflection" and keep the column.

Terms need a capacity, not a guess:

```sql
CREATE TABLE terms (
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL,
  name TEXT NOT NULL,            -- "Term 1 2027"
  start_date TEXT, end_date TEXT,
  teaching_weeks INTEGER,        -- 13 by default
  non_teaching_weeks TEXT,       -- JSON week numbers skipped
  UNIQUE (tenant_id, name)
);
```

### 6.2 Import: designs per grade

`kicd_designs` already carries everything a scheme needs — `strand`, `sub_strand`,
`outcomes`, `experiences`, `inquiry`, `resources`, `standards` (assessment) — plus
`origin`, `source_url`, `version_label`. Add `suggested_lessons INTEGER` so the
distribution algorithm has the design's own lesson counts.

Importer requirements:

1. One JSON set per (grade, learning area), transcribed from that grade's design.
2. `origin = 'kicd'`, `source_url` and `version_label` filled in, so the pink
   "Official KICD" badge means something.
3. Idempotent upsert keyed on (tenant, grade, subject, strand, sub_strand), so a
   corrected import replaces rather than duplicates.
4. A dry-run report: counts per grade/subject, any sub-strand with no outcomes,
   any strand whose lessons sum away from term capacity.
5. Never auto-generate curriculum text. If a grade has no import, the class shows
   the manual-entry CTA that exists today.

### 6.3 Generating a scheme from a design

The teacher picks class + learning area + term, and we propose a full term:

1. Capacity = teaching weeks × periods per week for that learning area and band.
2. Take the design's sub-strands in published order, each with
   `suggested_lessons` (or a fallback: split remaining capacity evenly).
3. Walk weeks 1..N, filling `lesson` 1..periods, allocating sub-strands in order.
4. For each lesson row prefill `strand`, `sub_strand`, `outcomes` (the share of
   outcomes for that lesson), `experiences`, `inquiry`, `resources`, `assessment`.
5. Show the whole term as an editable table; the teacher moves rows, splits a
   sub-strand across more lessons, or drops a week. Nothing is written until they
   save.

That is the difference between "create a row" and "write a scheme of work".

### 6.4 The page

- Table view with the sample's columns, `.print` styles like `ReportCard`: school
  and class header, teacher name and term, merged strand/sub-strand cells, rows
  per lesson, ruled borders.
- Filters stay (class, learning area, term); add "jump to week".
- Actions per row: edit, duplicate to next lesson, generate lesson plan, generate
  record of work (both exist), delete.
- Coverage panel stays: which sub-strands are planned, which aren't.

### 6.5 Order of work

0. Fix the seed labelling (`origin = 'sample'`, canonical subject ids) — done for
   the id aliases, still open for the badge.
1. `lesson` column + index change + migration (`lesson = 1`), API accepts it,
   `DUPLICATE_WEEK` becomes `DUPLICATE_LESSON` and fires only on the same lesson.
2. Page: lesson field in the modal, lesson in the list, rows grouped by week.
3. Print/sheet view matching the sample.
4. Term capacity (weeks per term) and the "fill the term" generator.
5. Curriculum import per grade, starting with the grades the school actually
   teaches, with the dry-run report.

Steps 1–3 make the sheet match the sample. Step 4 makes it fast. Step 5 makes the
strand lists real.

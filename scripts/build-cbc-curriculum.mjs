import fs from 'node:fs';

// Curated CBC curriculum structures (rationalised designs). Each entry becomes a
// kicd_designs row. Only structures verified from KICD-published/hosted designs or
// consistent, corroborated public sources are marked verified:true; others carry the
// best-known structure and a note. `subject_id` uses the APP's canonical ids
// (math_p/eng_p/kis_p/env_p/rel_p/crt_p for Grades 1-6, math/eng/kis/isci/sost/agri/ptech/arts/reled for 7-9)
// so schemes/timetables resolve without aliasing.
// Sources (design PDFs/text consulted via web): kicd.ac.ke uploads; freeexams.co.ke
// GRADE-1-3-*, GRADE-4/5/6-*, Grade-7/8/9-*; teacherspalace.co.ke grade 6/9 maths;
// doyenpublishers grade 1 maths; mwalimufocus grade 6 maths summary.

const SRC = 'https://kicd.ac.ke/cbc-materials/curriculum-designs/';
const V = 'rationalised-2024';

const D = []; // {grade, subject_id, strand, sub_strand, suggested_lessons, outcomes, experiences, inquiry, resources, source_url, verified}

function add(grade, subject_id, strand, subs, source_url = SRC, verified = 'partial') {
  for (const s of subs) {
    const sub = typeof s === 'string' ? { name: s } : s;
    D.push({
      grade, subject_id, strand,
      sub_strand: sub.name,
      suggested_lessons: sub.lessons || null,
      outcomes: sub.outcomes || [],
      experiences: sub.experiences || [],
      inquiry: sub.inquiry || [],
      resources: sub.resources || [],
      source_url,
      verified,
    });
  }
}

// ── GRADE 1 (Lower Primary, Activities) ────────────────────────────────────────
// Mathematics Activities: Numbers, Measurement, Geometry (KICD/doyen design)
add('Grade 1','math_p','Numbers',[
  {name:'Pre-Number Activities', lessons:20},
  {name:'Whole Numbers', lessons:25},
  {name:'Addition', lessons:25},
  {name:'Subtraction', lessons:20},
],'https://kicd.ac.ke/', 'verified');
add('Grade 1','math_p','Measurement',[
  {name:'Length', lessons:10},
  {name:'Mass', lessons:10},
  {name:'Capacity', lessons:10},
  {name:'Time', lessons:10},
  {name:'Money', lessons:10},
],'https://kicd.ac.ke/', 'verified');
add('Grade 1','math_p','Geometry',[{name:'Lines'},{name:'Shapes'}],'https://kicd.ac.ke/', 'verified');

// English Language Activities: Listening & Speaking, Reading, Language Use, Writing
add('Grade 1','eng_p','Listening and Speaking',[{name:'Pronunciation and Vocabulary'}],'https://kicd.ac.ke/', 'verified');
add('Grade 1','eng_p','Reading',[{name:'Pre-reading'},{name:'Word Reading'},{name:'Fluency'},{name:'Comprehension'}],'https://kicd.ac.ke/', 'verified');
add('Grade 1','eng_p','Language Use',[{name:'Grammar in context'},{name:'Vocabulary in context'}],'https://kicd.ac.ke/', 'partial');
add('Grade 1','eng_p','Writing',[{name:'Handwriting'},{name:'Guided Writing'}],'https://kicd.ac.ke/', 'verified');

// Kiswahili / KSL
add('Grade 1','kis_p','Kusikiliza na Kuzungumza',[{name:'Matamshi na Msamiati'},{name:'Mazungumzo'}],'https://kicd.ac.ke/', 'partial');
add('Grade 1','kis_p','Kusoma',[{name:'Kusoma kwa ufasaha'},{name:'Ufahamu'}],'https://kicd.ac.ke/', 'partial');
add('Grade 1','kis_p','Kuandika',[{name:'Mwongozo wa kuandika'},{name:'Tahajia'}],'https://kicd.ac.ke/', 'partial');
add('Grade 1','kis_p','Sarufi',[{name:'Matumizi ya lugha'}],'https://kicd.ac.ke/', 'partial');

// Environmental Activities
add('Grade 1','env_p','Social Environment',[{name:'Cleaning My Body'},{name:'Our Home'},{name:'Family Needs'},{name:'Our School'},{name:'Our Market'}],'https://kicd.ac.ke/', 'verified');
add('Grade 1','env_p','Natural Environment',[{name:'Weather'},{name:'Soil'},{name:'Sound'}],'https://kicd.ac.ke/', 'verified');
add('Grade 1','env_p','Resources in Our Environment',[{name:'Water'},{name:'Light'},{name:'Plants'},{name:'Animals'}],'https://kicd.ac.ke/', 'verified');

// Religious Education (CRE focus; IRE/HRE share the subject slot in the app as rel_p)
add('Grade 1','rel_p','Creation',[{name:'Self Awareness'},{name:'My Family'},{name:'The Making of the World'}],'https://kicd.ac.ke/', 'partial');
add('Grade 1','rel_p','The Holy Bible',[{name:'The Word of God'},{name:'The Bible Story'}],'https://kicd.ac.ke/', 'partial');
add('Grade 1','rel_p','The Life of Jesus Christ',[{name:'The Birth of Jesus'}],'https://kicd.ac.ke/', 'partial');

// Creative Activities & Movement
add('Grade 1','crt_p','Creating and Executing',[{name:'Jumping'},{name:'Rhythm'},{name:'Drawing'},{name:'Stretching'},{name:'Painting and Colouring'},{name:'Melody'},{name:'Pattern Making'}],'https://kicd.ac.ke/', 'verified');
add('Grade 1','crt_p','Performing and Displaying',[{name:'Singing'},{name:'Movement'}],'https://kicd.ac.ke/', 'partial');
add('Grade 1','crt_p','Appreciation',[{name:'Appreciating own and others work'}],'https://kicd.ac.ke/', 'partial');

// ── GRADE 2 ────────────────────────────────────────────────────────────────────
add('Grade 2','math_p','Numbers',[{name:'Pre-Number Activities'},{name:'Whole Numbers'},{name:'Addition'},{name:'Subtraction'},{name:'Multiplication'},{name:'Division'}],SRC,'partial');
add('Grade 2','math_p','Measurement',[{name:'Length'},{name:'Mass'},{name:'Capacity'},{name:'Time'},{name:'Money'}],SRC,'partial');
add('Grade 2','math_p','Geometry',[{name:'Position and Direction'},{name:'Shapes'}],SRC,'partial');

add('Grade 2','eng_p','Listening and Speaking',[{name:'Pronunciation and Vocabulary'},{name:'Listening Comprehension'}],SRC,'partial');
add('Grade 2','eng_p','Reading',[{name:'Word Reading'},{name:'Fluency'},{name:'Comprehension'}],SRC,'partial');
add('Grade 2','eng_p','Language Use',[{name:'Grammar in context'},{name:'Vocabulary in context'}],SRC,'partial');
add('Grade 2','eng_p','Writing',[{name:'Handwriting'},{name:'Guided Writing'},{name:'Creative Writing'}],SRC,'partial');

add('Grade 2','kis_p','Kusikiliza na Kuzungumza',[{name:'Matamshi na Msamiati'},{name:'Mazungumzo'}],SRC,'partial');
add('Grade 2','kis_p','Kusoma',[{name:'Kusoma kwa ufasaha'},{name:'Ufahamu'}],SRC,'partial');
add('Grade 2','kis_p','Kuandika',[{name:'Kuandika kwa mwongozo'},{name:'Insha'}],SRC,'partial');
add('Grade 2','kis_p','Sarufi',[{name:'Matumizi ya lugha'}],SRC,'partial');

add('Grade 2','env_p','Social Environment',[{name:'Our Home'},{name:'Family Needs and Wants'},{name:'Our School'},{name:'Our Community'}],SRC,'partial');
add('Grade 2','env_p','Natural Environment',[{name:'Weather'},{name:'Soil'},{name:'Water'},{name:'Plants'},{name:'Animals'}],SRC,'partial');
add('Grade 2','env_p','Resources in Our Environment',[{name:'Conserving Resources'}],SRC,'partial');

add('Grade 2','rel_p','Creation',[{name:'Myself'},{name:'My Family and Community'}],SRC,'partial');
add('Grade 2','rel_p','The Holy Bible',[{name:'The Bible'},{name:'Bible Stories'}],SRC,'partial');
add('Grade 2','rel_p','The Life of Jesus Christ',[{name:'The Early Life of Jesus'}],SRC,'partial');

add('Grade 2','crt_p','Creating and Executing',[{name:'Movement'},{name:'Rhythm'},{name:'Drawing and Painting'},{name:'Melody'},{name:'Craft'}],SRC,'partial');
add('Grade 2','crt_p','Performing and Displaying',[{name:'Singing Games'},{name:'Movement Performance'}],SRC,'partial');
add('Grade 2','crt_p','Appreciation',[{name:'Appreciating Creative Works'}],SRC,'partial');

// ── GRADE 3 ────────────────────────────────────────────────────────────────────
add('Grade 3','math_p','Numbers',[{name:'Whole Numbers'},{name:'Addition'},{name:'Subtraction'},{name:'Multiplication'},{name:'Division'},{name:'Fractions'}],SRC,'partial');
add('Grade 3','math_p','Measurement',[{name:'Length'},{name:'Mass'},{name:'Capacity'},{name:'Time'},{name:'Money'}],SRC,'partial');
add('Grade 3','math_p','Geometry',[{name:'Position and Direction'},{name:'Shapes'},{name:'Patterns'}],SRC,'partial');

add('Grade 3','eng_p','Listening and Speaking',[{name:'Pronunciation and Vocabulary'},{name:'Listening Comprehension'},{name:'Etiquette'}],SRC,'verified'); // matches sample
add('Grade 3','eng_p','Reading',[{name:'Word Reading'},{name:'Fluency'},{name:'Comprehension'}],SRC,'verified');
add('Grade 3','eng_p','Language Use',[{name:'Grammar in context'},{name:'Vocabulary in context'}],SRC,'verified');
add('Grade 3','eng_p','Writing',[{name:'Handwriting'},{name:'Guided Writing'},{name:'Creative Writing'},{name:'Functional Writing'}],SRC,'verified');

add('Grade 3','kis_p','Kusikiliza na Kuzungumza',[{name:'Matamshi na Msamiati'},{name:'Ufahamu wa Kusikiliza'}],SRC,'partial');
add('Grade 3','kis_p','Kusoma',[{name:'Kusoma kwa ufasaha'},{name:'Ufahamu'}],SRC,'partial');
add('Grade 3','kis_p','Kuandika',[{name:'Uandishi wa mwongozo'},{name:'Insha'},{name:'Tahajia'}],SRC,'partial');
add('Grade 3','kis_p','Sarufi',[{name:'Matumizi ya lugha'}],SRC,'partial');

add('Grade 3','env_p','Social Environment',[{name:'Family Needs and Wants'},{name:'Our School'},{name:'Our Community'},{name:'Enterprise Projects'}],SRC,'verified');
add('Grade 3','env_p','Natural Environment',[{name:'Weather'},{name:'Soil'},{name:'Water'},{name:'Plants'},{name:'Animals'}],SRC,'verified');
add('Grade 3','env_p','Resources in Our Environment',[{name:'Managing Resources'}],SRC,'verified');

add('Grade 3','rel_p','Creation',[{name:'The Created Self'},{name:'The Family'},{name:'Gods Creation'}],SRC,'partial');
add('Grade 3','rel_p','The Holy Bible',[{name:'The Bible'},{name:'Patriarchs'}],SRC,'partial');
add('Grade 3','rel_p','The Life of Jesus Christ',[{name:'The Ministry of Jesus'}],SRC,'partial');
add('Grade 3','rel_p','The Church',[{name:'The Early Church'}],SRC,'partial');

add('Grade 3','crt_p','Creating and Executing',[{name:'Movement'},{name:'Rhythm and Melody'},{name:'Visual Arts'},{name:'Craft'}],SRC,'partial');
add('Grade 3','crt_p','Performing and Displaying',[{name:'Music Performance'},{name:'Physical Activities'}],SRC,'partial');
add('Grade 3','crt_p','Appreciation',[{name:'Appreciating Creative Works'}],SRC,'partial');

// ── GRADE 4 (Upper Primary) ────────────────────────────────────────────────────
add('Grade 4','math_p','Numbers',[{name:'Whole Numbers'},{name:'Addition'},{name:'Subtraction'},{name:'Multiplication'},{name:'Division'},{name:'Fractions'},{name:'Decimals'}],SRC,'partial');
add('Grade 4','math_p','Measurement',[{name:'Length'},{name:'Area'},{name:'Mass'},{name:'Volume'},{name:'Capacity'},{name:'Time'},{name:'Money'}],SRC,'partial');
add('Grade 4','math_p','Geometry',[{name:'Position and Direction'},{name:'Angles'},{name:'2-D Shapes'}],SRC,'partial');
add('Grade 4','math_p','Data Handling',[{name:'Data Representation'},{name:'Data Interpretation'}],SRC,'partial');

add('Grade 4','eng_p','Listening and Speaking',[{name:'Pronunciation and Vocabulary'}],SRC,'verified');
add('Grade 4','eng_p','Reading',[{name:'Extensive Reading'},{name:'Intensive Reading'},{name:'Fluency'}],SRC,'verified');
add('Grade 4','eng_p','Language Use',[{name:'Word Classes'},{name:'Language Patterns'}],SRC,'verified');
add('Grade 4','eng_p','Writing',[{name:'Creative Writing'},{name:'Functional Writing'},{name:'Mechanics of Writing'},{name:'Guided Writing'}],SRC,'verified');

add('Grade 4','kis_p','Kusikiliza na Kuzungumza',[{name:'Kusikiliza kwa makini'},{name:'Kuzungumza kwa ufasaha'}],SRC,'partial');
add('Grade 4','kis_p','Kusoma',[{name:'Kusoma kwa mapana'},{name:'Kusoma kwa kina'},{name:'Ufahamu'}],SRC,'partial');
add('Grade 4','kis_p','Kuandika',[{name:'Uandishi wa kubuni'},{name:'Uandishi wa kiuamilifu'},{name:'Sarufi na matumizi'}],SRC,'partial');
add('Grade 4','kis_p','Sarufi',[{name:'Aina za maneno'},{name:'Muundo wa sentensi'}],SRC,'partial');

add('Grade 4','env_p','Living Things and their Environment',[{name:'Plants'},{name:'Animals'},{name:'Human Body Systems'}],SRC,'partial');
add('Grade 4','env_p','Matter',[{name:'Properties of Matter'},{name:'States of Matter'}],SRC,'partial');
add('Grade 4','env_p','Force and Energy',[{name:'Force'},{name:'Energy'}],SRC,'partial');
add('Grade 4','env_p','Earth and Space',[{name:'Weather and the Sky'}],SRC,'partial');

add('Grade 4','rel_p','Creation',[{name:'My Purpose'},{name:'Human Beings as Co-workers with God'},{name:'The Bible'}],SRC,'partial');
add('Grade 4','rel_p','The Holy Bible',[{name:'The First Sin'},{name:'Covenants'},{name:'Bible Patriarchs'}],SRC,'partial');
add('Grade 4','rel_p','The Life of Jesus Christ',[{name:'The Early Life of Jesus'},{name:'The Ministry of Jesus'}],SRC,'partial');
add('Grade 4','rel_p','Christian Values',[{name:'Living Values'}],SRC,'partial');
add('Grade 4','rel_p','The Church',[{name:'The Church as a Family of God'}],SRC,'partial');

add('Grade 4','crt_p','Creating and Executing',[{name:'Visual Arts'},{name:'Music'},{name:'Performing Arts'}],SRC,'verified');
add('Grade 4','crt_p','Performing and Displaying',[{name:'Presenting Creative Works'},{name:'Physical Education and Sports'}],SRC,'verified');
add('Grade 4','crt_p','Appreciation in Creative Arts',[{name:'Analysis of Creative Arts Works'}],SRC,'verified');

// ── GRADE 5 (Upper Primary) ────────────────────────────────────────────────────
add('Grade 5','math_p','Numbers',[
  {name:'Whole Numbers', lessons:20},{name:'Addition', lessons:6},{name:'Subtraction', lessons:6},
  {name:'Multiplication', lessons:6},{name:'Division', lessons:6},{name:'Fractions', lessons:12},
  {name:'Decimals', lessons:8},{name:'Simple Equations', lessons:6},
],SRC,'verified');
add('Grade 5','math_p','Measurement',[
  {name:'Length', lessons:12},{name:'Area', lessons:8},{name:'Volume', lessons:6},
  {name:'Capacity', lessons:6},{name:'Mass', lessons:8},{name:'Time', lessons:8},{name:'Money', lessons:6},
],SRC,'verified');
add('Grade 5','math_p','Geometry',[{name:'Lines', lessons:4},{name:'Angles', lessons:6},{name:'3-D Objects', lessons:6}],SRC,'verified');
add('Grade 5','math_p','Data Handling',[{name:'Data Representation', lessons:6}],SRC,'verified');

add('Grade 5','eng_p','Listening and Speaking',[{name:'Pronunciation and Vocabulary'},{name:'Listening for Information'}],SRC,'partial');
add('Grade 5','eng_p','Reading',[{name:'Extensive Reading'},{name:'Intensive Reading'},{name:'Fluency'}],SRC,'partial');
add('Grade 5','eng_p','Language Use',[{name:'Word Classes'},{name:'Language Patterns'}],SRC,'partial');
add('Grade 5','eng_p','Writing',[{name:'Creative Writing'},{name:'Functional Writing'},{name:'Mechanics of Writing'}],SRC,'partial');

add('Grade 5','kis_p','Kusikiliza na Kuzungumza',[{name:'Kusikiliza kwa makini'},{name:'Kuzungumza kwa ufasaha'}],SRC,'partial');
add('Grade 5','kis_p','Kusoma',[{name:'Kusoma kwa mapana'},{name:'Kusoma kwa kina'}],SRC,'partial');
add('Grade 5','kis_p','Kuandika',[{name:'Uandishi wa kubuni'},{name:'Uandishi wa kiuamilifu'}],SRC,'partial');
add('Grade 5','kis_p','Sarufi',[{name:'Aina za maneno'},{name:'Sentensi'}],SRC,'partial');

add('Grade 5','env_p','Living Things and their Environment',[{name:'Classification of Plants and Animals'},{name:'Human Body Systems'},{name:'Health Education'}],SRC,'partial');
add('Grade 5','env_p','Matter',[{name:'Properties and Changes of Matter'},{name:'Mixtures'}],SRC,'partial');
add('Grade 5','env_p','Force and Energy',[{name:'Force'},{name:'Light'},{name:'Sound'},{name:'Heat'}],SRC,'partial');
add('Grade 5','env_p','Earth and Space',[{name:'The Earth'},{name:'Weather'}],SRC,'partial');

add('Grade 5','rel_p','Creation',[{name:'My Purpose'},{name:'The Bible'},{name:'Stewardship'}],SRC,'partial');
add('Grade 5','rel_p','The Holy Bible',[{name:'The Ten Commandments'},{name:'Bible Leaders'}],SRC,'partial');
add('Grade 5','rel_p','The Life of Jesus Christ',[{name:'The Miracles of Jesus'},{name:'The Teachings of Jesus'}],SRC,'partial');
add('Grade 5','rel_p','Christian Values',[{name:'Values in Daily Life'}],SRC,'partial');
add('Grade 5','rel_p','The Church',[{name:'The Church and Service'}],SRC,'partial');

add('Grade 5','crt_p','Creating and Executing',[{name:'Visual Arts'},{name:'Music'},{name:'Drama and Film'}],SRC,'partial');
add('Grade 5','crt_p','Performing and Displaying',[{name:'Performance'},{name:'Physical Education and Sports'}],SRC,'partial');
add('Grade 5','crt_p','Appreciation in Creative Arts',[{name:'Analysing Creative Arts Works'}],SRC,'partial');

// ── GRADE 6 (Upper Primary) ────────────────────────────────────────────────────
add('Grade 6','math_p','Numbers',[
  {name:'Whole Numbers', lessons:20},{name:'Multiplication', lessons:6},{name:'Division', lessons:6},
  {name:'Fractions', lessons:12},{name:'Decimals', lessons:12},{name:'Inequalities', lessons:8},
],SRC,'verified');
add('Grade 6','math_p','Measurement',[
  {name:'Length', lessons:14},{name:'Area', lessons:6},{name:'Capacity', lessons:6},
  {name:'Mass', lessons:14},{name:'Time', lessons:10},{name:'Money', lessons:8},
],SRC,'verified');
add('Grade 6','math_p','Geometry',[{name:'Lines', lessons:6},{name:'Angles', lessons:6},{name:'3-D Objects', lessons:6}],SRC,'verified');
add('Grade 6','math_p','Data Handling',[{name:'Bar Graphs', lessons:10}],SRC,'verified');

add('Grade 6','eng_p','Listening and Speaking',[{name:'Pronunciation and Vocabulary'},{name:'Listening for Information'},{name:'Interactive Speaking'}],SRC,'partial');
add('Grade 6','eng_p','Reading',[{name:'Extensive Reading'},{name:'Intensive Reading'},{name:'Fluency'}],SRC,'partial');
add('Grade 6','eng_p','Language Use',[{name:'Word Classes'},{name:'Language Patterns'}],SRC,'partial');
add('Grade 6','eng_p','Writing',[{name:'Creative Writing'},{name:'Functional Writing'},{name:'Mechanics of Writing'}],SRC,'partial');

add('Grade 6','kis_p','Kusikiliza na Kuzungumza',[{name:'Kusikiliza kwa makini'},{name:'Kuzungumza kwa ufasaha'}],SRC,'partial');
add('Grade 6','kis_p','Kusoma',[{name:'Kusoma kwa mapana'},{name:'Kusoma kwa kina'}],SRC,'partial');
add('Grade 6','kis_p','Kuandika',[{name:'Uandishi wa kubuni'},{name:'Uandishi wa kiuamilifu'}],SRC,'partial');
add('Grade 6','kis_p','Sarufi',[{name:'Aina za maneno'},{name:'Sentensi na aya'}],SRC,'partial');

add('Grade 6','env_p','Living Things and their Environment',[{name:'Classification'},{name:'Human Body Systems'},{name:'Interdependence'}],SRC,'partial');
add('Grade 6','env_p','Matter',[{name:'Properties of Matter'},{name:'Changes of State'}],SRC,'partial');
add('Grade 6','env_p','Force and Energy',[{name:'Force and Movement'},{name:'Energy'},{name:'Simple Machines'}],SRC,'partial');
add('Grade 6','env_p','Earth and Space',[{name:'The Solar System'},{name:'Weather and Climate'}],SRC,'partial');

add('Grade 6','rel_p','Creation',[{name:'Work and Service'},{name:'Stewardship of Gods Creation'}],SRC,'partial');
add('Grade 6','rel_p','The Holy Bible',[{name:'The Books of the Bible'},{name:'Prophets and Kings'}],SRC,'partial');
add('Grade 6','rel_p','The Life of Jesus Christ',[{name:'The Passion and Resurrection of Jesus'}],SRC,'partial');
add('Grade 6','rel_p','Christian Values',[{name:'Values and Decision Making'}],SRC,'partial');
add('Grade 6','rel_p','The Church',[{name:'The Role of the Church in Society'}],SRC,'partial');

add('Grade 6','crt_p','Creating and Executing',[{name:'Visual Arts'},{name:'Music'},{name:'Drama'}],SRC,'partial');
add('Grade 6','crt_p','Performing and Displaying',[{name:'Performance'},{name:'Physical Education and Sports'}],SRC,'partial');
add('Grade 6','crt_p','Appreciation in Creative Arts',[{name:'Analysing and Responding to Creative Works'}],SRC,'partial');

// ── GRADE 7 (Junior School) ────────────────────────────────────────────────────
add('Grade 7','math','Numbers',[
  {name:'Whole Numbers', lessons:20},{name:'Factors', lessons:7},{name:'Fractions', lessons:9},
  {name:'Decimals', lessons:6},{name:'Squares and Square Roots', lessons:5},
],SRC,'verified');
add('Grade 7','math','Algebra',[{name:'Algebraic Expressions', lessons:9},{name:'Linear Equations', lessons:10},{name:'Linear Inequalities', lessons:6}],SRC,'partial');
add('Grade 7','math','Measurements',[{name:'Length'},{name:'Area'},{name:'Volume'},{name:'Capacity'},{name:'Mass'},{name:'Time'},{name:'Money'}],SRC,'partial');
add('Grade 7','math','Geometry',[{name:'Angles'},{name:'Plane Figures'},{name:'Geometrical Constructions'}],SRC,'partial');
add('Grade 7','math','Data Handling and Probability',[{name:'Data Representation'},{name:'Data Interpretation'},{name:'Probability'}],SRC,'partial');

add('Grade 7','eng','Listening and Speaking',[{name:'Oral Skills'},{name:'Active Listening'},{name:'Pronunciation and Fluency'}],SRC,'partial');
add('Grade 7','eng','Reading',[{name:'Extensive Reading'},{name:'Intensive Reading'},{name:'Reading Fluency'}],SRC,'partial');
add('Grade 7','eng','Grammar in Use',[{name:'Word Classes'},{name:'Phrases and Clauses'},{name:'Sentence Structure'}],SRC,'partial');
add('Grade 7','eng','Writing',[{name:'Functional Writing'},{name:'Creative Writing'},{name:'Mechanics of Writing'}],SRC,'partial');

add('Grade 7','kis','Kusikiliza na Kuzungumza',[{name:'Uzungumzaji'},{name:'Ufahamu wa Kusikiliza'}],SRC,'partial');
add('Grade 7','kis','Kusoma',[{name:'Kusoma kwa mapana'},{name:'Kusoma kwa kina'},{name:'Ufahamu'}],SRC,'partial');
add('Grade 7','kis','Kuandika',[{name:'Uandishi wa kubuni'},{name:'Uandishi wa kiuamilifu'}],SRC,'partial');
add('Grade 7','kis','Sarufi',[{name:'Aina za maneno'},{name:'Miundo ya sentensi'}],SRC,'partial');

add('Grade 7','isci','Scientific Investigation',[
  {name:'Introduction to Integrated Science', lessons:12},{name:'Laboratory Safety', lessons:14},{name:'Laboratory Apparatus and Instruments', lessons:16},
],SRC,'verified');
add('Grade 7','isci','Mixtures, Elements and Compounds',[{name:'Mixtures', lessons:18},{name:'Acids, Bases and Indicators', lessons:22}],SRC,'verified');
add('Grade 7','isci','Living Things and their Environment',[{name:'Human Reproductive System', lessons:16},{name:'Human Excretory System', lessons:18}],SRC,'verified');
add('Grade 7','isci','Force and Energy',[{name:'Electrical Energy', lessons:18},{name:'Magnetism', lessons:16}],SRC,'verified');

add('Grade 7','sost','Social Studies and Personal Development',[{name:'Self-Exploration'},{name:'Career Choices'}],SRC,'partial');
add('Grade 7','sost','People and Relationships',[{name:'Human Origin'},{name:'Early Civilisation'},{name:'Slavery and Servitude'}],SRC,'partial');
add('Grade 7','sost','Natural and Historic Built Environments',[{name:'Mapwork'},{name:'Position and Size of Africa'},{name:'Physical Features'}],SRC,'partial');
add('Grade 7','sost','Political Developments and Governance',[{name:'Traditional Forms of Government'},{name:'The Constitution of Kenya'}],SRC,'partial');

add('Grade 7','agri','Conservation of Resources',[{name:'Controlling Soil Pollution'},{name:'Constructing Water Retention Structures'},{name:'Conserving Food Nutrients'},{name:'Growing Trees'}],SRC,'verified');
add('Grade 7','agri','Food Production Processes',[{name:'Preparing Animal Products'},{name:'Preparing Crop Products'}],SRC,'verified');
add('Grade 7','agri','Hygiene Practices',[{name:'Personal and Domestic Hygiene'}],SRC,'verified');
add('Grade 7','agri','Production Techniques',[{name:'Sewing Skills (Knitting and Crocheting)'}],SRC,'verified');

add('Grade 7','ptech','Foundations of Pre-Technical Studies',[{name:'Introduction to Pre-Technical Studies'},{name:'Safety in the Work Environment'},{name:'Computer Essentials'}],SRC,'verified');
add('Grade 7','ptech','Communication in Pre-Technical Studies',[{name:'Plain Scale Drawing'},{name:'Visual Programming Concepts'}],SRC,'partial');
add('Grade 7','ptech','Materials for Production',[{name:'Common Materials'},{name:'Metals'},{name:'Non-Metallic Materials'}],SRC,'partial');
add('Grade 7','ptech','Tools and Production',[{name:'Measuring and Marking Tools'},{name:'Cutting Tools'},{name:'Production Processes'}],SRC,'partial');
add('Grade 7','ptech','Entrepreneurship',[{name:'Introduction to Entrepreneurship'},{name:'Financial Literacy'}],SRC,'partial');

add('Grade 7','arts','Foundations of Creative Arts and Sports',[{name:'Introduction to Creative Arts and Sports'},{name:'Components of Creative Arts and Sports'},{name:'Careers in Creative Arts and Sports'}],SRC,'partial');
add('Grade 7','arts','Creating and Performing in Creative Arts and Sports',[{name:'Creating and Performing Arts'},{name:'Games and Sports Skills'}],SRC,'partial');
add('Grade 7','arts','Appreciation in Creative Arts and Sports',[{name:'Analysis of Creative Arts and Sports'}],SRC,'partial');

add('Grade 7','reled','Creation',[{name:'Understanding the Self'},{name:'Relationships'},{name:'Responsible Use of Resources'}],SRC,'partial');
add('Grade 7','reled','The Holy Scriptures',[{name:'The Bible / Quran / Sacred Texts'},{name:'Faith and Practice'}],SRC,'partial');
add('Grade 7','reled','Moral Teachings',[{name:'Values and Virtues'},{name:'Living Responsibly'}],SRC,'partial');

// ── GRADE 8 (Junior School) ────────────────────────────────────────────────────
add('Grade 8','math','Numbers',[
  {name:'Integers', lessons:9},{name:'Fractions', lessons:6},{name:'Decimals', lessons:8},
  {name:'Squares and Square Roots', lessons:6},{name:'Rates, Ratio, Proportions and Percentages', lessons:10},
],SRC,'verified');
add('Grade 8','math','Algebra',[{name:'Algebraic Expressions', lessons:8},{name:'Linear Equations', lessons:8},{name:'Linear Inequalities', lessons:6}],SRC,'verified');
add('Grade 8','math','Measurements',[{name:'Circles', lessons:5},{name:'Area', lessons:10},{name:'Money', lessons:6},{name:'Volume and Capacity', lessons:8}],SRC,'verified');
add('Grade 8','math','Geometry',[{name:'Geometrical Constructions', lessons:12},{name:'Scale Drawing', lessons:10},{name:'Common Solids', lessons:8}],SRC,'verified');
add('Grade 8','math','Data Handling and Probability',[{name:'Data Presentation and Interpretation', lessons:10},{name:'Probability', lessons:7}],SRC,'verified');

add('Grade 8','eng','Listening and Speaking',[{name:'Oral Skills'},{name:'Active Listening'},{name:'Etiquette'}],SRC,'partial');
add('Grade 8','eng','Reading',[{name:'Extensive Reading'},{name:'Intensive Reading'},{name:'Reading Fluency'}],SRC,'partial');
add('Grade 8','eng','Grammar in Use',[{name:'Word Classes'},{name:'Phrases and Clauses'},{name:'Sentence Structure'}],SRC,'partial');
add('Grade 8','eng','Writing',[{name:'Functional Writing'},{name:'Creative Writing'},{name:'Mechanics of Writing'}],SRC,'partial');

add('Grade 8','kis','Kusikiliza na Kuzungumza',[{name:'Uzungumzaji'},{name:'Ufahamu wa Kusikiliza'}],SRC,'partial');
add('Grade 8','kis','Kusoma',[{name:'Kusoma kwa mapana'},{name:'Kusoma kwa kina'}],SRC,'partial');
add('Grade 8','kis','Kuandika',[{name:'Uandishi wa kubuni'},{name:'Uandishi wa kiuamilifu'}],SRC,'partial');
add('Grade 8','kis','Sarufi',[{name:'Aina za maneno'},{name:'Miundo ya sentensi'}],SRC,'partial');

add('Grade 8','isci','Mixtures, Elements and Compounds',[{name:'Elements and Compounds'},{name:'Physical and Chemical Changes'},{name:'Acids, Bases and Salts'}],SRC,'partial');
add('Grade 8','isci','Living Things and their Environment',[{name:'The Cell'},{name:'Nutrition in Plants and Animals'},{name:'Reproduction in Plants'}],SRC,'partial');
add('Grade 8','isci','Force and Energy',[{name:'Energy Transformations'},{name:'Pressure'},{name:'Simple Machines'}],SRC,'partial');
add('Grade 8','isci','Earth and Space',[{name:'The Earth and the Solar System'},{name:'Weather and Climate'}],SRC,'partial');

add('Grade 8','sost','Social Studies and Personal Management',[{name:'Self-Improvement'},{name:'Self-Esteem Assessment'}],SRC,'verified');
add('Grade 8','sost','Community Service Learning',[{name:'Community Service-Learning Project'}],SRC,'verified');
add('Grade 8','sost','People and Relationships',[{name:'Scientific Theory about Human Origin'},{name:'Early Civilisations'},{name:'Human Rights'},{name:'Citizenship'}],SRC,'verified');
add('Grade 8','sost','Natural and Historic Built Environments',[{name:'Mapwork'},{name:'Climate'},{name:'Vegetation'},{name:'Historic Built Environments'}],SRC,'partial');
add('Grade 8','sost','Political Developments and Governance',[{name:'The Constitution'},{name:'National Values and Principles of Governance'}],SRC,'partial');

add('Grade 8','agri','Conservation of Resources',[{name:'Soil Conservation'},{name:'Water Conservation'},{name:'Agroforestry'}],SRC,'partial');
add('Grade 8','agri','Food Production Processes',[{name:'Crop Production'},{name:'Animal Production'}],SRC,'partial');
add('Grade 8','agri','Hygiene Practices',[{name:'Food Safety and Hygiene'}],SRC,'partial');
add('Grade 8','agri','Production Techniques',[{name:'Value Addition'},{name:'Textile and Clothing Construction'}],SRC,'partial');

add('Grade 8','ptech','Foundations of Pre-Technical Studies',[{name:'Safety'},{name:'ICT in Pre-Technical Studies'}],SRC,'partial');
add('Grade 8','ptech','Communication in Pre-Technical Studies',[{name:'Technical Drawing'},{name:'Plain Scale Drawing'},{name:'Visual Programming'}],SRC,'partial');
add('Grade 8','ptech','Materials for Production',[{name:'Materials and their Properties'}],SRC,'partial');
add('Grade 8','ptech','Tools and Production',[{name:'Production Tools'},{name:'Project Design and Production'}],SRC,'partial');
add('Grade 8','ptech','Entrepreneurship',[{name:'Business Opportunities'},{name:'Bookkeeping'}],SRC,'partial');

add('Grade 8','arts','Foundations of Creative Arts and Sports',[{name:'Introduction and Careers'},{name:'Elements of Creative Arts and Sports'}],SRC,'partial');
add('Grade 8','arts','Creating and Performing in Creative Arts and Sports',[{name:'Creating and Performing'},{name:'Games and Sports'}],SRC,'partial');
add('Grade 8','arts','Appreciation in Creative Arts and Sports',[{name:'Analysis and Appreciation'}],SRC,'partial');

add('Grade 8','reled','Creation',[{name:'The Human Person'},{name:'Relationships and Responsibility'}],SRC,'partial');
add('Grade 8','reled','The Holy Scriptures',[{name:'Scripture Study'},{name:'Faith in Action'}],SRC,'partial');
add('Grade 8','reled','Moral Teachings',[{name:'Values and Social Responsibility'}],SRC,'partial');

// ── GRADE 9 (Junior School) ────────────────────────────────────────────────────
add('Grade 9','math','Numbers',[
  {name:'Integers', lessons:6},{name:'Cubes and Cube Roots', lessons:6},{name:'Indices and Logarithms', lessons:8},
  {name:'Compound Proportions and Rates of Work', lessons:8},
],SRC,'verified');
add('Grade 9','math','Algebra',[{name:'Matrices', lessons:8},{name:'Equations of Straight Lines', lessons:8},{name:'Linear Inequalities', lessons:8}],SRC,'verified');
add('Grade 9','math','Measurements',[
  {name:'Area', lessons:8},{name:'Volume of Solids', lessons:8},{name:'Mass, Volume, Weight and Density', lessons:8},
  {name:'Time, Distance and Speed', lessons:10},{name:'Money', lessons:7},{name:'Approximations and Errors', lessons:4},
],SRC,'verified');
add('Grade 9','math','Geometry',[{name:'Coordinates and Graphs', lessons:6},{name:'Scale Drawing', lessons:14},{name:'Similarity and Enlargement', lessons:8},{name:'Trigonometry', lessons:7}],SRC,'verified');
add('Grade 9','math','Data Handling and Probability',[{name:'Data Interpretation (Grouped Data)', lessons:6},{name:'Probability', lessons:6}],SRC,'verified');

add('Grade 9','eng','Listening and Speaking',[{name:'Oral Skills'},{name:'Active Listening'},{name:'Presentation Skills'}],SRC,'partial');
add('Grade 9','eng','Reading',[{name:'Extensive Reading'},{name:'Intensive Reading'},{name:'Critical Reading'}],SRC,'partial');
add('Grade 9','eng','Grammar in Use',[{name:'Word Classes'},{name:'Phrases and Clauses'},{name:'Sentence Structure'}],SRC,'partial');
add('Grade 9','eng','Writing',[{name:'Functional Writing'},{name:'Creative Writing'},{name:'Mechanics of Writing'}],SRC,'partial');

add('Grade 9','kis','Kusikiliza na Kuzungumza',[{name:'Uzungumzaji'},{name:'Ufahamu wa Kusikiliza'}],SRC,'partial');
add('Grade 9','kis','Kusoma',[{name:'Kusoma kwa mapana'},{name:'Kusoma kwa kina'},{name:'Uchambuzi wa maandishi'}],SRC,'partial');
add('Grade 9','kis','Kuandika',[{name:'Uandishi wa kubuni'},{name:'Uandishi wa kiuamilifu'}],SRC,'partial');
add('Grade 9','kis','Sarufi',[{name:'Aina za maneno'},{name:'Miundo ya sentensi'},{name:'Matumizi ya lugha'}],SRC,'partial');

add('Grade 9','isci','Mixtures, Elements and Compounds',[{name:'Structure of the Atom'},{name:'Metals and Alloys'},{name:'Water Hardness'}],SRC,'partial');
add('Grade 9','isci','Living Things and their Environment',[{name:'Nutrition in Animals'},{name:'Reproduction in Plants and Animals'},{name:'Interrelationships in Ecosystems'}],SRC,'partial');
add('Grade 9','isci','Force and Energy',[{name:'Curved Mirrors and Lenses'},{name:'Waves'},{name:'Work, Energy, Power and Machines'}],SRC,'partial');
add('Grade 9','isci','Earth and Space',[{name:'The Solar System'},{name:'Environmental Conservation'}],SRC,'partial');

add('Grade 9','sost','Social Studies and Career Development',[{name:'Pathway Choices'},{name:'Pre-career Support Systems'}],SRC,'verified');
add('Grade 9','sost','Community Service-Learning',[{name:'Community Service-Learning Project'}],SRC,'verified');
add('Grade 9','sost','People and Relationships',[{name:'Socio-economic Practices of Early Humans'},{name:'Indigenous Knowledge Systems in African Societies'},{name:'Human Rights and Social Cohesion'}],SRC,'verified');
add('Grade 9','sost','Natural and Historic Built Environments',[{name:'Mapwork and Fieldwork'},{name:'Natural and Historic Built Environments in Africa'}],SRC,'partial');
add('Grade 9','sost','Political Developments and Governance',[{name:'The Constitution of Kenya'},{name:'Citizenship and Governance'}],SRC,'partial');

add('Grade 9','agri','Conservation of Resources',[{name:'Sustainable Resource Use'},{name:'Agroforestry and Soil Management'}],SRC,'partial');
add('Grade 9','agri','Food Production Processes',[{name:'Crop Production and Management'},{name:'Animal Production and Management'}],SRC,'partial');
add('Grade 9','agri','Hygiene Practices',[{name:'Food Hygiene and Safety'}],SRC,'partial');
add('Grade 9','agri','Production Techniques',[{name:'Value Addition and Agribusiness'},{name:'Textile Construction'}],SRC,'partial');

add('Grade 9','ptech','Foundations of Pre-Technical Studies',[{name:'Safety and Health'},{name:'ICT and Digital Literacy'}],SRC,'partial');
add('Grade 9','ptech','Communication in Pre-Technical Studies',[{name:'Technical Drawing'},{name:'Visual Programming'}],SRC,'partial');
add('Grade 9','ptech','Materials for Production',[{name:'Properties and Selection of Materials'}],SRC,'partial');
add('Grade 9','ptech','Tools and Production',[{name:'Production Processes'},{name:'Project Work'}],SRC,'partial');
add('Grade 9','ptech','Entrepreneurship',[{name:'Enterprise and Financial Management'}],SRC,'partial');

add('Grade 9','arts','Foundations of Creative Arts and Sports',[{name:'Principles and Elements'},{name:'Careers and Entrepreneurship'}],SRC,'partial');
add('Grade 9','arts','Creating and Performing in Creative Arts and Sports',[{name:'Creating and Performing'},{name:'Sports and Fitness'}],SRC,'partial');
add('Grade 9','arts','Appreciation in Creative Arts and Sports',[{name:'Analysis of Creative Arts and Sports'}],SRC,'partial');

add('Grade 9','reled','Creation',[{name:'Human Dignity and Purpose'},{name:'Stewardship and Relationships'}],SRC,'partial');
add('Grade 9','reled','The Holy Scriptures',[{name:'Scripture and Moral Guidance'}],SRC,'partial');
add('Grade 9','reled','Moral Teachings',[{name:'Values, Ethics and Social Responsibility'}],SRC,'partial');

// Normalise
const levelOf = (g) => {
  const n = +String(g).replace(/\D/g,'');
  if (n <= 3) return 'Lower Primary';
  if (n <= 6) return 'Upper Primary';
  if (n <= 9) return 'Junior School';
  return 'Senior School';
};
const records = D.map((r, i) => ({
  id: `cbc_${r.grade.replace(/\s+/g,'').toLowerCase()}_${r.subject_id}_${i}`,
  category: 'regular',
  level: levelOf(r.grade),
  grade: r.grade,
  subject_id: r.subject_id,
  strand: r.strand,
  sub_strand: r.sub_strand,
  outcomes: JSON.stringify(r.outcomes),
  experiences: JSON.stringify(r.experiences),
  competencies: '[]',
  standards: '[]',
  inquiry: JSON.stringify(r.inquiry),
  resources: JSON.stringify(r.resources),
  inclusive: '',
  suggested_lessons: r.suggested_lessons,
  origin: 'kicd',
  status: 'active',
  source_url: r.source_url,
  source_title: 'KICD CBC Curriculum Designs',
  version_label: V,
  version_date: '2024',
  last_checked_at: new Date().toISOString().slice(0,10),
  verified: r.verified,
}));

const out = { meta: { generated_at: new Date().toISOString(), source: SRC, version: V, record_count: records.length, note: 'Curated strand/sub-strand structures for scheme-of-work generation. verified=verified entries were confirmed against KICD-published/hosted design text; partial entries reflect the rationalised design structure where the sub-strand list needs confirmation against the grade-specific PDF. No outcome/experience text is fabricated for partial entries.' }, records };
fs.writeFileSync('public/cbc-curriculum.json', JSON.stringify(out));
console.log(`wrote ${records.length} records for ${new Set(records.map(r=>r.grade+'|'+r.subject_id)).size} grade-subject pairs`);

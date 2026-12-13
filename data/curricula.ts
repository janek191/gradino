export const SUBJECTS = [
  { id: "mathematik", label: "Mathematics" },
  { id: "deutsch", label: "German" },
  { id: "englisch", label: "English" },
  { id: "biologie", label: "Biology" },
] as const;

export type SubjectId = (typeof SUBJECTS)[number]["id"];

export const SCHOOL_TYPES = [
  { id: "realschule", label: "Realschule" },
  { id: "gymnasium", label: "Gymnasium" },
] as const;

export type SchoolTypeId = (typeof SCHOOL_TYPES)[number]["id"];

export const STATES = [
  "Baden-Württemberg",
  "Bayern",
  "Berlin",
  "Brandenburg",
  "Bremen",
  "Hamburg",
  "Hessen",
  "Mecklenburg-Vorpommern",
  "Niedersachsen",
  "Nordrhein-Westfalen",
  "Rheinland-Pfalz",
  "Saarland",
  "Sachsen",
  "Sachsen-Anhalt",
  "Schleswig-Holstein",
  "Thüringen",
] as const;

export type StateName = (typeof STATES)[number];

export type Topic = {
  id: string;
  label: string;
};

const TOPICS: Record<SubjectId, Record<number, string[]>> = {
  mathematik: {
    1: ["Numbers to 10", "More and less", "Addition to 10", "Recognizing shapes", "Comparing lengths"],
    2: ["Numbers to 100", "Addition and subtraction to 20", "Tens and ones", "Clock: full hours", "Money: euros and cents"],
    3: ["Numbers to 1000", "Times tables", "Written addition", "Telling the time", "Word problems with money"],
    4: ["Large numbers", "Written multiplication", "Division with a remainder", "Fractions: half and quarter", "Perimeter and area"],
    5: ["Divisibility", "Comparing fractions", "Decimals", "Coordinates", "Area of rectangles and triangles"],
    6: ["Calculating with fractions", "Calculating with decimals", "Understanding percent", "Mappings", "Angles and symmetry"],
    7: ["Negative numbers", "Terms and equations", "Percent and interest", "Proportionality", "Area and volume"],
    8: ["Linear functions", "Linear equations", "Square roots", "Pythagoras", "Prisms and cylinders"],
    9: ["Quadratic functions", "Quadratic equations", "Powers", "Intercept theorems", "Mean and charts"],
    10: ["Exponential functions", "Sine and cosine", "Growth and decay", "Probability", "Surface area and volume"],
  },
  deutsch: {
    1: ["Letters and sounds", "Reading first words", "Writing first sentences", "Recognizing rhymes", "Listening to a story"],
    2: ["Reading short texts", "Capital letters", "Spotting nouns", "Copying sentences", "Writing own sentences"],
    3: ["Reading fluently", "Full stops and question marks", "Nouns and verbs", "Articles", "A short story"],
    4: ["Understanding texts", "Direct speech", "Adjectives", "Double consonants and ie", "Report and story"],
    5: ["Planning a narrative", "Describing", "Word classes", "Punctuation in a sentence", "s sounds"],
    6: ["Writing a report", "Summarizing a scene", "Parts of a sentence", "Active and passive, first steps", "das or dass, first steps"],
    7: ["A summary", "Arguing, first steps", "Compound and complex sentences", "Active and passive", "das or dass"],
    8: ["An argument", "Describing a character", "Subjunctive, first steps", "Figurative language", "Reading nonfiction"],
    9: ["A discursive essay", "A characterization", "Indirect speech", "Writing from sources", "Language and effect"],
    10: ["A text-based essay", "Looking at a scene or a poem", "Rhetorical devices", "Arguing from sources", "The effect of language"],
  },
  englisch: {
    1: ["Hello and goodbye", "Colours", "Numbers 1 to 10", "Animals", "Classroom words"],
    2: ["I am and I have", "My family", "Food and drink", "What is your name?", "Simple rhymes"],
    3: ["The verb to be", "My school day", "I like and I don't like", "There is and there are", "A short dialogue"],
    4: ["Present simple", "My week", "Places in town", "Can and can't", "A short reading text"],
    5: ["Questions with do and does", "Describing people", "My school", "Present simple in a text", "A short email"],
    6: ["Past simple, regular verbs", "Holidays", "Comparisons", "Directions", "A short story"],
    7: ["Past simple, irregular verbs", "Going to for the future", "Giving an opinion", "A short blog", "Linking words"],
    8: ["Present perfect, first steps", "If-sentences, type 1", "Formal and informal language", "A story in the past", "A simple environment topic"],
    9: ["Past continuous", "Pros and cons", "A comment or a short article", "Reading a longer text", "Reported requests, simple"],
    10: ["Mixed tenses in a text", "Arguing a position", "A formal email", "Media or work", "Reading between the lines"],
  },
  biologie: {
    1: ["Animals nearby", "Plants through the year", "My senses", "Food and teeth", "Seasons"],
    2: ["Meadow and forest", "What animals eat", "Plants need water", "Eating well", "Waste and care"],
    3: ["Animals with and without bones", "From seed to plant", "Bones and movement", "Water as a habitat", "Animals in winter"],
    4: ["Food chains", "Flower and bee", "Breathing and heartbeat", "Animals by the water", "Protecting nature nearby"],
    5: ["The cell, made concrete", "Insects", "Plants and light", "Skeleton and muscles", "The forest habitat"],
    6: ["Comparing vertebrates", "Digestion", "Structure of a flowering plant", "Puberty, in plain terms", "Who eats whom"],
    7: ["The cell under the microscope", "Photosynthesis and cell respiration", "Blood and defense", "An ecosystem nearby", "How plants reproduce"],
    8: ["Traits and inheritance, made concrete", "Change over a long time", "Sense organs", "Human metabolism", "Interactions in an ecosystem"],
    9: ["Cell division, made concrete", "Simple inheritance rules", "The nervous system", "Hormones", "Food and movement"],
    10: ["From gene to trait, simplified", "Selection", "Immune biology", "Nutrient cycles", "A bioethical question, age-appropriate"],
  },
};

export function isSubject(value: unknown): value is SubjectId {
  return SUBJECTS.some((subject) => subject.id === value);
}

export function isSchoolType(value: unknown): value is SchoolTypeId {
  return SCHOOL_TYPES.some((school) => school.id === value);
}

export function isState(value: unknown): value is StateName {
  return STATES.some((state) => state === value);
}

export function subjectLabel(subject: SubjectId): string {
  return SUBJECTS.find((item) => item.id === subject)?.label ?? subject;
}

export function schoolLabel(school: SchoolTypeId): string {
  return SCHOOL_TYPES.find((item) => item.id === school)?.label ?? school;
}

export function topicsFor(subject: SubjectId, grade: number): Topic[] {
  const labels = TOPICS[subject][grade];
  if (!labels) return [];
  return labels.map((label, index) => ({
    id: `${subject}-${grade}-${index + 1}`,
    label,
  }));
}

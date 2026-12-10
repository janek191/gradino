export const SUBJECTS = [
  { id: "mathematik", label: "Mathematik" },
  { id: "deutsch", label: "Deutsch" },
  { id: "englisch", label: "Englisch" },
  { id: "biologie", label: "Biologie" },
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
    1: ["Zahlen bis 10", "Mehr und weniger", "Plus bis 10", "Formen erkennen", "Längen vergleichen"],
    2: ["Zahlen bis 100", "Plus und Minus bis 20", "Zehner und Einer", "Uhr: volle Stunden", "Geld: Euro und Cent"],
    3: ["Zahlen bis 1000", "Einmaleins", "Schriftlich addieren", "Uhrzeiten", "Sachaufgaben mit Geld"],
    4: ["Große Zahlen", "Schriftlich multiplizieren", "Teilen mit Rest", "Bruchteile: halb und Viertel", "Umfang und Fläche"],
    5: ["Teilbarkeit", "Brüche vergleichen", "Dezimalzahlen", "Koordinaten", "Flächen von Rechteck und Dreieck"],
    6: ["Mit Brüchen rechnen", "Dezimalzahlen rechnen", "Prozent verstehen", "Zuordnungen", "Winkel und Symmetrie"],
    7: ["Negative Zahlen", "Terme und Gleichungen", "Prozent und Zinsen", "Proportionalität", "Fläche und Volumen"],
    8: ["Lineare Funktionen", "Lineare Gleichungen", "Quadratwurzeln", "Satz des Pythagoras", "Prisma und Zylinder"],
    9: ["Quadratische Funktionen", "Quadratische Gleichungen", "Potenzen", "Strahlensätze", "Mittelwert und Diagramme"],
    10: ["Exponentialfunktionen", "Sinus und Kosinus", "Wachstum und Abnahme", "Wahrscheinlichkeit", "Oberfläche und Volumen"],
  },
  deutsch: {
    1: ["Buchstaben und Laute", "Erste Wörter lesen", "Erste Sätze schreiben", "Reime erkennen", "Eine Geschichte hören"],
    2: ["Kurze Texte lesen", "Satzanfang groß", "Nomen erkennen", "Sätze abschreiben", "Eigene Sätze schreiben"],
    3: ["Flüssig lesen", "Punkt und Fragezeichen", "Nomen und Verben", "Mitsprechwörter", "Eine kurze Geschichte"],
    4: ["Texte verstehen", "Wörtliche Rede", "Adjektive", "Doppelte Konsonanten und ie", "Bericht und Geschichte"],
    5: ["Eine Erzählung planen", "Beschreiben", "Wortarten sichern", "Zeichensetzung im Satz", "s-Laute"],
    6: ["Einen Bericht schreiben", "Eine Szene zusammenfassen", "Satzglieder", "Aktiv und Passiv anbahnen", "das oder dass anbahnen"],
    7: ["Inhaltsangabe", "Argumentieren anbahnen", "Satzreihe und Satzgefüge", "Aktiv und Passiv", "das oder dass"],
    8: ["Argumentation", "Eine Figur beschreiben", "Konjunktiv anbahnen", "Sprachliche Bilder", "Sachtexte auswerten"],
    9: ["Erörterung", "Charakterisierung", "Indirekte Rede", "Materialgestützt schreiben", "Sprache und Wirkung"],
    10: ["Textgebundene Erörterung", "Eine Szene oder ein Gedicht untersuchen", "Rhetorische Mittel", "Mit Material argumentieren", "Wirkung von Sprache"],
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
    1: ["Tiere in der Nähe", "Pflanzen im Jahr", "Meine Sinne", "Essen und Zähne", "Jahreszeiten"],
    2: ["Wiese und Wald", "Was Tiere fressen", "Pflanzen brauchen Wasser", "Gesund essen", "Müll und Sorgsamkeit"],
    3: ["Tiere mit und ohne Knochen", "Vom Samen zur Pflanze", "Knochen und Bewegung", "Wasser als Lebensraum", "Tiere im Winter"],
    4: ["Nahrungsketten", "Blüte und Biene", "Atem und Herzschlag", "Tiere am Wasser", "Natur vor der Tür schützen"],
    5: ["Die Zelle anschaulich", "Insekten", "Pflanzen und Licht", "Skelett und Muskeln", "Lebensraum Wald"],
    6: ["Wirbeltiere vergleichen", "Verdauung", "Bau einer Blütenpflanze", "Pubertät, sachlich", "Wer frisst wen"],
    7: ["Zelle unter dem Mikroskop", "Photosynthese und Atmung der Zelle", "Blut und Abwehr", "Ein Ökosystem in der Nähe", "Fortpflanzung von Pflanzen"],
    8: ["Merkmale und Vererbung, anschaulich", "Veränderung über lange Zeit", "Sinnesorgane", "Stoffwechsel des Menschen", "Wechselwirkungen im Ökosystem"],
    9: ["Zellteilung, anschaulich", "Einfache Vererbungsregeln", "Nervensystem", "Hormone", "Ernährung und Bewegung"],
    10: ["Vom Gen zum Merkmal, vereinfacht", "Selektion", "Immunbiologie", "Stoffkreisläufe", "Ein bioethisches Thema, altersgemäß"],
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

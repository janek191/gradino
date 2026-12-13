import type { SchoolTypeId, StateName, SubjectId, Topic } from "@/data/curricula";
import { schoolLabel, subjectLabel } from "@/data/curricula";
import { HELP_LABEL, type Directive } from "@/lib/pedagogy";
import type { HelpLevel } from "@/lib/types";

export type TaskSpec = {
  directive: Directive;
  topicLabel: string;
};

const HELP_RULE: Record<HelpLevel, string> = {
  none: "Die Aufgabe steht für sich. Kein Beispiel, kein Satzanfang, kein Hinweis.",
  light:
    "Baue eine leichte Einstiegshilfe ein: ein vertrautes Beispiel oder den ersten Schritt in einem Halbsatz. Die gesuchte Antwort kommt darin nicht vor.",
  hint:
    "Baue einen Hinweis ein: einen Satzanfang, einen Teilschritt oder ein kleines Muster. Das Muster darf nicht die gesuchte Antwort sein.",
  strong:
    "Baue starke Förderung ein. Teile die Aufgabe in zwei kurze Schritte, oder stelle ein Mini-Beispiel daneben, das eine ANDERE Zahl oder ein ANDERES Wort benutzt, oder gib eine kurze Wortliste. Die Lösung selbst nenne nicht.",
};

function styleRule(grade: number): string {
  if (grade <= 2) {
    return "Stil Klasse 1–2: sehr kurze Sätze, vertraute Wörter, eine konkrete Situation, Du-Form. Keine Nebensätze. Kein Fachwort ohne ein unmittelbares Beispiel. Bevorzuge eine Auswahlaufgabe oder ein einzelnes Wort als Antwort.";
  }
  if (grade <= 4) {
    return "Stil Klasse 3–4: kurze Sätze, Alltagssprache, Du-Form. Wenn ein neues Wort nötig ist, erkläre es im selben Satz.";
  }
  if (grade <= 7) {
    return "Stil Klasse 5–7: klare vollständige Sätze, Du-Form. Ein Fachwort ist erlaubt, mit einer kurzen Einordnung. Die Aufgabe bleibt an einem konkreten Fall.";
  }
  return "Stil Klasse 8–10: sachliche Fachsprache dieser Stufe, genauer und knapper. Ein kurzer Transfer ist erlaubt. Der Ton ist nicht kindlich.";
}

function claimRule(grade: number, school: SchoolTypeId): string {
  if (grade <= 4) {
    return "Klasse 1–4 folgt dem Grundschulniveau. Die Schulform ändert den Anspruch nicht.";
  }
  if (school === "gymnasium") {
    return "Gymnasium ab Klasse 5: etwas abstrakter und präziser. Ein kurzer Transfer ist erlaubt, wenn die Stufe das hergibt.";
  }
  return "Realschule ab Klasse 5: konkret, alltagsnah, stärker angeleitet, kürzere Texte.";
}

function subjectRule(subject: SubjectId, grade: number): string {
  if (subject === "englisch") {
    return `Fach Englisch: Die Aufgabe selbst ist auf Englisch, passend für Lernende der Klasse ${grade} an einer deutschen Schule. Rückmeldungen und der Anpassungssatz bleiben auf Deutsch.`;
  }
  if (subject === "biologie" && grade <= 4) {
    return "Biologie in Klasse 1–4 meint altersgemäße Naturthemen, nicht die Fachsystematik der Sekundarstufe.";
  }
  if (subject === "mathematik") {
    return "Mathematik: Wenn die Antwort eine Zahl ist, setze den Aufgabentyp auf number. Sonst short oder mc.";
  }
  return "Die Aufgabe bleibt eng an dem genannten Thema.";
}

function typeRule(grade: number): string {
  if (grade <= 2) {
    return "Aufgabentyp: meist mc mit genau 3 kurzen Wahlmöglichkeiten, sonst short für ein einzelnes Wort. number nur, wenn wirklich eine Zahl gefragt ist.";
  }
  return "Aufgabentyp: mc mit genau 3 oder 4 Wahlmöglichkeiten, short für eine kurze Antwort, oder number für eine Zahl.";
}

export function sharedRules(input: {
  state: StateName;
  school: SchoolTypeId;
  grade: number;
  subject: SubjectId;
  bias: string;
  topics: Topic[];
  recentPrompts: string[];
}): string {
  const topicLines = input.topics.map((topic) => `- ${topic.id}: ${topic.label}`).join("\n");
  const recent =
    input.recentPrompts.length > 0
      ? input.recentPrompts.map((prompt) => `- ${prompt}`).join("\n")
      : "- noch keine";
  const bias = input.bias.trim() || "Keine zusätzliche Anweisung.";

  return [
    "Du schreibst die nächste Hausaufgabe für GrAdIno. Sie ist individuell für diesen Schüler, kein weiteres Tool für die Stunde.",
    "Antworte nur mit JSON nach dem vorgegebenen Schema.",
    `Bundesland: ${input.state}. Schulform: ${schoolLabel(input.school)}. Klasse: ${input.grade}. Fach: ${subjectLabel(input.subject)}.`,
    claimRule(input.grade, input.school),
    `Formuliere so, wie Aufgaben in ${input.state} in dieser Schulform üblich klingen. Die Themenliste bleibt verbindlich.`,
    styleRule(input.grade),
    subjectRule(input.subject, input.grade),
    typeRule(input.grade),
    "Nenne die richtige Antwort nirgends im Aufgabentext und markiere sie nicht in den Wahlmöglichkeiten. Das Feld solution ist die einzige Stelle für die erwartete Antwort.",
    "Rechne eine Zahlenaufgabe nach, bevor du solution setzt. solution muss zur Aufgabe passen.",
    "Bei mc ist solution exakt eine der Wahlmöglichkeiten.",
    "Korrektes Deutsch: Artikel und Nomen passen zusammen, zum Beispiel „einen 5-Euro-Schein“, nicht „eine 5-Euro-Schein“.",
    "Bei number ist solution nur die Zahl oder ein Bruch wie 3/8. Keine Einheit und kein Satz.",
    "Kommentare sind ein Satz, auf Deutsch, ohne die Lösung.",
    "Der Anpassungssatz ist ein Satz auf Deutsch. Er nennt das Thema und die Art der Hilfe.",
    "Wenn die Anweisung oder die Datei ein Thema außerhalb der Liste verlangt, bleibe in der Liste und sage das im Anpassungssatz.",
    "Was unter „Die Hausaufgabe soll enthalten“ steht, ist der Inhalt. Bleib in der Themenliste. Priorität und Datei ändern die Auswahl nur innerhalb dieser Liste.",
    `Anweisung der Lehrkraft: ${bias}`,
    "Beispiel-Lehrplan, Themen mit IDs:",
    topicLines,
    "Diese Aufgaben wurden schon gestellt und dürfen nicht wiederholt werden:",
    recent,
  ].join("\n");
}

export function describeTask(spec: TaskSpec): string {
  return [
    `Thema-ID: ${spec.directive.topicId}`,
    `Thema: ${spec.topicLabel}`,
    `Hilfe: ${HELP_LABEL[spec.directive.helpLevel]}. ${HELP_RULE[spec.directive.helpLevel]}`,
    spec.directive.movedOn
      ? "Das Thema wechselt, weil das vorige Thema zweimal richtig war."
      : "Bleibe bei diesem Thema.",
  ].join("\n");
}

export function firstPrompt(input: {
  state: StateName;
  school: SchoolTypeId;
  grade: number;
  subject: SubjectId;
  bias: string;
  topics: Topic[];
  lockedTopicId: string | null;
}): string {
  const choice = input.lockedTopicId
    ? `Die Thema-ID muss genau ${input.lockedTopicId} sein.`
    : "Wähle die Thema-ID aus der Liste, die zur Anweisung der Lehrkraft am besten passt. Wenn keine Anweisung ein Thema nennt, nimm die erste ID der Liste.";
  return [
    sharedRules({ ...input, recentPrompts: [] }),
    "Das ist die erste Aufgabe. Es gibt noch keine Schülerantwort.",
    "Hilfe: kleine Einstiegshilfe. " + HELP_RULE.light,
    choice,
    "Setze solution auf die richtige Antwort. adaptationReason erklärt in einem deutschen Satz den Start und die Hilfe.",
  ].join("\n\n");
}

export function hintPrompt(input: { prompt: string; answer: string; solution: string }): string {
  return [
    "Die Antwort war beim ersten Versuch falsch. Die Aufgabe bleibt dieselbe.",
    `Aufgabe: ${input.prompt}`,
    `Falsche Antwort: ${input.answer}`,
    `Richtige Lösung, nur für dich, nicht in den Tipp schreiben: ${input.solution}`,
    "Schreibe einen kurzen Tipp auf Deutsch. Er nennt den nächsten Schritt oder ein Muster mit anderen Zahlen.",
    "Der Tipp enthält die Lösung nicht und keine Lösungszahl.",
  ].join("\n");
}

export function sameMeaningPrompt(input: { prompt: string; answer: string; solution: string }): string {
  return [
    "Entscheide, ob die Schülerantwort dasselbe meint wie die erwartete Lösung.",
    "Gleiche Zahlen in anderer Schreibweise gelten als gleich, zum Beispiel 8 und 8,0 oder 1/2 und 0,5.",
    "Eine zusätzliche Einheit oder ein Artikel ändert die Antwort nicht.",
    `Aufgabe: ${input.prompt}`,
    `Erwartete Lösung: ${input.solution}`,
    `Schülerantwort: ${input.answer}`,
    "same ist true, wenn beides dasselbe meint, sonst false.",
  ].join("\n");
}

function briefContext(input: {
  state: StateName;
  school: SchoolTypeId;
  grade: number;
  subject: SubjectId;
  bias: string;
  topics: Topic[];
  recentPrompts: string[];
}): string {
  const topics = input.topics.map((topic) => `${topic.id} ${topic.label}`).join("; ");
  const recent = input.recentPrompts.slice(-2).join(" | ") || "keine";
  return [
    `Klasse ${input.grade}, Fach ${subjectLabel(input.subject)}, ${input.state}, ${schoolLabel(input.school)}.`,
    styleRule(input.grade),
    claimRule(input.grade, input.school),
    `Themen: ${topics}`,
    `Anweisung: ${input.bias.trim() || "keine"}`,
    `Nicht wiederholen: ${recent}`,
    "Antworte als JSON. solution ist nur die richtige Antwort und steht nicht im Aufgabentext.",
    "Korrektes Deutsch: Artikel und Nomen passen zusammen.",
  ].join("\n");
}

export function taskPrompt(input: {
  state: StateName;
  school: SchoolTypeId;
  grade: number;
  subject: SubjectId;
  bias: string;
  topics: Topic[];
  recentPrompts: string[];
  spec: TaskSpec;
  easier: boolean;
  chosen?: boolean;
}): string {
  const lead = input.chosen
    ? "Die lernende Person hat dieses Thema selbst gewählt. Stelle eine neue Aufgabe nur dazu. Nicht bewerten, was davor war."
    : input.easier
      ? "Die vorige Aufgabe wurde zweimal falsch beantwortet. Stelle eine einfachere neue Aufgabe zum selben Thema. Mehr Hilfe: zwei kurze Schritte oder ein Mini-Beispiel mit anderen Zahlen. Die Lösung der neuen Aufgabe nenne nicht im Text."
      : "Die vorige Antwort war richtig. Stelle die nächste Aufgabe.";
  return [
    briefContext(input),
    lead,
    describeTask(input.spec),
    "Setze solution auf die richtige Antwort dieser neuen Aufgabe.",
    "adaptationReason ist ein deutscher Satz und nennt Thema und Hilfe, ohne die Lösung.",
  ].join("\n\n");
}

export function insightPrompt(input: {
  grade: number;
  subject: SubjectId;
  lines: string[];
}): string {
  return [
    "Du formulierst eine kurze Einschätzung für die lernende Person. Du erfindest nichts.",
    styleRule(input.grade),
    `Klasse ${input.grade}, Fach ${subjectLabel(input.subject)}.`,
    "Nur diese abgeschlossenen Aufgaben:",
    ...input.lines,
    "Antworte als JSON mit strengths, weaknesses und pace.",
    "strengths: ein Satz nur zu Themen mit mindestens einer richtigen Antwort. Wenn es keine gibt, sag das.",
    "weaknesses: ein Satz nur zu Themen mit einer falschen Antwort oder auffällig langer Zeit. Wenn die Runde dafür zu kurz ist, sag das.",
    "pace: ein Satz zur Zeit in Sekunden, bezogen auf die genannten Werte.",
    "Keine Musterlösung, keine neue Aufgabe, kein Thema, das nicht oben steht.",
  ].join("\n");
}


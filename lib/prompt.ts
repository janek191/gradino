import type { SchoolTypeId, StateName, SubjectId, Topic } from "@/data/curricula";
import { schoolLabel, subjectLabel } from "@/data/curricula";
import { HELP_LABEL, type Directive } from "@/lib/pedagogy";
import type { ExerciseType, HelpLevel } from "@/lib/types";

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
    "Du schreibst Übungsaufgaben für GrAdIno, ein Übungsprototyp für die Schule.",
    "Antworte nur mit JSON nach dem vorgegebenen Schema.",
    `Bundesland: ${input.state}. Schulform: ${schoolLabel(input.school)}. Klasse: ${input.grade}. Fach: ${subjectLabel(input.subject)}.`,
    claimRule(input.grade, input.school),
    `Formuliere so, wie Aufgaben in ${input.state} in dieser Schulform üblich klingen. Die Themenliste bleibt verbindlich.`,
    styleRule(input.grade),
    subjectRule(input.subject, input.grade),
    typeRule(input.grade),
    "Nenne die richtige Antwort nirgends: nicht im Aufgabentext, nicht in den Wahlmöglichkeiten als Markierung, nicht in Kommentaren, nicht im Anpassungssatz. Das Feld solution ist die einzige Stelle für die erwartete Antwort.",
    "Bei mc muss solution exakt einer Wahlmöglichkeit entsprechen.",
    "Bei number ist solution nur die Zahl, mit Punkt als Dezimalzeichen.",
    "Kommentare sind ein Satz, auf Deutsch, ohne die Lösung.",
    "Der Anpassungssatz ist ein Satz auf Deutsch. Er nennt das Thema und die Art der Hilfe.",
    "Wenn die Anweisung der Lehrkraft ein Thema außerhalb der Liste verlangt, bleibe in der Liste und sage das im Anpassungssatz.",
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
    "adaptationReason erklärt in einem deutschen Satz den Start und die Hilfe.",
  ].join("\n\n");
}

export function nextPrompt(input: {
  state: StateName;
  school: SchoolTypeId;
  grade: number;
  subject: SubjectId;
  bias: string;
  topics: Topic[];
  recentPrompts: string[];
  lastPrompt: string;
  lastType: ExerciseType;
  lastChoices: string[];
  lastAnswer: string;
  ifCorrect: TaskSpec;
  ifWrong: TaskSpec;
}): string {
  const choices =
    input.lastChoices.length > 0 ? `Wahlmöglichkeiten waren: ${input.lastChoices.join(" | ")}` : "Es gab keine Wahlmöglichkeiten.";
  return [
    sharedRules(input),
    "Bewerte die letzte Antwort. Setze correct nur auf true, wenn sie fachlich trägt. Kleine Rechtschreibfehler in einer offenen Antwort sind in Klasse 1–4 kein Fehler, wenn das Gemeinte klar ist. In Mathematik muss die Zahl stimmen.",
    `Letzte Aufgabe (${input.lastType}): ${input.lastPrompt}`,
    choices,
    `Antwort der Schülerin oder des Schülers: ${input.lastAnswer}`,
    "Schreibe zwei mögliche nächste Aufgaben. Wir zeigen nur die passende.",
    "Wenn die Antwort richtig ist, gilt:",
    describeTask(input.ifCorrect),
    "Wenn die Antwort falsch ist, gilt:",
    describeTask(input.ifWrong),
    "commentIfCorrect und commentIfWrong sind die Rückmeldung für genau diesen Fall, ohne Lösung.",
    "reasonIfCorrect und reasonIfWrong sind der Anpassungssatz für genau diesen Fall.",
  ].join("\n\n");
}

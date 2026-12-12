# GrAdIno Prototyp

Übungsdemo für die Arbeitsgruppe. Man wählt Bundesland, Schulform, Klasse und Fach, schreibt eine Anweisung und bekommt Aufgaben, die sich nach jeder Antwort anpassen.

Der Beispiel-Lehrplan liegt in `data/curricula.ts`. Es ist kein amtlicher Lehrplan.

Die Seite ist statisch und läuft auf GitHub Pages. Gemini wird direkt aus dem Browser aufgerufen, inklusive Ersatzmodell, wenn das erste Modell nicht antwortet. Das Team-Passwort steht in `lib/team.ts` und lautet `GrAdIno`.

## Lokal

Node.js 18 oder neuer.

```bash
npm install
cp .env.example .env.local
```

In `.env.local` den Gemini-Schlüssel als `GEMINI_API_KEY` eintragen. Diese Datei wird nicht ins Repository gelegt.

```bash
npm run dev
```

Dann [http://localhost:3000](http://localhost:3000) öffnen.

## GitHub Pages

Die veröffentlichte Adresse ist [https://janek191.github.io/gradino/](https://janek191.github.io/gradino/).

Der Schlüssel kommt beim Bau aus dem GitHub-Secret `GEMINI_API_KEY`, nicht aus dem Repository. Ohne dieses Secret baut die Seite, aber Aufgaben schlagen fehl.

Jede Aufgabe verbraucht eine Anfrage im kostenlosen Gemini-Tarif. Keine echten Namen und keine echten Schülerantworten eintragen. Die Sitzung bleibt im eigenen Browser.

# GrAdIno Prototyp

Lokale Übungsdemo. Man wählt Bundesland, Schulform, Klasse und Fach, schreibt eine Anweisung und bekommt Aufgaben, die sich nach jeder Antwort anpassen.

Der Beispiel-Lehrplan liegt in `data/curricula.ts`. Es ist kein amtlicher Lehrplan.

## Start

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

Jede Aufgabe ist eine Anfrage an die kostenlose Gemini-API. Das Tageslimit steht im eigenen Projekt in Google AI Studio.

import { OVERVIEW_HELP_ENTRIES } from './overviewHelpEntries';

export type HelpContentBlock =
  { type: "paragraph"; text: string } | { type: "list"; items: string[] };

export type HelpRegistryEntry = {
  id: string;
  title: string;
  kicker?: string;
  summary?: string;
  blocks: HelpContentBlock[];
};

export const HELP_REGISTRY = {
  ...OVERVIEW_HELP_ENTRIES,
  "recruiting.overview": {
    id: "recruiting.overview",
    kicker: "Stellenbesetzungen",
    title: "Wozu dient diese Arbeitsmaske?",
    summary:
      "Die Ansicht hält Stellenbesetzungsverfahren nach, ohne daraus eine Bewerberakte zu machen.",
    blocks: [
      {
        type: "paragraph",
        text: "Im Vordergrund stehen Unterrichtung, Unterlagenstatus, Vorstellungsgespräch als Beteiligungsereignis und Anhörung der SBV vor Auswahlentscheidung.",
      },
      {
        type: "paragraph",
        text: "Gesprächsinhalte, Diagnosen und Eignungsbewertungen gehören nicht in diese Verfahrensnachhaltung.",
      },
    ],
  },
  "recruiting.deadlineFollowUp": {
    id: "recruiting.deadlineFollowUp",
    kicker: "Nachhaltung",
    title: "Wiedervorlagen aus Stellenbesetzungen",
    summary:
      "Wiedervorlagen werden aus Stellenbesetzungen nur auf ausdrückliche Aktion angelegt.",
    blocks: [
      {
        type: "list",
        items: [
          "Unterlagen nachhalten, wenn Unterrichtung oder Bewertungsgrundlagen fehlen.",
          "Anhörung nachhalten, wenn nach dem Gespräch noch keine SBV-Stellungnahme möglich war.",
          "Arbeitgeberentscheidung beobachten, wenn eine Auswahlentscheidung angekündigt oder bereits erkennbar ist.",
        ],
      },
    ],
  },
  "recruiting.applicantReference": {
    id: "recruiting.applicantReference",
    kicker: "Bewerbungsreferenz",
    title: "Referenz statt Bewerberakte",
    summary:
      "Die Bewerbungsreferenz dient nur dazu, Gesprächsereignisse im Verfahren auseinanderzuhalten.",
    blocks: [
      {
        type: "paragraph",
        text: "Verwende bevorzugt neutrale Angaben wie Bewerbung 1 oder SB-Bewerbung A. Klarnamen sind nicht erforderlich und werden nicht in Journal-Prefills übernommen.",
      },
    ],
  },
  "recruiting.proceduralNote": {
    id: "recruiting.proceduralNote",
    kicker: "Freitext",
    title: "Verfahrensnotizen knapp halten",
    summary: "Freitexte sind nur für knappe Verfahrenshinweise gedacht.",
    blocks: [
      {
        type: "paragraph",
        text: "Geeignet sind Hinweise wie Unterlagen nachgefordert oder Anhörung offen. Nicht geeignet sind Gesprächsinhalte, medizinische Details oder Eignungsbewertungen.",
      },
    ],
  },
  "participationViolations.stageAndType": {
    id: "participationViolations.stageAndType",
    kicker: "Beteiligungsverstoß",
    title: "Stufe und Verstoßart einordnen",
    summary:
      "Stufe und Verstoßart beschreiben die Verfahrenslage, nicht die Person.",
    blocks: [
      {
        type: "list",
        items: [
          "Nachforderung und formale Rüge sind frühe Stufen der Nachhaltung.",
          "Abmahnung, Aussetzung und OWi-Vorbereitung sind scharfe Eskalationen und sollten fachlich abgestimmt werden.",
          "Nicht informiert, verspätet informiert und unvollständig informiert unterscheiden Unterrichtung, Zeitpunkt und Unterlagenlage.",
        ],
      },
    ],
  },
  "participationViolations.tracking": {
    id: "participationViolations.tracking",
    kicker: "Nachverfolgung",
    title: "Übersicht der Beteiligungsverstöße",
    summary:
      "Die Übersicht dient der Kontrolle bereits protokollierter Vorgänge.",
    blocks: [
      {
        type: "paragraph",
        text: "Statusänderungen folgen der zulässigen Transition-Map und erzeugen Verlaufseinträge. Neue Vorgänge sollten aus dem jeweiligen Ausgangsvorgang heraus vorbereitet werden.",
      },
    ],
  },
  "activityJournal.overview": {
    id: "activityJournal.overview",
    kicker: "Tätigkeitsjournal",
    title: "Eigenaufzeichnung der SBV",
    summary: "Das Tätigkeitsjournal ist eine interne SBV-Nachweislinie.",
    blocks: [
      {
        type: "paragraph",
        text: "Es ist keine Arbeitgeber-Zeiterfassung und keine automatische Übermittlung. Einträge werden erst durch bewusste Speicherung übernommen.",
      },
    ],
  },
  "activityJournal.textCommands": {
    id: "activityJournal.textCommands",
    kicker: "Tätigkeitsjournal",
    title: "Kurzbefehle und Schnellerfassung",
    summary:
      "Kurzbefehle unterstützen die schnelle Erfassung im Journal, ohne die Arbeitsmaske dauerhaft mit Beispielen zu füllen.",
    blocks: [
      {
        type: "list",
        items: [
          "/zeit 45m erfasst eine Dauer ohne genaue Uhrzeit.",
          "/t 09:15-10:05 erfasst eine Zeitspanne.",
          "// 2026-07-15 Rückmeldung nachhalten erzeugt eine Wiedervorlage.",
          "/wv 15.07.2026 ist eine alternative Datumsschreibweise für Wiedervorlagen.",
        ],
      },
    ],
  },
  "recruiting.procedureData": {
    id: "recruiting.procedureData",
    kicker: "Stellenbesetzungen",
    title: "Verfahrensdaten statt Bewerberakte",
    summary:
      "Das Modul hält die SBV-Beteiligung im Stellenbesetzungsverfahren nach. Es ersetzt keine Bewerberakte und kein Gesprächsprotokoll.",
    blocks: [
      {
        type: "paragraph",
        text: "Erfasst werden Stelle, Kennziffer, Unterrichtung, Unterlagenstatus und Anhörung vor Auswahlentscheidung. Personenbezogene Bewerberdetails bleiben grundsätzlich außerhalb des Vorgangs.",
      },
      {
        type: "paragraph",
        text: "Vorstellungsgespräche werden als Beteiligungsereignisse geführt. Entscheidend ist, ob die SBV eingeladen wurde, teilgenommen hat und ob nach dem Gespräch eine Anhörung vor Entscheidung offen ist.",
      },
    ],
  },
  "recruiting.interviewEvent": {
    id: "recruiting.interviewEvent",
    kicker: "Vorstellungsgespräch",
    title: "Beteiligungsereignis dokumentieren",
    summary:
      "Das Gespräch wird als Verfahrensereignis dokumentiert. Inhaltliche Gesprächsnotizen, Diagnosen oder Eignungsbewertungen gehören nicht in diesen Abschnitt.",
    blocks: [
      {
        type: "list",
        items: [
          "Bewerbungsreferenzen können anonym oder pseudonym geführt werden.",
          "Barrierefreiheit wird als Verfahrensstatus erfasst, nicht als medizinisches Detail.",
          "Nachhaltung erfolgt über Wiedervorlagen oder eine bewusste Verstoßprüfung.",
        ],
      },
    ],
  },
  "participationViolations.sourceContext": {
    id: "participationViolations.sourceContext",
    kicker: "Beteiligungsverstoß",
    title: "Ausgangskontext des Verstoßes",
    summary:
      "Ein Beteiligungsverstoß sollte aus einem nachvollziehbaren Vorgang heraus geprüft werden.",
    blocks: [
      {
        type: "paragraph",
        text: "Der Kontext zeigt, aus welchem Beteiligungsvorgang die Prüfung stammt. Das kann eine SBV-Beteiligungsmaßnahme oder eine Stellenbesetzung sein.",
      },
      {
        type: "paragraph",
        text: "Der Verstoß wird nicht automatisch an den Arbeitgeber gesendet. Schreiben und Eskalationsschritte bleiben bewusste Entscheidungen der SBV.",
      },
    ],
  },
  "cases.measureNotes": {
    id: "cases.measureNotes",
    kicker: "Fallakte",
    title: "Maßnahmennotizen",
    summary:
      "Maßnahmennotizen dokumentieren Verlauf, Termine und nächste Schritte direkt an einer fachlichen Maßnahme.",
    blocks: [
      {
        type: "paragraph",
        text: "Mehrere vertrauliche Notizen pro Maßnahme sind möglich. Sie gehören zur Fallakte und sollten nur den für die SBV-Arbeit erforderlichen Verlauf enthalten.",
      },
      {
        type: "paragraph",
        text: "Erfasse datensparsam: Zusagen, offene Punkte, Termine, Verantwortlichkeiten und den nächsten sauberen Schritt. Diagnosen oder unnötige Gesundheitsdetails gehören nicht in diese Notizen.",
      },
      {
        type: "paragraph",
        text: "Bei Löschung oder Anonymisierung der Fallakte werden Maßnahmennotizen als sensible Falldaten mit berücksichtigt. Die Entscheidung bleibt bewusst und manuell.",
      },
    ],
  },
  "persons.lifecycleAnonymization": {
    id: "persons.lifecycleAnonymization",
    kicker: "Datenschutzprüfung",
    title: "Vorgemerkte Freitexte anonymisieren",
    summary:
      "Vorgemerkte Textstellen werden nicht automatisch ersetzt; jede Anonymisierung bleibt eine bewusste Prüfung.",
    blocks: [
      {
        type: "paragraph",
        text: "Mit ~~ markierte Textstellen werden zunächst als Vormerkung mit Klartext gespeichert. Erst bei einer später bestätigten Fallanonymisierung werden sie durch den Anonymisierungshinweis ersetzt.",
      },
      {
        type: "paragraph",
        text: "Nicht vorgemerkte personenbezogene Angaben bleiben erhalten und müssen manuell geprüft werden. Beteiligtenfelder sowie Personen- und Kontaktverknüpfungen werden unabhängig davon entfernt.",
      },
    ],
  },
  "elections.setup": {
    id: "elections.setup", kicker: "Wahl", title: "Wahleinleitung",
    summary: "Wahlgrund, Mindestschwelle und Verfahrensvorschlag werden dokumentiert; die Entscheidung bleibt beim zuständigen Wahlorgan.",
    blocks: [{ type: "paragraph", text: "Offene Gleichstellungsanträge zählen nicht zur Mindestschwelle. Verfahrenshinweise sind Prüfhilfen und keine automatische Rechtsentscheidung." }],
  },
  "elections.body": {
    id: "elections.body", kicker: "Wahlorgan", title: "Wahlvorstand oder Wahlleitung",
    summary: "Das Wahlorgan wird passend zum bestätigten Verfahren dokumentiert.",
    blocks: [{ type: "paragraph", text: "Förmliches und vereinfachtes Verfahren sowie die Nachwahl einer Stellvertretung bleiben als getrennte Verfahrenspfade nachvollziehbar." }],
  },
  "elections.voters": {
    id: "elections.voters", kicker: "Wählerliste", title: "Wählerlisten-Snapshot und Einsprüche",
    summary: "Wahlberechtigte werden vorrangig aus dem Personenverzeichnis übernommen oder über dieselbe Excel-/CSV-Struktur wie beim Personenimport eingelesen.",
    blocks: [{ type: "paragraph", text: "Übernommen werden aktive Personen mit bestätigter Schwerbehinderung oder Gleichstellung. Die manuelle Erfassung bleibt für Sonderfälle verfügbar. Ein Dateiimport verändert das Personenverzeichnis nicht; offene Gleichstellungsanträge werden nicht als bestätigte Wahlberechtigung behandelt." }],
  },
  "elections.nominations": {
    id: "elections.nominations", kicker: "Wahlvorschläge", title: "Kandidaturen und Wahlvorschläge",
    summary: "Kandidaturen, Unterstützungen und Korrektur-/Nachfristen werden als Verfahrensstand geführt.",
    blocks: [{ type: "paragraph", text: "Wählbarkeitsprüfungen sind fachliche Prüfhilfen. Die endgültige Entscheidung trifft das Wahlorgan." }],
  },
  "elections.documents": {
    id: "elections.documents", kicker: "Dokumente", title: "Vorbereitende Wahlunterlagen",
    summary: "Wahlausschreiben und weitere vorbereitende Unterlagen werden als menschenlesbare PDFs erzeugt und verschlüsselt abgelegt.",
    blocks: [{ type: "paragraph", text: "Rechtsregel- und Vorlagenversion bleiben am Dokument nachvollziehbar. Ein erzeugtes Dokument startet keine Frist, sofern dafür ein gesondertes Ereignis erforderlich ist." }],
  },
  "elections.ballots": {
    id: "elections.ballots", kicker: "Stimmabgabe", title: "Stimmzettel und Wahltag",
    summary: "Die Wahlgänge für Vertrauensperson und Stellvertretung bleiben strikt getrennt.",
    blocks: [{ type: "paragraph", text: "Gremia.SBV erzeugt Unterlagen und dokumentiert Checkpunkte, speichert aber niemals eine individuelle Stimmentscheidung." }],
  },
  "elections.mail": {
    id: "elections.mail", kicker: "Briefwahl", title: "Briefwahlstatus",
    summary: "Erfasst werden Ausgabe, Eingang, Erklärung, Übergabe an die Urne und die Behandlung verspäteter Wahlbriefe.",
    blocks: [{ type: "paragraph", text: "Der Inhalt eines Stimmzettels gehört nicht in die Anwendung. Verspätete Wahlbriefe werden nur als Verfahrensstatus nachgehalten." }],
  },
  "elections.counting": {
    id: "elections.counting", kicker: "Auszählung", title: "Aggregierte Stimmen und Losentscheid",
    summary: "Gespeichert werden ausschließlich aggregierte Stimmenzahlen.",
    blocks: [{ type: "paragraph", text: "Bei entscheidender Stimmengleichheit dokumentiert die Anwendung nur den real durchgeführten Losentscheid; sie trifft keinen Zufallsentscheid selbst." }],
  },
  "elections.acceptance": {
    id: "elections.acceptance", kicker: "Ergebnis", title: "Benachrichtigung, Annahme und Nachrücken",
    summary: "Benachrichtigung und Reaktion gewählter Personen werden nachvollziehbar geführt.",
    blocks: [{ type: "paragraph", text: "Ablehnung oder Fristablauf werden dokumentiert; bei Bedarf wird der nächste Rang als Nachrückfall vorbereitet." }],
  },
  "elections.archive": {
    id: "elections.archive", kicker: "Wahlakte", title: "Abschluss, Aufbewahrung und Transfer",
    summary: "Bekanntmachung, Mitteilungen, physische Originale, PDF-Wahlakte, Legal Hold und geschützter Instanztransfer werden zusammengeführt.",
    blocks: [{ type: "paragraph", text: "Digitale Exporte ersetzen physische Originale nicht. Importierte Wahlakten erhalten lokale IDs; fremde Auditketten werden nicht in die lokale HashChain übernommen." }],
  },
  "caseHandover.overview": {
    id: "caseHandover.overview", kicker: "Übergaben", title: "Übergaben und Vertretung steuern",
    summary: "Der Bereich trennt zeitlich begrenzte Vertretung, Rückgabe, Amtsübergabe und Import in eigene Abläufe.",
    blocks: [
      { type: "paragraph", text: "Die Übergabeschaltflächen in der Fallakte öffnen dieselben Abläufe hier. Beim Export bleibt die ausgewählte Fallakte vorgemerkt. Unter Rückgabe zuerst die passende Rückgabeart auswählen; anschließend erscheint nur dieser Ablauf." },
      { type: "paragraph", text: "Eine Urlaubs- oder Krankheitsvertretung überträgt nur ausgewählte offene Vorgänge und läuft ab. Die erweiterte Vertretung kann auch fallfreie Fristen und Amtsvorgänge enthalten. Eine Amtsübergabe ist dauerhaft." },
      { type: "paragraph", text: "Ein Übergabepaket ersetzt kein Backup und keine Synchronisation. Jede Instanz bleibt eigenständig; Import und Rückgabe werden vor dem Schreiben geprüft." },
    ],
  },
  "caseHandover.vacation": {
    id: "caseHandover.vacation", kicker: "Vertretung", title: "Zeitlich begrenzte Vertretung",
    summary: "Nur die Vorgänge und Dokumente auswählen, die während der Vertretung wirklich benötigt werden.",
    blocks: [
      { type: "list", items: [
        "Für Format 5 offene Fallakten, fallfreie Fristen und Amtsvorgänge bewusst auswählen; Dokumente einzeln markieren und die Vorschau prüfen.",
        "Ein Format-5-Paket kann ohne Fallakte entstehen. Ein kurzer Übergabehinweis kann Prioritäten und nächste Schritte nennen; er wird im Paket verschlüsselt.",
        "Zielprofil wählen: Das neueste verifiziert lesbare Format wird vorgeschlagen. Bei unbekannter Fähigkeit beginnt die Auswahl vorsichtig mit Format 2; Format 4 bleibt wählbar. Format 5 benötigt eine bestätigte Lesefähigkeit. Ältere Formate übertragen nur Fallakten.",
        "Vertretungsende setzen; nach Ablauf werden importierte Vertretungsdaten prüfbedürftig.",
      ] },
    ],
  },
  "caseHandover.mobile": {
    id: "caseHandover.mobile", kicker: "Begleit-App", title: "Mobile Arbeitsprojektion",
    summary: "Gekoppelte Geräte erhalten nur einen reduzierten, zielgebunden verschlüsselten Arbeitsauszug.",
    blocks: [
      { type: "paragraph", text: "Die Begleit-App ist kein zweiter Tresor. Sie unterstützt kurze mobile Arbeitssituationen, ohne vertrauliche Notizen, Dokumentdateien oder vollständige Fallinhalte aus dem Desktop herauszugeben." },
      { type: "paragraph", text: "Mobilgerät koppeln zeigt einen Anfrage-QR und bietet eine .gsbvpair-Anfragedatei. In der App unter Synchronisation → Desktop koppeln übernehmen; die Antwortdatei oder den Antworttext am Desktop einlesen. Den Sicherheitscode vergleichen und zuerst am Desktop, dann auch in der App bestätigen. Die Desktop-Anfrage gilt fünf Minuten. Abbruch verändert bestehende Kopplungen nicht." },
      { type: "paragraph", text: "Jeder Snapshot ist an genau dieses Gerät gebunden. Die App prüft zusätzlich den kryptografischen Herkunftsnachweis des bestätigt gekoppelten Desktops. In der Audit-Chain stehen nur technische Zähldaten. Vor einem Desktopwechsel mobile Änderungen zurückgeben und den Arbeitsbestand unter Einstellungen entfernen." },
      { type: "paragraph", text: "Nach dem Erzeugen zeigt Gremia.SBV automatisch wechselnde QR-Frames an. Für ältere Kameras Tempo „Kompatibel“ wählen; die Übertragung kann pausiert, manuell weitergeschaltet oder abgebrochen werden." },
      { type: "paragraph", text: "Mobile Notizen und Friständerungen kommen als verschlüsselte Rückgabedatei zurück. Gremia.SBV zeigt vor dem Import einen Plan. Konfliktfreie Änderungen bleiben übernehmbar; bei abweichenden Fristständen entscheidest du einzeln zwischen Desktop-Stand und mobiler Änderung." },
    ],
  },
  "caseHandover.mobileReturn": {
    id: "caseHandover.mobileReturn", kicker: "Rückgabe", title: "Mobile Änderungen übernehmen",
    summary: "Mobile Rückgaben werden vor dem Schreiben gegen den bekannten Desktop-Snapshot geprüft.",
    blocks: [
      { type: "paragraph", text: "Die Rückgabedatei muss zu einem auf dieser Instanz erzeugten Mobile-Snapshot gehören. Änderungen an anderen Fallakten oder Fristen werden abgewiesen. Bei einem echten Fristkonflikt zeigt der Importplan beide Stände und verlangt vor dem Schreiben eine Entscheidung." },
      { type: "paragraph", text: "Gremia.SBV übernimmt nur neue mobile Notizen, neue Fristen und konfliktfreie Fristerledigungen. Jede Übernahme wird protokolliert und für die Datenschutzprüfung markiert." },
    ],
  },
  "caseHandover.returnDelta": {
    id: "caseHandover.returnDelta", kicker: "Rückgabe", title: "Änderungen zurückgeben",
    summary: "Das Rückgabe-Delta enthält nur Änderungen aus einer übernommenen Vertretung.",
    blocks: [
      { type: "paragraph", text: "Die Zuordnung erfolgt über das protokollierte Ausgangspaket. Dadurch wird verhindert, dass fremde oder nicht zusammengehörige Fallakten versehentlich vermischt werden." },
      { type: "paragraph", text: "Bei Format 5 das aktive Ausgangspaket wählen, geänderte Vorgänge prüfen und neue Vorgänge oder Dokumente bewusst hinzufügen. Unveränderte Vorgänge bleiben außerhalb des Deltas. Stornowünsche benötigen eine Begründung und löschen auf der Ausgangsinstanz nichts automatisch." },
    ],
  },
  "caseHandover.office": {
    id: "caseHandover.office", kicker: "Amtswechsel", title: "Dauerhafte Amtsübergabe",
    summary: "Die Amtsübergabe dient dem geordneten Wechsel zur gewählten Nachfolge.",
    blocks: [
      { type: "paragraph", text: "Übergeben werden ausgewählte Fallakten, erforderliche Dokumente, offene Fristen, Datenschutzstatus, Vorlagen, Aufbewahrungsregeln und digitale Wahlakten. Das persönliche Tätigkeitsjournal bleibt ausgeschlossen." },
      { type: "paragraph", text: "Bereits erzeugte anonymisierte Berichte können als Dokument Bestandteil einer ausgewählten Fallakte sein." },
      { type: "paragraph", text: "Vor dem Export muss der Umfang bewusst bestätigt werden. Physische Originale, Passwörter und externe Zugangsdaten sind nicht Bestandteil des Pakets." },
    ],
  },
  "caseHandover.import": {
    id: "caseHandover.import", kicker: "Import", title: "Paket prüfen und übernehmen",
    summary: "Vor jeder Schreiboperation wird das Paket geprüft und ein Importplan angezeigt.",
    blocks: [
      { type: "paragraph", text: "Wähle die Übergabedatei einmal aus. Gremia.SBV erkennt den Formatweg anhand der Pakethülle und zeigt danach nur die passende Prüfung. Herkunft, Integrität und Inhalt werden erst nach Eingabe der Passphrase verifiziert." },
      { type: "paragraph", text: "Gremia.SBV schreibt erst nach ausdrücklicher Bestätigung. Bei Urlaubsvertretungen werden mögliche Gegenstücke angezeigt; Amtsübergaben werden als neuer lokaler Amtsbestand übernommen." },
    ],
  },
  "caseHandover.history": {
    id: "caseHandover.history", kicker: "Nachweis", title: "Übergabeprotokoll",
    summary: "Das Protokoll zeigt lokale Nachweise ohne vertrauliche Inhaltsdaten.",
    blocks: [
      { type: "paragraph", text: "Gesendete, importierte und zurückgegebene Pakete werden mit Richtung, Zeitraum und Status nachgehalten. Inhalte der Fallakten oder Dokumente werden hier nicht offengelegt." },
    ],
  },
  "caseHandover.recipientProfile": {
    id: "caseHandover.recipientProfile", kicker: "Zielinstanz", title: "Empfängerprofil verwenden",
    summary: "Gespeicherte Profile vermeiden Kopierfehler bei wiederkehrenden Übergabezielen.",
    blocks: [
      { type: "paragraph", text: "Ein Profil enthält die öffentliche Empfängerkennung der Zielinstanz. Passphrasen und private Schlüssel werden nicht gespeichert." },
    ],
  },
  "caseHandover.targetInstanceId": {
    id: "caseHandover.targetInstanceId", kicker: "Zielinstanz", title: "Kurze Instanz-ID prüfen",
    summary: "Die fünfstellige ID ist eine gut lesbare Kontrolle, nicht der vollständige Schlüssel.",
    blocks: [
      { type: "paragraph", text: "Vergleiche diese ID mit der Zielinstanz, bevor du exportierst. Die eigentliche technische Bindung erfolgt über die vollständige öffentliche Empfängerkennung." },
    ],
  },
  "caseHandover.recipientToken": {
    id: "caseHandover.recipientToken", kicker: "Empfängerkennung", title: "Öffentliche Empfängerkennung",
    summary: "Der lange Token enthält Instanz-ID, Fingerprint und öffentlichen Schlüssel.",
    blocks: [
      { type: "paragraph", text: "Die Empfängerkennung darf weitergegeben werden. Sie enthält keinen privaten Schlüssel, muss aber vollständig und unverändert aus der Zielinstanz übernommen werden." },
    ],
  },
  "caseHandover.protectionMode": {
    id: "caseHandover.protectionMode", kicker: "Schutzart", title: "Schutzart der Übergabe",
    summary: "Übergaben sind immer zielgebunden; zusätzlich kann eine Transport-Passphrase verlangt werden.",
    blocks: [
      { type: "paragraph", text: "Empfängerschlüssel plus Passphrase ist der robuste Standard. Schlüssel-only ist nur sinnvoll, wenn die Zielinstanz eindeutig bekannt ist und organisatorisch keine geteilte Passphrase genutzt werden soll." },
    ],
  },
  "sbvOffice.meetings": {
    id: "sbvOffice.meetings", kicker: "Gremien", title: "SBV-Sicht auf Sitzungen",
    summary: "Dokumentiert werden Teilnahme, SBV-relevante Tagesordnungspunkte, eigene Position und gegebenenfalls die Aussetzung nach § 178 Abs. 4 SGB IX.",
    blocks: [{ type: "paragraph", text: "Die Aufzeichnung ist eine SBV-Eigenaufzeichnung und kein Betriebsratsprotokoll. Bei erheblicher Beeinträchtigung wichtiger Interessen oder fehlender Beteiligung kann eine Aussetzung dokumentiert werden; die Wochenfrist wird zentral nachgehalten. Ist die Gremia.BR-Kooperationsbrücke aktiviert, können Sitzung und Tagesordnung als eigene SBV-Arbeitskopie übernommen werden. SBV-Relevanz, Positionen und Bewertungen werden nicht automatisch gesetzt." }],
  },
  "sbvOffice.assembly": {
    id: "sbvOffice.assembly", kicker: "Versammlung", title: "Schwerbehindertenversammlung",
    summary: "Der Jahresworkflow unterstützt Planung, Einladung, Barrierefreiheitscheck, Arbeitgeberbericht, Protokoll und Folgeaufgaben.",
    blocks: [{ type: "paragraph", text: "Der Arbeitgeberbericht nach § 166 Abs. 4 SGB IX wird als eigener Status geführt. Ein Entwurf darf unvollständig sein; der Status bereit setzt Termin und Einladung voraus." }],
  },
  "sbvOffice.obligations": {
    id: "sbvOffice.obligations", kicker: "Überwachung", title: "Arbeitgeberpflichten prüfen",
    summary: "Wiederkehrende Pflichten werden als getrennte Prüfvorgänge je Zeitraum geführt und nicht nur als statische Merkliste angezeigt.",
    blocks: [{ type: "paragraph", text: "Die Anwendung dokumentiert Anforderung, Eingang, Prüfung, Feststellung und Folgeaktion. Sie trifft keine automatische Rechtsbewertung eines Arbeitgeberverstoßes." }],
  },
  "sbvOffice.inclusionAgreement": {
    id: "sbvOffice.inclusionAgreement", kicker: "§ 166 SGB IX", title: "Inklusionsvereinbarung verhandeln und evaluieren",
    summary: "Die Verhandlungsakte bildet Initiative, Themenmatrix, Verhandlung, Abschluss, Übermittlung und Review ab.",
    blocks: [{ type: "paragraph", text: "Alle gesetzlichen Themenfelder werden sichtbar geführt. Nicht bearbeitete Felder werden nicht automatisch als Rechtsverstoß bewertet. Nach Abschluss werden die Übermittlungen an Agentur für Arbeit und Integrationsamt nachgehalten." }],
  },
  "sbvOffice.complaints": {
    id: "sbvOffice.complaints", kicker: "Fallakte", title: "Anregungen und Beschwerden",
    summary: "Beschwerden werden in der bestehenden Fallakte geprüft, mit dem Arbeitgeber nachgehalten und mit einer Rückmeldung zu Stand und Ergebnis abgeschlossen.",
    blocks: [{ type: "paragraph", text: "Schnellfall-Vorlagen legen auf Wunsch eine Checkliste als Fallnotiz an. Sie unterstützen die Bearbeitung, treffen aber keine automatische Rechtsentscheidung." }],
  },
} as const satisfies Record<string, HelpRegistryEntry>;

export type HelpRegistryId = keyof typeof HELP_REGISTRY;

export function getHelpEntry(id: HelpRegistryId): HelpRegistryEntry {
  return HELP_REGISTRY[id];
}

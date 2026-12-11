# Amtsübergabe und Vertretung

Der Bereich **Übergaben** liegt als letzter Punkt der Kernarbeit in der Navigation. Er ist in Register gegliedert, damit Urlaubsvertretung, Begleit-App, Rückgabe, Amtsübergabe, Import und Protokoll nicht in einem gemeinsamen Formular vermischt werden.

Die Schaltflächen **Übergabe exportieren** und **Übergabe importieren** in der Fallaktenansicht öffnen dieselben Abläufe im Bereich **Übergaben**. Beim Export ist die zuvor gewählte Fallakte bereits ausgewählt.

Der Bereich unterstützt drei unterschiedliche Situationen:

- Eine **Urlaubs- oder Krankheitsvertretung** ist zeitlich begrenzt. Format 5 überträgt bewusst ausgewählte offene Fallakten, fallfreie Fristen und Amtsvorgänge; Änderungen kommen später als geprüfte Rückgabe zurück.
- Die **Begleit-App** erhält nur eine reduzierte mobile Arbeitsprojektion für kurze Arbeitssituationen außerhalb des Desktop-Arbeitsplatzes.
- Eine **Amtsübergabe** ist dauerhaft. Die gewählte Nachfolge übernimmt den erforderlichen Arbeits- und Nachweisbestand in ihre eigene Gremia.SBV-Instanz.

Ein Übergabepaket ist weder ein Backup noch eine gemeinsame Datenbank. Beide Instanzen bleiben technisch selbstständig.

## Vor jeder Übergabe

Die Zielinstanz zeigt unter **Einstellungen** ihre kurze Instanz-ID und die vollständige öffentliche Empfängerkennung an. Die kurze ID dient der manuellen Kontrolle. Für den Export wird die vollständige Empfängerkennung oder ein gespeichertes Empfängerprofil verwendet. Das Paket kann anschließend nur von dieser Zielinstanz entschlüsselt werden. Zusätzlich ist im Standard eine Transport-Passphrase mit mindestens zehn Zeichen erforderlich.

Übermittle Datei und Passphrase über getrennte Wege. Prüfe die Empfängerkennung sorgfältig, bevor du den Export speicherst.

## Urlaubsvertretung

Wähle zuerst das Zielprofil. Gremia.SBV schlägt bei bestätigten Fähigkeiten automatisch das neueste gemeinsame Format vor und zeigt nur die dafür nötige Auswahl. Sind die Fähigkeiten unbekannt, wird Format 2 vorsichtig vorgeschlagen; Format 4 bleibt wählbar. Ein nicht bestätigter Funktionsstand kann nicht allein aus der öffentlichen Empfängerkennung erkannt werden. Format 5 erscheint nur bei verifizierter Lesefähigkeit. Im Register **Import** wählst du die Datei einmal aus; die App zeigt anschließend den passenden Prüfablauf für das erkannte Format.

Im Register **Rückgabe** wählst du zuerst zwischen erweiterter Vertretung, älterer Fallvertretung und mobiler Rückgabe. Danach erscheint nur der passende Ablauf.

### Erweiterte Vertretung mit Format 5

1. Öffne **Übergaben > Urlaubsvertretung** und setze das Vertretungsende.
2. Wähle ein aktives Zielprofil mit verifizierter Format-5-Fähigkeit. Unter **Einstellungen > Übergaben** können bekannte Instanzen ihre Fähigkeiten mit einer `.gsbvcap`-Datei offline aktualisieren.
3. Lade die offenen Vorgänge. Wähle nur die nötigen Fallakten, fallfreien Fristen, Sitzungen, Stellenbesetzungen, Arbeitgeberpflichten, Inklusionsvereinbarungen, allgemeinen Beteiligungsverstöße und Versammlungen. Vorgeschlagene Vorgänge werden erst nach deinem Klick übernommen. Ein Paket ohne Fallakte ist möglich.
4. Wähle Dokumente beim jeweiligen Vorgang einzeln aus. Ein kurzer verschlüsselter Übergabehinweis für Prioritäten und nächste Schritte ist optional.
5. Prüfe in der Vorschau die Anzahlen, Dokumentnamen, Dokumentbytes und sensiblen Inhalte. Bestätige die Vorschau, gib die Transport-Passphrase ein und speichere die Datei. Übermittle Datei und Passphrase getrennt.
6. Die Stellvertretung öffnet das Paket unter **Import**, prüft die Vorschau und übernimmt es. Die Vorgänge sind danach in ihren jeweiligen Modulen bearbeitbar; der Übergabehinweis steht in der Übersicht.
7. Für die Rückgabe wählt sie unter **Rückgabe** das aktive Ausgangspaket. Geänderte Vorgänge erscheinen, neue Vorgänge und Dokumente sowie begründete Stornowünsche werden bewusst ausgewählt. Nach Prüfung speichert sie das verschlüsselte Rückgabepaket.
8. Die Ausgangsinstanz prüft Konflikte vor der Übernahme. Stornowünsche sind Prüfhinweise; es erfolgt keine automatische fachliche Löschung.

### Fallbezogene Übergabe an ältere Instanzen

1. Öffne **Übergaben**.
2. Öffne das Register **Urlaubsvertretung**.
3. Wähle nur die Fallakten aus, die während der Vertretung bearbeitet werden müssen. Bei größeren Beständen filterst du nach Aktenzeichen, Name oder Kategorie.
4. Wähle ein Empfängerprofil oder füge die vollständige öffentliche Empfängerkennung der Zielinstanz ein. Prüfe die angezeigte fünfstellige Zielinstanz-ID.
5. Prüfe das vorgeschlagene Zielformat. Bei bestätigter Format-4-Fähigkeit wird Format 4 vorgeschlagen, bei unbekannter Fähigkeit zunächst Format 2. Du kannst zwischen den verfügbaren Formaten wechseln. Format 2 benötigt Empfängerschlüssel und eine Transport-Passphrase; die Schutzart ohne Passphrase ist dafür gesperrt.
6. Trage Transport-Passphrase und Vertretungsende ein.
7. Exportiere das Paket und übermittle Datei und Passphrase getrennt.
8. Die Stellvertretung prüft das Paket im Register **Import** vor dem Schreiben und übernimmt es als lokale Vertretungsakte.
9. Nach der Vertretung erzeugt sie im Register **Rückgabe** ein Rückgabe-Delta für die geänderten Inhalte, sofern ihre Version diese Funktion bereits bietet.
10. Die ursprüngliche SBV prüft und importiert das Delta. Die Zuordnung erfolgt über das protokollierte Ausgangspaket.

Wenn eine ursprünglich übergebene Frist oder Maßnahme inzwischen auf beiden Instanzen bearbeitet wurde, stoppt die Rückgabe vor der Übernahme. Prüfe den betroffenen Vorgang und kläre den Arbeitsstand fachlich; die App überschreibt den lokalen Stand nicht automatisch.

Abgelaufene Pakete dürfen nicht importiert werden. Bereits importierte Vertretungsdaten werden nach Ablauf sichtbar als prüfbedürftig markiert. Eine fachlich erforderliche Fortführung muss begründet werden.

## Begleit-App

Die Begleit-App ist kein zweiter vollständiger Tresor. Sie dient dazu, unterwegs den notwendigen Arbeitskontext zu sehen, ohne vertrauliche Fallakten vollständig auf ein Mobilgerät zu übertragen.

1. Öffne **Übergaben**.
2. Öffne das Register **Begleit-App**.
3. Starte über **Mobilgerät koppeln** die Kopplung. Gremia.SBV zeigt einen QR-Code und bietet die öffentliche Anfrage auch als `.gsbvpair`-Datei an.
4. Öffne in der Begleit-App unter **Synchronisation** den Dialog **Desktop koppeln**. Scanne den Anfrage-QR oder öffne die Anfragedatei. Alternativ kannst du den Anfragetext einfügen.
5. Speichere die Antwortdatei in der App und öffne sie im Desktop über **Antwortdatei öffnen**; alternativ überträgst du den Antworttext. Vergleiche den Sicherheitscode und bestätige am Desktop. Bestätige anschließend auch in der App **Gleichen Code am Desktop bestätigt**. Erst diese bewusste Bestätigung speichert dort den vertrauenswürdigen Desktop. Die Desktop-Anfrage gilt fünf Minuten; bei Ablauf beginnt die Kopplung erneut. Abbrechen ersetzt keine bestehende Kopplung.
6. Wähle nur offene Arbeitsfälle aus, die mobil benötigt werden. Abgeschlossene Fälle ohne offene Maßnahmen werden nicht angeboten. Bei größeren Beständen filterst du gezielt.
7. Erzeuge die mobile Arbeitsprojektion für genau dieses Gerät.
8. Öffne in der Begleit-App den Scan-Ablauf. Gremia.SBV zeigt die QR-Frames automatisch nacheinander an.
9. Nutze bei älteren oder schwächeren Kameras das Tempo **Kompatibel**. Die Automatik kann jederzeit pausiert, manuell weitergeschaltet oder abgebrochen werden.
10. Nach der Besprechung speichert die Begleit-App eine verschlüsselte Rückgabedatei. Wähle diese im Desktop aus, prüfe den Importplan und übernimm nur konfliktfreie Änderungen.

Übertragen werden Fallkopf, Status und offene Fristen. Notizen, Dokumentdateien, Dokumentnamen, vollständige Freitexte und Fallzusammenfassungen bleiben im Desktop-Tresor. Die Protokollierung enthält nur technische Zähldaten wie Fallanzahl, Fristanzahl, Frame-Anzahl und Zielinstanz.

Die App akzeptiert neue Projektionen nur vom bestätigt gekoppelten Desktop
mit passendem kryptografischem Herkunftsnachweis. Bereits gespeicherte mobile
Arbeitsstände werden durch diese Prüfung nicht gelöscht. Bei älteren, noch
nicht bestätigt gekoppelten App-Installationen zuerst offene Änderungen
zurückgeben, dann den mobilen Arbeitsbestand entfernen und beide Geräte neu
koppeln. Projektionen anschließend mit dem aktuellen Desktop neu erzeugen.
Ein Desktopwechsel ist bei vorhandenem mobilen Arbeitsbestand gesperrt.

Auch bei der Rückgabe prüft der Desktop den kryptografischen Herkunftsnachweis
des weiterhin aktiv gekoppelten Mobilgeräts – erneut beim Import, nicht nur
bei der Vorschau. Fehlt der Nachweis in einer älteren Rückgabedatei, aktualisiere
die Begleit-App und erzeuge die Rückgabedatei aus den vorhandenen Entwürfen
erneut. Weder Entwürfe noch Arbeitsbestand dafür löschen oder die App
deinstallieren. Eine deaktivierte Kopplung verhindert die Übernahme.
Neue Projektionen werden dem Empfängerschlüssel zugeordnet, nicht allein
der fünfstelligen Kennung. Bei älteren Projektionen ohne gespeicherten
Schlüsselbezug muss die Gerätezuordnung eindeutig sein; mehrdeutige
Altbestände werden nicht automatisch übernommen.

Aus der Begleit-App zurück übernommen werden mobile Gesprächsnotizen, neue mobile Wiedervorlagen und erledigte Fristen. Der Desktop bleibt führend: wurde eine Frist seit dem Snapshot im Desktop geändert, blockiert Gremia.SBV die mobile Erledigung und zeigt den Konflikt im Importplan.

In der Begleit-App führt **Start** durch die aktuelle Arbeit. **Fristen** bietet
eine filterbare Liste und erfasst Erledigungen mit optionaler Abschlussnotiz;
**Erfassen** nimmt Gesprächsnotizen, Eingangsthemen und neue Wiedervorlagen auf.
Unter **Synchronisation** werden neue Projektionen eingelesen, Rückgabedateien
gespeichert und der verschlüsselte technische Verlauf angezeigt. Eine neue
Projektion kann ungesendete Änderungen nicht still überschreiben.

Unter **Einstellungen** werden Displayschutz und automatische Sperre verwaltet.
**Arbeitsbestand löschen** entfernt Projektion, Entwürfe, Verlauf,
Benachrichtigungen und temporäre Rückgabedateien vom Gerät, behält aber die
Kopplungsidentität und bestätigten Desktop. **Gerät neu initialisieren** entfernt zusätzlich Identität, Desktop-Kopplung
und lokale Einstellungen. Bereits außerhalb der App gespeicherte
Rückgabedateien müssen am gewählten Speicherort separat gelöscht werden.

Über **Technischen Diagnosebericht speichern** in den mobilen Einstellungen
kannst du einen Bericht für Supportanfragen an einem selbst gewählten Ort
speichern. Er enthält Versionsnummern, die Anzahl ungesendeter Änderungen und
Sperr-/Displayschutzeinstellungen, aber keine Namen, Falltexte, Gerätekennungen
oder Schlüssel. Die App versendet den Bericht nicht automatisch.

## Amtsübergabe

Die Amtsübergabe enthält:

- die bewusst ausgewählten Fallakten mit Maßnahmen, Notizen, Dokumenten und Fristen,
- offene Datenschutzprüfungen dieser Fallakten,
- individuelle Dokumentvorlagen,
- die konfigurierten Aufbewahrungsregeln,
- digitale Wahlakten einschließlich der in Gremia.SBV abgelegten Wahldokumente,
- Nachweise zu physischen Wahlunterlagen und bestehenden Aufbewahrungssperren.

Nicht enthalten sind:

- das persönliche Tätigkeitsjournal der bisherigen Amtsinhaberin oder des bisherigen Amtsinhabers,
- Passwörter, Recovery-Key, Gremia.BR-Zugangsdaten oder andere Geheimnisse,
- globale Programm- oder Gerätepfade,
- vollständige Backups,
- physische Originale der Wahlakte.

Ein bereits erzeugter, anonymisierter Tätigkeitsbericht kann übergeben werden, wenn er als erforderliches Dokument einem ausgewählten Vorgang zugeordnet ist. Die zugrunde liegenden persönlichen Journaleinträge werden nicht übertragen.

### Ablauf

1. Prüfe offene Fallakten, Fristen, Datenschutzaufträge und Wahlakten. Halte im Compliance-Center den Kettenstand fest, damit deine bisherige Dokumentation auch nach der Übergabe belegbar bleibt; die Checkliste erinnert daran.
2. Öffne im Bereich **Übergaben** das Register **Amtsübergabe**.
3. Wähle alle erforderlichen Fallakten aus. Bei größeren Beständen filterst du gezielt; die Auswahl zeigt nur eine begrenzte Trefferliste und eine separate Zusammenfassung der ausgewählten Akten.
4. Prüfe die angezeigten Anzahlen für Vorlagen, Aufbewahrungsregeln, Wahlakten, Wahldokumente und Datenschutzaufträge.
5. Wähle ein Empfängerprofil oder füge die vollständige öffentliche Empfängerkennung ein. Prüfe die angezeigte Zielinstanz-ID.
6. Trage die Transport-Passphrase ein.
7. Bestätige den geprüften Umfang und exportiere das Paket.
8. Die Nachfolge wählt das Paket im Register **Import** aus und prüft den Importplan vollständig.
9. Sie entscheidet ausdrücklich, ob übergebene Fristen- und Aufbewahrungsregeln die lokalen Regeln ersetzen sollen.
10. Erst danach wird der Amtsbestand als neuer lokaler Bestand importiert.
11. Die Nachfolge bearbeitet die erzeugten Datenschutzprüfungen und kontrolliert offene Fristen sowie Wahlunterlagen.

Fallakten werden bei einer Amtsübergabe nicht automatisch mit vorhandenen Akten zusammengeführt. Dadurch gelangen widersprüchliche Personen- oder Falldaten nicht unbemerkt in einen bestehenden Bestand.

## Wahlakten und physische Originale

Digitale Wahlunterlagen werden unverändert und verschlüsselt übertragen. Umlaute, Namen und rechtlich relevante Inhalte werden nicht ersetzt. Im Wahlmodul erfasste Hinweise auf versiegelte oder physisch aufzubewahrende Originale werden ebenfalls übernommen.

Die digitale Übertragung ersetzt keine Übergabe physischer Originalunterlagen. Übergabeort, versiegelter Zustand und empfangende Person müssen im Wahlvorgang beziehungsweise im Übergabeprotokoll dokumentiert werden.

## Ältere Übergabepakete

Gremia.SBV kann unterstützte ältere Paketversionen prüfen. Da diese noch nicht alle aktuellen Schutzmerkmale besitzen, reicht ein Warnhinweis nicht aus: Vor dem Import muss die Herkunft fachlich geprüft und der Altformat-Import ausdrücklich bestätigt werden. Unbekannte, manipulierte oder widersprüchliche Versionen werden abgewiesen.

## Nachkontrolle

Nach jeder Amtsübergabe sind mindestens zu prüfen:

- Sind alle ausgewählten Fallakten und offenen Fristen vorhanden?
- Lassen sich die übernommenen Dokumente öffnen?
- Sind Wahlakten und Hinweise auf physische Originale vollständig?
- Sind individuelle Vorlagen vorhanden?
- Passen die übernommenen Aufbewahrungsregeln zur Organisation?
- Werden offene Datenschutzaufträge im Datenschutz-Cockpit angezeigt?

Die Löschung oder Anonymisierung bleibt auch nach einer Übergabe eine bewusste manuelle Entscheidung.

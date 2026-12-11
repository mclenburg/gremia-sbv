# Personen und Kontakte

## Personenverzeichnis

Das Personenverzeichnis hilft, wiederkehrende Beratung und Fallakten eindeutig zuzuordnen. Es ist keine Personalakte und soll nicht zur Schatten-Personaldatenbank werden.

Erfasse nur Angaben, die du für die SBV-Arbeit brauchst. Häufig reichen Name, organisatorische Zuordnung und ein datensparsamer Hinweis zur Erreichbarkeit.

## Befristeter Status

Ist ein Schwerbehinderten- oder Gleichstellungsstatus befristet, trage das Ende unter **Status gültig bis** ein. Gremia.SBV prüft den Ablauf bei jedem Entsperren selbst: 30 Tage vorher entsteht eine Frist zur Verlängerung, nach Ablauf eine Datenschutzprüfung für die verknüpften Fallakten. Die Schaltfläche zur Statusprüfung in der Personenansicht brauchst du nur noch, wenn du sofort neu prüfen willst.

## Beschäftigungsquote

Unter **Einstellungen → Allgemein → Unternehmensgröße** kannst du die Zahl der maßgeblichen Arbeitsplätze nach §§ 156–157 SGB IX eintragen. Ausbildungsplätze und weitere gesetzliche Ausnahmen gehören nicht in diese Zahl. Ohne Eintrag wird die Kachel **Beschäftigungsquote** in der Personenliste nicht angezeigt. Du kannst die Angabe jederzeit entfernen, indem du das Feld leer speicherst.

Die Kachel berechnet die Pflichtplätze nach § 154 SGB IX: Bei 20 bis 39 maßgeblichen Arbeitsplätzen einen, bei 40 bis 59 zwei und ab 60 fünf Prozent mit der gesetzlichen Rundung. Als aktuell anrechenbar erfasst zählt sie aktiv beschäftigte Personen mit gültigem Status **schwerbehindert** oder **gleichgestellt**. Sie zeigt, wie viele Pflichtplätze nach den erfassten Personen noch offen sind.

Das Ergebnis ist eine **aktuelle Orientierung**, keine amtliche Feststellung der Beschäftigungspflicht. Insbesondere Jahresdurchschnitt, individuelle Ausnahmen bei geringer Arbeitszeit und Mehrfachanrechnungen werden nicht berechnet. Gleiche die Anzeige für eine verbindliche Bewertung mit den erforderlichen Personal- und Nachweisdaten ab.

## Sensible Angaben

Angaben zu Schwerbehinderung, Gleichstellung, GdB, Merkzeichen, Diagnosen oder Einschränkungen sind besonders sensibel. Speichere sie nur, wenn sie für den konkreten Vorgang erforderlich sind.

Eine funktionsbezogene Beschreibung ist oft besser als ein medizinisches Detail.

## Kontakte

Kontakte können interne und externe Stellen abbilden, etwa:

- Inklusionsamt,
- Integrationsfachdienst,
- Agentur für Arbeit,
- Betriebsarzt,
- Fachkraft für Arbeitssicherheit,
- Rechtsberatung,
- Betriebsrat,
- Arbeitgebervertretung,
- Vertrauenspersonen.

Auch hier gilt: Nur speichern, was für die Arbeit erforderlich ist.

## Rollen klar halten

Achte darauf, Rollen nicht zu vermischen. Eine Person kann Beschäftigte, Ansprechperson, Arbeitgebervertretung oder externe Unterstützung sein. Die Rolle entscheidet, welche Informationen sie erhalten darf.

## Kommunikationsdaten

Speichere dienstliche Kontaktdaten bevorzugt vor privaten Kontaktdaten. Private Kontaktdaten gehören nur hinein, wenn die betroffene Person das wünscht oder wenn sie für die konkrete Unterstützung erforderlich sind.

## Personen importieren

Über **Personen importieren** kannst du eine Excel- oder CSV-Liste des Arbeitgebers lokal einlesen. Die Datei wird nur für den Import verarbeitet und nicht dauerhaft gespeichert. Vor dem Speichern zeigt Gremia.SBV eine Vorschau, erkennt naheliegende Spalten und lässt dich die Zuordnung bewusst prüfen.

Jede Importzeile wird mit der geprüften Datei abgeglichen. Ändert sich die Datei nach der Vorschau, musst du sie erneut prüfen. Mehrere Zeilen mit derselben Personalnummer oder dienstlichen E-Mail werden übersprungen und mit einem Hinweis angezeigt; bereinige die Datei und starte den Import erneut.

Der Name kann entweder in getrennten Spalten für Vor- und Nachname stehen oder in einer gemeinsamen Namensspalte. Bei einer gemeinsamen Spalte kannst du das Format wählen, zum Beispiel **Nachname, Vorname**. Weitere Angaben wie Personalnummer, dienstliche E-Mail, Abteilung, Bereich, Standort, Beschäftigungsstatus oder Statusgültigkeit sind optional.

Der Schutzstatus kann auf zwei Arten ermittelt werden:

- über eine Statusspalte, etwa mit Werten wie schwerbehindert, gleichgestellt, Antrag läuft, abgelaufen oder unklar,
- über Nachweis- beziehungsweise Datumsspalten. Ein gültiges Datum oder ein eindeutiger Ja-Marker bei **Schwerbehindert seit** kennzeichnet eine Schwerbehinderung; ein leeres Feld, „Nein“ und „0“ tun das nicht. Entsprechend können **Gleichstellung vorgelegt** oder **Gleichgestellt ab** eine Gleichstellung kennzeichnen. Beide Spalten werden beim Import getrennt zugeordnet. Eine Antragsdatumsspalte kann einen laufenden Antrag anzeigen. Unverständliche Werte erscheinen als Prüfhilfe.

Leere Felder lösen keinen Status aus. Stehen in derselben Zeile widersprüchliche Nachweise oder widerspricht eine Statusspalte dem Nachweis, wird diese Zeile zur manuellen Prüfung vorgelegt und nicht übernommen. Ungültige Datumswerte werden ebenfalls nicht als Nachweis verwendet. Ein eindeutiger Gleichstellungsnachweis aus einer Arbeitgeberliste kann einen zuvor aus derselben Quelle falsch übernommenen Schwerbehindertenstatus korrigieren; die alten Statusdaten werden dabei ersetzt. Eine nicht zugeordnete Beschäftigungsspalte ändert keinen vorhandenen Beschäftigungsstatus.

Beim Abgleich versucht Gremia.SBV, wiederkehrende Personen ohne unnötige Konfliktliste zu erkennen. Personalnummer und dienstliche E-Mail sind starke Merkmale. Findet die Anwendung genau eine bestehende Person mit demselben Vor- und Nachnamen und widersprechen Personalnummer oder E-Mail nicht, wird diese Person aktualisiert statt als Konflikt vorgelegt. Ein Konflikt entsteht nur bei echten Unsicherheiten, etwa mehreren gleichnamigen Personen oder widersprechenden stabilen Merkmalen.

Ist die Datei tatsächlich die vollständige aktuelle Arbeitgeberliste, kannst du dies bei der Importprüfung ausdrücklich bestätigen. Dann vergleicht Gremia.SBV sie mit den aktiven Personen, die zuvor aus Arbeitgeberlisten übernommen wurden. Fehlende Personen werden im Importergebnis benannt und erhalten einen manuellen Prüfauftrag. Bestehen Konflikte oder übersprungene Zeilen, wird dieser Abgleich ausgesetzt. Teil- und Abteilungsexporte dürfen nicht als vollständige Liste bestätigt werden. Die Abwesenheit in einer Datei ändert weder den Beschäftigungsstatus noch löscht sie Personendaten.

Nach dem Import zeigt das Ergebnis, wie viele Personen neu angelegt, aktualisiert, unverändert gelassen, übersprungen oder manuell zu prüfen sind. Konflikte, übersprungene Zeilen und Personen, die in einer bestätigten vollständigen Liste fehlen, werden mit Grund angezeigt.

## Löschung und Pflege

Prüfe regelmäßig:

- Wird die Person noch für laufende Vorgänge benötigt?
- Gibt es veraltete Telefonnummern oder E-Mail-Adressen?
- Sind sensible Hinweise noch erforderlich?
- Können Daten reduziert werden?

Datenschutz ist nicht nur sichere Speicherung. Datenschutz ist auch rechtzeitiges Löschen und Reduzieren.

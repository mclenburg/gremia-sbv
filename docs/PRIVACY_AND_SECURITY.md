# Datenschutz- und Sicherheitskonzept

Gremia.SBV verarbeitet besonders schutzwürdige Informationen aus der Arbeit der Schwerbehindertenvertretung. Dazu können Gesundheitsdaten, Angaben zu Behinderung, Gleichstellung, Arbeitsplatzproblemen, Kündigungsrisiken, BEM-Verläufen und vertraulichen Gesprächen gehören.

## Grundsatz

SBV-Daten bleiben lokal im verschlüsselten Gremia.SBV-Vault. Es gibt keine Cloudpflicht, keine Telemetrie und keine Hintergrundsynchronisation.

## Datenhaltung

- Fach- und Konfigurationsdaten liegen im SQLCipher-Vault.
- Dokumente werden lokal im geschützten Dokumentenbereich abgelegt.
- Suchindex, OCR-Texte und extrahierte Dokumenttexte gelten ebenfalls als sensible Daten.
- Zugangsdaten für optionale Integrationen werden nicht in localStorage gespeichert.

## Keine zusätzliche Feldverschlüsselung für Stammdaten

Gremia.SBV nutzt SQLCipher als zentrale Verschlüsselungsschicht für den lokalen Vault. Eine zusätzliche Feldverschlüsselung für strukturierte Stammdaten wird bewusst nicht als Standard eingeführt, weil Suchindex, Migrationen, Barrierefreiheit, Wiederherstellung und Wartbarkeit dadurch erheblich erschwert würden.

Für Transportvorgänge außerhalb des Vaults gelten strengere Regeln: Übergabepakete werden separat verschlüsselt und dürfen nicht als Klartext weitergegeben werden.

## Suchindex

Der Suchindex enthält kopierte Textinhalte aus Fallakten, Notizen, Dokumenten, OCR-Ergebnissen und Prozessmodulen. Deshalb gilt:

- Indexdaten liegen nur im verschlüsselten Vault.
- Anonymisierung rebuildet oder löscht betroffene Indexeinträge; Dokument- und OCR-Treffer der anonymisierten Fallakte werden entfernt.
- Falllöschung entfernt Indexeinträge vollständig.
- Dokumentlöschung entfernt Dokument- und OCR-Treffer.
- Suchbegriffe werden nicht in Audit-Logs geschrieben.

## Dokumente und OCR

Dokumenttext-Extraktion erfolgt lokal. OCR ist optional und darf den Upload-Workflow nicht blockieren. Wird OCR genutzt, muss sie lokal laufen; Cloud-Dienste sind ausgeschlossen.

OCR-Treffer werden als maschinell erkannte Inhalte gekennzeichnet, weil OCR fehleranfällig sein kann. Wird eine Fallakte anonymisiert, löscht Gremia.SBV die zugehörigen verschlüsselten Dokumentcontainer aus dem Fall-Dokumentordner sowie die Dokumentmetadaten im Vault. Dadurch bleiben nach der Anonymisierung keine verwaisten Falldokumente ohne zuordenbare Metadaten zurück.

## Fallübergabe / Vertretung

Fallübergaben verlassen den lokalen Vault als verschlüsseltes Transportpaket. Die Funktion ist für selektive Vertretung gedacht, nicht für Backup, Synchronisation oder gemeinsame Datenhaltung.

Regeln:

- nur ausgewählte Fallakten und erforderliche Inhalte exportieren,
- Transport-Passphrase getrennt von der Datei übermitteln,
- abgelaufene Übergabepakete nicht importieren,
- importierte Übergabedaten nach Ablauf der Vertretungszeit markieren,
- weitere Bearbeitung abgelaufener Übergabedaten nur nach begründeter Bestätigung,
- Export und Import ohne personenbezogene Inhalte auditieren.

## Gremia.BR-Kooperationsbrücke

Die Gremia.BR-Anbindung dient ausschließlich der Zusammenarbeit zwischen BR und SBV. Sie ist optional und standardmäßig deaktiviert. Die Schnittstelle ist als kontrollierte Kooperationsbrücke ausgelegt: lesende Abrufe liefern BR-Kontext, ausdrücklich freigegebene SBV-Arbeitsbereichsaktionen ermöglichen die Übergabe zentral erzeugter Gremia.SBV-PDF-Dokumente und die Anforderung von Tagesordnungspunkten.

Regeln:

- keine automatische Synchronisation,
- keine periodischen Hintergrundabfragen; optional ein ausdrücklich aktivierter, einmaliger Gremia.BR-Startabruf nach Entsperren,
- keine generischen Schreibzugriffe nach Gremia.BR,
- keine Massentransfers vollständiger SBV-Falldaten,
- nur explizit ausgelöste lesende Zugriffe und ausdrücklich modellierte SBV-Arbeitsbereichsaktionen,
- harte Endpunkt-Whitelist,
- JWT bevorzugt nur im Arbeitsspeicher,
- Zugangsdaten im SQLCipher-Vault,
- flüchtiger Gremia.BR-Arbeitsstand ohne persistente Remote-Inhalte, der bei Konfigurationswechsel geleert wird; frühere Lesecache-Inhalte werden beim Upgrade entfernt,
- Audit nur über Aktion, Zeitpunkt, Endpunkt und Ergebnis – nicht über Inhalte, Query-Werte oder Suchbegriffe.

## Audit

Audit-Einträge sollen Nachvollziehbarkeit schaffen, ohne selbst zum Datenschutzproblem zu werden. Deshalb werden keine Passwörter, Tokens, Suchbegriffe, Dokumentinhalte, Diagnosen, Personennamen oder Falltitel protokolliert. Bei Lösch- und Anonymisierungsvorgängen zeigt die Oberfläche einen Hinweis, dass Sicherheitseinträge im Audit-Log ohne Direktidentifikatoren erhalten bleiben.

Schreibende Ereignisse zu Fallakte, Notizen, Dokumenten, Kündigungsanhörung, BEM, Prävention und Gleichstellung tragen zusätzlich einen Inhalts-Fingerabdruck (`contentSha256`, SHA-256 über eine feste Liste fachlicher Spalten, `services/auditContentFingerprint.ts`). Er wird beim Protokollieren aus dem gespeicherten Datensatz berechnet; ein vom Aufrufer übergebener Wert wird verworfen. Technische Spalten (Suchindex, OCR, Übergabestatus, `updated_at`) gehören nicht dazu, damit Migrationen und Hintergrundaufgaben keine Abweichungen erzeugen. Wer die Spaltenliste ändert, erhöht `AUDIT_CONTENT_FINGERPRINT_VERSION`. Jeder Schreibpfad, der fachliche Spalten dieser Tabellen ändert, muss ein eigenes Audit-Ereignis schreiben – sonst weist der Nachweis zur Fallakte den Datensatz als abweichend aus.

Dashboard und Compliance-Center lesen die Kette nicht bei jedem Aufruf vollständig: Nach dem Entsperren prüft der Tresor die gesamte Kette im Hintergrund; `SecurityService.sessionAuditChainStatus()` meldet bis dahin „Prüfung läuft“ und prüft danach nur die seit dem geprüften Kopf hinzugekommenen Einträge. Eine Auffälligkeit sperrt den Tresor wie bei der Hintergrundprüfung. Vollständige Prüfungen bleiben dem Nachweis zur Fallakte, dem Festhalten des Kettenstands und den Berichten vorbehalten.

Der Nachweis zur Fallakte (`services/caseEvidenceReportService.ts`) prüft die gesamte Kette, gleicht die Fingerabdrücke ab und listet die Chronologie ohne Lesezugriffe. „Kettenstand festhalten“ (`services/auditChainAnchorService.ts`) exportiert den Kettenkopf zur Aufbewahrung außerhalb der Anwendung; der Vorgang wird als Ereignis `audit_chain_anchor` protokolliert, dessen Vorgänger-Prüfwert der festgehaltene Stand ist.

## Barrierefreiheit als Sicherheitsmerkmal

Verlässliche Rückmeldungen sind Teil sicherer Bedienung. Speichern, Löschen, Verbindungstests, Suche, Import und Fehler müssen sichtbar und für Screenreader wahrnehmbar sein.

## Öffentliche Repository-Linie

Auch als Open-Source-Projekt bleibt die Referenzlinie von Gremia.SBV:

- offline-first,
- lokale Verschlüsselung,
- keine versteckten Datenflüsse,
- keine automatische Kopplung mit Gremia.BR,
- keine Vermischung von BR- und SBV-Akten.

## Übergreifende SBV-Steuerungsprotokolle

Übergreifende Protokolle in der SBV-Steuerung sind für Gespräche mit Arbeitgeber oder Betriebsrat vorgesehen, die keinem Einzelfall zugeordnet werden können. Beispiele sind betriebliche Regelungen, Anpassungen der Inklusionsvereinbarung, Barrierefreiheit, Verfahrensabsprachen oder strukturelle Beteiligungsfragen.

Die Protokolle sind keine Ersatz-Fallakten. Sie sollen keine Diagnosen, ärztlichen Unterlagen oder personenbezogenen Einzelfalldetails enthalten. Die Anwendung trennt sie deshalb technisch von Fallakten und Fallnotizen. Audit-Einträge zu diesen Protokollen enthalten keine Protokollinhalte, sondern nur Metadaten zur Aktion, Themenkategorie und zum Status.

import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint({ cwd: process.cwd() });

async function messages(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.map((message) => message.message);
}

describe('ESLint-Vertrag für UI und Vorschau-Opener', () => {
  it('meldet Verstöße gegen den zentralen UI-Vertrag in Renderer-Komponenten', async () => {
    const reported = await messages('src/app/features/cases/UiContractProbe.tsx', `
      export function Probe({ items }: { items: string[] }) {
        return <div>
          <select className="eigene-auswahl" />
          <IndustrialButton onClick={() => undefined}>Schließen</IndustrialButton>
          <button className="industrial-button" type="button">Schließen</button>
          <button className="industrial-secondary-button" type="button">Eintrag Löschen</button>
          {items.map((item, index) => <span key={index}>{item}</span>)}
        </div>;
      }`);

    expect(reported).toEqual(expect.arrayContaining([
      expect.stringContaining('Industrial-Select-Vertrag'),
      expect.stringContaining('IndustrialButton braucht variant="secondary"'),
      expect.stringContaining('Secondary-Darstellung'),
      expect.stringContaining('Danger-Darstellung'),
      expect.stringContaining('Keine Array-Indizes'),
    ]));
    expect(reported).toHaveLength(5);
  });

  it('lässt regelkonforme Komponenten ohne Meldung durch', async () => {
    expect(await messages('src/app/features/cases/UiContractProbe.tsx', `
      export function Probe({ items }: { items: Array<{ id: string; label: string }> }) {
        return <div>
          <select className={\`industrial-select \${'kompakt'}\`} />
          <IndustrialButton variant="secondary" onClick={() => undefined}>Schließen</IndustrialButton>
          <button className="industrial-danger-button" type="button">Eintrag Löschen</button>
          {items.map((item) => <span key={item.id}>{item.label}</span>)}
        </div>;
      }`)).toEqual([]);
  });

  it('erlaubt in Prozessmodulen nur zentrale Button-Komponenten', async () => {
    expect(await messages('src/app/features/bem/BemView.tsx', 'export const Probe = () => <button type="button">Speichern</button>;'))
      .toEqual([expect.stringContaining('zentralen Button-Komponenten')]);
  });

  it('erzwingt den zentralen Opener für PDF-Vorschauen in den Vorschau-IPC-Modulen', async () => {
    expect(await messages('electron/ipc/templateIpc.ts', "import { shell } from 'electron';\nexport const open = (file: string) => shell.openPath(file);"))
      .toEqual([expect.stringContaining('createExternalPreviewOpener')]);
  });
});

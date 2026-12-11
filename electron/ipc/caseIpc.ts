import { IPC_CHANNELS, registerIpcHandler } from './ipcHandler.js';
import { dialog, shell, type IpcMain } from "electron";
import type { SecurityService } from "../../services/securityService.js";
import type { ApplicationServices } from '../applicationServices.js';
import type {
  CaseContentSearchInput,
  CreateCaseNoteInput,
  UpdateCaseNoteInput,
} from "../../src/domain/models/case-note.model.js";
import type { CreateCaseInput, LegacyCaseBindingInput } from "../../src/domain/models/case.model.js";
import {
  assertOptionalBoolean,
  assertOptionalString,
  assertRecordInput,
  assertString,
  sanitizeDialogFileName,
} from "./ipcValidation.js";
import { requestPlainDocumentPreview } from "./documentPreviewWorkflow.js";
import { validateUnifiedSearchInput } from './unifiedSearchInput.js';
import { SEARCH_SOURCE_CATALOG } from '../../services/search/searchSourceCatalog.js';

const DOCUMENT_IMPORT_EXTENSIONS = [
  "pdf",
  "docx",
  "doc",
  "xlsx",
  "xls",
  "txt",
  "md",
  "csv",
  "json",
  "xml",
] as const;

async function openCaseDocumentPreview(
  documentId: string,
  security: SecurityService,
  services: ApplicationServices,
) {
  const preview = await services.cases.readDocumentForPreview(documentId);
  return requestPlainDocumentPreview({
    operation: "cases:documents:open",
    readFailureMessage: "Das Falldokument konnte für die Vorschau nicht entschlüsselt und geprüft werden.",
    security,
    opener: (targetPath) => shell.openPath(targetPath),
    fileName: preview.fileName,
    read: () => preview.content,
    tempPurpose: "document-preview",
  });
}

function registerCaseSearchIpc(ipcMain: IpcMain, services: ApplicationServices): void {
  registerIpcHandler(ipcMain, IPC_CHANNELS.casesSearch, async (_event, input: unknown) =>
    services.cases.searchContent(assertRecordInput<CaseContentSearchInput>(input, "cases:search")),
  );
  registerIpcHandler(ipcMain, IPC_CHANNELS.casesSearchUnified, async (_event, input: unknown) =>
    services.unifiedSearchIndex().search(validateUnifiedSearchInput(input)),
  );
  registerIpcHandler(ipcMain, IPC_CHANNELS.casesSearchDetail, async (_event, input: unknown) => {
    const detail = assertRecordInput<{ sourceType: unknown; sourceId: unknown }>(input, 'cases:search-detail');
    const sourceType = assertString(detail.sourceType, 'cases:search-detail', 'Quelltyp', { maxLength: 80 });
    const sourceId = assertString(detail.sourceId, 'cases:search-detail', 'Datensatz-ID', { maxLength: 120 });
    if (!SEARCH_SOURCE_CATALOG.some((source) => source.sourceType === sourceType)) return null;
    return services.unifiedSearchIndex().detail(sourceType, sourceId);
  });
}

export function registerCaseIpc(
  ipcMain: IpcMain,
  security: SecurityService,
  services: ApplicationServices,
): void {
  const cases = services.cases;

  registerIpcHandler(ipcMain, IPC_CHANNELS.casesList, async () => cases.listCases());
  registerIpcHandler(ipcMain, IPC_CHANNELS.casesCreate, async (_event, input: unknown) =>
    cases.createCase(assertRecordInput<CreateCaseInput>(input, "cases:create")),
  );
  registerIpcHandler(ipcMain, IPC_CHANNELS.casesBindLegacy, async (_event, input: unknown) =>
    cases.bindLegacyCase(assertRecordInput<LegacyCaseBindingInput>(input, "cases:bind-legacy")),
  );
  registerIpcHandler(ipcMain, IPC_CHANNELS.casesNotesList, async (_event, caseId: unknown) =>
    cases.listNotes(assertString(caseId, "cases:notes:list", "Fall-ID", { minLength: 1, maxLength: 120 })),
  );
  registerIpcHandler(ipcMain, IPC_CHANNELS.casesNotesCreate, async (_event, input: unknown) =>
    cases.createNote(
      assertRecordInput<CreateCaseNoteInput>(input, "cases:notes:create"),
    ),
  );
  registerIpcHandler(ipcMain, IPC_CHANNELS.casesNotesUpdate,
    async (_event, id: unknown, input: unknown) =>
      cases.updateNote(
        assertString(id, "cases:notes:update", "Notiz-ID", { minLength: 1, maxLength: 120 }),
        assertRecordInput<UpdateCaseNoteInput>(input, "cases:notes:update"),
      ),
  );
  registerIpcHandler(ipcMain, IPC_CHANNELS.casesNotesDelete, async (_event, id: unknown) =>
    cases.deleteNote(assertString(id, "cases:notes:delete", "Notiz-ID", { minLength: 1, maxLength: 120 })),
  );
  registerIpcHandler(ipcMain, IPC_CHANNELS.casesDocumentsList, async (_event, caseId: unknown, measureId?: unknown) =>
    cases.listDocuments(
      assertString(caseId, "cases:documents:list", "Fall-ID", { minLength: 1, maxLength: 120 }),
      assertOptionalString(measureId, "cases:documents:list", "Maßnahmen-ID", { maxLength: 120 }),
    ),
  );
  registerIpcHandler(ipcMain, IPC_CHANNELS.casesDocumentsDelete, async (_event, id: unknown) =>
    cases.deleteDocument(assertString(id, "cases:documents:delete", "Dokument-ID", { minLength: 1, maxLength: 120 })),
  );
  registerIpcHandler(ipcMain, IPC_CHANNELS.casesDocumentsOpen, async (_event, id: unknown) => {
    const documentId = assertString(id, "cases:documents:open", "Dokument-ID", { minLength: 1, maxLength: 120 });
    return openCaseDocumentPreview(documentId, security, services);
  });
  registerIpcHandler(ipcMain, IPC_CHANNELS.casesDocumentsExport,
    async (_event, id: unknown, suggestedFileName?: unknown) => {
      const documentId = assertString(id, "cases:documents:export", "Dokument-ID", { minLength: 1, maxLength: 120 });
      const safeSuggestedFileName = sanitizeDialogFileName(
        suggestedFileName,
        "cases:documents:export",
        "vorgeschlagener Dateiname",
      );
      const result = await dialog.showSaveDialog({
        title: "Dokument außerhalb des Gremia.SBV-Tresors speichern",
        defaultPath: safeSuggestedFileName,
        buttonLabel: "Klartextkopie speichern",
      });
      if (result.canceled || !result.filePath) {
        return { exported: false, filePath: "" };
      }
      return cases.exportDocument(documentId, result.filePath);
    },
  );
  registerIpcHandler(ipcMain, IPC_CHANNELS.casesEvidenceExport,
    async (_event, caseId: unknown, suggestedFileName?: unknown) => {
      const validatedCaseId = assertString(caseId, "cases:evidence:export", "Fall-ID", { minLength: 1, maxLength: 120 });
      const safeSuggestedFileName = sanitizeDialogFileName(
        suggestedFileName,
        "cases:evidence:export",
        "vorgeschlagener Dateiname",
      );
      const result = await dialog.showSaveDialog({
        title: "Nachweis zur Fallakte speichern",
        defaultPath: safeSuggestedFileName,
        buttonLabel: "Nachweis speichern",
        filters: [{ name: "PDF", extensions: ["pdf"] }],
      });
      if (result.canceled || !result.filePath) {
        return { exported: false, filePath: "" };
      }
      return services.caseEvidence().exportPdf(validatedCaseId, result.filePath);
    },
  );
  registerIpcHandler(ipcMain, IPC_CHANNELS.casesDocumentsSelectAndImport,
    async (_event, caseId: unknown, containsHealthData: unknown = true, measureId?: unknown) => {
      const validatedCaseId = assertString(
        caseId,
        "cases:documents:select-and-import",
        "Fall-ID",
        { minLength: 1, maxLength: 120 },
      );
      const validatedContainsHealthData = assertOptionalBoolean(
        containsHealthData,
        "cases:documents:select-and-import",
        "Gesundheitsdaten-Kennzeichen",
        true,
      );
      const validatedMeasureId = assertOptionalString(
        measureId,
        "cases:documents:select-and-import",
        "Maßnahmen-ID",
        { maxLength: 120 },
      );
      const result = await dialog.showOpenDialog({
        title: "Dokument zur Fallakte hinzufügen",
        properties: ["openFile", "multiSelections"],
        filters: [
          { name: "Dokumente", extensions: [...DOCUMENT_IMPORT_EXTENSIONS] },
        ],
      });
      if (result.canceled || !result.filePaths.length) return [];
      const imported = [];
      for (const filePath of result.filePaths) {
        imported.push(
          await cases.importDocument(
            validatedCaseId,
            filePath,
            validatedContainsHealthData,
            validatedMeasureId,
          ),
        );
      }
      return imported;
    },
  );
  registerCaseSearchIpc(ipcMain, services);
}

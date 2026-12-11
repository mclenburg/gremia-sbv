import {
  rmSync,
} from "node:fs";
import type {
  SecurityResult,
} from "../../src/domain/models/security.model.js";
import { ApplicationError } from "../../src/domain/models/application-error.model.js";
import { type DatabaseAdapter } from "../databaseService.js";
import {
  type TempFileCleanupResult,
  type TempFileStatus,
} from "../tempFileService.js";
import { VaultCredentialService } from './vaultCredentialService.js';
import { RESET_CONFIRMATION } from './securitySupport.js';
import { PersonalDataAuditLogService } from '../auditLogService.js';
import { PERSONAL_DATA_AUDIT_GENESIS_HASH } from '../auditHashChain.js';
import type { ComplianceAuditChainStatus } from '../../src/domain/models/compliance.model.js';

export class SecuritySessionService extends VaultCredentialService {
  destroyLocalVault(confirmation: string): SecurityResult {
      if (confirmation !== RESET_CONFIRMATION) {
        return {
          ok: false,
          initialized: this.status().initialized,
          unlocked: false,
          error: `Bitte exakt „${RESET_CONFIRMATION}“ eingeben.`,
        };
      }
  
      this.cancelBackgroundAuditVerification();
      this.unlocked = false;
      this.destroyActiveDatabaseKey();
      this.databaseService.close();
      rmSync(this.dataDir, { recursive: true, force: true });
      this.ensureDataLayout();
      return { ok: true, initialized: false, unlocked: false };
    }

  lock(reason = "manual"): void {
      this.cancelBackgroundAuditVerification();
      let auditCheckpointFailed = false;
      if (this.unlocked) {
        try {
          this.auditSecurityEvent(
            "lock",
            reason === "auto" ? "Tresor automatisch gesperrt" : "Tresor gesperrt",
            { reason },
          );
        } catch {
          auditCheckpointFailed = true;
          console.error('Audit-Eintrag beim Sperren fehlgeschlagen.');
        }
        if (this.auditIntegrityState === 'verified') {
          try {
            this.checkpointAuditIntegrity();
          } catch {
            console.error('Audit-Integritätsprüfung beim Sperren fehlgeschlagen. Vertrauensanker wurde nicht fortgeschrieben.');
            auditCheckpointFailed = true;
          }
        }
      }
      this.unlocked = false;
      this.destroyActiveDatabaseKey();
      try {
        this.databaseService.close();
      } catch {
        // Der Zugriff ist bereits gesperrt und der aktive Schlüssel vernichtet.
      }
      try {
        this.tempFiles.cleanup();
      } catch {
        // Klartextbereinigung ist wichtig, darf die technische Sperre aber nicht zurücknehmen.
      }
      if (auditCheckpointFailed) this.failAuditIntegrity();
    }

  cleanupTemporaryFiles(): TempFileCleanupResult {
      const result = this.tempFiles.cleanup();
      if (this.unlocked) {
        this.auditSecurityEvent(
          "cleanup",
          "Temporäre Klartext-Arbeitskopien bereinigt",
          {
            deleted: result.deleted,
            failed: result.failed,
            remaining: result.remaining,
          },
        );
      }
      return result;
    }

  temporaryFileStatus(): TempFileStatus {
      return this.tempFiles.status();
    }

  writeTemporaryFile(
      scope: "document-preview" | "report-preview" | "misc",
      originalFileName: string,
      content: Buffer,
      prefix?: string,
    ): string {
      return this.tempFiles.write(scope, originalFileName, content, prefix);
    }



  isUnlocked(): boolean {
      return this.unlocked;
    }

  getActiveDatabase(): DatabaseAdapter {
      if (!this.unlocked) {
        throw new ApplicationError(
          "SECURITY_OPERATION_FAILED",
          "Gremia.SBV ist gesperrt. Datenbankzugriff verweigert.",
          "security:database-access",
        );
      }
      return this.databaseService.active;
    }

  getActiveDatabaseKey(): Buffer {
      if (!this.unlocked || !this.databaseKey) {
        throw new ApplicationError(
          "SECURITY_OPERATION_FAILED",
          "Gremia.SBV ist gesperrt. Schlüsselzugriff verweigert.",
          "security:database-key-access",
        );
      }
      return Buffer.from(this.databaseKey);
    }

  getDataDirectory(): string {
      return this.dataDir;
    }

  /**
   * Status der Audit-Kette für Dashboard und Compliance-Center, ohne die ganze Kette
   * bei jedem Aufruf erneut zu lesen: Beim Entsperren prüft der Tresor die vollständige
   * Kette im Hintergrund; danach wird nur der seit dem geprüften Kopf hinzugekommene Teil
   * nachgeprüft. Eine Auffälligkeit sperrt den Tresor wie bei der Hintergrundprüfung.
   */
  sessionAuditChainStatus(): ComplianceAuditChainStatus {
    if (!this.unlocked) throw new Error('Tresor ist gesperrt; Audit-Integrität kann nicht geprüft werden.');
    const audit = new PersonalDataAuditLogService(this.databaseService.active);
    const verifiedHead = this.auditVerifiedHead;
    if (this.auditIntegrityState !== 'verified' || !verifiedHead) {
      const head = this.databaseService.active.prepare<{ sequence: number; entry_hash: string }>(
        'SELECT sequence, entry_hash FROM personal_data_audit_log ORDER BY sequence DESC LIMIT 1',
      ).get();
      // Leerer Nachprüfbereich: liefert die Statusform, ohne vorzugeben, es sei bereits etwas geprüft.
      const pending = audit.verifyTailFromCheckpoint(Number(head?.sequence ?? 0), head?.entry_hash ?? PERSONAL_DATA_AUDIT_GENESIS_HASH);
      return { ...pending, verification: 'running' };
    }
    const tail = audit.verifyTailFromCheckpoint(verifiedHead.sequence, verifiedHead.entryHash);
    if (!tail.ok) {
      this.failAuditIntegrity();
      return { ...tail, verification: 'verified' };
    }
    const lastSequence = tail.lastSequence ?? verifiedHead.sequence;
    this.auditVerifiedHead = { sequence: lastSequence, entryHash: tail.latestHash };
    return {
      ...tail,
      checked: lastSequence,
      firstSequence: lastSequence > 0 ? 1 : undefined,
      lastSequence: lastSequence > 0 ? lastSequence : undefined,
      verification: 'verified',
    };
  }

  checkpointAuditIntegrityForBackup(): void {
    if (!this.unlocked) throw new Error('Tresor ist gesperrt; Audit-Integrität kann nicht bestätigt werden.');
    this.checkpointAuditIntegrity();
  }
}

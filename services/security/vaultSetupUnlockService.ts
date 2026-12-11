import {
  rmSync,
} from "node:fs";
import {
  randomBytes,
} from "node:crypto";
import type {
  SecurityResult,
} from "../../src/domain/models/security.model.js";
import { type PasswordStore, type VaultManifest } from "../securityArtifactValidation.js";
import { UnlockDelayService } from './unlockDelayService.js';
import { CURRENT_SCRYPT_PARAMS, VAULT_DATABASE_FILE_NAME, createRecoveryKey, derivePasswordVerifier, deriveRecoveryVerifier, formatVaultOpenError, needsKdfUpgrade, normalizeRecoveryKey, safeDestroyBuffer, safeEqualsHex, unwrapDatabaseKey, validatePassword, wrapDatabaseKey } from './securitySupport.js';
import {
  LegacyPlaintextExportCleanupService,
  buildLegacyPlaintextCleanupWarning,
  type LegacyPlaintextExportCleanupResult,
} from './legacyPlaintextExportCleanupService.js';

export class VaultSetupUnlockService extends UnlockDelayService {
  protected cleanupLegacyPlaintextExports(databaseKey: Buffer): LegacyPlaintextExportCleanupResult {
        let result: LegacyPlaintextExportCleanupResult;
        try {
          result = new LegacyPlaintextExportCleanupService().cleanup({ dataDir: this.dataDir, databaseKey });
        } catch {
          result = {
            converted: 0,
            recoveredExisting: 0,
            invalidPdf: 0,
            unsupported: 0,
            symbolicLinks: 0,
            failed: 1,
            requiresReview: 1,
          };
        }
        if (result.converted + result.recoveredExisting + result.requiresReview > 0) {
          this.auditSecurityEvent('cleanup', 'Automatische Prüfung alter Klartext-Berichtsexporte abgeschlossen', {
            converted: result.converted,
            recoveredExisting: result.recoveredExisting,
            invalidPdf: result.invalidPdf,
            unsupported: result.unsupported,
            symbolicLinks: result.symbolicLinks,
            failed: result.failed,
            requiresReview: result.requiresReview,
          });
        }
        return result;
      }

  protected validateInitialSetup(password: string): SecurityResult | null {
        const validationError = validatePassword(password);
              if (validationError) {
                return {
                  ok: false,
                  initialized: false,
                  unlocked: false,
                  error: validationError,
                };
              }
          
              const currentStatus = this.status();
              if (
                currentStatus.dataProtectionState === "locked" ||
                currentStatus.dataProtectionState === "unlocked"
              ) {
                return {
                  ok: false,
                  initialized: true,
                  unlocked: this.unlocked,
                  error: "Das Initialpasswort ist bereits eingerichtet.",
                };
              }
          
              if (currentStatus.recoveryRequired) {
                return {
                  ok: false,
                  initialized: true,
                  unlocked: false,
                  error:
                    "Es ist bereits ein geschützter Datenbestand vorhanden. Bitte Recovery-Key nutzen oder den Datenbestand bewusst verwerfen.",
                };
              }
        return null;
      }

  async setupInitialPassword(password: string): Promise<SecurityResult> {
        if (this.setupInProgress) {
          return { ok: false, initialized: false, unlocked: false, error: 'Die Einrichtung läuft bereits. Bitte kurz warten.' };
        }
        this.setupInProgress = true;
        try {
          return await this.performInitialSetup(password);
        } finally {
          this.setupInProgress = false;
        }
      }

  private async performInitialSetup(password: string): Promise<SecurityResult> {
        const setupError = this.validateInitialSetup(password);
        if (setupError) return setupError;
  
        this.ensureDataLayout();
    
        const now = new Date().toISOString();
        const vaultId = randomBytes(16).toString("hex");
        const passwordSalt = randomBytes(16).toString("hex");
        const passwordWrapSalt = randomBytes(16).toString("hex");
        const recoverySalt = randomBytes(16).toString("hex");
        const recoveryWrapSalt = randomBytes(16).toString("hex");
        const recoveryKey = createRecoveryKey();
        const databaseKey = randomBytes(32);
    
        const manifest: VaultManifest = {
          version: 3,
          vaultId,
          createdAt: now,
          updatedAt: now,
          database: {
            fileName: VAULT_DATABASE_FILE_NAME,
            cipher: "sqlcipher",
            createdAt: now,
          },
          recovery: {
            kdf: "scrypt",
            kdfParams: CURRENT_SCRYPT_PARAMS,
            salt: recoverySalt,
            verifier: await deriveRecoveryVerifier(
              recoveryKey,
              recoverySalt,
              CURRENT_SCRYPT_PARAMS,
            ),
            databaseKeyWrap: await wrapDatabaseKey(
              databaseKey,
              normalizeRecoveryKey(recoveryKey),
              recoveryWrapSalt,
              "gremia-sbv-dbkey-recovery-v1",
            ),
            createdAt: now,
          },
        };
    
        const store: PasswordStore = {
          version: 4,
          vaultId,
          kdf: "scrypt",
          kdfParams: CURRENT_SCRYPT_PARAMS,
          salt: passwordSalt,
          passwordVerifier: await derivePasswordVerifier(
            password,
            passwordSalt,
            CURRENT_SCRYPT_PARAMS,
          ),
          databaseKeyWrap: await wrapDatabaseKey(
            databaseKey,
            password,
            passwordWrapSalt,
            "gremia-sbv-dbkey-password-v1",
          ),
          createdAt: now,
          updatedAt: now,
        };
    
        try {
          this.writeManifest(manifest);
          this.writeStore(store);
          await this.openAndInitializeVaultDatabase(databaseKey);
          this.touchManifest(new Date().toISOString(), true);
        } catch {
          this.databaseService.close(); this.tempFiles.cleanup();
          this.unlocked = false;
          this.destroyActiveDatabaseKey();
          safeDestroyBuffer(databaseKey);
          // Sicherheitsdateien stehen nur dann, wenn auch die verschlüsselte DB initialisiert wurde.
          rmSync(this.storePath, { force: true });
          rmSync(this.vaultManifestPath, { force: true });
          rmSync(this.vaultDatabasePath, { force: true });
          return {
            ok: false,
            initialized: false,
            unlocked: false,
            error: 'Die verschlüsselte Datenbank konnte nicht initialisiert werden. Bitte Dateizugriff und freien Speicherplatz prüfen; die vorhandene Sicherung aufbewahren.',
          };
        }
    
        this.databaseKey = databaseKey;
        this.unlocked = true;
        this.resetUnlockDelay();
    
        return { ok: true, initialized: true, unlocked: true, recoveryKey };
      }

  async unlock(password: string): Promise<SecurityResult> {
        if (this.unlockInProgress) {
          return { ok: false, initialized: true, unlocked: false, error: "Ein Entsperrversuch läuft bereits. Bitte kurz warten." };
        }
        this.unlockInProgress = true;
        try {
          return await this.performUnlock(password);
        } finally {
          this.unlockInProgress = false;
        }
      }

  protected async upgradePasswordKdfIfNeeded(
        store: PasswordStore,
        password: string,
        activeDatabaseKey: Buffer,
      ): Promise<void> {
        if (!needsKdfUpgrade(store.kdfParams) && !needsKdfUpgrade(store.databaseKeyWrap.kdfParams)) return;

        // Eigene Kopie: Eine Sperre während der asynchronen Ableitung überschreibt den aktiven Schlüssel.
        const databaseKey = Buffer.from(activeDatabaseKey);
        try {
        const now = new Date().toISOString();
        const salt = randomBytes(16).toString("hex");
        const wrapSalt = randomBytes(16).toString("hex");
        const nextStore: PasswordStore = {
          version: 4,
          vaultId: store.vaultId,
          kdf: "scrypt",
          kdfParams: CURRENT_SCRYPT_PARAMS,
          salt,
          passwordVerifier: await derivePasswordVerifier(
            password,
            salt,
            CURRENT_SCRYPT_PARAMS,
          ),
          databaseKeyWrap: await wrapDatabaseKey(
            databaseKey,
            password,
            wrapSalt,
            "gremia-sbv-dbkey-password-v1",
          ),
          createdAt: store.createdAt,
          updatedAt: now,
        };
        if (!this.isActiveSession(activeDatabaseKey)) return;
        this.commitSecurityArtifacts(nextStore, this.withManifestTimestamp(this.readManifest(), now));
        } finally {
          safeDestroyBuffer(databaseKey);
        }
      }

  protected async performUnlock(password: string, options: { auditUnlock?: boolean; cleanupLegacy?: boolean } = {}): Promise<SecurityResult> {
      const activeDelay = this.currentUnlockDelay();
      if (activeDelay.remainingSeconds > 0) {
        return {
          ok: false,
          initialized: true,
          unlocked: false,
          error: this.buildUnlockDelayError(activeDelay),
          unlockDelaySeconds: activeDelay.remainingSeconds,
          unlockAvailableAt: new Date(activeDelay.blockedUntilEpochMs).toISOString(),
        };
      }
  
      let store: PasswordStore;
      try {
        store = this.readStore();
      } catch {
        return { ok: false, initialized: true, unlocked: false, error: 'Die Passwortdatei ist beschädigt oder konnte nicht geprüft werden. Bitte die vorhandene Sicherung aufbewahren.' };
      }
  
      if (!this.hasVaultManifest()) {
        return {
          ok: false,
          initialized: true,
          unlocked: false,
          error:
            "Das Sicherheitsmanifest fehlt. Bitte Recovery prüfen oder ein Backup wiederherstellen.",
        };
      }
  
      try {
        this.assertStoreMatchesManifest(store);
      } catch {
        return { ok: false, initialized: true, unlocked: false, error: 'Das Tresor-Manifest konnte nicht gelesen oder geprüft werden. Bitte die vorhandene Sicherung aufbewahren.' };
      }
  
      const verifier = await derivePasswordVerifier(password, store.salt, store.kdfParams);
      if (!safeEqualsHex(verifier, store.passwordVerifier)) {
        this.unlocked = false;
        this.destroyActiveDatabaseKey();
        const delay = this.recordFailedUnlockAttempt();
        return {
          ok: false,
          initialized: true,
          unlocked: false,
          error: this.buildUnlockDelayError(delay),
          ...(delay.remainingSeconds > 0
            ? {
                unlockDelaySeconds: delay.remainingSeconds,
                unlockAvailableAt: new Date(delay.blockedUntilEpochMs).toISOString(),
              }
            : {}),
        };
      }
  
      try {
        const databaseKey = await unwrapDatabaseKey(
          store.databaseKeyWrap,
          password,
          "gremia-sbv-dbkey-password-v1",
        );
        await this.openAndInitializeVaultDatabase(databaseKey);
        this.destroyActiveDatabaseKey();
        this.databaseKey = databaseKey;
        this.unlocked = true;
        const failedUnlockAttempts = this.failedUnlockAttempts;
        this.resetUnlockDelay();
        await this.upgradePasswordKdfIfNeeded(store, password, databaseKey);
        if (options.auditUnlock !== false) this.auditSecurityEvent("unlock", "Tresor per Passwort entsperrt", { failedUnlockAttempts });
        const cleanup = options.cleanupLegacy === false ? undefined : this.cleanupLegacyPlaintextExports(databaseKey);
        this.startBackgroundAuditVerification();
        return {
          ok: true,
          initialized: true,
          unlocked: true,
          warning: cleanup ? buildLegacyPlaintextCleanupWarning(cleanup) : undefined,
        };
      } catch (error) {
        this.unlocked = false;
        this.destroyActiveDatabaseKey();
        this.databaseService.close();
        this.tempFiles.cleanup();
        return {
          ok: false,
          initialized: true,
          unlocked: false,
          error: formatVaultOpenError(error),
        };
      }
    }
}

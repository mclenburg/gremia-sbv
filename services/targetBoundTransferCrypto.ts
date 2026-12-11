import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createPrivateKey,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  scrypt,
} from 'node:crypto';
import type { TransferRecipientIdentity } from '../src/domain/models/transfer-identity.model.js';
import type { TransferProtectionMode } from '../src/domain/models/case-handover.model.js';
import type { TransferInstancePrivateIdentity } from './transferInstanceIdentityService.js';

export type TransferKdfParams = {
  N: number;
  r: number;
  p: number;
  maxmem?: number;
};

export type TransferCryptoHeader = {
  algorithm: 'aes-256-gcm';
  kdf: 'scrypt';
  kdfParams: TransferKdfParams;
  salt: string;
  iv: string;
} | {
  algorithm: 'aes-256-gcm';
  kdf: 'hkdf-sha256';
  kdfParams?: undefined;
  salt: string;
  iv: string;
};

export type TransferRecipientBinding = {
  scheme: 'x25519-scrypt-hkdf-sha256' | 'x25519-hkdf-sha256';
  targetInstanceId: string;
  targetKeyFingerprint: string;
  ephemeralPublicKeyPem: string;
};

export type TargetBoundTransferEnvelope = {
  format: string;
  version: number;
  packageId: string;
  createdAt: string;
  expiresAt?: string;
  recipientBinding: TransferRecipientBinding;
  crypto: TransferCryptoHeader & { tag: string };
  integrity: { aadSha256: string; ciphertextSha256: string };
  payload: string;
};

export type TargetBoundDecryptResult = {
  payloadText: string;
  algorithm: 'aes-256-gcm';
  protectionMode: TransferProtectionMode;
};

export const CURRENT_TRANSFER_SCRYPT_PARAMS: TransferKdfParams = {
  N: 131_072,
  r: 8,
  p: 1,
  maxmem: 256 * 1024 * 1024,
};

export function sha256(value: Buffer | string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function safeDestroyBuffer(buffer?: Buffer): void {
  try {
    buffer?.fill(0);
  } catch {
    // Best effort only.
  }
}

/** Leitet den Transportschlüssel im libuv-Threadpool ab, damit die teure Ableitung den Main-Prozess nicht blockiert. */
export function deriveTransferKey(passphrase: string, salt: Buffer, params: TransferKdfParams): Promise<Buffer> {
  const options = params.maxmem ? { N: params.N, r: params.r, p: params.p, maxmem: params.maxmem } : { N: params.N, r: params.r, p: params.p };
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(passphrase, salt, 32, options, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

export function assertKdfParams(value: unknown): TransferKdfParams {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Übergabepaket enthält keine gültigen KDF-Parameter.');
  const record = value as Record<string, unknown>;
  if (typeof record.N !== 'number' || typeof record.r !== 'number' || typeof record.p !== 'number'
    || (record.maxmem !== undefined && typeof record.maxmem !== 'number')) {
    throw new Error('Übergabepaket nutzt keine zulässigen KDF-Parameter.');
  }
  const { N, r, p, maxmem } = record as { N: number; r: number; p: number; maxmem?: number };
  if (!Number.isInteger(N) || N < 65_536 || N > 262_144 || (N & (N - 1)) !== 0) throw new Error('Übergabepaket nutzt keine zulässigen KDF-Parameter.');
  if (r !== 8 || p !== 1) throw new Error('Übergabepaket nutzt keine zulässigen KDF-Parameter.');
  if (maxmem !== undefined && (!Number.isInteger(maxmem) || maxmem < 128 * 1024 * 1024 || maxmem > 512 * 1024 * 1024)) throw new Error('Übergabepaket nutzt keine zulässigen KDF-Parameter.');
  return { N, r, p, maxmem };
}

export function assertBase64(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Übergabepaket ist unvollständig: ${field}.`);
  return value;
}

export function assertTransferRecipientBinding(value: unknown): TransferRecipientBinding {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Übergabepaket enthält keine gültige Zielbindung.');
  const record = value as Record<string, unknown>;
  if (record.scheme !== 'x25519-scrypt-hkdf-sha256' && record.scheme !== 'x25519-hkdf-sha256') throw new Error('Übergabepaket nutzt keine unterstützte Zielbindung.');
  if (typeof record.targetInstanceId !== 'string' || !record.targetInstanceId.trim()) throw new Error('Übergabepaket enthält keine Zielinstanz.');
  if (typeof record.targetKeyFingerprint !== 'string' || !/^[0-9a-f]{64}$/i.test(record.targetKeyFingerprint)) throw new Error('Übergabepaket enthält keinen gültigen Ziel-Fingerprint.');
  if (typeof record.ephemeralPublicKeyPem !== 'string' || !record.ephemeralPublicKeyPem.includes('PUBLIC KEY')) throw new Error('Übergabepaket enthält keinen gültigen Übergabeschlüssel.');
  return {
    scheme: record.scheme,
    targetInstanceId: record.targetInstanceId,
    targetKeyFingerprint: record.targetKeyFingerprint.toLowerCase(),
    ephemeralPublicKeyPem: record.ephemeralPublicKeyPem,
  };
}

export function buildTargetBoundAad(envelope: Omit<TargetBoundTransferEnvelope, 'crypto' | 'integrity' | 'payload'> & { crypto: TransferCryptoHeader }): Buffer {
  return Buffer.from(JSON.stringify({
    format: envelope.format,
    version: envelope.version,
    packageId: envelope.packageId,
    createdAt: envelope.createdAt,
    expiresAt: envelope.expiresAt ?? null,
    // Protocol order must not depend on the JSON serializer of the sending runtime.
    recipientBinding: {
      scheme: envelope.recipientBinding.scheme,
      targetInstanceId: envelope.recipientBinding.targetInstanceId,
      targetKeyFingerprint: envelope.recipientBinding.targetKeyFingerprint,
      ephemeralPublicKeyPem: envelope.recipientBinding.ephemeralPublicKeyPem,
    },
    crypto: {
      algorithm: envelope.crypto.algorithm,
      kdf: envelope.crypto.kdf,
      kdfParams: envelope.crypto.kdf === 'scrypt' ? {
        N: envelope.crypto.kdfParams.N,
        r: envelope.crypto.kdfParams.r,
        p: envelope.crypto.kdfParams.p,
        maxmem: envelope.crypto.kdfParams.maxmem ?? null,
      } : null,
      salt: envelope.crypto.salt,
      iv: envelope.crypto.iv,
    },
  }), 'utf8');
}

type EncryptArgs = {
  format: string;
  version: number;
  packageId: string;
  createdAt: string;
  expiresAt?: string;
  payloadText: string;
  passphrase: string;
  recipient: TransferRecipientIdentity;
  protectionMode?: TransferProtectionMode;
};

/**
 * Verbindet Empfängerschlüssel und (bei Passphrase-Schutz) den vorab per scrypt abgeleiteten
 * Passphrase-Schlüssel. Bewusst synchron: die teure Ableitung geschieht vorher asynchron.
 */
function deriveTargetBoundKey(args: {
  passphraseKey?: Buffer;
  salt: Buffer;
  sharedSecret: Buffer;
  packageId: string;
  targetInstanceId: string;
  protectionMode: TransferProtectionMode;
}): Buffer {
  if (args.protectionMode === 'recipient_key_only') {
    return Buffer.from(hkdfSync(
      'sha256',
      args.sharedSecret,
      args.salt,
      Buffer.from(`gremia-sbv-transfer-key-only:${args.targetInstanceId}:${args.packageId}`, 'utf8'),
      32,
    ));
  }
  if (!args.passphraseKey) throw new Error('Dieses Übergabepaket benötigt eine Transport-Passphrase.');
  return Buffer.from(hkdfSync(
    'sha256',
    args.passphraseKey,
    args.sharedSecret,
    Buffer.from(`gremia-sbv-transfer:${args.targetInstanceId}:${args.packageId}`, 'utf8'),
    32,
  ));
}

function assertEncryptArgs(args: EncryptArgs): TransferProtectionMode {
  if (!args.format.trim() || !Number.isInteger(args.version) || args.version < 1 || !args.packageId.trim() || !args.createdAt.trim()) {
    throw new Error('Übergabe-Envelope enthält ungültige technische Metadaten.');
  }
  const protectionMode = args.protectionMode ?? 'passphrase_and_recipient_key';
  if (protectionMode === 'passphrase_and_recipient_key' && !args.passphrase) throw new Error('Für diese Schutzart ist eine Transport-Passphrase erforderlich.');
  return protectionMode;
}

function sealTargetBound(args: EncryptArgs, protectionMode: TransferProtectionMode, salt: Buffer, passphraseKey?: Buffer): TargetBoundTransferEnvelope {
  const ephemeral = generateKeyPairSync('x25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const sharedSecret = diffieHellman({
    privateKey: createPrivateKey(ephemeral.privateKey),
    publicKey: createPublicKey(args.recipient.publicKeyPem),
  });
  const iv = randomBytes(12);
  let key: Buffer | undefined;
  try {
    key = deriveTargetBoundKey({
      passphraseKey,
      salt,
      sharedSecret,
      packageId: args.packageId,
      targetInstanceId: args.recipient.instanceId,
      protectionMode,
    });
    const header = {
      format: args.format,
      version: args.version,
      packageId: args.packageId,
      createdAt: args.createdAt,
      expiresAt: args.expiresAt,
      recipientBinding: {
        scheme: protectionMode === 'recipient_key_only' ? 'x25519-hkdf-sha256' as const : 'x25519-scrypt-hkdf-sha256' as const,
        targetInstanceId: args.recipient.instanceId,
        targetKeyFingerprint: args.recipient.keyFingerprint,
        ephemeralPublicKeyPem: ephemeral.publicKey.toString(),
      },
      crypto: protectionMode === 'recipient_key_only' ? {
        algorithm: 'aes-256-gcm' as const,
        kdf: 'hkdf-sha256' as const,
        salt: salt.toString('base64'),
        iv: iv.toString('base64'),
      } : {
        algorithm: 'aes-256-gcm' as const,
        kdf: 'scrypt' as const,
        kdfParams: CURRENT_TRANSFER_SCRYPT_PARAMS,
        salt: salt.toString('base64'),
        iv: iv.toString('base64'),
      },
    };
    const aad = buildTargetBoundAad(header);
    const plain = Buffer.from(args.payloadText, 'utf8');
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(aad);
    const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
    try {
      return {
        ...header,
        crypto: { ...header.crypto, tag: cipher.getAuthTag().toString('base64') },
        integrity: { aadSha256: sha256(aad), ciphertextSha256: sha256(encrypted) },
        payload: encrypted.toString('base64'),
      };
    } finally {
      safeDestroyBuffer(plain);
      safeDestroyBuffer(encrypted);
    }
  } finally {
    safeDestroyBuffer(key);
    safeDestroyBuffer(iv);
    safeDestroyBuffer(sharedSecret);
  }
}

/** Verschlüsselt zielgebunden; bei Passphrase-Schutz läuft die scrypt-Ableitung im libuv-Threadpool. */
export async function encryptTargetBoundTransferPayload(args: EncryptArgs): Promise<TargetBoundTransferEnvelope> {
  const protectionMode = assertEncryptArgs(args);
  if (protectionMode === 'recipient_key_only') return encryptRecipientKeyOnlyTransferPayload(args);
  const salt = randomBytes(16);
  let passphraseKey: Buffer | undefined;
  try {
    passphraseKey = await deriveTransferKey(args.passphrase, salt, CURRENT_TRANSFER_SCRYPT_PARAMS);
    return sealTargetBound(args, protectionMode, salt, passphraseKey);
  } finally {
    safeDestroyBuffer(passphraseKey);
    safeDestroyBuffer(salt);
  }
}

/** Synchrone Variante ausschließlich für den Schutz nur mit Empfängerschlüssel (ohne teure Ableitung). */
export function encryptRecipientKeyOnlyTransferPayload(args: EncryptArgs): TargetBoundTransferEnvelope {
  const protectionMode = assertEncryptArgs({ ...args, protectionMode: args.protectionMode ?? 'recipient_key_only' });
  if (protectionMode !== 'recipient_key_only') throw new Error('Diese Verschlüsselung ist nur für den Schutz mit Empfängerschlüssel vorgesehen.');
  const salt = randomBytes(16);
  try {
    return sealTargetBound(args, protectionMode, salt);
  } finally {
    safeDestroyBuffer(salt);
  }
}

type DecryptPlan = { protectionMode: TransferProtectionMode; params?: TransferKdfParams };

function planTargetBoundDecryption(
  envelope: TargetBoundTransferEnvelope,
  localIdentity: TransferInstancePrivateIdentity,
  expected: { format: string; version: number },
): DecryptPlan {
  if (envelope.format !== expected.format || envelope.version !== expected.version) throw new Error('Nicht unterstütztes Übergabeformat.');
  if (envelope.crypto.algorithm !== 'aes-256-gcm') throw new Error('Nicht unterstützte Übergabekryptografie.');
  const protectionMode: TransferProtectionMode = envelope.recipientBinding.scheme === 'x25519-hkdf-sha256' ? 'recipient_key_only' : 'passphrase_and_recipient_key';
  if ((protectionMode === 'recipient_key_only' && envelope.crypto.kdf !== 'hkdf-sha256') || (protectionMode === 'passphrase_and_recipient_key' && envelope.crypto.kdf !== 'scrypt')) {
    throw new Error('Nicht unterstützte Übergabekryptografie.');
  }
  if (envelope.recipientBinding.targetInstanceId !== localIdentity.instanceId || envelope.recipientBinding.targetKeyFingerprint !== localIdentity.keyFingerprint) {
    throw new Error('Dieses Übergabepaket ist für eine andere Gremia.SBV-Instanz verschlüsselt.');
  }
  const params = envelope.crypto.kdf === 'scrypt' ? assertKdfParams(envelope.crypto.kdfParams) : undefined;
  return { protectionMode, params };
}

function openTargetBound(
  envelope: TargetBoundTransferEnvelope,
  localIdentity: TransferInstancePrivateIdentity,
  plan: DecryptPlan,
  salt: Buffer,
  passphraseKey?: Buffer,
): TargetBoundDecryptResult {
  const iv = Buffer.from(assertBase64(envelope.crypto.iv, 'iv'), 'base64');
  const encrypted = Buffer.from(assertBase64(envelope.payload, 'payload'), 'base64');
  const sharedSecret = diffieHellman({
    privateKey: createPrivateKey(localIdentity.privateKeyPem),
    publicKey: createPublicKey(envelope.recipientBinding.ephemeralPublicKeyPem),
  });
  let key: Buffer | undefined;
  try {
    key = deriveTargetBoundKey({
      passphraseKey,
      salt,
      sharedSecret,
      packageId: envelope.packageId,
      targetInstanceId: envelope.recipientBinding.targetInstanceId,
      protectionMode: plan.protectionMode,
    });
    const aad = buildTargetBoundAad(envelope);
    if (sha256(aad) !== envelope.integrity.aadSha256 || sha256(encrypted) !== envelope.integrity.ciphertextSha256) {
      throw new Error('Übergabepaket wurde manipuliert oder ist beschädigt.');
    }
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(aad);
    decipher.setAuthTag(Buffer.from(assertBase64(envelope.crypto.tag, 'tag'), 'base64'));
    const plain = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    try {
      return { payloadText: plain.toString('utf8'), algorithm: 'aes-256-gcm', protectionMode: plan.protectionMode };
    } finally {
      safeDestroyBuffer(plain);
    }
  } finally {
    safeDestroyBuffer(key);
    safeDestroyBuffer(iv);
    safeDestroyBuffer(encrypted);
    safeDestroyBuffer(sharedSecret);
  }
}

/** Entschlüsselt zielgebunden; bei Passphrase-Schutz läuft die scrypt-Ableitung im libuv-Threadpool. */
export async function decryptTargetBoundTransferPayload(
  envelope: TargetBoundTransferEnvelope,
  passphrase: string,
  localIdentity: TransferInstancePrivateIdentity,
  expected: { format: string; version: number },
): Promise<TargetBoundDecryptResult> {
  const plan = planTargetBoundDecryption(envelope, localIdentity, expected);
  const salt = Buffer.from(assertBase64(envelope.crypto.salt, 'salt'), 'base64');
  let passphraseKey: Buffer | undefined;
  try {
    if (plan.params && passphrase) passphraseKey = await deriveTransferKey(passphrase, salt, plan.params);
    return openTargetBound(envelope, localIdentity, plan, salt, passphraseKey);
  } finally {
    safeDestroyBuffer(passphraseKey);
    safeDestroyBuffer(salt);
  }
}

/** Synchrone Variante ausschließlich für Pakete mit Schutz nur durch den Empfängerschlüssel. */
export function decryptRecipientKeyOnlyTransferPayload(
  envelope: TargetBoundTransferEnvelope,
  localIdentity: TransferInstancePrivateIdentity,
  expected: { format: string; version: number },
): TargetBoundDecryptResult {
  const plan = planTargetBoundDecryption(envelope, localIdentity, expected);
  if (plan.protectionMode !== 'recipient_key_only') throw new Error('Dieses Übergabepaket benötigt eine Transport-Passphrase.');
  const salt = Buffer.from(assertBase64(envelope.crypto.salt, 'salt'), 'base64');
  try {
    return openTargetBound(envelope, localIdentity, plan, salt);
  } finally {
    safeDestroyBuffer(salt);
  }
}

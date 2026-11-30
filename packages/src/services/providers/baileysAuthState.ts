import {
  AuthenticationCreds,
  AuthenticationState,
  BufferJSON,
  initAuthCreds,
  proto,
  SignalDataSet,
  SignalDataTypeMap,
} from "@whiskeysockets/baileys";
import { Mutex } from "async-mutex";
import { prisma } from "../../config/prisma.js";
import { decryptSecret, encryptSecret } from "../../utils/crypto.js";

const connectionLocks = new Map<string, Mutex>();

function getConnectionMutex(connectionId: string): Mutex {
  let mutex = connectionLocks.get(connectionId);
  if (!mutex) {
    mutex = new Mutex();
    connectionLocks.set(connectionId, mutex);
  }
  return mutex;
}

export async function clearPrismaAuthState(connectionId: string): Promise<void> {
  const mutex = getConnectionMutex(connectionId);
  await mutex.runExclusive(async () => {
    await prisma.connectionSession.deleteMany({
      where: { connectionId },
    });
  });
}

export async function hasPrismaAuthCreds(connectionId: string): Promise<boolean> {
  const row = await prisma.connectionSession.findUnique({
    where: {
      connectionId_category_keyId: {
        connectionId,
        category: "creds",
        keyId: "main",
      },
    },
    select: { id: true },
  });
  return Boolean(row);
}

/**
 * AES-256-GCM encrypted PostgreSQL auth-state implementation for Baileys v7 Multi-Device.
 * Keeps Signal identity keys, pre-keys, and LID mappings strictly isolated per Connection ID
 * and prevents unencrypted session material from ever touching local disk.
 */
export async function usePrismaAuthState(connectionId: string): Promise<{
  state: AuthenticationState;
  saveCreds: () => Promise<void>;
}> {
  const mutex = getConnectionMutex(connectionId);

  const readRecord = async <T = unknown>(category: string, keyId: string): Promise<T | null> => {
    const row = await prisma.connectionSession.findUnique({
      where: {
        connectionId_category_keyId: { connectionId, category, keyId },
      },
      select: { encryptedValue: true },
    });

    if (!row) return null;

    try {
      const json = decryptSecret(row.encryptedValue);
      return JSON.parse(json, BufferJSON.reviver) as T;
    } catch {
      return null;
    }
  };

  const writeRecord = async (category: string, keyId: string, data: unknown): Promise<void> => {
    const serialized = JSON.stringify(data, BufferJSON.replacer);
    const encryptedValue = encryptSecret(serialized);

    await prisma.connectionSession.upsert({
      where: {
        connectionId_category_keyId: { connectionId, category, keyId },
      },
      update: { encryptedValue },
      create: {
        connectionId,
        category,
        keyId,
        encryptedValue,
      },
    });
  };

  const removeRecord = async (category: string, keyId: string): Promise<void> => {
    await prisma.connectionSession
      .delete({
        where: {
          connectionId_category_keyId: { connectionId, category, keyId },
        },
      })
      .catch(() => {});
  };

  const existingCreds = await mutex.runExclusive(() =>
    readRecord<AuthenticationCreds>("creds", "main")
  );
  const creds: AuthenticationCreds = existingCreds || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async <T extends keyof SignalDataTypeMap>(type: T, ids: string[]) => {
          const data: { [id: string]: SignalDataTypeMap[T] } = {};
          if (ids.length === 0) return data;

          const rows = await mutex.runExclusive(() =>
            prisma.connectionSession.findMany({
              where: {
                connectionId,
                category: type,
                keyId: { in: ids },
              },
              select: { keyId: true, encryptedValue: true },
            })
          );

          for (const row of rows) {
            try {
              const json = decryptSecret(row.encryptedValue);
              let value = JSON.parse(json, BufferJSON.reviver);
              if (type === "app-state-sync-key" && value) {
                value = proto.Message.AppStateSyncKeyData.fromObject(value);
              }
              if (value !== null && value !== undefined) {
                data[row.keyId] = value as SignalDataTypeMap[T];
              }
            } catch {
              // Ignore corrupted single key row rather than crashing entire session
            }
          }

          return data;
        },
        set: async (data: SignalDataSet) => {
          await mutex.runExclusive(async () => {
            const ops: Promise<void>[] = [];
            for (const category of Object.keys(data) as Array<keyof SignalDataSet>) {
              const entries = data[category];
              if (!entries) continue;
              for (const keyId of Object.keys(entries)) {
                const value = entries[keyId];
                if (value !== null && value !== undefined) {
                  ops.push(writeRecord(category, keyId, value));
                } else {
                  ops.push(removeRecord(category, keyId));
                }
              }
            }
            await Promise.all(ops);
          });
        },
        clear: async () => {
          await clearPrismaAuthState(connectionId);
        },
      },
    },
    saveCreds: async () => {
      await mutex.runExclusive(() => writeRecord("creds", "main", creds));
    },
  };
}

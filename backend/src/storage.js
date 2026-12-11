import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import jwt from "jsonwebtoken";

const defaultStorageDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../uploads");
const storageDirectory = path.resolve(process.env.UPLOAD_DIR || defaultStorageDirectory);

function resolveStoragePath(key) {
    const filePath = path.resolve(storageDirectory, key);
    if (!filePath.startsWith(`${storageDirectory}${path.sep}`)) {
        throw new Error("Invalid document storage key");
    }
    return filePath;
}

export async function uploadDocument(key, buffer) {
    const filePath = resolveStoragePath(key);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, buffer, { flag: "wx" });
    return key;
}

export function createDownloadToken(documentId) {
    return jwt.sign({ documentId }, process.env.JWT_SECRET, { expiresIn: "5m" });
}

export function verifyDownloadToken(token) {
    return jwt.verify(token, process.env.JWT_SECRET);
}

export function getDocumentPath(key) {
    return resolveStoragePath(key);
}
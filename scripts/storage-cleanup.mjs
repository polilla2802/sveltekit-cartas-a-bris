#!/usr/bin/env node
// Busca en Firebase Storage las imágenes que ya no usa ningún diseño ni carta (huérfanas) y, si se pide, las borra.
//
// Uso:
//   npm run storage:clean:dev                                solo lista, no borra nada
//   npm run storage:clean:dev -- --delete                    borra las huérfanas con más de 24 h (pide confirmación)
//   npm run storage:clean:dev -- --delete --min-age-hours=72
//   npm run storage:clean:dev -- --delete --yes              sin confirmación
//   (storage:clean:prod para producción)
//
// Solo toca las carpetas de la app (frame_designs/ y frames_finalized/). Los archivos más nuevos que
// --min-age-hours no se borran: pueden ser subidas cuyo registro todavía no se ha guardado.

import { createInterface } from "node:readline/promises";
// El cliente de Prisma 7 es TypeScript generado: por eso el script se ejecuta con tsx.
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/lib/server/generated/prisma/client.ts";
import { cert, initializeApp } from "firebase-admin/app";
import { getStorage } from "firebase-admin/storage";

const APP_FOLDERS = ["frame_designs/", "frames_finalized/"];
const DOWNLOAD_HOST = "firebasestorage.googleapis.com";

const USAGE =
  "Uso: npm run storage:clean:dev [-- --delete [--yes] [--min-age-hours=24]]";

function fail(message) {
  console.error(message);
  process.exit(1);
}

// --- argumentos
const args = process.argv.slice(2);
let shouldDelete = false;
let skipConfirm = false;
let minAgeHours = 24;
for (const arg of args) {
  if (arg === "--delete") shouldDelete = true;
  else if (arg === "--yes") skipConfirm = true;
  else if (arg.startsWith("--min-age-hours=")) {
    minAgeHours = Number(arg.split("=")[1]);
    if (!Number.isFinite(minAgeHours) || minAgeHours < 1)
      fail("--min-age-hours debe ser un número ≥ 1");
  } else fail(USAGE);
}

// --- conexión
const projectId = process.env.VITE_FIREBASE_PROJECT_ID;
const bucketName = process.env.VITE_FIREBASE_STORAGE_BUCKET;
const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(
  /\\n/g,
  "\n",
);
if (
  !projectId ||
  !bucketName ||
  !clientEmail ||
  !privateKey ||
  !process.env.DATABASE_URL
) {
  fail(
    "Faltan variables de entorno. Ejecuta el script con npm run storage:clean:dev o storage:clean:prod.",
  );
}

const app = initializeApp({
  credential: cert({ projectId, clientEmail, privateKey }),
  projectId,
});
const bucket = getStorage(app).bucket(bucketName);
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

/** Copia de storagePathFromUrl de src/lib/server/storage.ts. */
function storagePathFromUrl(url) {
  if (!url) return null;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== DOWNLOAD_HOST)
    return null;
  const match = parsed.pathname.match(/^\/v0\/b\/([^/]+)\/o\/([^/]+)$/);
  if (!match || match[1] !== bucket.name) return null;
  try {
    return decodeURIComponent(match[2]);
  } catch {
    return null;
  }
}

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;
const day = (iso) => (iso ? iso.slice(0, 10) : "?");

async function softDeleteInfo() {
  try {
    const [metadata] = await bucket.getMetadata();
    const seconds = Number(
      metadata.softDeletePolicy?.retentionDurationSeconds ?? 0,
    );
    if (seconds > 0)
      return `activada (${Math.round(seconds / 86400)} días para recuperar un borrado)`;
    return "DESACTIVADA: lo que se borre no se podrá recuperar";
  } catch (err) {
    return `no se pudo consultar (${err.code ?? err.message})`;
  }
}

/** Rutas en el bucket de las páginas adicionales de todas las cartas. */
async function extraPagePaths() {
  const frames = await prisma.frames_finalized.findMany({
    where: { NOT: { extraPageUrls: { isEmpty: true } } },
    select: { extraPageUrls: true },
  });
  return new Set(
    frames
      .flatMap((f) => f.extraPageUrls.map(storagePathFromUrl))
      .filter(Boolean),
  );
}

async function main() {
  console.log(`Proyecto: ${projectId}`);
  console.log(`Bucket:   ${bucket.name}`);
  console.log(`Papelera: ${await softDeleteInfo()}`);

  // Imágenes que usa la base de datos
  const [designs, frames] = await Promise.all([
    prisma.frame_designs.findMany({ select: { id: true, url: true } }),
    prisma.frames_finalized.findMany({
      select: { id: true, url: true, extraPageUrls: true },
    }),
  ]);
  const rows = [
    ...designs.map((row) => ({ kind: "diseño", ...row })),
    ...frames.map(({ id, url }) => ({ kind: "carta", id, url })),
    // Páginas 2, 3… de las cartas de varias páginas.
    ...frames.flatMap(({ id, extraPageUrls }) =>
      extraPageUrls.map((url, i) => ({
        kind: `carta (página ${i + 2})`,
        id,
        url,
      })),
    ),
  ];
  const referenced = new Set();
  const external = [];
  for (const row of rows) {
    const path = storagePathFromUrl(row.url);
    if (path) referenced.add(path);
    else if (row.url) external.push(row);
  }
  console.log(`BD:       ${designs.length} diseños y ${frames.length} cartas`);

  // Archivos que hay en Storage
  const [files] = await bucket.getFiles();
  const appFiles = files.filter((file) =>
    APP_FOLDERS.some((folder) => file.name.startsWith(folder)),
  );
  const otherFiles = files.filter(
    (file) => !appFiles.includes(file) && !file.name.endsWith("/"),
  );
  const existing = new Set(files.map((file) => file.name));
  const appBytes = appFiles.reduce(
    (sum, file) => sum + Number(file.metadata.size ?? 0),
    0,
  );
  console.log(
    `Storage:  ${appFiles.length} archivos en las carpetas de la app (${mb(appBytes)})`,
  );
  if (otherFiles.length)
    console.log(
      `          ${otherFiles.length} archivos en otras carpetas (no se tocan)`,
    );

  // Huérfanas
  const cutoff = Date.now() - minAgeHours * 3600 * 1000;
  const orphans = appFiles.filter((file) => !referenced.has(file.name));
  const orphanBytes = orphans.reduce(
    (sum, file) => sum + Number(file.metadata.size ?? 0),
    0,
  );
  console.log(`\nHuérfanas: ${orphans.length} (${mb(orphanBytes)})`);
  for (const file of orphans) {
    const recent = Date.parse(file.metadata.timeCreated ?? "") > cutoff;
    console.log(
      `  ${file.name}  ${mb(Number(file.metadata.size ?? 0))}  ${day(file.metadata.timeCreated)}${recent ? `  (menos de ${minAgeHours} h, se conserva)` : ""}`,
    );
  }

  // Registros rotos y externos (solo informativo)
  const broken = rows.filter((row) => {
    const path = storagePathFromUrl(row.url);
    return path && !existing.has(path);
  });
  if (broken.length) {
    console.log(
      `\nRegistros cuya imagen ya no existe en Storage: ${broken.length}`,
    );
    for (const row of broken)
      console.log(`  ${row.kind} ${row.id} → ${storagePathFromUrl(row.url)}`);
  }
  if (external.length) {
    console.log(
      `\nRegistros con la imagen en otra web (no se tocan): ${external.length}`,
    );
    for (const row of external)
      console.log(`  ${row.kind} ${row.id} → ${new URL(row.url).hostname}`);
  }

  const deletable = orphans.filter(
    (file) => Date.parse(file.metadata.timeCreated ?? "") <= cutoff,
  );
  if (!shouldDelete) {
    console.log(
      deletable.length
        ? `\nNo se ha borrado nada. Para borrar las ${deletable.length} huérfanas con más de ${minAgeHours} h, añade -- --delete`
        : "\nNo hay nada que borrar.",
    );
    return;
  }
  if (!deletable.length) {
    console.log("\nNo hay huérfanas que se puedan borrar.");
    return;
  }

  if (!skipConfirm) {
    const rl = createInterface({
      input: process.stdin,
      output: process.stderr,
    });
    const answer = await rl.question(
      `\nVas a borrar ${deletable.length} archivos de ${bucket.name}. Escribe "${projectId}" para confirmar: `,
    );
    rl.close();
    if (answer.trim() !== projectId) fail("Cancelado: no se ha borrado nada.");
  }

  let deleted = 0;
  for (const file of deletable) {
    // Se vuelve a comprobar justo antes de borrar, por si se ha creado un registro con esa imagen.
    const stillUsed = await Promise.all([
      prisma.frame_designs.count({
        where: { url: { contains: encodeURIComponent(file.name) } },
      }),
      prisma.frames_finalized.count({
        where: { url: { contains: encodeURIComponent(file.name) } },
      }),
      extraPagePaths().then((paths) => (paths.has(file.name) ? 1 : 0)),
    ]);
    if (stillUsed[0] + stillUsed[1] + stillUsed[2] > 0) {
      console.log(`  se conserva (ahora se usa): ${file.name}`);
      continue;
    }
    try {
      await file.delete({ ignoreNotFound: true });
      deleted++;
      console.log(`  borrado: ${file.name}`);
    } catch (err) {
      console.error(`  no se pudo borrar ${file.name}: ${err.message}`);
    }
  }
  console.log(`\nBorrados ${deleted} de ${deletable.length} archivos.`);
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}

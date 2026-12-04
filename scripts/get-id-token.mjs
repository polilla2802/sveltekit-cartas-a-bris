#!/usr/bin/env node
// Obtiene un ID token de Firebase (válido 1 hora) para llamar a la API desde Postman o curl:
//   Authorization: Bearer <token>
//
// Uso:
//   npm run token:dev -- tu@email.com              cuenta con email y contraseña (pide la contraseña)
//   npm run token:dev -- --google tu@gmail.com     cuenta de Google (sin contraseña, usa el Admin SDK)
//   (token:prod para producción)
//
// El token sale por stdout y los mensajes por stderr, así que puedes guardarlo directamente:
//   TOKEN=$(npm run -s token:dev -- --google tu@gmail.com)

import { createInterface } from "node:readline";

const apiKey = process.env.VITE_FIREBASE_API_KEY;
const args = process.argv.slice(2);
const googleMode = args[0] === "--google";
const email = googleMode ? args[1] : args[0];

const USAGE = [
  "Uso:",
  "  npm run token:dev -- tu@email.com            (email y contraseña)",
  "  npm run token:dev -- --google tu@gmail.com   (cuenta de Google)",
].join("\n");

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!apiKey)
  fail(
    "Falta VITE_FIREBASE_API_KEY. Ejecuta el script con npm run token:dev o token:prod.",
  );
if (!email || email.startsWith("--")) fail(USAGE);

async function identityToolkit(endpoint, body) {
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:${endpoint}?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, returnSecureToken: true }),
    },
  );
  const data = await response.json();
  if (!response.ok)
    fail(
      `No se pudo iniciar sesión: ${data?.error?.message ?? response.status}`,
    );
  return data.idToken;
}

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = createInterface({
      input: process.stdin,
      output: process.stderr,
      terminal: true,
    });
    rl.question(question, (answer) => {
      rl.close();
      process.stderr.write("\n");
      resolve(answer);
    });
    // No mostrar la contraseña mientras se escribe.
    rl._writeToOutput = (text) => {
      if (text.startsWith(question)) rl.output.write(question);
    };
  });
}

/**
 * Cuentas de Google no tienen contraseña en Firebase: con el Admin SDK se busca el usuario por email,
 * se firma un custom token para su uid y se canjea por un ID token normal de ese mismo usuario.
 * Necesita FIREBASE_ADMIN_CLIENT_EMAIL y FIREBASE_ADMIN_PRIVATE_KEY en el .env.
 */
async function tokenForGoogleAccount() {
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(
    /\\n/g,
    "\n",
  );
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID;
  if (!clientEmail || !privateKey) {
    fail(
      "Faltan FIREBASE_ADMIN_CLIENT_EMAIL y FIREBASE_ADMIN_PRIVATE_KEY en el .env (cuenta de servicio).",
    );
  }

  const { initializeApp, cert } = await import("firebase-admin/app");
  const { getAuth } = await import("firebase-admin/auth");
  const auth = getAuth(
    initializeApp({
      credential: cert({ projectId, clientEmail, privateKey }),
      projectId,
    }),
  );

  let user;
  try {
    user = await auth.getUserByEmail(email);
  } catch (error) {
    if (error?.code === "auth/user-not-found") {
      fail(
        `No existe ninguna cuenta con ese email en el proyecto ${projectId}. Inicia sesión primero en la web de ese entorno.`,
      );
    }
    throw error;
  }

  const providers =
    user.providerData.map((p) => p.providerId).join(", ") || "ninguno";
  console.error(
    `Cuenta encontrada en ${projectId} (uid ${user.uid}, proveedores: ${providers})`,
  );

  const customToken = await auth.createCustomToken(user.uid);
  return identityToolkit("signInWithCustomToken", { token: customToken });
}

async function tokenForPasswordAccount() {
  const password =
    process.env.FIREBASE_PASSWORD ?? (await askHidden("Contraseña: "));
  return identityToolkit("signInWithPassword", { email, password });
}

const idToken = googleMode
  ? await tokenForGoogleAccount()
  : await tokenForPasswordAccount();
console.log(idToken);

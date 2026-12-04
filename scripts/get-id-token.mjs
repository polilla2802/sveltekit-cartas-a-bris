#!/usr/bin/env node
// Obtiene un ID token de Firebase (válido 1 hora) para llamar a la API desde Postman o curl:
//   Authorization: Bearer <token>
//
// Uso:  npm run token:dev -- tu@email.com     (o token:prod)
// Solo sirve para cuentas con email y contraseña. Si entras con Google, copia el valor de la
// cookie `__session` desde las DevTools del navegador (Application > Cookies) con la sesión iniciada.

import { createInterface } from "node:readline";

const apiKey = process.env.VITE_FIREBASE_API_KEY;
const email = process.argv[2];

if (!apiKey) {
  console.error("Falta VITE_FIREBASE_API_KEY. Ejecuta el script con npm run token:dev o token:prod.");
  process.exit(1);
}
if (!email) {
  console.error("Uso: npm run token:dev -- tu@email.com");
  process.exit(1);
}

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    // No mostrar la contraseña mientras se escribe.
    rl._writeToOutput = (text) => {
      if (text.startsWith(question)) rl.output.write(question);
    };
  });
}

const password = process.env.FIREBASE_PASSWORD ?? (await askHidden("Contraseña: "));

const response = await fetch(
  `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
  {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  }
);

const body = await response.json();
if (!response.ok) {
  console.error("No se pudo iniciar sesión:", body?.error?.message ?? response.status);
  process.exit(1);
}

console.log(body.idToken);

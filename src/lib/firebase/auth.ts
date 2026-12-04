import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  GoogleAuthProvider,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
  type UserCredential,
} from "firebase/auth";
import { browser } from "$app/environment";
import { auth } from "./firebase";

// La sesión de Firebase se guarda en el navegador (sobrevive a cerrar la pestaña).
if (browser) {
  setPersistence(auth, browserLocalPersistence).catch((error) => {
    console.error("Error setting persistence:", error);
  });
}

const googleProvider = new GoogleAuthProvider();

/** Crea una cuenta nueva con email y contraseña. */
export async function signUpWithMail(
  email: string,
  password: string,
): Promise<UserCredential> {
  return createUserWithEmailAndPassword(auth, email, password);
}

/** Inicia sesión con email y contraseña. */
export async function logInUserWithMail(
  email: string,
  password: string,
): Promise<User> {
  const userCredential = await signInWithEmailAndPassword(
    auth,
    email,
    password,
  );
  return userCredential.user;
}

/** Inicia sesión (o crea la cuenta) con Google en un popup. */
export async function signInWithGoogle(): Promise<UserCredential> {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

/** Borra la cuenta de Firebase del usuario actual (se usa para revertir un registro fallido). */
export async function deleteCurrentUser(): Promise<void> {
  if (auth.currentUser) await deleteUser(auth.currentUser);
}

export function getCurrentUser(): User | null {
  return auth.currentUser;
}

// Firebase en el navegador: solo Auth. Las imágenes las sube el servidor con el Admin SDK.
import { initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import firebaseConfig from "./firebaseConfig";

let firebaseApp: FirebaseApp | undefined;

export const getApp = () => {
  if (!firebaseApp) {
    firebaseApp = initializeApp(firebaseConfig);
  }
  return firebaseApp;
};

export const auth = getAuth(getApp());
export const app = firebaseApp;

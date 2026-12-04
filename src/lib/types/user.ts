/** Perfil completo (solo lo recibe el propio usuario o un admin). Los ids llegan como string. */
export interface User {
  id: string;
  firebaseUid: string;
  userName: string;
  name: string;
  email: string;
  phoneNumber: string | null;
  gender: string | null;
  age: number | null;
  createdAt: string;
}

/** Datos públicos de un usuario que acompañan a cartas y diseños. */
export interface PublicUser {
  id: string;
  userName: string;
}

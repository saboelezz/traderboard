/** Clerk keeps the time of the last sign-in in the cookie __client_uat (also with an ending of its own); 0 means signed out. */
export const someoneSignedIn = (cookies: string) => /(?:^|; )__client_uat[\w-]*=[1-9]/.test(cookies);

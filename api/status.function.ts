/** Health probe of the ACC backend. Returns the app identity and the server time. */
export default async () => ({ app: "autonomous-command-center", time: new Date().toISOString() });

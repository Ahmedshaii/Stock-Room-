import { cert, getApps, initializeApp, type ServiceAccount } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

export function getFirebaseAdminAuth() {
  const rawCredentials = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  if (!rawCredentials) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not configured");
  }

  let parsed: Record<string, unknown>;

  try {
    parsed = JSON.parse(rawCredentials) as Record<string, unknown>;
  } catch {
    throw new Error("Firebase service account configuration is invalid JSON");
  }

  const credentials: ServiceAccount = {
    projectId: String(parsed.projectId ?? parsed.project_id ?? ""),
    clientEmail: String(parsed.clientEmail ?? parsed.client_email ?? ""),
    privateKey: String(parsed.privateKey ?? parsed.private_key ?? "").replace(/\\n/g, "\n"),
  };

  if (!credentials.projectId || !credentials.clientEmail || !credentials.privateKey) {
    throw new Error("Firebase service account is missing required fields");
  }

  const app =
    getApps().find((item) => item.name === "world-solution-ai-auth") ??
    initializeApp(
      { credential: cert(credentials) },
      "world-solution-ai-auth",
    );

  return getAuth(app);
}

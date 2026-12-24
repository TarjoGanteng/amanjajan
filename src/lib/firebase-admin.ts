import crypto from "node:crypto";

type FirestoreValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { stringValue: string };

interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}

let cachedToken: { accessToken: string; expiresAtMs: number } | null = null;

function getProjectId(): string {
  const projectId =
    process.env.FIREBASE_ADMIN_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  if (!projectId) {
    throw new Error("NEXT_PUBLIC_FIREBASE_PROJECT_ID belum diatur.");
  }
  return projectId;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

async function getGoogleAccessToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAtMs - 60_000) {
    return cachedToken.accessToken;
  }

  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(
    /\\n/g,
    "\n"
  ).trim();

  if (!clientEmail || !privateKey) {
    throw new Error(
      "FIREBASE_ADMIN_CLIENT_EMAIL atau FIREBASE_ADMIN_PRIVATE_KEY belum diatur."
    );
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: clientEmail,
      scope: "https://www.googleapis.com/auth/datastore",
      aud: "https://oauth2.googleapis.com/token",
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );

  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  const signature = base64UrlEncode(signer.sign(privateKey));
  const assertion = `${signingInput}.${signature}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });

  const data = (await res.json().catch(() => null)) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
  } | null;

  if (!res.ok || !data?.access_token) {
    throw new Error(
      data?.error_description || "Gagal mendapatkan token akses Google."
    );
  }

  cachedToken = {
    accessToken: data.access_token,
    expiresAtMs: Date.now() + (data.expires_in ?? 3600) * 1000,
  };
  return cachedToken.accessToken;
}

function toFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") {
    return Number.isInteger(val)
      ? { integerValue: String(val) }
      : { doubleValue: val };
  }
  return { stringValue: String(val) };
}

function fromFirestoreValue(val: FirestoreValue): unknown {
  if ("nullValue" in val) return null;
  if ("booleanValue" in val) return val.booleanValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return val.doubleValue;
  if ("stringValue" in val) return val.stringValue;
  return null;
}

function decodeDocument(doc: FirestoreDocument): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields ?? {})) {
    out[k] = fromFirestoreValue(v);
  }
  return out;
}

function encodeFields(data: Record<string, unknown>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v);
    }
  }
  return fields;
}

function docUrl(path: string): string {
  const clean = path.replace(/^\/+/, "");
  return `https://firestore.googleapis.com/v1/projects/${getProjectId()}/databases/(default)/documents/${clean}`;
}

export async function verifyFirebaseIdToken(
  idToken: string
): Promise<{ uid: string; email: string | null }> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("NEXT_PUBLIC_FIREBASE_API_KEY belum diatur.");
  }

  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    }
  );

  const data = (await res.json().catch(() => null)) as {
    users?: Array<{ localId?: string; email?: string }>;
    error?: { message?: string };
  } | null;

  const user = data?.users?.[0];
  if (!res.ok || !user?.localId) {
    throw new Error("UNAUTHORIZED");
  }

  return {
    uid: user.localId,
    email: user.email ?? null,
  };
}

export async function fsGetDoc(
  path: string
): Promise<Record<string, unknown> | null> {
  const token = await getGoogleAccessToken();
  const res = await fetch(docUrl(path), {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Firestore GET error (${res.status}) pada ${path}`);
  }

  const doc = (await res.json()) as FirestoreDocument;
  return decodeDocument(doc);
}

export async function fsSetDoc(
  path: string,
  data: Record<string, unknown>,
  merge = false
): Promise<void> {
  const token = await getGoogleAccessToken();
  const url = new URL(docUrl(path));
  if (merge) {
    for (const key of Object.keys(data)) {
      url.searchParams.append("updateMask.fieldPaths", key);
    }
  }

  const res = await fetch(url.toString(), {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ fields: encodeFields(data) }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Firestore SET error (${res.status}): ${errText}`);
  }
}

export async function fsAddDoc(
  collectionPath: string,
  data: Record<string, unknown>
): Promise<string> {
  const token = await getGoogleAccessToken();
  const res = await fetch(docUrl(collectionPath), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ fields: encodeFields(data) }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Firestore ADD error (${res.status}): ${errText}`);
  }

  const created = (await res.json()) as FirestoreDocument;
  const parts = (created.name ?? "").split("/");
  return parts[parts.length - 1] || crypto.randomUUID();
}

export async function fsDeleteDoc(path: string): Promise<void> {
  const token = await getGoogleAccessToken();
  const res = await fetch(docUrl(path), {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });

  if (res.status === 404) return;
  if (!res.ok) {
    throw new Error(`Firestore DELETE error (${res.status}) pada ${path}`);
  }
}

export async function fsListDocs(
  collectionPath: string
): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
  const token = await getGoogleAccessToken();
  const url = new URL(docUrl(collectionPath));
  url.searchParams.set("pageSize", "500");

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });

  if (res.status === 404) return [];
  if (!res.ok) {
    throw new Error(`Firestore LIST error (${res.status}) pada ${collectionPath}`);
  }

  const body = (await res.json()) as { documents?: FirestoreDocument[] };
  return (body.documents ?? []).map((doc) => {
    const parts = (doc.name ?? "").split("/");
    return {
      id: parts[parts.length - 1] || "",
      data: decodeDocument(doc),
    };
  });
}

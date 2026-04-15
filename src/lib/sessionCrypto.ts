/**
 * Session Crypto — encrypt ephemeral private keys in localStorage
 *
 * Flow:
 * 1. User signs a fixed message with their wallet → deterministic signature
 * 2. Signature is hashed to derive a 256-bit AES-GCM key
 * 3. Ephemeral private key is encrypted before localStorage storage
 * 4. On restore, user signs same message → same key → decrypt
 *
 * This prevents anyone from reading the ephemeral key without wallet access.
 */

const SIGN_MESSAGE = "Privacy DEX: unlock session key";
const STORAGE_KEY = "encryptedEphemeralKey";
const SESSION_KEY = "activeSession";

/** Derive AES-256-GCM key from a wallet signature */
async function deriveKey(signature: Uint8Array): Promise<CryptoKey> {
  const hash = await crypto.subtle.digest("SHA-256", signature.buffer as ArrayBuffer);
  return crypto.subtle.importKey("raw", hash, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}

/** Encrypt a plaintext string and return base64-encoded blob (iv + ciphertext) */
async function encrypt(key: CryptoKey, plaintext: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoded.buffer as ArrayBuffer
  );
  // Concatenate iv (12 bytes) + ciphertext
  const blob = new Uint8Array(iv.length + new Uint8Array(ciphertext).length);
  blob.set(iv, 0);
  blob.set(new Uint8Array(ciphertext), iv.length);
  return btoa(String.fromCharCode(...blob));
}

/** Decrypt a base64-encoded blob back to plaintext */
async function decrypt(key: CryptoKey, encoded: string): Promise<string> {
  const blob = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  const iv = blob.slice(0, 12);
  const ciphertext = blob.slice(12);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ciphertext.buffer as ArrayBuffer
  );
  return new TextDecoder().decode(plaintext);
}

/**
 * Request wallet to sign the fixed message and return the signature bytes.
 * Works with @solana/wallet-adapter's `signMessage`.
 */
export async function getWalletSignature(
  signMessage: (message: Uint8Array) => Promise<Uint8Array>
): Promise<Uint8Array> {
  const messageBytes = new TextEncoder().encode(SIGN_MESSAGE);
  return signMessage(messageBytes);
}

/**
 * Save session data + encrypted ephemeral key to localStorage.
 * Call this after session creation on the deposit page.
 */
export async function saveEncryptedSession(
  signMessage: (message: Uint8Array) => Promise<Uint8Array>,
  session: { sessionId: string; ephemeralPublicKey: string; ephemeralPrivateKey: string; expiresAt?: number; status?: string }
): Promise<void> {
  // Store session metadata (no private key)
  const meta = {
    sessionId: session.sessionId,
    ephemeralPublicKey: session.ephemeralPublicKey,
    expiresAt: session.expiresAt,
    status: session.status,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(meta));

  // Encrypt and store ephemeral private key
  const sig = await getWalletSignature(signMessage);
  const key = await deriveKey(sig);
  const encrypted = await encrypt(key, session.ephemeralPrivateKey);
  localStorage.setItem(STORAGE_KEY, encrypted);

  // Remove plaintext key if it existed from old code
  localStorage.removeItem("ephemeralPrivateKey");
}

/**
 * Load and decrypt the ephemeral private key from localStorage.
 * Returns null if no key stored or decryption fails.
 */
export async function loadEncryptedKey(
  signMessage: (message: Uint8Array) => Promise<Uint8Array>
): Promise<string | null> {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) {
    // Fallback: check for old plaintext key (migration)
    return localStorage.getItem("ephemeralPrivateKey");
  }

  try {
    const sig = await getWalletSignature(signMessage);
    const key = await deriveKey(sig);
    return await decrypt(key, stored);
  } catch {
    console.warn("[SessionCrypto] Failed to decrypt ephemeral key");
    return null;
  }
}

/**
 * Get stored session metadata (no private key).
 */
export function getStoredSession(): {
  sessionId: string;
  ephemeralPublicKey: string;
} | null {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Clear all session data from localStorage.
 */
export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem("ephemeralPrivateKey"); // legacy cleanup
}

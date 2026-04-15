import { PublicKey } from "@solana/web3.js";

export const PRIVACY_VAULT_PROGRAM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_PROGRAM_ID || "BMDLMHqyMUqWoGwS5oLHJQJC5XnrcmsiFPyaDejBgCuv"
);

export const MOCK_USDC_MINT = new PublicKey(
  process.env.NEXT_PUBLIC_MOCK_USDC_MINT || "8VLXE9gg5phXQozwaAbskaVW3cJmFWUAKwg5oFnCrWw6"
);

export const VAULT_TOKEN_ACCOUNT = new PublicKey(
  process.env.NEXT_PUBLIC_VAULT_TOKEN_ACCOUNT || "52khPoWTjcvd4xgTS7BdA4hKW6MUE5XwzgMCYiHv7R2b"
);

export const FAUCET_PROGRAM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_FAUCET_PROGRAM_ID || "8LsmV4FM3ZqZA4rjk9PZGVa8MrtvVFfamC6y7yijQPbF"
);

// Derived PDAs
export const [VAULT_STATE_PDA] = PublicKey.findProgramAddressSync(
  [Buffer.from("vault_state")],
  PRIVACY_VAULT_PROGRAM_ID
);

export const [VAULT_AUTHORITY_PDA] = PublicKey.findProgramAddressSync(
  [Buffer.from("vault")],
  PRIVACY_VAULT_PROGRAM_ID
);

export const TOKEN_PROGRAM_ID = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");

// USDC has 6 decimals
export const USDC_DECIMALS = 6;
export function usdcToRaw(amount: number): bigint {
  return BigInt(Math.floor(amount * 10 ** USDC_DECIMALS));
}

import { randomBytes } from "node:crypto";

export function generateId(prefix: string): string {
  return `${prefix}_${randomBytes(9).toString("hex")}`;
}

export function generateStudyCode(): string {
  const alphabet = "abcdefghijkmnopqrstuvwxyz23456789";
  const bytes = randomBytes(10);
  let code = "";
  for (const byte of bytes) code += alphabet[byte % alphabet.length];
  return code;
}

export function generateSessionToken(): string {
  return randomBytes(24).toString("hex");
}

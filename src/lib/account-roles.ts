export const ACCOUNT_ROLES = ["owner", "administrator", "creator", "editor", "viewer"] as const;
export type AccountRole = (typeof ACCOUNT_ROLES)[number];

export type AccountPermission =
  | "view_studies"
  | "create_studies"
  | "edit_studies"
  | "field_studies"
  | "delete_studies"
  | "manage_members"
  | "manage_account"
  | "transfer_ownership";

const GRANTS: Record<AccountRole, readonly AccountPermission[]> = {
  viewer: ["view_studies"],
  creator: ["view_studies", "create_studies", "edit_studies", "field_studies"],
  editor: ["view_studies", "create_studies", "edit_studies", "field_studies"],
  administrator: [
    "view_studies",
    "create_studies",
    "edit_studies",
    "field_studies",
    "delete_studies",
    "manage_members",
    "manage_account",
  ],
  owner: [
    "view_studies",
    "create_studies",
    "edit_studies",
    "field_studies",
    "delete_studies",
    "manage_members",
    "manage_account",
    "transfer_ownership",
  ],
};

export function isAccountRole(value: string): value is AccountRole {
  return (ACCOUNT_ROLES as readonly string[]).includes(value);
}

export function roleAllows(role: AccountRole, permission: AccountPermission): boolean {
  return GRANTS[role].includes(permission);
}

export function normalizeEmail(email: string): string | null {
  const value = email.trim().toLowerCase();
  if (value.length < 3 || value.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return null;
  return value;
}

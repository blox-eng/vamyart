// The studio is single-tenant: a Supabase session proves who someone is, not
// that they are the artist. Only user ids in STUDIO_USER_IDS reach studio data.
// An unset list lets nobody in.
export function studioUserId(
  user: { id: string } | null,
  allowList: string | undefined = process.env.STUDIO_USER_IDS
): string | null {
  if (!user) return null;
  const allowed = (allowList ?? "").split(",").map((id) => id.trim()).filter(Boolean);
  return allowed.includes(user.id) ? user.id : null;
}

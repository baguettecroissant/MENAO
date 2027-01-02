/** Titre sous le nom : carte, page du QR code et contact enregistré (ADR 0645, 0675). */
export function roleTitle(
  texts: { role: string; roleEmployee: string; roleDirection: string },
  person: { employee: boolean; direction: boolean },
): string {
  if (person.direction) return texts.roleDirection;
  return person.employee ? texts.roleEmployee : texts.role;
}

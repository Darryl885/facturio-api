/** Échappe % _ et \ pour qu'une saisie utilisateur soit cherchée littéralement dans un LIKE. */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, "\\$&");
}

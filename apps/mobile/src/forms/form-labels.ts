export function singularOf(addLabel: string) {
  const name = addLabel.replace(/^(agregar|añadir)\s+/i, '');
  return name.charAt(0).toUpperCase() + name.slice(1);
}

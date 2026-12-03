const htmlEntities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function e(text: string) {
  return text.replace(/[&<>"']/g, (char) => htmlEntities[char] ?? char);
}

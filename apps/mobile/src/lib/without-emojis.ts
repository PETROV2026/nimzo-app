const emojis = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200D\uFE0F\u20E3]/gu;

export function withoutEmojis(text: string) {
  return text.replace(emojis, '');
}

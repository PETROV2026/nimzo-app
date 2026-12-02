import 'expo-sqlite/localStorage/install';

const key = 'nimzo.sectionMenuHintSeen';

export function readSectionHintSeen() {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return true;
  }
}

export function markSectionHintSeen() {
  try {
    localStorage.setItem(key, '1');
  } catch {
    return;
  }
}

// Wypisuje (JSON) wszystkie odcinki, które aplikacja może powiedzieć. Spokojna narracja
// Protokołu idzie z tempem „slow” — generator nagrywa ją wolniej.
import { allPhrases, calmPhrases } from '../src/domain/phrases';

const slow = new Set(calmPhrases());
const items = allPhrases().map((text) => (slow.has(text) ? { text, pace: 'slow' } : text));
process.stdout.write(JSON.stringify(items, null, 2));

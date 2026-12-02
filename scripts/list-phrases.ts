// Wypisuje (JSON) wszystkie odcinki, które aplikacja może powiedzieć.
import { allPhrases } from '../src/domain/phrases';

process.stdout.write(JSON.stringify(allPhrases(), null, 2));

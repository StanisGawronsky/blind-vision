# Blind Vision — trening

Ćwiczenia pani Burgi do widzenia przy zasłoniętych oczach: **Kolory → Kształty → Napisy**.
Aplikacja pokazuje bodziec na całym ekranie, mówi „gotowe”, słucha odpowiedzi z mikrofonu
(po polsku lub po angielsku) i od razu mówi, czy trafiłeś. Pojęcia: [CONTEXT.md](CONTEXT.md).

## Uruchomienie

```bash
npm install
npm run dev
```

Otwórz http://localhost:5173 w **Chrome** (rozpoznawanie mowy działa w Chrome i Edge),
zezwól na mikrofon, kliknij **Start**. Dalej wszystko głosem:

- odpowiedź: „czerwony” / „red”, „gwiazda” / „star”, „A jak Adam”, „te”…
- „powtórz” — jeszcze raz „gotowe”; „koniec” — podsumowanie i koniec sesji;
- po serii: „tak” — następne ćwiczenie, „nie” — ta sama seria jeszcze raz;
- <kbd>Esc</kbd> kończy sesję.

`http://localhost:5173/?klawiatura` — tryb testowy: odpowiedzi wpisuje się zamiast mówić.

## Głos

Komunikaty są nagrane z góry (`public/voice/`, głos ElevenLabs „Piotr”).
Po zmianie tekstów w `src/domain/` wygeneruj brakujące nagrania:

```bash
npm run voice
```

Klucz bierze ze zmiennej `ELEVENLABS_API_KEY`, z `.env` tego repo albo z `.env` projektu
`youtube-pipeline` obok. Bez internetu: `VOICE_PROVIDER=piper npm run voice` (lokalny Piper).
Gdy jakiegoś nagrania brak, ten odcinek czyta syntezator przeglądarki.

## Testy

```bash
npm test
```

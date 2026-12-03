# Blind Vision — trening

Ćwiczenia pani Burgi do widzenia przy zasłoniętych oczach: **Kolory → Kształty → Napisy**.
Aplikacja pokazuje bodziec na całym ekranie, mówi „gotowe”, słucha odpowiedzi z mikrofonu
(po polsku lub po angielsku) i od razu mówi, czy trafiłeś. Pojęcia: [CONTEXT.md](CONTEXT.md).

**Wersja online:** https://stanisgawronsky.github.io/blind-vision/ — działa w Chrome (komputer,
Android, iPhone), Safari i Edge.

**Rozpoznawanie mowy.** Tam, gdzie przeglądarka ma własne (Chrome na komputerze i Androidzie,
Safari — na iPhonie z włączonym dyktowaniem), aplikacja używa jego. Gdzie go brak (Chrome
i inne przeglądarki na iPhonie, Firefox), słucha polski model **Vosk** działający w samej
przeglądarce: ok. 50 MB pobierane raz i zapamiętywane, potem bez internetu. Słucha tylko słów
aplikacji (`src/domain/grammar.ts`) — po polsku; po angielsku zna tylko część słów.
`?offline` w adresie wymusza model offline także w Chrome na komputerze.

## Uruchomienie

```bash
npm install
npm run model   # model mowy offline (~50 MB, do public/models/, poza gitem)
npm run dev
```

Otwórz http://localhost:5173 w **Chrome** (rozpoznawanie mowy działa w Chrome i Edge),
zezwól na mikrofon, wybierz tryb i kliknij **Start**.

**Nauka** — każdy kolor, kształt i litera po kolei, z nazwą („To jest czerwony”);
powiedz „dalej” (albo nazwę bodźca) lub stuknij w ekran, żeby przejść do następnego. Nic się nie liczy.

**Test** — dalej wszystko głosem:

- odpowiedź: „czerwony” / „red”, „gwiazda” / „star”, „A jak Adam”, „te”…
- „powtórz” — jeszcze raz „gotowe”; „koniec” — podsumowanie i koniec sesji;
- po serii: „tak” — następne ćwiczenie, „nie” albo „powtórz” — ta sama seria jeszcze raz;
- <kbd>Esc</kbd> wstrzymuje sesję (Pauza), drugie <kbd>Esc</kbd> ją kończy; wznowienie wraca w to samo miejsce.

**Gesty** — bez słów, stuknięciem w ekran albo spacją: **raz** = dalej (w Teście tylko przy pytaniu
po serii; odpowiedź daje się głosem), **dwa razy** = powtórz, **przytrzymanie** (0,8 s) = pauza; w pauzie stuknięcie wznawia, przytrzymanie kończy.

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

## Publikacja

```bash
npm run deploy
```

Uruchamia testy, buduje aplikację i wypycha ją na gałąź `gh-pages`, z której
GitHub Pages serwuje https://stanisgawronsky.github.io/blind-vision/ (po minucie-dwóch).

## Testy

```bash
npm test
```

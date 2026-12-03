# Blind Vision — trening

Ćwiczenia pani Burgi do widzenia przy zasłoniętych oczach: **Kolory → Kształty → Napisy**.
Aplikacja pokazuje bodziec na całym ekranie, mówi „gotowe”, słucha odpowiedzi z mikrofonu
(po polsku lub po angielsku) i od razu mówi, czy trafiłeś. Pojęcia: [CONTEXT.md](CONTEXT.md).

**Wersja online:** https://stanisgawronsky.github.io/blind-vision/ — na komputerze i Androidzie
w Chrome, na **iPhonie tylko w Safari** (iOS nie daje rozpoznawania mowy Chrome'owi ani innym
przeglądarkom) i z włączonym dyktowaniem: Ustawienia → Ogólne → Klawiatura → Dyktowanie.

## Uruchomienie

```bash
npm install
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
- <kbd>Esc</kbd> kończy sesję.

**Gesty** — bez słów, stuknięciem w ekran albo spacją: **raz** = dalej (w Teście tylko przy pytaniu
po serii; odpowiedź daje się głosem), **dwa razy** = powtórz, **przytrzymanie** (0,8 s) = koniec.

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

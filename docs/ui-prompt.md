# Prompt: projekt UI aplikacji Blind Vision

Zaprojektuj interfejs przeglądarkowej aplikacji **Blind Vision**: trening „widzenia bez oczu”
według ćwiczeń pani Burgi. Ćwiczący zakłada opaskę na oczy, a ekran pokazuje kolor, kształt
albo literę. Ćwiczący mówi, co „widzi”. Aplikacja słucha mikrofonu i od razu odpowiada
głosem, czy trafił. Całość jest po polsku.

## Najważniejsze założenie

**Podczas ćwiczenia nikt nie patrzy na interfejs.** Ćwiczący ma zasłonięte oczy i steruje
wszystkim głosem. Ekran to wtedy wyłącznie bodziec. Interfejs widać tylko **przed** sesją
(ustawienia, start) i **po** niej (wyniki, postępy). Czasem patrzy też osoba towarzysząca,
np. prowadząca zajęcia. Z tego wynika:

- ekran bodźca nie ma żadnych elementów interfejsu, tekstu, logo, ramek ani animacji,
- ekrany przed sesją i po niej mają być spokojne, czytelne i szybkie w obsłudze,
- po kliknięciu „Start” nic więcej nie da się kliknąć, więc start musi być oczywisty.

## Ekrany

### 1. Ekran startowy

- Nazwa aplikacji i jedno zdanie, czym jest.
- **Wybór trybu**:
  - **Nauka**: każdy bodziec po kolei, z nazwą („To jest czerwony”), bez zgadywania i bez wyniku.
  - **Test**: serie prób, w każdej jedna odpowiedź oceniana jako trafienie albo pudło.

  To główna decyzja na tym ekranie, więc najlepiej pokazać ją jako dwie duże karty, a nie listę rozwijaną.
- **Długość serii** (tylko w Teście): 5, 10 albo 20 prób.
- Przycisk **Start**: duży i wyraźny, najważniejszy element ekranu.
- Rozwijana sekcja **„Jak to działa”** ze ściągą komend głosowych:
  - odpowiedzi po polsku lub angielsku („czerwony” / „red”, „A jak Adam”),
  - komendy: „powtórz”, „dalej” (w Nauce), „tak” / „nie” (po serii), „koniec”,
  - klawisz Esc kończy sesję.
- Komunikaty o problemach, w miejscu, którego nie da się przeoczyć:
  - przeglądarka nie obsługuje rozpoznawania mowy (trzeba Chrome albo Edge),
  - brak zgody na mikrofon (jak ją dać),
  - tryb klawiatury (tryb testowy: odpowiedzi wpisuje się zamiast mówić).
- **Historia** pod spodem: ostatnie serie i najczęstsze pomyłki (patrz ekran 4).
- Przypomnienie przed startem: „Załóż opaskę po kliknięciu Start. Dalej wszystko głosem.”

### 2. Ekran bodźca (pełny ekran, w trakcie sesji)

- **Kolor**: cały ekran wypełniony jednym kolorem. Kolory: czerwony, pomarańczowy, żółty,
  zielony, niebieski, fioletowy.
- **Kształt**: duży biały kształt na czarnym tle, około 70% krótszego boku ekranu. Kształty:
  koło, kwadrat, trójkąt, gwiazda, serce, krzyż.
- **Litera**: jedna ogromna biała litera na czarnym, gruba i bezszeryfowa. Litery:
  A, E, I, O, T, K, M, S, L, P.
- **Przerwa między próbami**: czysta czerń.
- Jedyny dodatek to dyskretny wskaźnik nasłuchu dla osoby towarzyszącej: mała kropka w rogu,
  szara albo czerwona. Ma być ledwo widoczna i nie zmieniać koloru ekranu.
- W trybie klawiatury na dole ekranu pole „Wpisz odpowiedź i Enter”. Zaprojektuj je tak,
  żeby jak najmniej zasłaniało bodziec.
- Bez kursora myszy i bez żadnego ruchu.

### 3. Podsumowanie sesji (po Teście)

- Tabela serii: ćwiczenie, wynik (np. 7 / 10), procent. Serie przerwane komendą „koniec” są oznaczone.
- **Pomyłki**: co było pokazane, co padło w odpowiedzi i ile razy (np. czerwony → pomarańczowy, 2×).
- Przycisk „Wróć”.
- Do zaprojektowania, czego jeszcze w aplikacji nie ma: obok każdego wyniku **poziom
  zgadywania** (kolory i kształty około 17%, litery 10%) oraz wyraźny sygnał, czy wynik
  jest istotnie lepszy od przypadku. Na przykład „4/10 mieści się w granicach zgadywania”
  albo „7/10 jest wyraźnie powyżej zgadywania”. Pokaż to uczciwie, bez przesady i bez
  zawstydzania.

### 4. Historia i postępy (część ekranu startowego albo osobny widok)

- Ostatnie serie z datą.
- Najczęstsze pomyłki ze wszystkich sesji.
- Przycisk „Wyczyść historię” z potwierdzeniem.
- Do zaprojektowania: **wykres skuteczności w czasie** dla każdego ćwiczenia, z linią
  poziomu zgadywania.

## Styl

- **Ciemny motyw.** Sesja odbywa się zwykle w przyciemnionym pokoju, a jasny interfejs
  oślepia tuż przed założeniem opaski.
- Spokojny, skupiony, bez ozdobników. Kojarzy się raczej z gabinetem i medytacją niż z grą.
  Bez grywalizacji, odznak i konfetti.
- Duża typografia, wysoki kontrast tekstu, bardzo czytelne liczby w wynikach.
- Kolory interfejsu nie mogą konkurować z kolorami bodźców. Kolor akcentu ma być jeden,
  stonowany.
- Wszystko obsługiwane z klawiatury, z poprawnymi etykietami dla czytników ekranu.

## Urządzenia

- Głównie laptop lub monitor w Chrome, w trybie pełnoekranowym podczas sesji.
- Ekrany przed sesją i po niej mają działać też na tablecie i telefonie.

## Czego nie projektujemy

- Logowania, kont ani udostępniania.
- Ekranu ustawień głosu: komunikaty są nagrane wcześniej, a głos mówi tak samo w każdej sesji.

## Oczekiwany wynik

Makiety czterech ekranów, każda w stanach:
- pustym (pierwsze uruchomienie, brak historii),
- typowym (kilka sesji w historii),
- błędu (brak mikrofonu, nieobsługiwana przeglądarka).

Do tego ekran bodźca w trzech wariantach: kolor, kształt, litera.

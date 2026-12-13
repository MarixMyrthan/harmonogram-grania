# Powiadomienia z serwera — etap backendu (nieaktywne)

Dotychczasowe lokalne przypomnienia działają niezależnie od push. W supabase/drafts znajduje się kod SQL rejestracji urządzeń i kolejki zdarzeń, przeznaczony wyłącznie do środowiska testowego. Nie jest to migracja automatyczna.

## Zaimplementowano w kodzie SQL
- RPC rejestracji urządzenia z auth.uid(), aktywnym profilem, limitem 10 instalacji i wygasaniem po 30 dniach.
- Trzy niezależne zgody: czat, JACKPOT, propozycje. Brak zgód oznacza konieczność wyrejestrowania.
- Obrót tokenu dla tej samej instalacji, odrzucanie konfliktów tokenów innych kont, brak odczytu tokenów przez klienta.
- Wyrejestrowanie własnej instalacji, usunięcie rejestracji przy blokadzie konta i kaskadowo przy usunięciu profilu.
- Szkic kolejki z deduplikacją zdarzeń i wyborem odbiorców (aktywny profil, zgoda, ważny token, bez autora wiadomości/propozycji).
- Brak treści wiadomości, nazw, notatek i kodów w kolejce. Brak wywołań sieciowych w transakcji.

## Ważne ograniczenia
Kod SQL nie był wykonywany na bazie. Triggery kolejki pozostają zakomentowane, aby nie gromadzić zdarzeń bez działającego nadawcy. Nie dodano jeszcze natywnego klienta push, poświadczeń, harmonogramu nadawcy, obsługi retry ani per-device deduplikacji wysyłek. Konflikt tokenu po zmianie konta wymaga wcześniejszego wyrejestrowania lub odnowienia tokenu. Wylogowanie bez sieci nie może natychmiast odwołać rejestracji na serwerze. Odbiorcy muszą być sprawdzani ponownie bezpośrednio przed wysyłką; nie można zagwarantować cofnięcia wiadomości już przekazanej dostawcy. Nie włączać push przed rozwiązaniem tych kwestii.

## Testy w oddzielnym projekcie Supabase
1. Wykonać oba pliki SQL na kopii schematu i testowych kontach; zweryfikować zgodność nazw tabel i typów.
2. Anon nie wykonuje RPC. Zalogowany użytkownik nie odczytuje tabel push i nie wyrejestrowuje instalacji innego użytkownika.
3. Nieaktywny profil nie rejestruje urządzenia; blokada usuwa rejestracje. Ponowna aktywacja wymaga zgody.
4. Odnowienie tokenu zastępuje poprzedni; konflikt tokenu nie przejmuje urządzenia. Limit instalacji i nieprawidłowe dane są odrzucane.
5. Zdarzenie jest kolejkowane tylko raz; odbiorcy nie obejmują autora, profili nieaktywnych, wygasłych tokenów i wyłączonych kategorii.
6. Dopiero po dodaniu nadawcy: testy awarii FCM/APNs, limitów, retry, duplikatów, usuwania starych zdarzeń i unieważnionych tokenów.

## Następny krok właściciela
Utworzyć odpowiednie aplikacje w Firebase, osobne dla obu identyfikatorów Android. Dla iOS ustalić sposób podpisania i konfigurację APNs. Poświadczenia serwisowe tylko w sekretach właściwego projektu, nigdy w kodzie ani czacie. Do czasu uzyskania konfiguracji i testowego środowiska nie instalować migracji w produkcji. Nie są wymagane klucze prywatne w rozmowie.

## Android – nadawca FCM (kod testowy, nadal nieaktywny)

Dodano `push_delivery.sql` (kolejka dostarczeń per zdarzenie i urządzenie, atomowe pobieranie z blokadą SKIP LOCKED, dzierżawa, do pięciu prób, sprzątanie) oraz `push-worker/transport.mjs` i `worker.mjs` (jednorazowy nadawca Android FCM HTTP v1). Wysyłka ponownie sprawdza aktualny token i zgody; błędy sieciowe, 429 i 5xx są ponawiane z backoff oraz Retry-After. Tylko jawny UNREGISTERED usuwa pasujący token. Powiadomienia zawierają neutralny tekst, identyfikator zdarzenia i kategorię, bez danych uczestników. Przypadek awarii między przyjęciem przez FCM a zapisaniem wyniku może prowadzić do ponownej wysyłki; tag Android ogranicza duplikaty w pasku powiadomień, nie gwarantuje exactly-once. Przed włączeniem konieczne są testy SQL, autoryzacja OAuth, harmonogram workerów, limity i obsługa wylogowania offline. Moduł nie ma publicznego endpointu i nie jest importowany przez aplikację. iOS/APNs nie jest jeszcze obsługiwany. `npm run test:mobile` obejmuje testy nadawcy z atrapą sieci. Dokumentacja API: https://firebase.google.com/docs/cloud-messaging/send/v1-api oraz https://firebase.google.com/docs/cloud-messaging/error-codes. 

## Klient Android — etap integracji, domyślnie wyłączony

Dodano most do oficjalnego API Capacitor PushNotifications, ekran trzech zgód, potwierdzanie rejestracji przez RPC, odnowienie rejestracji po 24 h przy wznowieniu i obsługę wylogowania. W zwykłej kompilacji nie ma natywnego pluginu, flagi ani połączeń z Firebase; ekran pokazuje niedostępność. Klient nie zapisuje tokenu FCM w localStorage, tylko identyfikator instalacji, właściciela, zgody i datę potwierdzenia. Rejestracja nie jest dowodem dostarczenia. Odświeżanie tokenu podczas pracy w tle i obsługa kliknięcia powiadomienia nadal wymagają testów/dopracowania.

**Nie aktywować w produkcji.** Aby wykonać osobną kompilację staging, po przeglądzie SQL i dostawcy: zainstalować przypięty @capacitor/push-notifications 8.1.2 (zatwierdzić nowy lockfile i powtórzyć audyt), dodać właściwy google-services.json do wygenerowanego android/app, wyłączyć automatyczne inicjowanie FCM przed zgodą użytkownika, zsynchronizować projekt przez cap sync android i ustawić VITE_PUSH_ANDROID_ENABLED=true tylko podczas kompilacji z adresem oddzielnego backendu testowego. Uruchomienie wymaga również konfiguracji natywnej Firebase, nadawcy, OAuth i harmonogramu. Standardowe CI celowo nie instaluje pluginu i nie włącza flagi. iOS potrzebuje odrębnego transportu APNs i konfiguracji podpisu. Dokumentacja: https://capacitorjs.com/docs/v8/apis/push-notifications .

Jeżeli odwołanie rejestracji przed wylogowaniem nie powiedzie się, klient ostrzega, że push może nadal przychodzić, i pozwala świadomie wylogować się albo anulować. Zachowuje identyfikator poprzedniej rejestracji, aby nie rejestrować innego konta bez usunięcia starej. To ograniczenie offline wymaga testów; użytkownik może wyłączyć powiadomienia w systemie. Nie przechowujemy kodów/PIN-ów. Nie instalowano SQL, nie skonfigurowano sekretów, nie wysyłano push.

## iOS — transport APNs i klient (nieaktywne)

Dodano `push_delivery_ios.sql` po wspólnej kolejce dostarczeń i `push-worker/apns.mjs`: zaufany worker Node 24, połączenie TLS HTTP/2, token ES256 z klucza P-256, buforowanie JWT przez 45 minut, jawny wybór sandbox/production, temat pl.marixmyrthan.harmonogramgrania, neutralna treść i ponawianie błędów przejściowych. Usuwanie tokenu po 410 Unregistered wymaga znacznika czasu dostawcy i nie usuwa nowszej rejestracji. Testy używają klucza efemerycznego i atrap sieci, nie wysyłają push. APNs sandbox i production muszą używać oddzielnych projektów/baz Supabase; nie mieszamy tokenów środowisk. Klient iOS korzysta z osobnej flagi VITE_PUSH_IOS_ENABLED, domyślnie wyłączonej, i oczekuje natywnego tokenu APNs. Przed aktywacją: przypięty plugin, konfiguracja AppDelegate callbacków zgodnie z dokumentacją Capacitor, uprawnienie aps-environment zgodne z profilem podpisu, oddzielny backend testowy, klucz APNs .p8 przechowywany tylko po stronie serwera, Team ID, Key ID i zatwierdzony harmonogram workera. Nie wdrażano SQL, nie podpisano IPA, nie uruchomiono połączenia z Apple. Dokumentacja: https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns oraz https://capacitorjs.com/docs/v8/apis/push-notifications .

## Testy SQL bez dostępu do produkcji

Workflow `Test inactive push SQL` uruchamia PostgreSQL 17 w jednorazowym kontenerze GitHub Actions. Używa minimalnej, syntetycznej struktury tabel zgodnej z kolumnami używanymi przez push; nie jest to pełne środowisko Supabase. Sprawdza uprawnienia, izolację rejestracji, rotację tokenu, blokadę konta, deduplikację kolejki, wybór odbiorców i dzierżawy/próby wysyłki, w tym podstawowy przypadek unieważnienia tokenu APNs. W tym środowisku testowym triggery są włączane tylko na czas testu. Dodano też blokadę wiersza profilu w RPC rejestracji, aby rejestracja nie wyprzedziła równoległego blokowania konta. Wynik CI i pełne testy na osobnym projekcie Supabase są nadal wymagane. Workflow nie używa poświadczeń produkcyjnych.

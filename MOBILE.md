# Harmonogram grania — Android i iOS

Prototyp Capacitor 8.7.1. Obie aplikacje zawierają lokalnie zbudowany interfejs React i korzystają z tej samej istniejącej bazy Supabase harmonogramu grania (nie harmonogramu spotkań). Bez migracji SQL i zmian w publikacji WWW.

## Android

Workflow Build Android APK działa po pushu na mobile. Pobierz artefakt Harmonogram-Grania-Android-debug z udanego uruchomienia, rozpakuj ZIP i zainstaluj APK. Jest to podpis debug, nie stabilny kanał aktualizacji. Android 7 (API 24) lub nowszy wg Capacitor 8; aktualny WebView zalecany. Testy na realnym telefonie wymagane.

## iPhone

Workflow Build iOS prototype działa na macOS z Xcode 26+ i CocoaPods. Buduje aplikację dla fizycznego urządzenia (iOS 15+ wg Capacitor 8) bez podpisu i pakuje ją do Harmonogram-Grania-unsigned.ipa. **Nie można zainstalować tego IPA bez podpisania i właściwego provisioning profile.** Artefakt potwierdza jedynie możliwość kompilacji, nie działanie na telefonie. Nie jest wysyłany do Apple.

Do instalacji na własnym iPhonie można zbudować z Xcode na Macu, wybrać własny Personal Team i urządzenie; darmowe profile wygasają po 7 dniach. Do dystrybucji beta dla znajomych można użyć płatnego Apple Developer Program i TestFlight, z odpowiednią konfiguracją podpisu i App Store Connect. Wersje TestFlight wygasają po 90 dniach; zewnętrzni testerzy mogą wymagać beta review. Alternatywa bez programu deweloperskiego: strona WWW dodana w Safari do ekranu początkowego (nie natywny IPA). Nie umieszczać certyfikatów, prywatnych kluczy ani profili podpisu w repozytorium.

## Kompilacja lokalna

Na gałęzi mobile skonfiguruj .env.local na podstawie .env.example (istniejący URL i publiczny klucz Supabase, nigdy service_role).

```sh
npm ci
npm run android:build
npm run android:add
npm run android:open
```

Android: Node 24, JDK 21, SDK 36. Na Macu z Xcode 26+ i CocoaPods (`brew install cocoapods`) po instalacji zależności:

```sh
npm run ios:build
npm run ios:add
npm run ios:open
```

W Xcode wybierz Team w Signing & Capabilities, urządzenie i Run. Po zmianach kodu: npm run android:sync lub npm run ios:sync. Polecenia add uruchamia się raz na lokalny projekt. Nie uruchamiać obu kompilacji WWW równolegle w tym samym katalogu (wspólne dist).

Natywne projekty są generowane automatycznie. Zatwierdzony package-lock.json obejmuje wszystkie zależności mobilne; wystarczy npm ci. Natywne zasoby są generowane skryptami.

## Testy

Logowanie istniejącym kodem gracza i PIN-em, wznowienie sesji, kalendarz, dostępność, propozycje, głosowania, czat, awatary, panel administratora, raportowanie aktywności, JACKPOT, Son Goku i pozostałe multimedia, klawiatura, obrót, bezpieczne obszary iPhone, synchronizacja po powrocie z tła. Brak push i pełnej obsługi offline w prototypie.

### Naprawa pierwszej kompilacji iOS
Swift Package Manager odrzucił binarne frameworki Capacitor i Cordova ze względu na niezgodność sum kontrolnych. Używamy wspieranej przez Capacitor alternatywy CocoaPods, budującej zależności z kodu dostarczonego przez npm; nie wyłączamy kontroli integralności ani nie podmieniamy sum kontrolnych.

## Stały podpis Android i wersjonowanie

Workflow nadal tworzy APK debug. Dodatkowo po skonfigurowaniu czterech sekretów repozytorium tworzy osobny podpisany APK release, weryfikuje jego podpis i dołącza SHA256SUMS.txt. Numer wersji jest generowany z numeru uruchomienia workflow (versionCode = 1000 + run_number, versionName = 0.1.run_number). Nie uruchamiać starych wydań jako nowych aktualizacji. Pierwszą instalację release po debug trzeba zwykle poprzedzić odinstalowaniem debug; może to usunąć lokalną sesję, ale nie konto ani dane w Supabase.

Utwórz klucz lokalnie na zaufanym komputerze z JDK (keytool). Nie przesyłaj klucza ani haseł w czacie. W PowerShell:

```powershell
keytool -genkeypair -v -keystore grania.p12 -storetype PKCS12 -keyalg RSA -keysize 3072 -validity 10000 -alias grania
[Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path .\\grania.p12))) | Set-Clipboard
```

W Settings → Secrets and variables → Actions → New repository secret dodaj:

- ANDROID_KEYSTORE_BASE64 — zawartość schowka
- ANDROID_KEYSTORE_PASSWORD — hasło magazynu
- ANDROID_KEY_ALIAS — grania
- ANDROID_KEY_PASSWORD — hasło klucza (dla PKCS12 zazwyczaj takie samo jak magazynu)

Wyczyść schowek, przechowuj zaszyfrowaną kopię klucza i hasła poza repozytorium. Utrata klucza może uniemożliwić aktualizację już zainstalowanych aplikacji. Użyj osobnego klucza dla każdego harmonogramu. Workflow nie publikuje APK w Releases automatycznie. Przed dystrybucją sprawdzić poprawność podpisu, instalację i aktualizację na telefonie.

## Bezpłatny test iPhone z Windows (AltStore Classic)

Pobierz artefakt iOS unsigned, rozpakuj ZIP. Zainstaluj AltServer według oficjalnego poradnika https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows. Podłącz iPhone, zainstaluj AltStore Classic przez AltServer, w My Apps wybierz + i wskaż IPA. Postępuj według komunikatów iOS dotyczących zaufania i trybu deweloperskiego. AltStore podpisuje aplikację własnym kontem Apple użytkownika; darmowy podpis wymaga odnowienia co 7 dni. Nie przekazuj nikomu swojego hasła Apple. Nie potwierdzono jeszcze zgodności naszego IPA z tym narzędziem na fizycznym iPhonie. W przypadku dystrybucji wielu osobom rozważ TestFlight po konfiguracji płatnego programu Apple i podpisu.

## Integracja mobilna i identyfikacja aplikacji

Dodano plugin @capacitor/app 8.0.0. Wersja Android zamyka kolejno aktywne okna i minimalizuje aplikację na ekranie głównym. Android/iOS odświeżają kalendarz, propozycje oraz otwarty czat po powrocie z tła lub odzyskaniu połączenia. Nie oznacza to obsługi offline ani powiadomień w tle.

Skrypt scripts/native-branding.py generuje własny fioletowy kalendarz z kontrolerem w natywnych zasobach po utworzeniu projektu. To wstępna ikona, bez nowego splash screena. Przy lokalnym budowaniu uruchom python scripts/native-branding.py android (lub ios na Macu) po poleceniu add. Na gałęzi mobilnej wykonaj npm ci przed kompilacją WWW lub natywną. Kompilacja iOS ustawia też marketingową wersję i build number z numeru workflow.

## Dystrybucja i sprawdzanie aktualizacji Android

Aplikacja pokazuje numer swojej wersji, stan połączenia i przycisk sprawdzania aktualizacji. Automatyczne sprawdzenie następuje po uruchomieniu oraz po wznowieniu z limitem jednego sprawdzenia na 6 godzin; nie pobiera ani nie instaluje plików automatycznie. Sprawdza publiczne GitHub Releases danego repozytorium i wyłącznie stabilne wydanie z tagiem android-vMAJOR.MINOR.PATCH i odpowiednim podpisanym plikiem APK. Android weryfikuje tożsamość podpisu podczas aktualizacji. Brak internetu oznacza brak synchronizacji, nie pełny tryb offline.

Publikacja publiczna jest domyślnie wyłączona. Po testach fizycznych i skonfigurowaniu stałego podpisu ustaw w Settings → Secrets and variables → Actions → Variables zmienną ANDROID_PUBLISH_RELEASES na true. Udana kompilacja podpisanego APK na gałęzi mobile opublikuje wydanie z sumą SHA256; bez klucza lub zmiennej nic nie jest publikowane. Ręczne cofnięcie do starszego kodu nie zastępuje testów wersji. Nie włączać tej zmiennej dla nieprzetestowanego kodu. iOS nie korzysta z mechanizmu aktualizacji Android.

## Haptyka i lokalne przypomnienia

Wibracja potwierdzająca udany zapis odpowiedzi oraz odebrany na żywo JACKPOT; przełącznik w informacjach mobilnych zapisuje ustawienie na urządzeniu. W szczegółach dnia można ustawić, zmienić albo usunąć jedno lokalne przypomnienie z własną godziną. Uprawnienie do powiadomień jest żądane dopiero na życzenie. Powiadomienie ma neutralny tekst, działa według ustawień i ograniczeń systemu, może przyjść później i nie oznacza potwierdzenia terminu przez grupę. Przypomnienie jest lokalne dla instalacji, nie synchronizuje się między telefonami i nie jest usuwane automatycznie po zmianie odpowiedzi lub wylogowaniu. Na iOS liczba oczekujących powiadomień jest ograniczona przez system. To nie jest push z Supabase. Ekrany startowe wykorzystują własny znak w bitmapach szablonu natywnego, jeśli są obecne; Android 12+ może użyć systemowego ekranu z ikoną aplikacji.

## Eksport do kalendarza i utrata połączenia

W szczegółach dnia aplikacja tworzy plik ICS w pamięci podręcznej i otwiera natywne menu udostępniania. Wybierz cały dzień albo własną godzinę i czas trwania; daty godzinowe są zapisywane w UTC. Zdarzenie jest wstępne, bez danych innych uczestników. Import zależy od aplikacji kalendarza w telefonie; nie jest to bezpośredni zapis do systemowej bazy kalendarza ani synchronizacja dwukierunkowa. Dla otwartego formularza edycja nie jest nadpisywana przez odświeżenie danych; przy wykrytym braku połączenia blokujemy zapis dostępności i wysyłkę czatu. Nie kolejkujemy zmian i nie zapisujemy prywatnych danych offline na dysku. Po zamknięciu formularza szkic przepada.

## Ochrona sesji i regresje

Natywna aplikacja używa @aparajita/capacitor-secure-storage 8.0.1 jako adaptera Supabase Auth: Android Keystore i iOS Keychain (tylko bieżące urządzenie, bez iCloud). Starsza sesja z WebView jest przenoszona po udanym odczycie/zapisie magazynu, bez awaryjnego zapisu tokenów w localStorage. Nowa instalacja usuwa wcześniejsze dane z dedykowanego prefiksu Keychain. Nie przechowujemy PIN-u użytkownika. Strona WWW pozostaje przy standardowym adapterze Supabase. Błąd magazynu może wymagać ponownego logowania. To nie jest blokada biometryczna i nie zabezpiecza przed przejęciem odblokowanego urządzenia. Testy na fizycznych urządzeniach muszą objąć migrację sesji, odświeżanie tokenu, wylogowanie i reinstalację. CI uruchamia też cztery testy kalendarza i eksportu ICS przed kompilacją.

## Opcjonalna lokalna blokada aplikacji

Domyślnie wyłączona. W informacjach mobilnych można ją włączyć/wyłączyć po potwierdzeniu tożsamości systemowym dialogiem. Po uruchomieniu i przejściu do tła aplikacja zasłania interfejs, a użytkownik odblokowuje go biometrią lub kodem telefonu. W przypadku utraty dostępu można wylogować sesję lokalną i zalogować się ponownie kodem konta oraz PIN-em. Blokada jest warstwą interfejsu na konkretnym urządzeniu, nie nowym uwierzytelnieniem Supabase ani kryptograficznym uzależnieniem tokenu od biometrii. Nie zapewnia ochrony przed zmodyfikowaną aplikacją, root/jailbreak lub gwarantowanego ukrycia systemowego zrzutu w przełączniku zadań. Nie przechowujemy wzorców biometrycznych ani kodu telefonu. Plugin @aparajita/capacitor-biometric-auth 10.0.0, kompatybilny z Capacitor 8. CI na iOS dodaje opis uprawnienia Face ID do Info.plist. Przy lokalnym budowaniu na Macu dodaj NSFaceIDUsageDescription z opisem „Potwierdzanie dostępu do harmonogramu grania.”. Wymaga testów na fizycznych urządzeniach, w tym anulowania promptu, przejść do tła, wyłączenia blokady telefonu i wylogowania.

## Własne terminy offline

Ręcznie zapisywana kopia maksymalnie 90 dni własnych odpowiedzi (wyłącznie data i status), w tym samym natywnym szyfrowanym magazynie. Ważność 24 h; odczyt tylko przy pasującym identyfikatorze lokalnej sesji. Można ją odświeżyć lub usunąć. Przy starcie bez sieci, jeśli Supabase odzyska lokalną sesję, aplikacja pokazuje kopię zamiast pustego kalendarza. Wylogowanie usuwa kopię w ramach best effort. Bez sieci nie można zweryfikować aktualnej blokady konta, a przeterminowana sesja może wymagać połączenia. Nie przechowujemy danych innych uczestników, czatu, nazw ani notatek. Brak kolejki zapisów i automatycznego pobierania prywatnych danych offline. Test fizyczny wymagany.

## Android — widżet wybranego terminu

Natywny AppWidgetProvider z własnym layoutem i mostem Capacitor. W ustawieniach mobilnych można poprosić launcher o przypięcie widżetu lub dodać go ręcznie. W szczegółach dnia wybierz „Pokaż tę datę w widżecie”. Widżet otwiera aplikację po dotknięciu i pokazuje wyłącznie ręcznie wybraną datę (nie stan grupy). Nie pobiera danych w tle i nie zawiera nazw ani notatek. Data jest celowo publiczna na ekranie głównym, również gdy aplikacja jest zablokowana. Można ją wyczyścić, a przy wylogowaniu aplikacja próbuje ją usunąć. Wersja iOS ma osobne rozszerzenie WidgetKit, opisane poniżej. Przy lokalnej kompilacji Android uruchom python scripts/android-widget.py po cap add android. Ustawienia mobilne są zwijane, aby nie zajmowały stale miejsca w kalendarzu. Wymaga testu na fizycznym telefonie i launcherze.

## Izolacja kont i synchronizacja

Interfejs kalendarza jest montowany z kluczem identyfikatora zalogowanego użytkownika. Zmiana konta usuwa poprzedni stan React, czat, otwarte okna i subskrypcje; odświeżenie tokenu tego samego konta nie przebudowuje całej aplikacji. Początkowa weryfikacja aktywnego profilu poprzedza pokazanie danych grupy. Odmowa dostępu czyści lokalną kopię i widżet w trybie best effort. Żądania miesiąca mają licznik, by spóźniona odpowiedź nie nadpisała nowszego żądania. Dodatkowy test chroni logikę wspólnych terminów. Nadal wymagane są testy zmiany konta, awarii sieci, odświeżania sesji i reakcji na blokadę konta na urządzeniu.

## Kontrole przed dystrybucją

Zobacz RELEASE-CHECKLIST.md. CI weryfikuje identyfikator i wersję APK/IPA, integralność archiwum i osadzone zasoby WWW, dodaje BUILD-INFO.json, a także raportuje rzeczywiście rozwiązany lockfile i npm audit. Automatyczna publikacja wymaga pozytywnego wyniku audytu produkcyjnych zależności npm (brak high/critical); nie jest to pełny audyt bezpieczeństwa. Poprawiono także wyścigi odświeżania profili, propozycji i dostępności oraz czyszczenie kopii offline. Nadal potrzebne są testy na urządzeniach i podpisanie wersji dystrybucyjnych.

## Aktualizacja bezpieczeństwa 2026-12-13

Raport z CI wykazał pakiet tar 7.5.24, zależność pośrednią @capacitor/cli 8.6.1. Zgłoszenia obejmują wersje do 8.0.1. Uaktualniono wszystkie główne pakiety Capacitor do 8.7.1, którego CLI deklaruje tar ^8.0.2 (poprawka producenta zamiast wymuszania niezgodnej wersji przez overrides). Zachowano Node 24, JDK 21, SDK 36 i CocoaPods na iOS. Weryfikacja nowej wersji wymaga wyników CI. Audyt obejmuje teraz także zależności narzędzi kompilacji; automatyczna publikacja pozostaje zablokowana przy high/critical lub niedostępnym raporcie. Nie zmieniono produkcyjnego backendu ani gałęzi main.

## Dalsza aktualizacja narzędzi kompilacji

Po aktualizacji Capacitor i Vite audyt obu drzew zależności wykazał zero znanych podatności. Zatwierdzono dokładny lockfile wygenerowany w CI, zweryfikowany sumą SHA-256 z raportu. Kolejne kompilacje używają wyłącznie npm ci; tymczasowy eksport lockfile został usunięty. Publikacja nadal wymaga pozytywnego aktualnego audytu i konfiguracji podpisu.

## iOS — natywny widżet WidgetKit

Kod rozszerzenia w native/ios-widget i generator scripts/ios-widget.rb instalowany po cap sync ios tworzą widżet mały i średni, most Capacitor oraz osadzone rozszerzenie pl.marixmyrthan.harmonogramgrania.widget. Do współdzielenia wyłącznie ręcznie wybranej daty potrzebna jest grupa group.pl.marixmyrthan.harmonogramgrania. Oba targety wymagają prawidłowych profili podpisu z tą grupą. CI buduje niepodpisane IPA i sprawdza obecność, identyfikator oraz wersję rozszerzenia. Nie utworzono grupy w Apple Developer ani profili podpisu. Bez grupy przyciski widżetu iOS są niedostępne. Użytkownik dodaje widżet ręcznie z galerii iOS; zmiana daty prosi WidgetKit o przeładowanie osi czasu, ale system decyduje o momencie odświeżenia. Nie ma połączenia z Supabase w rozszerzeniu. Widżet wyświetla datę również poza blokadą aplikacji; wylogowanie próbuje ją usunąć. Przy lokalnym budowaniu uruchom ruby scripts/ios-widget.rb po cap sync ios na świeżo wygenerowanym projekcie. Testy na podpisanym fizycznym iPhonie pozostają wymagane.

## Dwa warianty iOS do testów instalacyjnych

CI tworzy teraz dwa osobne niepodpisane artefakty: `Harmonogram-Grania-iOS-basic-unsigned` bez rozszerzenia WidgetKit i bez konfiguracji App Group oraz `Harmonogram-Grania-iOS-unsigned` z widżetem. Obie wersje mają ten sam identyfikator aplikacji, wersję i backend; nie są przeznaczone do równoległej instalacji. Wariant podstawowy upraszcza pierwszy test podpisywania i instalacji z Windows, ponieważ nie ma dodatkowego targetu ani grupy aplikacji. Nie gwarantuje zgodności z konkretnym narzędziem sideloadingu. Push nadal wyłączone w obu wariantach. Oba IPA wymagają podpisu. BUILD-INFO.json oznacza wariant basic albo widget. Do wyłączenia dodatkowej kompilacji podstawowej można ustawić zmienną repozytorium IOS_BUILD_BASIC=false. Nie zmieniaj identyfikatora aplikacji przy aktualizacji podpisanego wydania.

## Ochrona stałego podpisu Android

Przed pierwszym wydaniem uruchom lokalnie `scripts/setup-android-signing.ps1` z JDK i GitHub CLI. Skrypt sprawdza hasło i wylicza SHA-256 publicznego certyfikatu klucza. Zapisuje odcisk jako zmienną repozytorium `ANDROID_SIGNER_SHA256`, nie sekret. Jeśli istnieje inny zatwierdzony odcisk, odmawia podmiany klucza. CI sprawdza zgodność certyfikatu APK release z tą zmienną i zapisuje odcisk w BUILD-INFO.json; brak zmiennej lub niezgodność blokują wydanie podpisanego artefaktu. Przy konfiguracji ręcznej wyeksportuj certyfikat w formacie DER poleceniem `keytool -exportcert -keystore <plik.p12> -alias grania -file certificate.der`, wylicz SHA-256 `Get-FileHash certificate.der -Algorithm SHA256` i ustaw zmienną. Nie zmieniaj zatwierdzonego odcisku przy zwykłej aktualizacji. Klucz i hasło przechowuj lokalnie w bezpiecznej kopii. Nadal nie włączaj publikacji przed testem aktualizacji.

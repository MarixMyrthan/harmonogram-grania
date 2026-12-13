# Lista kontrolna przed wydaniem mobilnym

## Automatyczne kontrole

- Testy logiki kalendarza, eksportu ICS i ważności kopii offline.
- Budowanie TypeScript, Vite i natywnych projektów.
- Kontrola integralności ZIP/APK/IPA, identyfikatora aplikacji, numerów wersji oraz obecności lokalnej aplikacji WWW.
- Podpis i suma SHA-256 APK; BUILD-INFO.json zawiera wersję, commit, rozmiar i sumę.
- Raport npm audit dla faktycznie zainstalowanych zależności produkcyjnych oraz pełnego drzewa zależności (w tym narzędzi kompilacji) oraz rozwiązanego lockfile. Nie obejmuje audytu Gradle/CocoaPods ani testów penetracyjnych. Brak któregokolwiek raportu lub podatności high/critical blokują automatyczną publikację Androida, nie kompilację testową.

## Testy na telefonie (do wykonania przed publikacją)

| Obszar | Kryterium akceptacji |
| --- | --- |
| Logowanie | Aktywacja, logowanie PIN, ponowne uruchomienie, zmiana konta, wylogowanie |
| Synchronizacja | Zapis/edycja/usunięcie własnej odpowiedzi, równoległa strona WWW, szybka zmiana miesięcy |
| Czat i propozycje | Odbieranie na żywo, wysyłka, głosowanie, wznowienie po tle |
| Uprawnienia | Odmowa i ponowne przyznanie, blokada konta przez administratora |
| Biometria | Włączenie, anulowanie, blokada w tle, kod urządzenia, odzyskanie przez wylogowanie |
| Offline | Tryb samolotowy, zapis kopii przed odłączeniem, restart, ponowne połączenie, brak danych innego konta |
| Media | Dźwięki, wideo, JACKPOT, powrót z tła |
| System | Powrót Android, klawiatura, obrót, widżet Android, lokalne przypomnienie przy zamknięciu, eksport ICS |
| Aktualizacja | Instalacja dwóch kolejnych APK podpisanych tym samym kluczem bez utraty sesji |
| iOS | Podpisana instalacja, powyższe funkcje dostępne na iOS, Face ID, safe area |

Nie włączać ANDROID_PUBLISH_RELEASES przed testami i konfiguracją klucza. IPA z CI jest niepodpisane. Widżet iOS jest osadzany w niepodpisanym IPA; wymaga App Group i podpisu obu targetów. Push nadal wymaga konfiguracji uprawnień, dostawców i testowego wdrożenia. Produkcyjne strony i bazy nie są zmieniane w tej gałęzi.

## Pierwszy test instalacji na iOS

Na początek można użyć wariantu basic bez widżetu, aby oddzielić test logowania i głównych funkcji od konfiguracji Apple App Group. Pełny wariant WidgetKit wymaga osobnego sprawdzenia podpisu rozszerzenia oraz odświeżania daty. Nie uznawać testu basic za test widżetu. Oba IPA z CI są niepodpisane; test instalacji zależy od wybranej metody podpisywania i konta Apple. Wersja basic nie stanowi obejścia wymagania prawidłowego podpisu.

Przed pierwszą podpisaną kompilacją Android skonfiguruj cztery sekrety podpisu oraz `ANDROID_SIGNER_SHA256` za pomocą lokalnego skryptu. Zweryfikowany odcisk certyfikatu w BUILD-INFO.json musi zgadzać się między wydaniami. Nie zastępuj zagubionego klucza nowym pod tym samym identyfikatorem i nie zmieniaj odcisku tylko w celu obejścia kontroli.

## Pierwsze wydanie podpisane Android

Po zapisaniu wszystkich czterech sekretów i zmiennej ANDROID_SIGNER_SHA256 uruchom nową kompilację na gałęzi mobile. Sekrety repozytorium są odczytywane przy kolejkowaniu uruchomienia, dlatego wcześniejszy zielony workflow może zawierać tylko APK debug. W nowym uruchomieniu sprawdź, czy etapy Assemble unsigned release APK, Sign and verify release APK oraz Upload signed release APK zakończyły się sukcesem, a nie statusem skipped. Do pierwszego testu pobierz artefakt podpisany, rozpakuj ZIP, sprawdź SHA256SUMS.txt i BUILD-INFO.json. Jeżeli wcześniej zainstalowano wersję debug z innym podpisem, odinstalowanie jej może wyczyścić lokalne dane i sesję. Nie włączaj automatycznej publikacji przed pomyślną instalacją i testem aktualizacji. Nie przesyłaj plików .p12 ani haseł w zgłoszeniach lub wiadomościach.

## Test pierwszej aktualizacji z GitHub Releases

Po pierwszej instalacji podpisanej aplikacji właściciel włączył publikację Android (ANDROID_PUBLISH_RELEASES=true). Nowa kompilacja na mobile jest przeznaczona do testu aktualizacji. Publikacja nastąpi tylko po pozytywnej weryfikacji podpisu, pakietu i audytu npm. W zainstalowanej aplikacji otwórz ustawienia mobilne i wybierz „Sprawdź aktualizacje”, przejdź do GitHub Releases, pobierz podpisany APK i zainstaluj go bez odinstalowywania poprzedniej wersji. Potwierdź zachowanie sesji, ustawień i nowego numeru wersji. W razie błędu podpisu nie odinstalowuj aplikacji w celu obejścia problemu. Powiadomienia push pozostają wyłączone. Pierwszy test aktualizacji nie zastępuje pozostałych testów urządzenia.

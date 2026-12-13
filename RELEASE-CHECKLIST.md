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

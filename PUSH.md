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

# Harmonogram grania — aplikacja internetowa na iPhone'a

W Safari otwórz https://marixmyrthan.github.io/harmonogram-grania/ → Udostępnij → Dodaj do ekranu początkowego → Otwórz jako aplikację internetową (jeśli opcja jest dostępna) → Dodaj. Uruchom ikonę Granie i zaloguj się kodem oraz PIN-em.

PWA korzysta z istniejącej strony i bazy Supabase. Zachowuje kalendarz, czat, głosowania, profil, administrację i ekran niedostępności. Po wznowieniu z tła pobiera aktualne dane. Manifest i ikony są generowane/publikowane ze stroną. Nie wymaga Apple Developer, IPA, certyfikatów ani sklepu.

Brak biometrii, eksportu ICS, haptyki, widżetów, push i funkcji offline. Nie ma service workera ani własnego cache terminów. Sesja korzysta ze zwykłego magazynu przeglądarki, nie Keychain; iOS może usunąć dane witryny. Nowy kod ładuje się przy ponownym wczytaniu strony, nie wymuszamy restartu podczas edycji. Nie ma gwarancji odświeżenia kodu przy samym wznowieniu aplikacji z tła.

`npm run build` generuje ikony przed kompilacją. `node --test tests/pwa-build.test.mjs` sprawdza pakiet przed publikacją. Test fizyczny: instalacja, logowanie i wznowienie, zapis dostępności, czat, głosowanie, multimedia, orientacja, awaria sieci. Nie zmieniono APK ani bazy danych.

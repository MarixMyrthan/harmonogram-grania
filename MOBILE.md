# Harmonogram grania — Android i iOS

Prototyp Capacitor 8.6.1. Obie aplikacje zawierają lokalnie zbudowany interfejs React i korzystają z tej samej istniejącej bazy Supabase harmonogramu grania (nie harmonogramu spotkań). Bez migracji SQL i zmian w publikacji WWW.

## Android

Workflow Build Android APK działa po pushu na mobile. Pobierz artefakt Harmonogram-Grania-Android-debug z udanego uruchomienia, rozpakuj ZIP i zainstaluj APK. Jest to podpis debug, nie stabilny kanał aktualizacji. Android 7 (API 24) lub nowszy wg Capacitor 8; aktualny WebView zalecany. Testy na realnym telefonie wymagane.

## iPhone

Workflow Build iOS prototype działa na macOS z Xcode 26+ i CocoaPods. Buduje aplikację dla fizycznego urządzenia (iOS 15+ wg Capacitor 8) bez podpisu i pakuje ją do Harmonogram-Grania-unsigned.ipa. **Nie można zainstalować tego IPA bez podpisania i właściwego provisioning profile.** Artefakt potwierdza jedynie możliwość kompilacji, nie działanie na telefonie. Nie jest wysyłany do Apple.

Do instalacji na własnym iPhonie można zbudować z Xcode na Macu, wybrać własny Personal Team i urządzenie; darmowe profile wygasają po 7 dniach. Do dystrybucji beta dla znajomych można użyć płatnego Apple Developer Program i TestFlight, z odpowiednią konfiguracją podpisu i App Store Connect. Wersje TestFlight wygasają po 90 dniach; zewnętrzni testerzy mogą wymagać beta review. Alternatywa bez programu deweloperskiego: strona WWW dodana w Safari do ekranu początkowego (nie natywny IPA). Nie umieszczać certyfikatów, prywatnych kluczy ani profili podpisu w repozytorium.

## Kompilacja lokalna

Na gałęzi mobile skonfiguruj .env.local na podstawie .env.example (istniejący URL i publiczny klucz Supabase, nigdy service_role).

```sh
npm ci
npm run mobile:deps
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

Na etapie prototypu natywne projekty są generowane automatycznie, a polecenie mobile:deps modyfikuje lokalne package.json i package-lock.json. Przed produkcją zatwierdzić natywne projekty i nowy lockfile, ustalić podpisy i numerację wersji.

## Testy

Logowanie istniejącym kodem gracza i PIN-em, wznowienie sesji, kalendarz, dostępność, propozycje, głosowania, czat, awatary, panel administratora, raportowanie aktywności, JACKPOT, Son Goku i pozostałe multimedia, klawiatura, obrót, bezpieczne obszary iPhone, synchronizacja po powrocie z tła. Brak push i pełnej obsługi offline w prototypie.

### Naprawa pierwszej kompilacji iOS
Swift Package Manager odrzucił binarne frameworki Capacitor i Cordova ze względu na niezgodność sum kontrolnych. Używamy wspieranej przez Capacitor alternatywy CocoaPods, budującej zależności z kodu dostarczonego przez npm; nie wyłączamy kontroli integralności ani nie podmieniamy sum kontrolnych.

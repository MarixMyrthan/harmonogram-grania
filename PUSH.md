# Powiadomienia z serwera — plan wdrożenia (nieaktywne)

Lokalne przypomnienia są już oddzielną funkcją. Do push potrzebny jest odrębny projekt Firebase lub odpowiednia aplikacja w istniejącym projekcie, zgodna z applicationId. Android używa FCM HTTP v1. iOS wymaga konfiguracji APNs, podpisu i odpowiedniego entitlementu. Nie należy dodawać google-services.json ani kluczy serwisowych bez sprawdzenia projektu; nigdy nie umieszczać prywatnych kluczy w repozytorium lub aplikacji.

## Backend i bezpieczeństwo

- Klient prosi o zgodę dopiero po włączeniu powiadomień. Rejestracja i usuwanie tokenu poprzez uwierzytelnioną Edge Function, z weryfikacją sesji i aktywności profilu; user_id pochodzi z sesji, nie z payloadu.
- Tokeny w tabeli dostępnej wyłącznie dla roli serwisowej, jeden token przypisany do jednego urządzenia/użytkownika. Przy wylogowaniu usunąć rejestrację, przy rotacji tokenu wymienić, przy trwałym błędzie dostarczenia usunąć.
- Zdarzenia JACKPOT, wiadomości i propozycje pochodzą z bazy; serwer filtruje aktywnych uczestników, ustawienia odbiorców i pomija autora wiadomości. Używać kolejki/outbox i unikalnego identyfikatora zdarzenia, nie wywoływać sieci bezpośrednio w transakcji.
- Neutralne treści na ekranie blokady domyślnie, żadnych PIN-ów, kodów, nazw, notatek ani treści wiadomości. Nie zapisywać tokenów w logach. Żadnego publicznego endpointu wysyłającego push.
- Przed wdrożeniem sprawdzić RLS, wygaszanie tokenów, limity, retry z backoff, brak dostarczania po blokadzie konta, duplikaty oraz izolację obu harmonogramów.

Szkic SQL w supabase/drafts nie jest migracją wykonywaną przez Supabase CLI. Nie został wdrożony. Nie ma jeszcze rejestracji klienta ani nadawcy, ponieważ wymaga to konfiguracji dostawców i testów.

## Następny krok wymagający właściciela

Ustalić projekty Firebase i dostęp do Apple Developer (dla iOS), utworzyć aplikacje dla istniejących identyfikatorów i skonfigurować prywatne poświadczenia wyłącznie w odpowiednich sekretach. Nie wysyłać kluczy w czacie. Następnie wdrożyć i przetestować funkcje serwerowe oraz migrację w środowisku testowym, zanim zostanie włączone wysyłanie do użytkowników.

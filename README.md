# German Providers for Nuvio

Gefiltertes Provider-Paket mit ausschließlich deutschen Film- und Serienangeboten aus der gewünschten Liste.

## Manifest URL

Nach dem Upload auf GitHub:

```text
[https://raw.githubusercontent.com/<GITHUB-BENUTZER>/<REPOSITORY>/main/manifest.json](https://raw.githubusercontent.com/Chriskey23/nuvio-german-selected/refs/heads/main/manifest.json)
```

## Enthaltene Provider

- AniWorld
- SerienStream
- Einschalten
- FilmPalast
- KinoGer
- KinoKing
- Moflix
- MegaKino
- Xcine

Nicht enthalten sind Anbieter, für die keine funktionsfähige Implementierung in der verwendeten Vorlage verfügbar war.

## Installation

1. GitHub-Repository anlegen und den Inhalt dieses Ordners hochladen.
2. In Nuvio die rohe `manifest.json`-URL einfügen.

## Hinweise

- Die Provider-Abfrage läuft über TMDB-Titelinformationen.
- Domains können sich ändern; MegaKino und Xcine sind in den Implementierungen auf die angegebenen Wunsch-Domains aktualisiert.

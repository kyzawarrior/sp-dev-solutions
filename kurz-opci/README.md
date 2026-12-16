# Kurz obchodování s opcemi

Interaktivní kurz opcí v češtině pro mobil. Deset krátkých lekcí (každá 15–30 minut) jako stanice na mapě metra,
v každé lekci grafy a kalkulačky, které si sám vyzkoušíš, a na konci lekce **mini-test z 5 otázek**
(4 správně = lekce splněna a odemkne se další). Postup se ukládá.

> Vzdělávací kurz, ne investiční doporučení. Obchodování s opcemi je rizikové a můžeš přijít o vložené peníze.

## Obsah kurzu

| Část | Lekce |
|---|---|
| A — Základy | 1. Co je opce · 2. Kupní opce (call) · 3. Prodejní opce (put) |
| B — Cena opce | 4. Z čeho se skládá cena opce · 5. Řecká písmena · 6. Volatilita |
| C — Strategie a praxe | 7. Prodej opcí · 8. Vertikální spready · 9. Neutrální a volatilitní strategie · 10. Obchodování v praxi a řízení rizika |

Navíc: **závěrečný test** (20 otázek ze všech lekcí), **procvičování** otázek, ve kterých jsi chyboval,
**laboratoř** (výplatní diagramy 15 strategií, kalkulačka ceny opce a řeckých písmen, scénáře „co když“,
opční řetězec, očekávaný pohyb, krytý call / cash-secured put, velikost pozice) a **slovníček** pojmů.

## Jak kurz pustit na telefonu

### 1. Odkaz na claude.ai (nejjednodušší)
Otevři v aplikaci Claude nebo v prohlížeči telefonu artefakt https://claude.ai/artifact/Avj33S96UcJ9PLRaFVTj2c
(je soukromý, vidí ho jen jeho vlastník). Postup se ukládá k účtu Claude, takže můžeš pokračovat na telefonu i na počítači.

### 2. Jako aplikace na ploše (GitHub Pages nebo jiný web)
Kurz je hotový statický web: `index.html` a složky vedle něj. Když ho zveřejníš (např. GitHub Pages: *Settings → Pages →
Deploy from a branch* → `main` / `(root)`; u soukromého repozitáře to vyžaduje placený účet GitHub),
otevři adresu webu v telefonu a zvol **Přidat na plochu**
(Safari: Sdílet → Přidat na plochu; Chrome: ⋮ → Přidat na plochu / Instalovat). Po prvním otevření kurz
funguje i **offline**. Postup se ukládá v telefonu.

### 3. Jeden offline soubor
`offline/kurz-opci.html` obsahuje celý kurz v jediném souboru. Pošli si ho do telefonu a otevři v prohlížeči
(nejlépe funguje na Androidu v Chrome). Na iPhonu soubor z aplikace Soubory JavaScript nespustí — použij odkaz (1) nebo (2).

### 4. Z vlastního počítače přes Wi-Fi
Ve složce s `index.html`:
```bash
python3 -m http.server 8000
```
V telefonu (ve stejné Wi-Fi) otevři `http://<IP-adresa-počítače>:8000/`.

## Ukládání postupu

- Postup (přečtené kroky, vyzkoušené prvky, výsledky testů, chybné odpovědi) se ukládá v prohlížeči zařízení.
- V artefaktu na claude.ai se navíc synchronizuje s tvým účtem.
- V **Nastavení** můžeš postup exportovat (zkopírovat) a na jiném zařízení importovat, případně vše vynulovat.

## Pro vývojáře

Bez build kroku a bez závislostí: klasické skripty (`<script src>`) nad jmenným prostorem `window.Kurz`,
funguje i z `file://`.

| Soubor | Účel |
|---|---|
| `docs/SPEC.md` | technická specifikace (kontrakt mezi enginem, widgety a obsahem) |
| `docs/CURRICULUM.md` | osnova kurzu pro autory obsahu |
| `js/core/base.js` | jmenný prostor, české formátování čísel, DOM pomocníci, seedovaný RNG |
| `js/shared/bs.js`, `pnl.js` | Black–Scholes + řecká písmena, zisk/ztráta opčních pozic |
| `js/shared/chart.js`, `controls.js`, `js/widgets/*` | interaktivní widgety |
| `js/content/*` | lekce, kvízy a slovníček |
| `js/core/*` | aplikace: obrazovky, kvízy, ukládání a synchronizace postupu |

```bash
node tools/test-shared.mjs          # testy matematiky opcí
node tools/validate-content.mjs     # kontrola obsahu lekcí a kvízů
node tools/build-single.mjs         # sestaví offline/kurz-opci.html
```

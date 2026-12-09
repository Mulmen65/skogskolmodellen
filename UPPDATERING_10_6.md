# Uppdatering 2026-12-09: Skogskolmodellen 10.6

Den aktiva motorn är version **10.6** (`modell/skogsmotor_10_6.js`, `Skogskolmodellen_v10_6.py` och `webbmodell.html`). `Skogskolmodellen_v10_5.py` och `Skogskolmodellen_v10_4.py` är bakåtkompatibla ingångar till 10.6.

## Ändring

Omräkningen från stamvolym till kol för **bok** var för hög. Två parametrar i `SPECIES_PARAMS.beech` är ändrade:

| Parameter | 10.5 | 10.6 |
|---|---|---|
| BEF (ovanjordisk biomassa / stam) | 1,45 | 1,25 |
| Rotandel (rot / ovanjordisk) | 0,25 | 0,20 |
| Kol per m³sk, helträd | 0,51 t C (1,86 t CO₂) | 0,42 t C (1,54 t CO₂) |

Densitet (0,56 t/m³) och kolhalt (0,5) är oförändrade. Tillväxtprofilen, avgången och markmodulen är oförändrade.

Underlag: Synek m.fl. (2025) använder BCEF 0,699 t torrsubstans per m³ och rot/skott 0,23 för bok i Centraleuropa. Med densiteten 0,56 motsvarar BCEF 0,699 en BEF på cirka 1,25. Med deras faktorer motsvarar 580 m³/ha i en orörd bokskog i jämvikt 244 t C/ha, alltså cirka 1,54 t CO₂ per m³, samma nivå som 10.6. Skovsgaard & Nord-Larsen (2012) har danska biomassafunktioner för bok som kan användas för en noggrannare kontroll mot diameter och höjd.

- Synek, Cienciala & Kubišta (2025). Carbon storage and climate mitigation effect in Central European forestry – To be managed, or left unmanaged? J. For. Sci. 71: 149–158. https://jfs.agriculturejournals.cz/pdfs/jfs/2025/03/01.pdf
- Skovsgaard & Nord-Larsen (2012). Biomass, basic density and biomass expansion factor functions for European beech (Fagus sylvatica L.) in Denmark. Eur. J. For. Res. 131. https://doi.org/10.1007/s10342-011-0575-4

## Effekt

Bok, bonitet 7 m³sk/ha/år, fri utveckling, ny skog på öppen mark i södra Sverige:

| | 10.5 | 10.6 |
|---|---|---|
| Levande biomassa efter 50 år | 446 t CO₂/ha | 369 t CO₂/ha |
| Levande biomassa efter 80 år | 721 t CO₂/ha | 596 t CO₂/ha |
| Levande biomassa efter 150 år | 965 t CO₂/ha | 798 t CO₂/ha |
| Netto efter 80 år (alla pooler) | 885 t CO₂/ha | 749 t CO₂/ha |

Blandskog (gran/bok) använder bokens faktorer för sin bokandel och sjunker också något (50 % bok, bonitet 7, 80 år: 744 → 677 t CO₂/ha). Gran, tall, barrblandskog och ek är oförändrade. Standardscenariot (gran) ger samma resultat som tidigare, 1 001,54 tCO₂/ha.

Tre av de 40 referenskontrollerna ändras, alla med gran/bok som proxy för Lagergren & Jönsson (2017): T18 (45,1 → 43,3 tC/ha), T19 (8,2 → 11,4 tC/ha) och T20 (48,4 → 53,1 tC/ha). T20 går från "Känsligt tecken" till "Avvikande tecken", eftersom scenariospannet inte längre omfattar noll. Nya regressionsvärden finns i `tests/referenskontroll_10_6.json`; `referenskontroll_10_5.json` sparas som historik.

Resultaten i `analys/resultat/` gäller gran och barrblandskog och påverkas inte av ändringen. De har inte körts om.

## Kvarstående brist för bok

Bok får samma åldersprofil för tillväxten som Götalands genomsnitt (topp kring 30 år), och tidsskalan är 1 eftersom `siteIndex()` saknar tabell för bok. Bok kulminerar i verkligheten senare. Det påverkar tidsprofilen mer än nivån efter 80–100 år och är inte ändrat i 10.6. En bokspecifik profil bör kalibreras mot Carbonniers produktionstabeller för bok (1971) innan den införs.

## Verifiering

```bash
python -m unittest discover -s tests -p test_model.py
node tests/test_science.js
```

Motorfilen `modell/skogsmotor_10_6.js` och `modell/osakerhet.js` ska vara byte för byte identiska med kopiorna i Malmo_kolkarta.

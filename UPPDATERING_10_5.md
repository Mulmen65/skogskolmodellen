# Uppdatering 2026-12-08: Skogskolmodellen 10.5

## Standardvärden uppdaterade 2026-12-08

Förädlingsvinst är **0 %** som standard i motorn, den fristående webbmodellen, Python, Streamlit och Malmö kolkarta. Osäkerhetskörningarna håller också värdet vid noll när förädlingsvinsten är avstängd. Ett uttryckligen valt högre värde bevaras, även i inlästa scenariofiler. Det finns inget automatiskt påslag för bok eller andra trädslag. Streamlit-utgåvan är 10.5-streamlit.2.

Detta ändrar grundfallets resultat. Återställ standardvärden i en befintlig session för att ersätta ett tidigare valt värde. Historiska körningar i `analys/resultat/` har egna sparade indata och beskriver den tidigare analysen; de ändras inte retroaktivt. Kör analysskriptet igen för resultat med de nya förvalen.

Den aktiva motorn är version **10.5**. Den äldre filen `Skogskolmodellen_v10_4.py` är en bakåtkompatibel ingång till `Skogskolmodellen_v10_5.py`.

## Genomförda ändringar

- Symmetriska markbakgrundsflöden för samma befintliga skog i projekt och referens. Inga extra generella markkolbonusar efter år 100 på befintlig mineraljord.
- Exakt förstaordningsavklingning av nya och historiska produktlager enligt IPCC 2019, ekvation 12.2, med jämnt årligt inflöde. Korta halveringstider ger inte negativa lager.
- Systemgränsen Ekosystem utesluter stomvirke; produktgränser kan inkludera det.
- Ny indata för fri utveckling i skogsreferensen. Använd samma skyddade andel när ren skötseleffekt efterfrågas.
- Separat NEP-proxy: ekosystemets årliga lagerförändring plus exporterad C. Den ersätter inte direkt mätt NEE och inkluderar inte alla laterala flöden.
- Reproducerbar flerparameteranalys och externa fält-/försökskontroller i menyn **Osäkerhet och försök**. Alla dragningar och antaganden kan laddas ned.

## Vad analysen visar

Kvantilerna bygger på bedömda likformiga parameterintervall, inte på en skattad empirisk felfördelning. P05–P95 är därför **inte** ett statistiskt konfidensintervall eller en garanti om 90 procents täckning. Projekt och referens får samma dragna bakgrundsparametrar. Ett nolltest av identiska scenarier ska ge noll även när jordtyp och skötsel ändras.

Fältmätningarna i Grelle m.fl. (2023), tabell 1, ger två biomassakontroller med ofullständig artmatchning. Skyttorps tallfall underskattas tydligt. Markberedningsförsöken i Hagfors och Nissafors (Strömgren m.fl., 2026) visar cirka 50 procent större trädkollager efter harvning; motorn saknar separat markberedningsrespons. Roth m.fl. (2023) kan inte kvantitativt matchas mot SOC 0–50 cm eftersom provdjupet är ett annat. Inga av dessa utfall har använts för att trimma nya förval. Avvikelserna redovisas, de döljs inte genom att kalla proxyjämförelser godkända.

Faktorn 1,06 och humusförlusten 15 procent är kvar som tydligt markerade äldre scenariovärden. Varken dem eller försöksavvikelserna ska tolkas som generella svenska konstanter. Intensiv tillväxt innehåller fortfarande ingen full gödslings-LCA och torvhydrologi, framtida klimat och skadegörare behöver särskild analys.

## Körning och verifiering

Starta appen med `streamlit run streamlit_app.py`. Node.js installeras via befintliga requirements. Fristående webbmodell: `webbmodell.html`. Flerparameteranalysen körs i Streamlit; webbfilen har de nya indatafälten och den rättade motorn.

```bash
node tests/test_science.js
python -m unittest discover -s tests -v
node analys/kor_analys.js 256
```

Resultat, försöksunderlag och parameterintervall finns i `analys/resultat/`. Beräkningarna använder frö 20261208. De 40 äldre referenskontrollerna är diagnostik mot publicerade resultat, inklusive andra modeller; de är inte 40 oberoende fältförsök. Ursprungliga 10.4-kontroller sparas separat, nya regressionstal i `tests/referenskontroll_10_5.json`. `engine_hashes.json` beskriver de aktiva filerna.

## Källor

- Grelle m.fl. (2023). From source to sink – recovery of the carbon balance in young forests. https://doi.org/10.1016/j.agrformet.2022.109290
- Strömgren m.fl. (2026). No effect on soil C stock, but increased tree C stock 17 years after site preparation. https://doi.org/10.1016/j.foreco.2026.123745
- Roth m.fl. (2023). Harvesting methods and soil carbon in boreal Scots pine forests. https://doi.org/10.1016/j.foreco.2023.121144
- IPCC (2019), volym 4, kapitel 12. https://www.ipcc-nggip.iges.or.jp/public/2019rf/pdf/4_Volume4/19R_V4_Ch12_HarvestedWoodProducts.pdf

Källor har kontrollerats 2026-12-08. Fullständiga avgränsningar finns i försöksregistret. Nya Python-, JavaScript- och HTML-kopior ska uppdateras tillsammans; regressionstesterna kontrollerar överensstämmelsen.

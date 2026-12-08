# Reproducerbar analys 2026-12-08

Kör `node analys/kor_analys.js 256`. Frö: 20261208. Registret skiljer fältmätningar med art-/åldersproxy från genomförda markberedningsförsök där modellen saknar behandlingens respons. Ingen ny parameter har kalibrerats till kontrollutfallen.

`resultat/sammanfattning.csv` visar 256-körningarnas antagandebaserade kvantiler i tCO2/ha. `forsok.csv` visar observerat och simulerat samt jämförbarhet. `malmo_kolforrad.json` visar kolförrådets oberoende respektive samvarierande stressintervall. Arealosäkerhet och saknade processer ingår inte i skogskvantilerna.

Fältavvikelserna i `forsok.json` är inte en skattad generell felfördelning. Osäkerhetskörningarna löser därför inte bristen på trädslags-/markberednings-/klimatspecifika processer. Alla antaganden, dragningar och enparametertester finns i respektive scenario-JSON.

Efter uppdateringen av standardvärden 2026-12-08 är förädlingsvinst 0 %. De tidigare sparade körningarna i resultatmappen behåller sina dokumenterade indata. Kör kommandot ovan igen för en ny analys med aktuella förval; ett uttryckligt påslag i ett eget scenario bevaras.

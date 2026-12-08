/* Kör: node analys/kor_analys.js 256. Resultat skrivs till analys/resultat/. */
const fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),F=require('../modell/skogsmotor_10_5.js'),A=require('../modell/osakerhet.js');
const n=Number(process.argv[2]||256),out=path.join(__dirname,'resultat');fs.mkdirSync(out,{recursive:true});
const profiles=[
 {id:'beskogning_G24',inputs:{projectName:'Beskogning G24 på åker',projectType:'new',currentLandUse:'cropland',analysisYears:200}},
 {id:'landskap_CCF_RF',inputs:{projectName:'Hyggesfritt mot RF',projectType:'landscape',currentLandUse:'forest',projectSpecies:'conifers',projectProductivityMethod:'bonitet',projectProductivityValue:8.8,projectForestScenario:'continuous',referenceScenario:'conventionalForest',analysisYears:200}},
 {id:'landskap_lika_skydd',inputs:{projectName:'Mix mot RF med lika skydd',projectType:'landscape',currentLandUse:'forest',projectSpecies:'conifers',projectProductivityMethod:'bonitet',projectProductivityValue:8.8,projectForestScenario:'mix',referenceScenario:'conventionalForest',referenceProtectedShare:.2,analysisYears:75}},
];
const exp=A.experimentChecks(F);
fs.writeFileSync(path.join(out,'forsok.json'),JSON.stringify(exp,null,2));
function csv(filename,rows){if(!rows.length)return;const keys=Object.keys(rows[0]),esc=x=>'"'+String(x??'').replace(/"/g,'""')+'"';fs.writeFileSync(path.join(out,filename),'\uFEFF'+[keys,...rows.map(r=>keys.map(k=>r[k]))].map(r=>r.map(esc).join(';')).join('\n')+'\n');}
csv('forsok.csv',exp.records.map(r=>({id:r.id,site:r.site||'',evidence:r.evidence,metric:r.metric,observed:r.observed,predicted:r.predicted,error:r.error??'',status:r.status,limitation:r.limitation,source:r.source})));
const malmo=fs.existsSync(path.join(root,'data/rutnat.json'))?root:path.resolve(root,'../Malmo_kolkarta-main');
let stock=null;
if(fs.existsSync(path.join(malmo,'data/rutnat.json'))){
 const R=JSON.parse(fs.readFileSync(path.join(malmo,'data/rutnat.json'))),D=JSON.parse(fs.readFileSync(path.join(malmo,'data/deso.geojson')));
 const x={soc:0,dom:0,bio:0,klass:{},ha:0};
 D.features.forEach(f=>{const p=f.properties;x.ha+=p.ha;x.soc+=p.soc_tC;x.dom+=p.dom_tC;x.bio+=p.bio_tC[R.standardmask];Object.entries(p.soc_klass_tC).forEach(([k,v])=>x.klass[k]=(x.klass[k]||0)+v);});x.mark=x.soc+x.dom;x.tot=x.mark+x.bio;
 const html=fs.readFileSync(path.join(malmo,'index.html'),'utf8'),code=html.match(/function intervall\(x,skala[^]*?\n\}/)[0];
 const fn=new Function('R','S',code+';return intervall;')(R,{mask:R.standardmask});
 stock={unit:'tC',inputs:x,independent:fn(x,'stad'),fullyCorrelated:fn(x,'stad',true),note:'Summering av publicerade DeSO-tal, avrundade; areal är karterad landyta. Bedömda intervall, ingen empirisk konfidens.'};
 fs.writeFileSync(path.join(out,'malmo_kolforrad.json'),JSON.stringify(stock,null,2));
 // Ett verkligt kartanknutet startvärde från SLU-klassen åker, inte ett generiskt 80-värde.
 profiles.push({id:'malmo_aker_G24',inputs:{projectName:'Malmö åkermark G24, illustrativ beskogning',projectType:'new',currentLandUse:'cropland',initialSoc0to50:R.soc_klasser.find(x=>x.id==='aker').varde,initialDom:2,analysisYears:200}});
}
const summary=[],detail={};
for(const p of profiles){
 const start=Date.now(),a=A.analyse(F,p.inputs,{samples:n,seed:20261208});
 fs.writeFileSync(path.join(out,p.id+'.json'),JSON.stringify(a,null,2));
 csv(p.id+'_kvantiler.csv',a.rows);
 for(const y of [20,50,75,100,150,200].filter(y=>y<=a.inputs.analysisYears)){
  const r=a.rows[y];summary.push({scenario:p.id,years:y,base:r.base,p05:r.netP05,median:r.netP50,p95:r.netP95,unit:'tCO2/ha',samples:n,seed:a.seed});
 }
 detail[p.id]={summary:a.summary,sensitivity:a.sensitivity,parameters:a.parameters};
 console.log(p.id,JSON.stringify(a.summary),'ms',Date.now()-start);
}
csv('sammanfattning.csv',summary);
fs.writeFileSync(path.join(out,'sammanfattning.json'),JSON.stringify({engine:F.MODEL_VERSION,samples:n,seed:20261208,note:A.NOTE,summary,detail,experiments:exp,malmoStock:stock},null,2));
console.log('Analysfiler sparade i',out);

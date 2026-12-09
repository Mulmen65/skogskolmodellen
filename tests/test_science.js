/* Oberoende invariansprov för 10.6, kör node tests/test_science.js. */
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const F=require('../modell/skogsmotor_10_6.js'),A=require('../modell/osakerhet.js');
let n=0;function test(name,fn){fn();n++;console.log('ok '+name);}
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
test('Förädlingsvinst är avstängd i alla standardindata',()=>{
 const defaults=JSON.parse(fs.readFileSync(path.join(__dirname,'../standardscenario.json')));
 const schema=JSON.parse(fs.readFileSync(path.join(__dirname,'../input_schema.json')));
 assert.equal(F.DEFAULT_INPUTS.breedingGain,0);
 assert.equal(defaults.breedingGain,0);
 assert.equal(schema.fields.find(x=>x.key==='breedingGain').default,0);
 for(const projectSpecies of Object.keys(F.SPECIES_LABELS)){
  const raw={projectSpecies,projectForestScenario:'natural',analysisYears:100};
  const implicit=F.simulate(raw),off=F.simulate({...raw,breedingGain:0});
  assert.equal(implicit.inputs.breedingGain,0);
  close(implicit.summary.grossCumulativeCo2PerHa,off.summary.grossCumulativeCo2PerHa);
 }
});
test('Aktivt valt påslag bevaras och påverkar ny bok utan avverkning',()=>{
 const raw={projectSpecies:'beech',projectProductivityMethod:'bonitet',projectProductivityValue:7,projectForestScenario:'natural',analysisYears:100,includeSoilDom:false};
 const off=F.simulate(raw),on=F.simulate({...raw,breedingGain:.2});
 assert.equal(on.inputs.breedingGain,.2);
 close(on.rows[100].projectLiveC,off.rows[100].projectLiveC*1.2);
 close(on.summary.projectMeanHarvestM3,0);
});
test('Osäkerhetsanalysen återaktiverar inte avstängd förädling',()=>{
 const raw={projectSpecies:'beech',projectForestScenario:'natural',analysisYears:30};
 const a=A.analyse(F,raw,{samples:8,seed:42});
 const p=a.parameters.find(x=>x.key==='breedingGain');
 assert.equal(p.low,0);assert.equal(p.high,0);
 assert.ok(a.draws.every(x=>x.parameters.breedingGain===0));
 const b=A.analyse(F,{...raw,breedingGain:.2},{samples:8,seed:42});
 assert.equal(b.inputs.breedingGain,.2);
 assert.ok(b.draws.some(x=>x.parameters.breedingGain>0));
});
test('Exakt halveringstid och massbalans',()=>{
 for(const hl of [.5,2,35,100]){
  const first=F.fodStep(100,0,hl);assert.ok(first.stock>=0);close(first.stock+first.discarded,100);
 }
 close(F.fodStep(100,0,.5).stock,25);
 let c=100;for(let j=0;j<2;j++)c=F.fodStep(c,0,2).stock;close(c,50);
 // Konstant inflöde i stationärt lager: C=I/k.
 const stock=10*35/Math.LN2;close(F.fodStep(stock,10,35).stock,stock);
});
for(const soilType of ['mineral','organic'])for(const scenario of ['natural','conventional','continuous','extended','intensive'])
 test('Identiska scenarier ger noll: '+soilType+' '+scenario,()=>{
  const r=F.simulate({projectType:'existing',projectStartAge:40,referenceStartAge:40,initialLiveC:100,currentLandUse:'forest',referenceScenario:'conventionalForest',projectForestScenario:scenario,referenceForestScenario:scenario,soilType,analysisYears:200,systemBoundary:'substitution'});
  r.rows.forEach(x=>close(x.netCumulativeCo2,0));
 });
test('Ekosystem utesluter stomlager, produktgräns tar med det',()=>{
 const base={projectType:'existing',projectStartAge:70,initialLiveC:100,currentLandUse:'forest',projectForestScenario:'conventional',referenceScenario:'noChange',thinningCount:0,includeSoilDom:false,analysisYears:10,structuralShareProject:.2};
 close(F.simulate({...base,includeStructural:true}).summary.netCumulativeCo2PerHa,F.simulate({...base,includeStructural:false}).summary.netCumulativeCo2PerHa);
 const h=F.simulate({...base,systemBoundary:'hwp',includeStructural:true});assert.ok(h.summary.structural.projectStockCo2PerHa>0);
});
test('Kort produktliv ger aldrig negativa lager',()=>{
 const r=F.simulate({projectType:'existing',projectStartAge:70,initialLiveC:100,projectForestScenario:'conventional',hwpHalfLifePaper:.5,analysisYears:100});
 r.rows.forEach(x=>assert.ok(x.projectHwpPaperC>=0));
});
test('Samma skyddade referens ger noll vid samma mix',()=>{
 const r=F.simulate({projectType:'landscape',currentLandUse:'forest',projectForestScenario:'mix',mixNatural:.2,mixConventional:.8,mixContinuous:0,referenceScenario:'conventionalForest',referenceProtectedShare:.2,analysisYears:75});
 r.rows.forEach(x=>close(x.netCumulativeCo2,0));
});
test('NEP-proxyn återlägger export och är oberoende av produktgräns',()=>{
 const inp={projectType:'existing',currentLandUse:'forest',projectStartAge:70,initialLiveC:100,projectForestScenario:'conventional',analysisYears:10};
 const e=F.simulate(inp),h=F.simulate({...inp,systemBoundary:'hwp'});
 e.rows.slice(1).forEach((x,j)=>{close(x.projectNepProxyC,x.projectEcosystemC-e.rows[j].projectEcosystemC+x.projectExportC);close(x.projectNepProxyC,h.rows[j+1].projectNepProxyC);});
});
test('Flerparameteranalysen är reproducerbar med ordnade kvantiler',()=>{
 const a=A.analyse(F,{analysisYears:30},{samples:16,seed:42}),b=A.analyse(F,{analysisYears:30},{samples:16,seed:42});
 assert.deepEqual(a,b);a.rows.forEach(x=>assert.ok(x.netP05<=x.netP50&&x.netP50<=x.netP95));
 assert.ok(a.parameters.some(x=>x.key==='initialSoc0to50'));assert.equal(a.experiments.records.length,5);
 assert.notDeepEqual(a.draws,A.analyse(F,{analysisYears:30},{samples:16,seed:43}).draws);
});
test('Försöksbrister redovisas utan påhittad överensstämmelse',()=>{
 const e=A.experimentChecks(F).records;
 assert.equal(e.filter(x=>x.comparability==='missing_process').length,2);
 assert.ok(e.every(x=>x.usedForCalibration===false));
 assert.equal(e.find(x=>x.id==='R23-SOC').predicted,null);
 assert.ok(Math.abs(e.find(x=>x.id==='G23-PN').error)>10);
});
test('Gemensam motor och analys är identiska i Malmö när systerprojekt finns',()=>{
 const other=path.resolve(__dirname,'../../Malmo_kolkarta-main/modell');
 if(fs.existsSync(other))for(const f of ['skogsmotor_10_6.js','osakerhet.js'])assert.equal(fs.readFileSync(path.join(__dirname,'../modell',f),'utf8'),fs.readFileSync(path.join(other,f),'utf8'));
});
console.log(`${n} vetenskapliga/numeriska testgrupper godkända`);

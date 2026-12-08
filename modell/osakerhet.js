/* Gemensam analys för Skogskolmodellen och Malmö kolkarta, version 10.5.
 * Antagandebaserad Latin hypercube, inte empiriska konfidensintervall.
 * Försöksutfall hålls utanför kalibreringen och rapporteras med jämförbarhet.
 */
(function(root,factory){const a=factory();if(typeof module==='object'&&module.exports)module.exports=a;else root.ForestAnalysis=a;})(typeof self!=='undefined'?self:this,function(){
  'use strict';
  const VERSION='10.5.2';
  const NOTE='Antagandebaserade simuleringskvantiler (P05–P95), inte konfidensintervall eller sannolikheten för verkligt utfall. Intervallen är bedömda scenarier, inte skattade ur försöksfel. Gemensamma parametrar samvarierar mellan projekt och referens. Framtida klimat, full torvhydrologi, markberedning och gödslingens livscykel täcks inte.';
  const SOURCES=[
    {id:'grelle2023',title:'Grelle m.fl. (2023). From source to sink – recovery of the carbon balance in young forests.',doi:'10.1016/j.agrformet.2022.109290',url:'https://doi.org/10.1016/j.agrformet.2022.109290',location:'Tabell 1 och resultat',accessed:'2026-12-08',evidence:'Fältmätningar; blandade bestånd, viss gödsling och olika föryngring.'},
    {id:'stromgren2026',title:'Strömgren m.fl. (2026). No effect on soil C stock, but increased tree C stock 17 years after site preparation.',doi:'10.1016/j.foreco.2026.123745',url:'https://doi.org/10.1016/j.foreco.2026.123745',location:'Avsnitt 2.1, 3 och abstract',accessed:'2026-12-08',evidence:'Två randomiserade markberedningsförsök; tall, 17 år.'},
    {id:'roth2023',title:'Roth m.fl. (2023). Harvesting methods and soil carbon in boreal Scots pine forests.',doi:'10.1016/j.foreco.2023.121144',url:'https://doi.org/10.1016/j.foreco.2023.121144',location:'Metod 2.2 och resultat',accessed:'2026-12-08',evidence:'O-horisont och mineraljord 0–10 cm; inte samma djup som modellens SOC.'},
    {id:'ipcc2019',title:'IPCC (2019), volym 4, kapitel 12, ekvation 12.2.',url:'https://www.ipcc-nggip.iges.or.jp/public/2019rf/pdf/4_Volume4/19R_V4_Ch12_HarvestedWoodProducts.pdf',accessed:'2026-12-08',evidence:'Beräkningsmetod, inte fältförsök.'}
  ];
  function rng(seed){let s=seed>>>0;return()=>{s+=0x6D2B79F5;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
  function quantile(a,p){const v=a.slice().sort((x,y)=>x-y),k=(v.length-1)*p,i=Math.floor(k);return v[i]+(v[Math.min(i+1,v.length-1)]-v[i])*(k-i);}
  function parameters(FM,raw){
    const i=FM.normaliseInputs(raw),p=[
      {key:'growthMultiplier',low:Math.max(.1,i.growthMultiplier*.8),high:Math.min(2,i.growthMultiplier*1.2),basis:'Bedömt ±20 %; ingen generell empirisk felmarginal. Fältavvikelsen i Skyttorp kan vara större.'},
      {key:'breedingGain',low:0,high:i.breedingGain>0?.25:0,basis:i.breedingGain>0?'Känslighetsfall för aktivt vald förädlingsvinst och överlapp med historisk tillväxtbas.':'Förädlingsvinst är avstängd (0 %) även i osäkerhetskörningarna.'}
    ];
    if(i.includeSoilDom)p.push(
      {key:'initialSoc0to50',low:i.initialSoc0to50*.75,high:i.initialSoc0to50*1.25,basis:'Bedömt ±25 % på startlager; ersätt med lokala provdata.'},
      {key:'initialDom',low:i.initialDom*.5,high:i.initialDom*1.5,basis:'Bedömt ±50 %; jämviktsinitialisering kan överstyra starttotalen.'},
      {key:'soilRateMultiplier',low:Math.max(.25,i.soilRateMultiplier*.7),high:Math.min(2,i.soilRateMultiplier*1.3),basis:'Bedömt ±30 % på nedbrytningshastigheter.'},
      {key:'landFactorMultiplier',low:0,high:Math.min(3,2*i.landFactorMultiplier),basis:'Noll till dubbla övergångsschabloner. Ingen empirisk sannolikhetsfördelning.'},
      {key:'clearcutHumusLoss',low:0,high:.3,basis:'Scenarier 0–30 % av humus, inte hela SOC. Litteraturen anger ingen universell andel.'}
    );
    if(i.projectForestScenario==='continuous'||i.projectForestScenario==='mix'||i.referenceForestScenario==='continuous')p.push({key:'ccfGrowthFactor',low:.8,high:1.2,basis:'Stressintervall för intern faktor, inte produktionskvoten CCF/RF.'});
    if(i.systemBoundary!=='ecosystem')p.push(
      {key:'hwpHalfLifeSawnwood',low:20,high:50,basis:'Antaget livslängdsintervall kring IPCC:s 35 år.'},
      {key:'hwpHalfLifePaper',low:1,high:3,basis:'Antaget intervall kring IPCC:s 2 år.'},
      {key:'productSawnFinal',low:Math.max(0,i.productSawnFinal-.05),high:Math.min(1-i.productPaperFinal,i.productSawnFinal+.05),basis:'Bedömt produktutbyte ±5 procentenheter.'},
      {key:'productSawnCcf',low:Math.max(0,i.productSawnCcf-.05),high:Math.min(1-i.productPaperCcf,i.productSawnCcf+.05),basis:'Bedömt produktutbyte ±5 procentenheter.'}
    );
    return p.map(x=>Object.assign({distribution:'uniform'},x,{low:Math.min(x.low,i[x.key]),high:Math.max(x.high,i[x.key])}));
  }
  function analyse(FM,raw,opt){
    const o=Object.assign({samples:128,seed:20261208},opt||{});
    if(!Number.isInteger(o.samples)||o.samples<8||o.samples>1024)throw Error('Antal körningar ska vara ett heltal mellan 8 och 1024.');
    if(!Number.isInteger(o.seed))throw Error('Slumptalsfrö ska vara ett heltal.');
    const base=FM.normaliseInputs(raw),pars=parameters(FM,base),rnd=rng(o.seed),n=o.samples;
    const columns=pars.map(p=>{const a=Array.from({length:n},(_,j)=>(j+rnd())/n);for(let j=n-1;j>0;j--){const k=Math.floor(rnd()*(j+1));[a[j],a[k]]=[a[k],a[j]];}return a.map(u=>p.low+u*(p.high-p.low));});
    const middle=FM.simulate(base),net=middle.rows.map(()=>[]),gross=middle.rows.map(()=>[]),samples=[];
    for(let j=0;j<n;j++){
      const inputs=Object.assign({},base);pars.forEach((p,k)=>inputs[p.key]=columns[k][j]);
      const r=FM.simulate(inputs);
      r.rows.forEach((x,t)=>{net[t].push(x.netCumulativeCo2);gross[t].push(x.grossCumulativeCo2);});
      samples.push({index:j,parameters:Object.fromEntries(pars.map(p=>[p.key,inputs[p.key]])),net:r.summary.netCumulativeCo2PerHa,gross:r.summary.grossCumulativeCo2PerHa});
    }
    const rows=middle.rows.map((r,t)=>({year:r.year,base:r.netCumulativeCo2,netP05:quantile(net[t],.05),netP50:quantile(net[t],.5),netP95:quantile(net[t],.95),grossP05:quantile(gross[t],.05),grossP50:quantile(gross[t],.5),grossP95:quantile(gross[t],.95)}));
    const sensitivity=pars.map(p=>{const low=FM.simulate(Object.assign({},base,{[p.key]:p.low})).summary.netCumulativeCo2PerHa,high=FM.simulate(Object.assign({},base,{[p.key]:p.high})).summary.netCumulativeCo2PerHa;return {parameter:p.key,low,high,spread:Math.abs(high-low)};}).sort((a,b)=>b.spread-a.spread);
    const substitutionCases=base.systemBoundary==='substitution'?['none','lowDecarb','low'].map(s=>({scenario:s,net:FM.simulate(Object.assign({},base,{substitutionSet:s})).summary.netCumulativeCo2PerHa})):[];
    return {version:VERSION,engineVersion:FM.MODEL_VERSION,method:'Latin hypercube, oberoende likformiga parameterantaganden',note:NOTE,samples:n,seed:o.seed,inputs:base,parameters:pars,rows,summary:rows[rows.length-1],sensitivity,substitutionCases,draws:samples,experiments:experimentChecks(FM)};
  }
  function experimentChecks(FM){
    const records=[];
    const measured=[
      {id:'G23-PS2',site:'Toftaholm PS2',species:'spruce',h100:33,years:10,observed:19.6,se:2.0,limit:'67 % av biomassan var lövträd. Ren gran är en artproxy; ingen full beståndsvalidering.'},
      {id:'G23-PN',site:'Skyttorp PN',species:'pine',h100:29,years:15,observed:46.1,se:null,limit:'Inventering 17 år efter störning, föryngring två år senare. Blandbestånd och Götalandsprofil i Svealand; H100 ligger i övre delen av tabellintervallet.'}
    ];
    for(const c of measured){
      const inp={projectType:'new',currentLandUse:'forest',projectForestScenario:'natural',projectSpecies:c.species,projectProductivityValue:c.h100,projectProductivityMethod:'h100',analysisYears:c.years,includeSoilDom:false,breedingGain:0,thinningCount:0,systemBoundary:'ecosystem'};
      const r=FM.simulate(inp),predicted=r.rows[c.years].projectLiveC/.5;
      records.push({id:c.id,source:'grelle2023',evidence:'Fältmätning',site:c.site,metric:'Levande trädbiomassa inklusive rötter, t torrsubstans/ha',observed:c.observed,standardError:c.se,predicted,error:predicted-c.observed,observedToModelRatio:c.observed/predicted,status:'Art-/åldersproxy; ingen exakt validering',comparability:'partial',usedForCalibration:false,limitation:c.limit,inputs:r.inputs});
    }
    for(const [site,bonitet] of [['Hagfors',5.9],['Nissafors',5.5]]){
      const inp={projectType:'new',currentLandUse:'forest',projectForestScenario:'natural',projectSpecies:'pine',projectProductivityMethod:'bonitet',projectProductivityValue:bonitet,analysisYears:17,breedingGain:0,thinningCount:0,includeSoilDom:false};
      const control=FM.simulate(inp),treated=FM.simulate(inp);
      records.push({id:'S26-'+site,source:'stromgren2026',evidence:'Markberedningsförsök',site,metric:'Kvot trädkol harvat/oharvat vid 17 år',observed:1.5,observationApproximate:true,predicted:treated.rows[17].projectLiveC/control.rows[17].projectLiveC,controlTreeC:control.rows[17].projectLiveC,treatedTreeC:treated.rows[17].projectLiveC,status:'Process saknas',comparability:'missing_process',usedForCalibration:false,limitation:'Försöket visar cirka 50 % högre trädkol. Ingen separat markberedningsrespons finns i motorn; oförändrade indata visar modellens begränsning, inte ett nollfynd.',inputs:control.inputs});
    }
    records.push({id:'R23-SOC',source:'roth2023',evidence:'Avverkningsförsök',metric:'SOC O-horisont + 0–10 cm',observed:null,predicted:null,status:'Ej jämförbart markdjup',comparability:'depth_mismatch',usedForCalibration:false,limitation:'Ingen signifikant skillnad kan inte översättas till exakt noll; motorn räknar SOC 0–50 cm och saknar djupupplösning.'});
    return {sources:SOURCES,records,note:'Fältmätningar och behandlingsförsök särredovisas. Inga nya förval har anpassats till dessa kontrollutfall. Avvikelser och saknade processer ingår inte i simuleringskvantilernas statistiska täckning.'};
  }
  return {VERSION,NOTE,SOURCES,parameters,analyse,experimentChecks,quantile};
});

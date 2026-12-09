(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.ForestModel = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MODEL_VERSION = '10.6'; // Fit mot Stål 2024, se kalibreringsavsnittet. 10.6: nya omräkningsfaktorer för bok.
  const CO2_PER_C = 44 / 12;

  const SPECIES_LABELS = {
    pine: 'Tall',
    spruce: 'Gran',
    conifers: 'Barrskog (gran/tall)',
    mixed: 'Blandskog (gran/bok)',
    beech: 'Bok',
    oak: 'Ek',
  };

  const SCENARIO_LABELS = {
    natural: 'Fri utveckling utan avverkning',
    conventional: 'Trakthyggesbruk, normal omloppstid',
    extended: 'Trakthyggesbruk, förlängd omloppstid',
    continuous: 'Kontinuitetsskogsbruk (blädning)',
    intensive: 'Intensifierat trakthyggesbruk',
    mix: 'Landskapsmix av skötselmetoder',
  };
  const PURE_SCENARIOS = ['natural', 'conventional', 'extended', 'continuous', 'intensive'];
  const COMPARISON_SCENARIOS = ['natural', 'conventional', 'extended', 'continuous', 'intensive', 'mix'];
  const CLEARCUT_SCENARIOS = ['conventional', 'extended', 'intensive'];

  const BOUNDARY_LABELS = {
    ecosystem: 'Ekosystem',
    hwp: 'Ekosystem + träprodukter',
    substitution: 'Ekosystem + träprodukter + substitution',
  };

  const H100_TABLES = {
    pineNormal: {10: 1.4, 12: 1.9, 14: 2.4, 16: 2.9, 18: 3.6, 20: 4.3, 22: 5.1, 24: 5.9, 26: 6.8, 28: 7.7, 30: 8.8},
    pineWeak: {10: 1.1, 12: 1.6, 14: 1.9, 16: 2.5, 18: 3.1, 20: 3.7, 22: 4.4, 24: 5.2, 26: 6.0, 28: 7.1},
    spruce: {16: 3.6, 18: 4.4, 20: 5.2, 22: 6.0, 24: 6.9, 26: 7.9, 28: 9.0, 30: 10.1, 32: 11.3, 34: 12.6, 36: 13.9},
    beech: {20: 3.6, 22: 4.3, 24: 5.1, 26: 5.6, 28: 6.3, 30: 7.1, 32: 7.8},
    oak: {20: 3.3, 22: 3.9, 24: 4.6, 26: 5.2, 28: 5.9},
  };

  // Förenklade planeringsparametrar. Tillväxtprofilen är kalibrerad mot
  // Riksskogstaxeringen (Skogsdata 2025); övriga parametrar är schabloner.
  const SPECIES_PARAMS = {
    pine: {rotation: 90, bef: 1.35, woodDensity: 0.42, rootRatio: 0.25, matureAge: 100,
      mortalityBase: 0.0035, mortalityOldAdd: 0.0025, deadwoodDecay: 0.040, litterTurnover: 0.004,
      humificationShare: 0.12, humusDecay: 0.030, socStabilisation: 0.020, socDecay: 0.003},
    spruce: {rotation: 70, bef: 1.40, woodDensity: 0.38, rootRatio: 0.28, matureAge: 100,
      mortalityBase: 0.0040, mortalityOldAdd: 0.0025, deadwoodDecay: 0.050, litterTurnover: 0.004,
      humificationShare: 0.12, humusDecay: 0.030, socStabilisation: 0.020, socDecay: 0.003},
    mixed: {rotation: 95, bef: 1.425, woodDensity: 0.47, rootRatio: 0.265, matureAge: 110,
      mortalityBase: 0.0035, mortalityOldAdd: 0.0025, deadwoodDecay: 0.043, litterTurnover: 0.005,
      humificationShare: 0.135, humusDecay: 0.028, socStabilisation: 0.023, socDecay: 0.003},
    // 10.6: BEF och rotandel för bok sänkta (tidigare 1,45 och 0,25). Ger 0,42 t C/m³sk (1,54 t CO₂),
    // i linje med BCEF 0,699 t/m³ och rot/skott 0,23 för bok i Synek m.fl. (2025), J. For. Sci. 71: 149–158.
    beech: {rotation: 120, bef: 1.25, woodDensity: 0.56, rootRatio: 0.20, matureAge: 120,
      mortalityBase: 0.0030, mortalityOldAdd: 0.0025, deadwoodDecay: 0.035, litterTurnover: 0.006,
      humificationShare: 0.15, humusDecay: 0.025, socStabilisation: 0.025, socDecay: 0.003},
    oak: {rotation: 140, bef: 1.50, woodDensity: 0.56, rootRatio: 0.30, matureAge: 140,
      mortalityBase: 0.0025, mortalityOldAdd: 0.0025, deadwoodDecay: 0.030, litterTurnover: 0.006,
      humificationShare: 0.15, humusDecay: 0.025, socStabilisation: 0.025, socDecay: 0.003},
  };

  const NFI_GOTALAND_MEAN_BONITET = 8.8;
  // v10: styckvis linjär profil genom åldersklassernas mittpunkter; nodvärdena bevarar klassmedelvärdena.
  const NFI_PROFILE_NODES = [[0, 0.0], [10, 2.63], [30, 9.626], [50, 8.614], [70, 7.682], [90, 7.048], [110, 5.453], [130, 4.492]];
  // Markmodul v10 (kalibrerad mot Larsson m.fl. 2025, Gundale m.fl. 2024, Vestin m.fl. 2020, Grelle m.fl. 2023).
  const SOIL = {
    litterMax: 2.6, litterHalfLive: 20.0, groundLitter: 0.15, groundOpen: 0.5, openHalfLive: 15.0,
    kLitter: 0.30, hLitter: 0.20, kFine: 0.07, hFine: 0.25, hCoarse: 0.25,
    kHumus: 0.012, sHumus: 0.35, kSoc: 0.003, coarseRootShare: 0.75,
  };
  const DOM_SPLIT = {coarse: 0.15, fine: 0.05, litter: 0.05, humus: 0.75};
  const CCF_TARGET_EXPONENT = 0.5;
  // Lägsta ålder för föryngringsavverkning (skogsvårdslagen; Skogskunskap) som tidsskala.
  const LAF_SOUTH = {12: 90, 16: 80, 20: 70, 24: 65, 28: 60, 32: 50, 36: 45};
  const LAF_NORTH = {12: 100, 16: 90, 20: 80, 24: 70, 28: 65, 32: 55, 36: 50};
  const LAF_REFERENCE = 60.0;
  const LAF_ROTATION_BASE = 65.0;
  const DISTURBANCE_LEVELS = {off: 0, low: 0.001, medium: 0.0025, high: 0.005};
  const DISTURBANCE_SPECIES = {spruce: 1.0, pine: 0.5, mixed: 0.6, beech: 0.3, oak: 0.2};
  const NFI_GOTALAND_INCREMENT_BY_AGE = [
    {maxAge: 20, increment: 3.0},
    {maxAge: 40, increment: 8.7},
    {maxAge: 60, increment: 8.6},
    {maxAge: 80, increment: 7.7},
    {maxAge: 100, increment: 6.9},
    {maxAge: 120, increment: 5.5},
    {maxAge: Infinity, increment: 4.6},
  ];

  // tC/ha,år. Schabloner för planeringsbruk; lokala värden bör prioriteras.
  const LAND_FACTORS = {
    'cropland|mineral|notApplicable': {soc1to20: -0.10, soc21to100: 0.05, soc101plus: 0.02, dom1to20: 0.05, dom21to100: 0.02, dom101plus: 0.01, refSoc: -0.05, refDom: 0.00, uncertainty: 'Hög'},
    'grassland|mineral|notApplicable': {soc1to20: 0.00, soc21to100: 0.03, soc101plus: 0.01, dom1to20: 0.04, dom21to100: 0.02, dom101plus: 0.01, refSoc: 0.00, refDom: 0.00, uncertainty: 'Hög'},
    'sealed|mineral|full': {soc1to20: 0.03, soc21to100: 0.05, soc101plus: 0.02, dom1to20: 0.03, dom21to100: 0.02, dom101plus: 0.01, refSoc: 0.00, refDom: 0.00, uncertainty: 'Mycket hög'},
    'sealed|mineral|partial': {soc1to20: 0.01, soc21to100: 0.02, soc101plus: 0.01, dom1to20: 0.01, dom21to100: 0.01, dom101plus: 0.005, refSoc: 0.00, refDom: 0.00, uncertainty: 'Mycket hög'},
    'sealed|mineral|unspecified': {soc1to20: 0.00, soc21to100: 0.00, soc101plus: 0.00, dom1to20: 0.00, dom21to100: 0.00, dom101plus: 0.00, refSoc: 0.00, refDom: 0.00, uncertainty: 'Mycket hög'},
    'otherOpen|mineral|notApplicable': {soc1to20: 0.00, soc21to100: 0.02, soc101plus: 0.01, dom1to20: 0.03, dom21to100: 0.02, dom101plus: 0.01, refSoc: 0.00, refDom: 0.00, uncertainty: 'Hög'},
    'forest|mineral|notApplicable': {soc1to20: 0.00, soc21to100: 0.00, soc101plus: 0.02, dom1to20: 0.00, dom21to100: 0.00, dom101plus: 0.01, refSoc: 0.00, refDom: 0.00, uncertainty: 'Hög'},
    'any|organic|notApplicable': {soc1to20: -1.00, soc21to100: -0.70, soc101plus: -0.50, dom1to20: 0.00, dom21to100: 0.00, dom101plus: 0.00, refSoc: -1.20, refDom: 0.00, uncertainty: 'Mycket hög'},
    'unknown|mineral|notApplicable': {soc1to20: 0.00, soc21to100: 0.00, soc101plus: 0.00, dom1to20: 0.00, dom21to100: 0.00, dom101plus: 0.00, refSoc: 0.00, refDom: 0.00, uncertainty: 'Mycket hög'},
  };

  // Substitutionsfaktorer, tC undvikt fossilt kol per tC i produkten.
  // Värden [år 2020, år 2050]; linjär interpolation däremellan, konstant utanför.
  // eolSawnwood/eolPaper avser energiåtervinning när produkten kasseras.
  const SUBSTITUTION_SETS = {
    none: {label: 'Ingen substitution', sawnwood: [0, 0], paper: [0, 0], energy: [0, 0], eolSawnwood: [0, 0], eolPaper: [0, 0]},
    lowDecarb: {label: 'Låg, avtagande till 2050 (Hurmekoski m.fl.)', sawnwood: [0.93, 0.34], paper: [0.10, 0.07], energy: [0.57, 0.11], eolSawnwood: [0.22, 0.09], eolPaper: [0.26, 0.09]},
    low: {label: 'Låg, dagens nivå konstant', sawnwood: [0.93, 0.93], paper: [0.10, 0.10], energy: [0.57, 0.57], eolSawnwood: [0.22, 0.22], eolPaper: [0.26, 0.26]},
    high: {label: 'Hög, produktnivå (Leskinen m.fl. 2018)', sawnwood: [1.30, 1.30], paper: [1.00, 1.00], energy: [0.57, 0.57], eolSawnwood: [0.22, 0.22], eolPaper: [0.26, 0.26]},
  };
  const AGE_CLASS_KEYS = ['ageShare0to20', 'ageShare21to40', 'ageShare41to60', 'ageShare61to80',
    'ageShare81to100', 'ageShare101to120', 'ageShare121to140'];

  const DEFAULT_INPUTS = Object.freeze({
    projectName: 'Nytt skogsscenario',
    areaHa: 1,
    analysisYears: 200,
    startYear: 2026,
    projectType: 'new',
    region: 'south',
    disturbanceLevel: 'off',
    salvageShare: 0.7,
    domEquilibrium: true,
    projectForestScenario: 'natural',
    projectSpecies: 'spruce',
    projectProductivityMethod: 'h100',
    projectProductivityValue: 24,
    projectPineSiteClass: 'normal',
    projectMixedSpruceShare: 0.50,
    projectStartAge: 0,
    initialLiveC: 0,

    ageShare0to20: 0.30,
    ageShare21to40: 0.28,
    ageShare41to60: 0.20,
    ageShare61to80: 0.12,
    ageShare81to100: 0.05,
    ageShare101to120: 0.03,
    ageShare121to140: 0.02,
    landscapeProtectOldest: true,
    landscapeBacklogYears: 20,

    mixNatural: 0.20,
    mixConventional: 0.47,
    mixExtended: 0.00,
    mixContinuous: 0.33,
    mixIntensive: 0.00,

    referenceScenario: 'continuedLandUse',
    referenceForestScenario: 'conventional',
    referenceSpeciesMode: 'same',
    referenceSpecies: 'spruce',
    referenceProductivityMode: 'same',
    referenceProductivityMethod: 'h100',
    referenceProductivityValue: 24,
    referencePineSiteClass: 'normal',
    referenceMixedSpruceShare: 0.50,
    referenceStartAge: 0,

    includeSoilDom: true,
    currentLandUse: 'cropland',
    soilType: 'mineral',
    restorationScenario: 'notApplicable',
    initialSoc0to50: 80,
    initialDom: 10,
    referenceSoilMethod: 'internal',
    gisRefSocChange: 0,
    gisRefDomChange: 0,

    // Skötselparametrar
    extensionYears: 30,
    thinningCount: 2,
    thinningShare: 0.25,
    ccfMethod: 'target',
    ccfUpperStock: 250,
    ccfLowerStock: 150,
    ccfInterval: 20,
    ccfRemoval: 0.30,
    ccfGrowthFactor: 1.06,
    ccfFirstCutFraction: 0.60,
    ccfStructuralAge: 70,
    breedingGain: 0.00,
    intensiveGrowthBoost: 0.15,
    intensiveGrotShare: 0.65,
    grotShare: 0.30,
    retentionShare: 0.00,
    clearcutHumusLoss: 0.15,

    // Träprodukter och substitution
    systemBoundary: 'ecosystem',
    substitutionSet: 'lowDecarb',
    customDfSawnwood: 0.9,
    customDfPaper: 0.1,
    customDfEnergy: 0.5,
    hwpHalfLifeSawnwood: 35,
    hwpHalfLifePaper: 2,
    productSawnFinal: 0.30,
    productPaperFinal: 0.40,
    productSawnCcf: 0.38,
    productPaperCcf: 0.32,
    productSawnThinning: 0.10,
    productPaperThinning: 0.60,

    // Inbyggt långlivat stomvirke (särredovisas). 0 % ger samma resultat som version 9.0.
    structuralShareProject: 0,
    structuralShareReference: 0,
    structuralHalfLife: 100,
    includeStructural: true,
    referenceProtectedShare: 0,
    growthMultiplier: 1,
    soilRateMultiplier: 1,
    landFactorMultiplier: 1,
  });

  function numberOr(value, fallback) {
    if (typeof value === 'string') value = value.replace(',', '.').trim();
    if (value === '' || value === null || value === undefined) return fallback;
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function normaliseInputs(raw) {
    const d = DEFAULT_INPUTS;
    const i = Object.assign({}, d, raw || {});
    const num = (key, min, max) => clamp(numberOr(i[key], d[key]), min, max);
    i.referenceProtectedShare = num('referenceProtectedShare', 0, 1);
    i.growthMultiplier = num('growthMultiplier', 0.1, 2);
    i.soilRateMultiplier = num('soilRateMultiplier', 0.25, 2);
    i.landFactorMultiplier = num('landFactorMultiplier', 0, 3);
    i.areaHa = num('areaHa', 0.0001, 1e7);
    i.analysisYears = Math.round(num('analysisYears', 1, 300));
    i.startYear = Math.round(num('startYear', 1900, 2200));
    i.projectProductivityValue = num('projectProductivityValue', 0.1, 50);
    i.projectMixedSpruceShare = num('projectMixedSpruceShare', 0, 1);
    i.projectStartAge = Math.round(num('projectStartAge', 0, 400));
    i.initialLiveC = Math.max(0, numberOr(i.initialLiveC, 0));
    i.referenceProductivityValue = num('referenceProductivityValue', 0.1, 50);
    i.referenceMixedSpruceShare = num('referenceMixedSpruceShare', 0, 1);
    i.referenceStartAge = Math.round(clamp(numberOr(i.referenceStartAge, i.projectStartAge), 0, 400));
    i.initialSoc0to50 = Math.max(0, numberOr(i.initialSoc0to50, 80));
    i.initialDom = Math.max(0, numberOr(i.initialDom, 10));
    i.gisRefSocChange = numberOr(i.gisRefSocChange, 0);
    i.gisRefDomChange = numberOr(i.gisRefDomChange, 0);
    i.includeSoilDom = Boolean(i.includeSoilDom);
    ['mixNatural', 'mixConventional', 'mixExtended', 'mixContinuous', 'mixIntensive'].forEach((k) => { i[k] = num(k, 0, 1); });
    AGE_CLASS_KEYS.forEach((k) => { i[k] = num(k, 0, 1); });
    i.landscapeProtectOldest = Boolean(i.landscapeProtectOldest);
    i.landscapeBacklogYears = Math.round(num('landscapeBacklogYears', 0, 60));
    if (!['new', 'existing', 'landscape'].includes(i.projectType)) i.projectType = d.projectType;
    if (!['target', 'interval'].includes(i.ccfMethod)) i.ccfMethod = d.ccfMethod;
    i.ccfUpperStock = num('ccfUpperStock', 20, 1000);
    i.ccfLowerStock = clamp(numberOr(i.ccfLowerStock, d.ccfLowerStock), 10, i.ccfUpperStock * 0.95);
    i.breedingGain = num('breedingGain', 0, 1);
    if (!['south', 'north'].includes(i.region)) i.region = d.region;
    if (!(i.disturbanceLevel in DISTURBANCE_LEVELS)) i.disturbanceLevel = d.disturbanceLevel;
    i.salvageShare = num('salvageShare', 0, 1);
    i.domEquilibrium = i.domEquilibrium === undefined ? true : Boolean(i.domEquilibrium);
    if (!SCENARIO_LABELS[i.projectForestScenario]) i.projectForestScenario = d.projectForestScenario;
    if (!PURE_SCENARIOS.includes(i.referenceForestScenario)) i.referenceForestScenario = d.referenceForestScenario;
    i.extensionYears = Math.round(num('extensionYears', 0, 150));
    i.thinningCount = Math.round(num('thinningCount', 0, 3));
    i.thinningShare = num('thinningShare', 0, 0.6);
    i.ccfInterval = Math.round(num('ccfInterval', 5, 60));
    i.ccfRemoval = num('ccfRemoval', 0.05, 0.6);
    i.ccfGrowthFactor = num('ccfGrowthFactor', 0.3, 1.5);
    i.ccfFirstCutFraction = num('ccfFirstCutFraction', 0.2, 1.5);
    i.ccfStructuralAge = Math.round(num('ccfStructuralAge', 20, 200));
    i.intensiveGrowthBoost = num('intensiveGrowthBoost', 0, 1);
    i.intensiveGrotShare = num('intensiveGrotShare', 0, 1);
    i.grotShare = num('grotShare', 0, 1);
    i.retentionShare = num('retentionShare', 0, 0.5);
    i.clearcutHumusLoss = num('clearcutHumusLoss', 0, 0.6);
    if (!BOUNDARY_LABELS[i.systemBoundary]) i.systemBoundary = d.systemBoundary;
    if (!SUBSTITUTION_SETS[i.substitutionSet] && i.substitutionSet !== 'custom') i.substitutionSet = d.substitutionSet;
    i.customDfSawnwood = num('customDfSawnwood', 0, 5);
    i.customDfPaper = num('customDfPaper', 0, 5);
    i.customDfEnergy = num('customDfEnergy', 0, 5);
    i.hwpHalfLifeSawnwood = num('hwpHalfLifeSawnwood', 1, 200);
    i.hwpHalfLifePaper = num('hwpHalfLifePaper', 0.5, 50);
    i.productSawnFinal = num('productSawnFinal', 0, 1);
    i.productPaperFinal = clamp(numberOr(i.productPaperFinal, d.productPaperFinal), 0, 1 - i.productSawnFinal);
    i.productSawnThinning = num('productSawnThinning', 0, 1);
    i.productPaperThinning = clamp(numberOr(i.productPaperThinning, d.productPaperThinning), 0, 1 - i.productSawnThinning);
    i.structuralShareProject = num('structuralShareProject', 0, 1);
    i.structuralShareReference = num('structuralShareReference', 0, 1);
    i.structuralHalfLife = num('structuralHalfLife', 5, 1000);
    i.includeStructural = i.includeStructural === undefined ? true : Boolean(i.includeStructural);
    i.productSawnCcf = num('productSawnCcf', 0, 1);
    i.productPaperCcf = clamp(numberOr(i.productPaperCcf, d.productPaperCcf), 0, 1 - i.productSawnCcf);
    return i;
  }

  function interpolateTable(table, x) {
    const xs = Object.keys(table).map(Number).sort((a, b) => a - b);
    if (x <= xs[0]) return table[xs[0]];
    if (x >= xs[xs.length - 1]) return table[xs[xs.length - 1]];
    for (let idx = 0; idx < xs.length - 1; idx += 1) {
      const lo = xs[idx];
      const hi = xs[idx + 1];
      if (x >= lo && x <= hi) return table[lo] + ((x - lo) * (table[hi] - table[lo])) / (hi - lo);
    }
    throw new Error('Interpolation misslyckades.');
  }

  function bonitetFromForestConfig(config) {
    if (config.productivityMethod === 'bonitet') return numberOr(config.productivityValue, 0);
    const h100 = numberOr(config.productivityValue, 24);
    const pineTable = config.pineSiteClass === 'weak' ? H100_TABLES.pineWeak : H100_TABLES.pineNormal;
    if (config.species === 'pine') return interpolateTable(pineTable, h100);
    if (config.species === 'spruce') return interpolateTable(H100_TABLES.spruce, h100);
    if (config.species === 'beech') return interpolateTable(H100_TABLES.beech, h100);
    if (config.species === 'oak') return interpolateTable(H100_TABLES.oak, h100);
    if (config.species === 'conifers') {
      const s = clamp(numberOr(config.mixedSpruceShare, 0.5), 0, 1);
      return s * interpolateTable(H100_TABLES.spruce, h100) + (1 - s) * interpolateTable(pineTable, h100);
    }
    const share = clamp(numberOr(config.mixedSpruceShare, 0.5), 0, 1);
    return share * interpolateTable(H100_TABLES.spruce, h100) + (1 - share) * interpolateTable(H100_TABLES.beech, h100);
  }

  function projectForestConfig(i) {
    return {
      species: i.projectSpecies,
      productivityMethod: i.projectProductivityMethod,
      productivityValue: i.projectProductivityValue,
      pineSiteClass: i.projectPineSiteClass,
      mixedSpruceShare: i.projectMixedSpruceShare,
    };
  }

  function referenceForestConfig(i) {
    const sameSpecies = i.referenceSpeciesMode === 'same';
    const sameProductivity = i.referenceProductivityMode === 'same';
    return {
      species: sameSpecies ? i.projectSpecies : i.referenceSpecies,
      productivityMethod: sameProductivity ? i.projectProductivityMethod : i.referenceProductivityMethod,
      productivityValue: sameProductivity ? i.projectProductivityValue : i.referenceProductivityValue,
      pineSiteClass: sameProductivity ? i.projectPineSiteClass : i.referencePineSiteClass,
      mixedSpruceShare: sameSpecies ? i.projectMixedSpruceShare : i.referenceMixedSpruceShare,
    };
  }

  function curveParams(config) {
    const p = SPECIES_PARAMS[config.species];
    if (!p) throw new Error('Okänd trädart.');
    return {p, bonitet: bonitetFromForestConfig(config)};
  }

  // Fördelning av levande kol på stam, grenar/toppar och stubbe/rötter.
  function carbonPartition(config) {
    const part = (p) => {
      const factor = p.bef * p.woodDensity * 0.5 * (1 + p.rootRatio);
      const stemCPerM3 = p.woodDensity * 0.5;
      const rootC = factor * p.rootRatio / (1 + p.rootRatio);
      return {factor, stemCPerM3, rootC};
    };
    let factor;
    let stemCPerM3;
    let rootC;
    if (config.species === 'mixed') {
      const s = clamp(numberOr(config.mixedSpruceShare, 0.5), 0, 1);
      const a = part(SPECIES_PARAMS.spruce);
      const b = part(SPECIES_PARAMS.beech);
      factor = s * a.factor + (1 - s) * b.factor;
      stemCPerM3 = s * a.stemCPerM3 + (1 - s) * b.stemCPerM3;
      rootC = s * a.rootC + (1 - s) * b.rootC;
    } else {
      const r = part(SPECIES_PARAMS[config.species]);
      factor = r.factor;
      stemCPerM3 = r.stemCPerM3;
      rootC = r.rootC;
    }
    const stemShare = stemCPerM3 / factor;
    const rootShare = rootC / factor;
    return {carbonFactor: factor, stemCPerM3, stemShare, rootShare, branchShare: Math.max(0, 1 - stemShare - rootShare)};
  }

  function carbonPerStemVolume(config) {
    return carbonPartition(config).carbonFactor;
  }

  function nfiIncrementAtAge(age, bonitet, scale) {
    const sc = scale === undefined ? 1 : scale;
    const a = Math.max(0.5, numberOr(age, 1)) / Math.max(0.3, sc);
    const nodes = NFI_PROFILE_NODES;
    let inc = nodes[nodes.length - 1][1];
    for (let k = 0; k < nodes.length - 1; k += 1) {
      const [x0, y0] = nodes[k];
      const [x1, y1] = nodes[k + 1];
      if (x0 <= a && a <= x1) { inc = y0 + ((a - x0) * (y1 - y0)) / (x1 - x0); break; }
    }
    return inc * (bonitet / NFI_GOTALAND_MEAN_BONITET);
  }

  function inverseTable(table, y) {
    const xs = Object.keys(table).map(Number).sort((a, b) => a - b);
    if (y <= table[xs[0]]) return xs[0];
    if (y >= table[xs[xs.length - 1]]) return xs[xs.length - 1];
    for (let k = 0; k < xs.length - 1; k += 1) {
      const lo = xs[k];
      const hi = xs[k + 1];
      if (table[lo] <= y && y <= table[hi]) return lo + ((y - table[lo]) * (hi - lo)) / (table[hi] - table[lo]);
    }
    return xs[xs.length - 1];
  }

  function siteIndex(config) {
    const sp = config.species;
    if (sp === 'beech' || sp === 'oak') return null;
    const tableSp = sp === 'pine' ? 'pine' : 'spruce';
    if (config.productivityMethod === 'bonitet') {
      const bon = numberOr(config.productivityValue, 0);
      let t = H100_TABLES.spruce;
      if (tableSp === 'pine') t = config.pineSiteClass === 'weak' ? H100_TABLES.pineWeak : H100_TABLES.pineNormal;
      return inverseTable(t, bon);
    }
    return numberOr(config.productivityValue, 24);
  }

  function timeScale(config, region) {
    const si = siteIndex(config);
    if (si === null) return 1;
    return interpolateTable(region === 'north' ? LAF_NORTH : LAF_SOUTH, si) / LAF_REFERENCE;
  }

  function scaledRotation(config, region) {
    const p = SPECIES_PARAMS[config.species];
    if (siteIndex(config) === null) return p.rotation;
    return Math.round((p.rotation * timeScale(config, region) * LAF_REFERENCE) / LAF_ROTATION_BASE);
  }

  function mortalityRateAtAge(age, p, mode, scale) {
    const sc = scale === undefined ? 1 : scale;
    const ageFactor = Math.min(1, Math.max(0, age) / Math.max(1, p.matureAge * sc));
    if (mode === 'managed') return p.mortalityBase;
    if (mode === 'continuous') return p.mortalityBase + 0.5 * p.mortalityOldAdd * ageFactor;
    return p.mortalityBase + p.mortalityOldAdd * ageFactor;
  }

  function liveCarbonAtAge(age, config, mode) {
    const boundedAge = Math.round(clamp(numberOr(age, 0), 0, 400));
    const {p, bonitet} = curveParams(config);
    const carbonFactor = carbonPerStemVolume(config);
    let stock = 0;
    for (let standAge = 1; standAge <= boundedAge; standAge += 1) {
      stock = Math.max(0, stock + nfiIncrementAtAge(standAge, bonitet) * carbonFactor
        - stock * mortalityRateAtAge(standAge - 1, p, mode));
    }
    return stock;
  }

  function thinningAges(baseRotation, count) {
    const fractions = {0: [], 1: [0.5], 2: [0.4, 0.6], 3: [0.3, 0.45, 0.6]}[count] || [];
    return fractions.map((f) => Math.max(1, Math.round(f * baseRotation)));
  }

  // Skattat år-0-lager för befintlig skog: brukat bestånd med gallringar men utan slutavverkning.
  function estimateInitialLiveC(config, startAge, params) {
    const {p, bonitet} = curveParams(config);
    const sc = timeScale(config, params.region);
    const cf = carbonPerStemVolume(config);
    const thinAges = thinningAges(scaledRotation(config, params.region), params.thinningCount);
    let stock = 0;
    for (let age = 0; age < Math.round(startAge); age += 1) {
      if (thinAges.includes(age)) stock *= (1 - params.thinningShare);
      stock = Math.max(0, stock - stock * mortalityRateAtAge(age, p, 'managed', sc) + nfiIncrementAtAge(age + 1, bonitet, sc) * cf);
    }
    return stock;
  }

  function substitutionFactors(params, calendarYear) {
    if (params.substitutionSet === 'custom') {
      return {sawnwood: params.customDfSawnwood, paper: params.customDfPaper, energy: params.customDfEnergy,
        eolSawnwood: params.customDfEnergy, eolPaper: params.customDfEnergy};
    }
    const set = SUBSTITUTION_SETS[params.substitutionSet] || SUBSTITUTION_SETS.none;
    const t = clamp((calendarYear - 2020) / 30, 0, 1);
    const lerp = (pair) => pair[0] + (pair[1] - pair[0]) * t;
    return {sawnwood: lerp(set.sawnwood), paper: lerp(set.paper), energy: lerp(set.energy),
      eolSawnwood: lerp(set.eolSawnwood), eolPaper: lerp(set.eolPaper)};
  }

  function landFactorKey(i) {
    if (i.soilType === 'organic') return 'any|organic|notApplicable';
    if (i.currentLandUse === 'sealed') return `sealed|mineral|${i.restorationScenario}`;
    return `${i.currentLandUse}|mineral|notApplicable`;
  }

  function annualFactor(year, f1, f2, f3, longTerm) {
    if (year <= 0) return 0;
    if (year <= 20) return f1;
    if (year <= 100) return f2;
    return longTerm ? f3 : 0;
  }

  const SERIES_KEYS = ['live', 'deadwood', 'humus', 'soc', 'hwpSawn', 'hwpPaper', 'substCum', 'substAnnual',
    'exportC', 'mortality', 'residue', 'litter', 'harvestStemC', 'harvestTotalC', 'harvestM3', 'energyC', 'sawnIn', 'paperIn', 'structural', 'structIn',
    'rh', 'stormC', 'pLit', 'pFine', 'pCoarse', 'pHum'];

  // Simulerar ett bestånd med en ren skötselmetod och ett konkret trädslag, år för år.
  // firstActionYear skjuter upp första slutavverkning/blädning (landskapsläge).
  function fodStep(stock, inflow, halfLife) {
    const k = Math.LN2 / halfLife, r = Math.exp(-k);
    const next = stock * r + inflow * (-Math.expm1(-k)) / k;
    return {stock: next, discarded: Math.max(0, stock + inflow - next)};
  }

  function runForest(opts) {
    const {scenario, config, startAge, initialLiveC, years, params, factors, applyLandUseFactors, includeSoil,
      initialSoc, initialDom, startYear} = opts;
    const firstActionYear = opts.firstActionYear || 1;
    const structuralShare = opts.structuralShare || 0;
    const kStruct = Math.LN2 / params.structuralHalfLife;
    const {p, bonitet} = curveParams(config);
    const sc = timeScale(config, params.region);
    const part = carbonPartition(config);
    const cf = part.carbonFactor;
    const isRotation = CLEARCUT_SCENARIOS.includes(scenario);
    const baseRotation = scaledRotation(config, params.region);
    const rotation = scenario === 'extended' ? baseRotation + params.extensionYears : baseRotation;
    const thinAges = isRotation ? thinningAges(baseRotation, params.thinningCount) : [];
    const firstCutAge = Math.max(1, Math.round(params.ccfFirstCutFraction * baseRotation));
    const structuralAge = params.ccfStructuralAge * sc;
    const mortalityMode = scenario === 'natural' ? 'natural' : (scenario === 'continuous' ? 'continuous' : 'managed');
    const longTerm = scenario === 'natural' || scenario === 'continuous';
    const grot = scenario === 'intensive' ? params.intensiveGrotShare : params.grotShare;
    const kSawn = Math.LN2 / params.hwpHalfLifeSawnwood;
    const kPaper = Math.LN2 / params.hwpHalfLifePaper;
    const targetScale = Math.pow(bonitet / NFI_GOTALAND_MEAN_BONITET, CCF_TARGET_EXPONENT);
    const upperC = params.ccfUpperStock * cf * targetScale;
    const lowerC = params.ccfLowerStock * cf * targetScale;
    const plantedMult = (1 + params.breedingGain) * (scenario === 'intensive' ? 1 + params.intensiveGrowthBoost : 1);
    const rootCoarse = part.rootShare * SOIL.coarseRootShare;
    const rootFine = part.rootShare - rootCoarse;
    const fineFrac = part.branchShare + rootFine;
    const coarseFracMort = part.stemShare + rootCoarse;
    const stormMax = (DISTURBANCE_LEVELS[params.disturbanceLevel] || 0) * (DISTURBANCE_SPECIES[config.species] ?? 0.5);
    const salvage = scenario === 'natural' ? 0 : params.salvageShare;
    const litterMax = (SOIL.litterMax * bonitet) / NFI_GOTALAND_MEAN_BONITET;

    const out = {};
    SERIES_KEYS.forEach((k) => { out[k] = new Array(years + 1).fill(0); });
    out.age = new Array(years + 1).fill(0);
    out.event = new Array(years + 1).fill('');

    let live = initialLiveC > 0 ? initialLiveC : (startAge > 0 ? estimateInitialLiveC(config, startAge, params) : 0);
    let age = Math.round(startAge);
    const d0 = opts.initialDomPools;
    let lit = d0 ? d0.litter : initialDom * DOM_SPLIT.litter;
    let fine = d0 ? d0.fine : initialDom * DOM_SPLIT.fine;
    let coarse = d0 ? d0.coarse : initialDom * DOM_SPLIT.coarse;
    let hum = d0 ? d0.humus : initialDom * DOM_SPLIT.humus;
    if (!includeSoil) { lit = 0; fine = 0; coarse = 0; hum = 0; }
    let soc = includeSoil ? initialSoc : 0;
    let hwpSawn = 0;
    let hwpPaper = 0;
    let structural = 0;
    let substCum = 0;
    let planted = Math.round(startAge) === 0 && !(initialLiveC > 0);
    let converted = false;
    let refStock = 0;
    let sinceCut = 0;
    let sinceThin = 99;
    let humusLossPerYear = 0;
    let humusLossYears = 0;

    out.live[0] = live;
    out.age[0] = age;
    out.deadwood[0] = fine + coarse;
    out.humus[0] = lit + hum;
    out.soc[0] = soc;
    out.pLit[0] = lit; out.pFine[0] = fine; out.pCoarse[0] = coarse; out.pHum[0] = hum;

    for (let y = 1; y <= years; y += 1) {
      let event = '';
      let removed = 0;
      let mix = null;
      let resFine = 0;
      let resCoarse = 0;
      let grotC = 0;
      const allowed = y >= firstActionYear;

      if (isRotation && age >= rotation && live > 0 && allowed) {
        event = 'Slutavverkning';
        removed = live;
        mix = 'final';
        const branches = live * part.branchShare;
        grotC = branches * grot;
        resFine = branches - grotC + live * rootFine;
        resCoarse = live * rootCoarse;
        live = 0;
        age = 0;
        planted = true;
        if (includeSoil && params.clearcutHumusLoss > 0) {
          humusLossPerYear = (hum * params.clearcutHumusLoss) / 10;
          humusLossYears = 10;
        }
      } else if (isRotation && thinAges.includes(age) && live > 0 && params.thinningShare > 0) {
        event = 'Gallring';
        removed = live * params.thinningShare;
        mix = 'thinning';
        resFine = removed * fineFrac;
        resCoarse = removed * rootCoarse;
        live -= removed;
        sinceThin = 0;
      } else if (scenario === 'continuous' && live > 0) {
        const canStart = age >= firstCutAge && allowed;
        const trigger = params.ccfMethod === 'target'
          ? live >= upperC && (converted || canStart)
          : (!converted && canStart) || (converted && sinceCut >= params.ccfInterval);
        if (trigger) {
          event = converted ? 'Blädning' : 'Första blädning';
          if (!converted) {
            converted = true;
            refStock = params.ccfMethod === 'target' ? upperC : live;
          }
          removed = params.ccfMethod === 'target' ? Math.max(0, live - lowerC) : live * params.ccfRemoval;
          mix = 'ccf';
          resFine = removed * fineFrac;
          resCoarse = removed * rootCoarse;
          live -= removed;
          sinceCut = 0;
          sinceThin = 0;
        }
      }

      const liveStart = live;
      let increment;
      let mortRate;
      let effAge;
      if (scenario === 'continuous' && converted) {
        const modifier = Math.sqrt(clamp(refStock > 0 ? live / refStock : 1, 0.3, 1));
        increment = nfiIncrementAtAge(structuralAge, bonitet, sc) * cf * params.ccfGrowthFactor * modifier;
        mortRate = mortalityRateAtAge(structuralAge, p, 'continuous', sc);
        sinceCut += 1;
        effAge = structuralAge;
      } else {
        const mult = planted ? plantedMult : 1;
        increment = nfiIncrementAtAge(age + 1, bonitet, sc) * cf * mult;
        mortRate = mortalityRateAtAge(age, p, mortalityMode, sc);
        effAge = age;
      }
      increment *= params.growthMultiplier;
      const mortality = liveStart * mortRate;
      live = Math.max(0, liveStart + increment - mortality);
      age += 1;
      sinceThin += 1;

      let storm = 0;
      let stormStemSalvaged = 0;
      if (stormMax > 0 && live > 0) {
        const ageFactor = clamp((effAge / sc - 40) / 60, 0, 1);
        const rate = stormMax * ageFactor * (sinceThin <= 10 ? 1.5 : 1);
        storm = live * rate;
        live -= storm;
        stormStemSalvaged = storm * part.stemShare * salvage;
      }

      const stemC = removed * part.stemShare;
      let sawnShare = params.productSawnFinal;
      let paperShare = params.productPaperFinal;
      if (mix === 'thinning') { sawnShare = params.productSawnThinning; paperShare = params.productPaperThinning; }
      else if (mix === 'ccf') { sawnShare = params.productSawnCcf; paperShare = params.productPaperCcf; }
      const sawnTotal = stemC * sawnShare;
      const structIn = structuralShare > 0 ? Math.min(stemC * structuralShare, sawnTotal) : 0;
      const carve = params.includeStructural;
      const sawnIn = carve ? sawnTotal - structIn : sawnTotal;
      const paperIn = stemC * paperShare + stormStemSalvaged * params.productPaperThinning;
      const energyIn = stemC * Math.max(0, 1 - sawnShare - paperShare) + grotC
        + stormStemSalvaged * Math.max(0, 1 - params.productPaperThinning);
      const sw = fodStep(hwpSawn, sawnIn, params.hwpHalfLifeSawnwood);
      const pp = fodStep(hwpPaper, paperIn, params.hwpHalfLifePaper);
      const st = fodStep(structural, structIn, params.structuralHalfLife);
      const discardSawn = sw.discarded, discardPaper = pp.discarded, discardStruct = st.discarded;
      hwpSawn = sw.stock; hwpPaper = pp.stock; structural = st.stock;
      const df = substitutionFactors(params, startYear + y);
      const substAnnual = sawnTotal * df.sawnwood + paperIn * df.paper + energyIn * df.energy
        + (discardSawn + (carve ? discardStruct : 0)) * df.eolSawnwood + discardPaper * df.eolPaper;
      substCum += substAnnual;

      let litterIn = 0;
      let rh = 0;
      if (includeSoil) {
        const stormDead = storm - stormStemSalvaged;
        const toFine = mortality * fineFrac + resFine + storm * fineFrac;
        const toCoarse = mortality * coarseFracMort + resCoarse + Math.max(0, stormDead - storm * fineFrac);
        litterIn = litterMax * (1 - Math.exp(-liveStart / SOIL.litterHalfLive)) + SOIL.groundLitter
          + SOIL.groundOpen * Math.exp(-liveStart / SOIL.openHalfLive);
        const dLit = lit * SOIL.kLitter * params.soilRateMultiplier;
        const dFine = fine * SOIL.kFine * params.soilRateMultiplier;
        const dCoarse = coarse * p.deadwoodDecay * params.soilRateMultiplier;
        lit += litterIn - dLit;
        fine += toFine - dFine;
        coarse += toCoarse - dCoarse;
        const humIn = dLit * SOIL.hLitter + dFine * SOIL.hFine + dCoarse * SOIL.hCoarse;
        const domF = applyLandUseFactors ? annualFactor(y, factors.dom1to20, factors.dom21to100, factors.dom101plus, longTerm) : 0;
        const socF = applyLandUseFactors ? annualFactor(y, factors.soc1to20, factors.soc21to100, factors.soc101plus, longTerm) : 0;
        let humusLoss = 0;
        if (humusLossYears > 0) {
          humusLoss = humusLossPerYear;
          humusLossYears -= 1;
        }
        const dHum = hum * SOIL.kHumus * params.soilRateMultiplier;
        const socIn = dHum * SOIL.sHumus;
        const socOut = (soc - initialSoc) * SOIL.kSoc * params.soilRateMultiplier;
        hum = Math.max(0, hum + humIn + domF - dHum - humusLoss);
        soc = Math.max(0, soc + socF + socIn - socOut);
        rh = (dLit + dFine + dCoarse - humIn) + (dHum - socIn) + socOut + humusLoss;
      }

      out.exportC[y] = stemC + grotC + stormStemSalvaged;
      out.live[y] = live;
      out.age[y] = age;
      out.event[y] = event;
      out.deadwood[y] = fine + coarse;
      out.humus[y] = lit + hum;
      out.soc[y] = soc;
      out.hwpSawn[y] = hwpSawn;
      out.hwpPaper[y] = hwpPaper;
      out.substCum[y] = substCum;
      out.substAnnual[y] = substAnnual;
      out.mortality[y] = mortality;
      out.residue[y] = resFine + resCoarse;
      out.litter[y] = litterIn;
      out.harvestStemC[y] = stemC + stormStemSalvaged;
      out.harvestTotalC[y] = removed + storm;
      out.harvestM3[y] = (stemC + stormStemSalvaged) / part.stemCPerM3;
      out.energyC[y] = energyIn;
      out.sawnIn[y] = sawnTotal;
      out.paperIn[y] = stemC * paperShare;
      out.structural[y] = structural;
      out.structIn[y] = structIn;
      out.rh[y] = rh;
      out.stormC[y] = storm;
      out.pLit[y] = lit; out.pFine[y] = fine; out.pCoarse[y] = coarse; out.pHum[y] = hum;
    }
    out.rotation = isRotation ? rotation : null;
    return out;
  }

  function combineRuns(weighted) {
    const active = weighted.filter((w) => w.weight > 0);
    const n = active[0].run.live.length;
    const out = {};
    SERIES_KEYS.forEach((k) => {
      const acc = new Array(n).fill(0);
      active.forEach(({weight, run}) => {
        const arr = run[k];
        for (let t = 0; t < n; t += 1) acc[t] += weight * arr[t];
      });
      out[k] = acc;
    });
    let dominant = active[0];
    active.forEach((a) => { if (a.weight > dominant.weight) dominant = a; });
    out.age = dominant.run.age.slice();
    out.event = new Array(n).fill('');
    for (let t = 0; t < n; t += 1) {
      const seen = [];
      active.forEach((a) => { const e = a.run.event[t]; if (e && !seen.includes(e)) seen.push(e); });
      out.event[t] = seen.join(', ');
    }
    out.rotation = dominant.run.rotation;
    return out;
  }

  function mixWeights(i) {
    const raw = {
      natural: i.mixNatural, conventional: i.mixConventional, extended: i.mixExtended,
      continuous: i.mixContinuous, intensive: i.mixIntensive,
    };
    const sum = Object.values(raw).reduce((a, b) => a + b, 0);
    if (sum <= 0) return {natural: 0, conventional: 1, extended: 0, continuous: 0, intensive: 0};
    const out = {};
    Object.keys(raw).forEach((k) => { out[k] = raw[k] / sum; });
    return out;
  }

  // Åldersfördelning i 5-åriga delklasser: [[ålder, arealandel]], summa 1.
  function landscapeUnits(i) {
    let shares = AGE_CLASS_KEYS.map((k) => i[k]);
    let total = shares.reduce((a, b) => a + b, 0);
    if (total <= 0) { shares = AGE_CLASS_KEYS.map(() => 1); total = AGE_CLASS_KEYS.length; }
    const units = [];
    shares.forEach((share, idx) => {
      for (let sub = 0; sub < 4; sub += 1) units.push([idx * 20 + sub * 5 + 2, share / total / 4]);
    });
    return units;
  }

  function speciesConfigs(config) {
    if (config.species !== 'conifers') return [[1, config]];
    const s = clamp(numberOr(config.mixedSpruceShare, 0.5), 0, 1);
    return [[s, Object.assign({}, config, {species: 'spruce'})], [1 - s, Object.assign({}, config, {species: 'pine'})]];
  }

  // Kör och cachar beståndssimuleringar inom en beräkning.
  function Runner(base, i, initialDomBySpecies) {
    this.base = base;
    this.i = i;
    this.dom = initialDomBySpecies || {};
    this.cache = new Map();
  }
  Runner.prototype.unit = function (scenario, config, startAge, initialLive, firstActionYear) {
    const fy = firstActionYear || 1;
    const key = [scenario, config.species, config.productivityMethod, config.productivityValue, config.pineSiteClass,
      startAge, initialLive, fy].join('|');
    if (!this.cache.has(key)) {
      this.cache.set(key, runForest(Object.assign({}, this.base, {
        scenario, config, startAge, initialLiveC: initialLive, firstActionYear: fy,
        initialDomPools: this.dom[config.species] || null,
      })));
    }
    return this.cache.get(key);
  };
  Runner.prototype.withRetention = function (scenario, config, startAge, initialLive, landscape) {
    const i = this.i;
    const rot = scaledRotation(config, i.region);
    let base;
    if (landscape && i.landscapeBacklogYears > 0 && scenario !== 'natural') {
      let limit = rot + (scenario === 'extended' ? i.extensionYears : 0);
      if (scenario === 'continuous') limit = Math.max(1, Math.round(i.ccfFirstCutFraction * rot));
      if (startAge >= limit) {
        const parts = [0, 1, 2, 3].map((q) => ({weight: 0.25,
          run: this.unit(scenario, config, startAge, initialLive, 1 + Math.round((i.landscapeBacklogYears * q) / 4))}));
        base = combineRuns(parts);
      } else {
        base = this.unit(scenario, config, startAge, initialLive);
      }
    } else {
      base = this.unit(scenario, config, startAge, initialLive);
    }
    if (!CLEARCUT_SCENARIOS.includes(scenario) || i.retentionShare <= 0) return base;
    return combineRuns([
      {weight: 1 - i.retentionShare, run: base},
      {weight: i.retentionShare, run: this.unit('natural', config, startAge, initialLive)},
    ]);
  };
  Runner.prototype.management = function (scenario, config, startAge, initialLive, landscape) {
    const i = this.i;
    const weights = scenario === 'mix' ? mixWeights(i) : {[scenario]: 1};
    const parts = [];
    speciesConfigs(config).forEach(([sw, scfg]) => {
      if (!landscape) {
        PURE_SCENARIOS.forEach((s) => {
          const w = weights[s] || 0;
          if (w > 0) parts.push({weight: sw * w, run: this.withRetention(s, scfg, startAge, initialLive, false)});
        });
        return;
      }
      const units = landscapeUnits(i);
      const wn = weights.natural || 0;
      const protect = i.landscapeProtectOldest && wn > 0 && wn < 1;
      const protFrac = {};
      if (protect) {
        let remaining = wn;
        for (let idx = units.length - 1; idx >= 0; idx -= 1) {
          const [age, uw] = units[idx];
          const take = Math.min(uw, remaining);
          protFrac[age] = uw > 0 ? take / uw : 0;
          remaining -= take;
        }
      }
      units.forEach(([age, uw]) => {
        const pf = protect ? (protFrac[age] || 0) : null;
        PURE_SCENARIOS.forEach((s) => {
          const w = weights[s] || 0;
          if (w <= 0) return;
          const frac = protect ? (s === 'natural' ? pf : ((1 - pf) * w) / (1 - wn)) : w;
          if (frac > 0) parts.push({weight: sw * uw * frac, run: this.withRetention(s, scfg, age, 0, true)});
        });
      });
    });
    return combineRuns(parts);
  };

  function staticReference(i, factors, initialLive, dom0) {
    const n = i.analysisYears + 1;
    const out = {};
    SERIES_KEYS.forEach((k) => { out[k] = new Array(n).fill(0); });
    out.age = new Array(n).fill(0);
    out.event = new Array(n).fill('');
    const startAge = i.projectType === 'existing' ? i.referenceStartAge : 0;
    const [dw0, hu0] = dom0 || [i.initialDom * 0.2, i.initialDom * 0.8];
    const domInit = dw0 + hu0;
    const dwShare = domInit > 0 ? dw0 / domInit : 0.2;
    for (let y = 0; y < n; y += 1) {
      out.live[y] = initialLive;
      out.age[y] = startAge + y;
      if (!i.includeSoilDom) continue;
      let domTotal;
      let socStock;
      if (i.referenceScenario === 'noChange') {
        domTotal = domInit;
        socStock = i.initialSoc0to50;
      } else if (i.referenceSoilMethod === 'gisDirect') {
        domTotal = domInit + y * i.gisRefDomChange;
        socStock = i.initialSoc0to50 + y * i.gisRefSocChange;
      } else {
        domTotal = domInit + y * factors.refDom;
        socStock = i.initialSoc0to50 + y * factors.refSoc;
      }
      domTotal = Math.max(0, domTotal);
      out.deadwood[y] = domTotal * dwShare;
      out.humus[y] = domTotal * (1 - dwShare);
      out.soc[y] = Math.max(0, socStock);
    }
    out.rotation = null;
    return out;
  }

  // Avklingande historiskt produktlager inkl. substitution när produkterna kasseras.
  function addHistoricHwp(run, poolSawn, poolPaper, i) {
    const kSawn = Math.LN2 / i.hwpHalfLifeSawnwood;
    const kPaper = Math.LN2 / i.hwpHalfLifePaper;
    let cum = 0;
    for (let t = 0; t < run.live.length; t += 1) {
      if (t > 0) {
        const df = substitutionFactors(i, i.startYear + t);
        const extra = poolSawn * Math.exp(-kSawn * (t - 1)) * (-Math.expm1(-kSawn)) * df.eolSawnwood
          + poolPaper * Math.exp(-kPaper * (t - 1)) * (-Math.expm1(-kPaper)) * df.eolPaper;
        cum += extra;
        run.substAnnual[t] += extra;
      }
      run.substCum[t] += cum;
      run.hwpSawn[t] += poolSawn * Math.exp(-kSawn * t);
      run.hwpPaper[t] += poolPaper * Math.exp(-kPaper * t);
    }
  }

  // Död ved och förna/humus i jämvikt med historiskt trakthyggesbruk (landskapsläge), per trädslag.
  let spinMemo = {key: null, value: null};
  function spinUpDom(i, projectConfig, common) {
    const memoKey = JSON.stringify(Object.assign({}, i, {projectForestScenario: null, systemBoundary: null,
      referenceScenario: null, referenceForestScenario: null, projectName: null}));
    if (spinMemo.key === memoKey) return spinMemo.value;
    const value = spinUpDomRaw(i, projectConfig, common);
    spinMemo = {key: memoKey, value};
    return value;
  }
  function spinUpDomRaw(i, projectConfig, common) {
    const spin = Object.assign({}, i, {analysisYears: 300, includeSoilDom: true});
    const base = Object.assign({}, common, {years: 300, params: spin, includeSoil: true, applyLandUseFactors: false});
    const out = {};
    speciesConfigs(projectConfig).forEach(([, scfg]) => {
      const runner = new Runner(base, spin, null);
      const hist = runner.management('conventional', scfg, 0, 0, true);
      const rot = scaledRotation(scfg, i.region);
      const acc = {litter: 0, fine: 0, coarse: 0, humus: 0};
      let count = 0;
      for (let t = Math.max(0, 300 - 2 * rot); t <= 300; t += 1) {
        acc.litter += hist.pLit[t]; acc.fine += hist.pFine[t]; acc.coarse += hist.pCoarse[t]; acc.humus += hist.pHum[t]; count += 1;
      }
      out[scfg.species] = {litter: acc.litter / count, fine: acc.fine / count, coarse: acc.coarse / count, humus: acc.humus / count};
    });
    return out;
  }

  function boundaryStock(run, t, boundary, includeStruct) {
    const struct = includeStruct && boundary !== 'ecosystem' ? run.structural[t] : 0;
    return boundaryStockBase(run, t, boundary) + struct;
  }
  function boundaryStockBase(run, t, boundary) {
    const eco = run.live[t] + run.deadwood[t] + run.humus[t] + run.soc[t];
    if (boundary === 'ecosystem') return eco;
    const hwp = run.hwpSawn[t] + run.hwpPaper[t];
    if (boundary === 'hwp') return eco + hwp;
    return eco + hwp + run.substCum[t];
  }

  function parityYear(series) {
    // Första år varefter det kumulativa nettot förblir >= 0 resten av perioden.
    let candidate = null;
    for (let t = series.length - 1; t >= 0; t -= 1) {
      if (series[t] >= -1e-9) candidate = t;
      else break;
    }
    return candidate;
  }

  function simulate(rawInputs) {
    const i = normaliseInputs(rawInputs);
    const projectConfig = projectForestConfig(i);
    const refConfig = referenceForestConfig(i);
    const projectCurve = {bonitet: bonitetFromForestConfig(projectConfig)};
    const refCurve = {bonitet: bonitetFromForestConfig(refConfig)};
    const landKey = landFactorKey(i);
    const rawFactors = LAND_FACTORS[landKey] || LAND_FACTORS['unknown|mineral|notApplicable'];
    const scaleFactors = f => Object.fromEntries(Object.entries(f).map(([k,v]) =>
      [k, typeof v === 'number' ? v * i.landFactorMultiplier : v]));
    const factors = scaleFactors(rawFactors);
    // Bakgrund på befintlig skogsmark är gemensam. Övergångsschabloner används bara vid markomställning.
    const forestFactors = scaleFactors(Object.assign({}, LAND_FACTORS['unknown|mineral|notApplicable'],
      i.soilType === 'organic' ? {soc1to20:-1.2, soc21to100:-1.2, soc101plus:-1.2, refSoc:-1.2} : {}));
    const projectFactors = i.currentLandUse === 'forest' ? forestFactors : factors;
    const warnings = [
      'Version 10.6: planeringsmodell. Faktor 1,06 och humusförlust 15 % är kvarvarande scenariovärden, inte generellt fältvaliderade konstanter.',
      'NEP-proxyn återlägger virkesexport till ekosystemets lagerändring; laterala flöden och alla växthusgaser ingår inte.'
    ];
    if (i.projectForestScenario === 'intensive') warnings.push('Intensivpåslaget är ett tillväxtscenario. Kvävedos, N2O och gödseltillverkning ingår inte; resultatet är inte gödslingens fulla klimatnetto.');
    const params = i;
    const existing = i.projectType === 'existing';
    const landscape = i.projectType === 'landscape';

    if (i.currentLandUse === 'sealed' && i.restorationScenario === 'unspecified') {
      warnings.push('Hårdgjord mark utan specificerad återställning ger ett försiktigt markkolsantagande nära noll.');
    }
    if (i.soilType === 'organic') {
      warnings.push('Organisk jord/torv har mycket hög osäkerhet och kan ge stora långvariga utsläpp. Platsspecifik utredning krävs.');
      if (i.projectForestScenario === 'continuous' || i.projectForestScenario === 'mix') {
        warnings.push('Finska studier (Lehtonen m.fl. 2023; Korkiakoski m.fl. 2023) visar att kontinuitetsskogsbruk på näringsrik dikad torvmark kan minska markens utsläpp jämfört med kalhygge. Den effekten ingår inte i modellens torvfaktorer.');
      }
    }
    if (existing && i.initialLiveC <= 0) {
      warnings.push('Initial levande biomassa saknas för befintlig skog. År-0-lagret skattas från tillväxtkurvan för ett gallrat bestånd.');
    }
    if (i.referenceScenario === 'continuedLandUse' && i.currentLandUse === 'forest') {
      warnings.push('”Fortsatt nuvarande markanvändning” för skogsmark håller levande trädbiomassa konstant. Välj skogsbruk som referens för aktivt brukande.');
    }
    if (i.referenceSoilMethod === 'gisDirect' && i.referenceScenario !== 'conventionalForest') {
      warnings.push('GIS Change_SOC och Change_DOM behandlas som färdiga årliga nettoförändringar. Ingen extra processmodell läggs på referensens SOC/DOM.');
    }
    if (i.analysisYears > 200) {
      warnings.push('Resultat efter cirka 200 år är särskilt osäkra och bör tolkas som scenarier, inte prognoser.');
    }
    if (projectCurve.bonitet < 4 || projectCurve.bonitet > 12) {
      warnings.push('Vald bonitet ligger långt från Götalands medelbonitet 8,8 m³sk/ha,år. Skalning av Riksskogstaxeringens åldersprofil blir då extra osäker.');
    }
    if (i.systemBoundary === 'substitution') {
      warnings.push('Substitution ingår inte i den nationella växthusgasrapporteringen och är mycket osäker. Val av substitutionsnivå kan avgöra vilket scenario som ser bäst ut (Englund m.fl. 2025).');
    }
    if (i.projectForestScenario === 'continuous' && i.projectType === 'new') {
      warnings.push('Kontinuitetsskogsbruk på ny mark förutsätter att ett bestånd först etableras. Modellen låter beståndet växa som likåldrigt fram till första blädningen.');
    }
    const capCheck = (share, who) => {
      if (share <= 0) return;
      const caps = [i.productSawnFinal, i.productSawnCcf].concat(i.thinningCount > 0 ? [i.productSawnThinning] : []);
      const minCap = Math.min.apply(null, caps);
      if (share > minCap + 1e-9) {
        warnings.push(`Andelen stomvirke i ${who} (${Math.round(share * 100)} %) är större än andelen sågade trävaror för vissa avverkningstyper (minst ${Math.round(minCap * 100)} %). Stomvirket begränsas då till hela det sågade flödet för de avverkningarna.`);
      }
    };
    capCheck(i.structuralShareProject, 'projektet');
    if (i.referenceScenario === 'conventionalForest') capCheck(i.structuralShareReference, 'referensen');
    if ((i.structuralShareProject > 0 || i.structuralShareReference > 0) && i.includeStructural) {
      warnings.push((i.systemBoundary === 'ecosystem' ? 'Ekosystemgränsen utesluter stomvirket. ' : '') + 'Inbyggt stomvirke ingår endast inom produktgränser i nettoresultatet och redovisas separat. Lagringen i byggnader ingår i den nationella rapporteringen endast som en del av träprodukter och räknas inte som ett separat upptag.');
    } else if (i.structuralShareProject > 0 || i.structuralShareReference > 0) {
      warnings.push('Inbyggt stomvirke redovisas separat men ingår inte i nettoresultatet, som då beräknas precis som utan stomvirke.');
    }
    if (i.disturbanceLevel !== 'off') {
      warnings.push('Stormrisk är en förenklad känslighetsanalys: en förväntad årlig andel stormfälld biomassa som ökar med ålder och strax efter gallring. Enskilda stormar och granbarkborreutbrott modelleras inte.');
    }
    if (landscape && i.currentLandUse !== 'forest') {
      warnings.push('Landskapsläget beskriver befintlig skog. Välj Skogsmark som nuvarande markanvändning för rimliga mark- och referensantaganden.');
    }

    const common = {
      years: i.analysisYears,
      params,
      factors,
      includeSoil: i.includeSoilDom,
      initialSoc: i.initialSoc0to50,
      initialDom: i.initialDom,
      startYear: i.startYear,
    };

    const startP = existing ? i.projectStartAge : 0;
    const startR = existing ? i.referenceStartAge : 0;
    const initLive = existing ? i.initialLiveC : 0;
    const useEq = i.includeSoilDom && (landscape || (existing && i.currentLandUse === 'forest' && i.domEquilibrium));
    const dom0 = useEq ? spinUpDom(i, projectConfig, common) : null;
    const prun = new Runner(Object.assign({}, common, {factors: projectFactors, applyLandUseFactors: true, structuralShare: i.structuralShareProject}), i, dom0);
    const project = prun.management(i.projectForestScenario, projectConfig, startP, initLive, landscape);
    const refParams = Object.assign({}, i, {mixNatural:i.referenceProtectedShare,
      mixConventional:0, mixExtended:0, mixContinuous:0, mixIntensive:0});
    const refMixKey = {conventional:'mixConventional', extended:'mixExtended', continuous:'mixContinuous', intensive:'mixIntensive'}[i.referenceForestScenario];
    if (refMixKey) refParams[refMixKey] = 1 - i.referenceProtectedShare;
    else refParams.mixNatural = 1;
    const rrun = new Runner(Object.assign({}, common, {factors:forestFactors, applyLandUseFactors:true,
      structuralShare:i.structuralShareReference}), refParams, dom0);
    let reference;
    if (i.referenceScenario === 'conventionalForest') {
      reference = rrun.management(i.referenceProtectedShare > 0 ? 'mix' : i.referenceForestScenario, refConfig, startR, initLive, landscape);
    } else {
      reference = staticReference(i, factors,
        landscape ? project.live[0] : (existing ? i.initialLiveC : 0),
        useEq ? [project.deadwood[0], project.humus[0]] : null);
    }
    if (landscape) {
      // Historiskt produktlager i jämvikt med trakthyggesbruk; samma i projekt och referens.
      const hist = rrun.management('conventional', projectConfig, 0, 0, true);
      const n = Math.max(1, i.analysisYears);
      let sumSawn = 0;
      let sumPaper = 0;
      for (let t = 1; t < hist.sawnIn.length; t += 1) { sumSawn += hist.sawnIn[t]; sumPaper += hist.paperIn[t]; }
      const poolSawn = sumSawn / n / (Math.LN2 / i.hwpHalfLifeSawnwood);
      const poolPaper = sumPaper / n / (Math.LN2 / i.hwpHalfLifePaper);
      addHistoricHwp(project, poolSawn, poolPaper, i);
      addHistoricHwp(reference, poolSawn, poolPaper, i);
    }

    const rows = [];
    const boundary = i.systemBoundary;
    const inc = i.includeStructural && boundary !== 'ecosystem';
    const p0 = {eco: boundaryStock(project, 0, 'ecosystem'), hwp: boundaryStock(project, 0, 'hwp'), sub: boundaryStock(project, 0, 'substitution')};
    const r0 = {eco: boundaryStock(reference, 0, 'ecosystem'), hwp: boundaryStock(reference, 0, 'hwp'), sub: boundaryStock(reference, 0, 'substitution')};
    const netSeries = {ecosystem: [], hwp: [], substitution: [], structural: []};

    for (let t = 0; t <= i.analysisYears; t += 1) {
      const pEco = boundaryStock(project, t, 'ecosystem');
      const rEco = boundaryStock(reference, t, 'ecosystem');
      const pSys = boundaryStock(project, t, boundary, inc);
      const rSys = boundaryStock(reference, t, boundary, inc);
      const pSysPrev = t > 0 ? boundaryStock(project, t - 1, boundary, inc) : pSys;
      const rSysPrev = t > 0 ? boundaryStock(reference, t - 1, boundary, inc) : rSys;
      const p0b = (boundary === 'ecosystem' ? p0.eco : (boundary === 'hwp' ? p0.hwp : p0.sub)) + (inc ? project.structural[0] : 0);
      const r0b = (boundary === 'ecosystem' ? r0.eco : (boundary === 'hwp' ? r0.hwp : r0.sub)) + (inc ? reference.structural[0] : 0);

      const grossAnnualC = pSys - pSysPrev;
      const referenceAnnualC = rSys - rSysPrev;
      const grossCumulativeC = pSys - p0b;
      const referenceCumulativeC = rSys - r0b;
      const netAnnualC = grossAnnualC - referenceAnnualC;
      const netCumulativeC = grossCumulativeC - referenceCumulativeC;

      netSeries.ecosystem.push(((pEco - p0.eco) - (rEco - r0.eco)) * CO2_PER_C);
      netSeries.hwp.push(((boundaryStock(project, t, 'hwp') - p0.hwp) - (boundaryStock(reference, t, 'hwp') - r0.hwp)) * CO2_PER_C);
      netSeries.substitution.push(((boundaryStock(project, t, 'substitution') - p0.sub) - (boundaryStock(reference, t, 'substitution') - r0.sub)) * CO2_PER_C);
      netSeries.structural.push(((project.structural[t] - project.structural[0]) - (reference.structural[t] - reference.structural[0])) * CO2_PER_C);

      rows.push({
        year: t,
        calendarYear: i.startYear + t,
        projectAge: project.age[t],
        projectEvent: project.event[t],
        projectHarvest: Boolean(project.event[t]),
        projectLiveC: project.live[t],
        projectMortalityC: project.mortality[t],
        projectHarvestResidueC: project.residue[t],
        projectDeadwoodC: project.deadwood[t],
        projectLitterInputC: project.litter[t],
        projectHumusC: project.humus[t],
        projectSocC: project.soc[t],
        projectEcosystemC: pEco,
        projectNepProxyC: t > 0 ? pEco - boundaryStock(project,t-1,'ecosystem') + project.exportC[t] : 0,
        projectHwpC: project.hwpSawn[t] + project.hwpPaper[t],
        projectHwpSawnC: project.hwpSawn[t],
        projectHwpPaperC: project.hwpPaper[t],
        projectSubstAnnualC: project.substAnnual[t],
        projectSubstCumC: project.substCum[t],
        projectHarvestStemC: project.harvestStemC[t],
        projectHarvestTotalC: project.harvestTotalC[t],
        projectSawnInC: project.sawnIn[t],
        projectHarvestM3: project.harvestM3[t],
        projectEnergyC: project.energyC[t],
        projectRhC: project.rh[t],
        projectStormC: project.stormC[t],
        referenceRhC: reference.rh[t],
        projectStructuralC: project.structural[t],
        projectStructuralInC: project.structIn[t],
        projectSystemC: pSys,
        grossAnnualC,
        grossCumulativeC,
        grossAnnualCo2: grossAnnualC * CO2_PER_C,
        grossCumulativeCo2: grossCumulativeC * CO2_PER_C,

        referenceAge: reference.age[t],
        referenceEvent: reference.event[t],
        referenceHarvest: Boolean(reference.event[t]),
        referenceLiveC: reference.live[t],
        referenceMortalityC: reference.mortality[t],
        referenceHarvestResidueC: reference.residue[t],
        referenceDeadwoodC: reference.deadwood[t],
        referenceLitterInputC: reference.litter[t],
        referenceHumusC: reference.humus[t],
        referenceSocC: reference.soc[t],
        referenceEcosystemC: rEco,
        referenceNepProxyC: t > 0 ? rEco - boundaryStock(reference,t-1,'ecosystem') + reference.exportC[t] : 0,
        projectExportC: project.exportC[t],
        referenceExportC: reference.exportC[t],
        referenceHwpC: reference.hwpSawn[t] + reference.hwpPaper[t],
        referenceSubstCumC: reference.substCum[t],
        referenceHarvestStemC: reference.harvestStemC[t],
        referenceHarvestTotalC: reference.harvestTotalC[t],
        referenceSawnInC: reference.sawnIn[t],
        referenceHarvestM3: reference.harvestM3[t],
        referenceStructuralC: reference.structural[t],
        referenceStructuralInC: reference.structIn[t],
        referenceSystemC: rSys,
        referenceAnnualC,
        referenceCumulativeC,
        referenceAnnualCo2: referenceAnnualC * CO2_PER_C,
        referenceCumulativeCo2: referenceCumulativeC * CO2_PER_C,

        netAnnualC,
        netCumulativeC,
        netAnnualCo2: netAnnualC * CO2_PER_C,
        netCumulativeCo2: netCumulativeC * CO2_PER_C,
        netCumulativeEcosystemCo2: netSeries.ecosystem[t],
        netCumulativeHwpCo2: netSeries.hwp[t],
        netCumulativeSubstitutionCo2: netSeries.substitution[t],
        netCumulativeStructuralCo2: netSeries.structural[t],
        projectStockCo2: pSys * CO2_PER_C,
        referenceStockCo2: rSys * CO2_PER_C,
      });
    }

    const last = rows[rows.length - 1];
    const years = Math.max(1, i.analysisYears);
    const sum = (key) => rows.reduce((acc, r) => acc + r[key], 0);
    const summary = {
      modelVersion: MODEL_VERSION,
      systemBoundary: boundary,
      systemBoundaryLabel: BOUNDARY_LABELS[boundary],
      projectScenarioLabel: SCENARIO_LABELS[i.projectForestScenario],
      referenceProtectedShare: i.referenceProtectedShare,
      referenceScenarioLabel: i.referenceScenario === 'conventionalForest' ? SCENARIO_LABELS[i.referenceForestScenario] : null,
      projectBonitet: projectCurve.bonitet,
      referenceBonitet: refCurve.bonitet,
      projectSpeciesLabel: SPECIES_LABELS[projectConfig.species],
      referenceSpeciesLabel: SPECIES_LABELS[refConfig.species],
      landFactorKey: landKey,
      soilUncertainty: factors.uncertainty,
      grossCumulativeCo2PerHa: last.grossCumulativeCo2,
      referenceCumulativeCo2PerHa: last.referenceCumulativeCo2,
      netCumulativeCo2PerHa: last.netCumulativeCo2,
      netByBoundaryCo2PerHa: {
        ecosystem: last.netCumulativeEcosystemCo2,
        hwp: last.netCumulativeHwpCo2,
        substitution: last.netCumulativeSubstitutionCo2,
      },
      grossAverageCo2PerHaYear: last.grossCumulativeCo2 / years,
      netAverageCo2PerHaYear: last.netCumulativeCo2 / years,
      grossTotalCo2: last.grossCumulativeCo2 * i.areaHa,
      netTotalCo2: last.netCumulativeCo2 * i.areaHa,
      projectStockCo2PerHa: last.projectStockCo2,
      referenceStockCo2PerHa: last.referenceStockCo2,
      projectMeanHarvestM3: sum('projectHarvestM3') / years,
      referenceMeanHarvestM3: sum('referenceHarvestM3') / years,
      carbonParityYear: parityYear(rows.map((r) => r.netCumulativeCo2)),
      structural: {
        active: i.structuralShareProject > 0 || i.structuralShareReference > 0,
        included: inc,
        shareProject: i.structuralShareProject,
        shareReference: i.structuralShareReference,
        projectStockCo2PerHa: last.projectStructuralC * CO2_PER_C,
        referenceStockCo2PerHa: last.referenceStructuralC * CO2_PER_C,
        netCo2PerHa: last.netCumulativeStructuralCo2,
        projectMeanInflowCo2PerHaYear: (sum('projectStructuralInC') / years) * CO2_PER_C,
        referenceMeanInflowCo2PerHaYear: (sum('referenceStructuralInC') / years) * CO2_PER_C,
      },
      projectRotation: project.rotation,
      referenceRotation: reference.rotation,
      mixWeights: i.projectForestScenario === 'mix' ? mixWeights(i) : null,
      calibration: 'Riksskogstaxeringen Skogsdata 2025 (grundtillväxt); Stål m.fl. 2024 (CCF-faktor 1,06)',
    };

    return {inputs: i, rows, summary, warnings};
  }

  // Kör alla skötselmetoder med samma ståndort, referens och parametrar.
  function compareScenarios(rawInputs, scenarios) {
    const list = scenarios || COMPARISON_SCENARIOS;
    return list.map((scenario) => {
      const result = simulate(Object.assign({}, rawInputs, {projectForestScenario: scenario}));
      const pick = (year) => {
        const row = result.rows[Math.min(year, result.rows.length - 1)];
        return row ? row.netCumulativeCo2 : null;
      };
      return {
        scenario,
        label: SCENARIO_LABELS[scenario],
        series: result.rows.map((r) => r.netCumulativeCo2),
        netAt50: result.inputs.analysisYears >= 50 ? pick(50) : null,
        netAt100: result.inputs.analysisYears >= 100 ? pick(100) : null,
        netAtEnd: result.summary.netCumulativeCo2PerHa,
        meanHarvestM3: result.summary.projectMeanHarvestM3,
        parityYear: result.summary.carbonParityYear,
        endStockCo2: result.summary.projectStockCo2PerHa,
        structuralNetAtEnd: result.summary.structural.netCo2PerHa,
      };
    });
  }

  return {
    MODEL_VERSION,
    CO2_PER_C,
    DEFAULT_INPUTS,
    SPECIES_LABELS,
    SCENARIO_LABELS,
    PURE_SCENARIOS,
    COMPARISON_SCENARIOS,
    BOUNDARY_LABELS,
    SUBSTITUTION_SETS,
    H100_TABLES,
    SPECIES_PARAMS,
    NFI_GOTALAND_MEAN_BONITET,
    NFI_GOTALAND_INCREMENT_BY_AGE,
    LAND_FACTORS,
    fodStep,
    normaliseInputs,
    bonitetFromForestConfig,
    projectForestConfig,
    referenceForestConfig,
    carbonPartition,
    carbonPerStemVolume,
    nfiIncrementAtAge,
    mortalityRateAtAge,
    liveCarbonAtAge,
    estimateInitialLiveC,
    substitutionFactors,
    runForest,
    siteIndex,
    timeScale,
    scaledRotation,
    SOIL,
    landscapeUnits,
    AGE_CLASS_KEYS,
    simulate,
    compareScenarios,
  };
});

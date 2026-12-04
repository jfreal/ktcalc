// A typical fielded kill team for each faction: which operatives, and how many of each.
//
// The faction data lists every operative a team COULD take, once each. Scoring that list directly
// gives wrong answers: a team of ten troopers and one specialist is not "half specialists", and a
// swarm of two-wound critters is not half the team's bodies. These lists are the team a player
// would normally put on the table.
//
// Operative ids are the data's ids without the faction prefix.
//
// `checked` says whether the list was compared against the team's selection rules:
//   false - written from memory of the rules; the model count and the picks may be off.
// Nothing here is checked yet. Treat every entry as a first draft until someone who plays the
// team confirms it, then flip its flag.

export type FieldedTeamList = {
  checked: boolean;
  models: [string, number][];
};

export const fieldedTeams: Record<string, FieldedTeamList> = {
  'kasrkin': { checked: false, models: [
    ['sergeant', 1], ['combat-medic', 1], ['demo-trooper', 1], ['gunner', 4], ['recon-trooper', 1],
    ['sharpshooter', 1], ['vox-trooper', 1]] },
  'angels-of-death': { checked: false, models: [
    ['intercessor-sergeant', 1], ['heavy-gunner', 1], ['eliminator-sniper', 1], ['intercessor-gunner', 1],
    ['assault-grenadier', 1], ['intercessor-warrior', 1]] },
  'battleclade': { checked: false, models: [
    ['technoarcheologist', 1], ['servitor-underseer', 1], ['gun-servitor', 2], ['breacher-servitor', 2],
    ['combat-servitor', 2], ['auto-proxy-servitor', 1], ['technomedic-servitor', 1]] },
  'celestian-insidiants': { checked: false, models: [
    ['superior', 1], ['abjuror', 1], ['censor', 1], ['cremator', 1], ['denuncia', 1], ['mortisanctus', 1],
    ['reliquarius', 1], ['warrior', 1]] },
  'death-korps': { checked: false, models: [
    ['watchmaster', 1], ['bruiser', 1], ['confidant', 1], ['gunner', 2], ['medic', 1], ['sapper', 1],
    ['sniper', 1], ['spotter', 1], ['veteran', 1], ['vox-operator', 1], ['zealot', 1], ['trooper', 2]] },
  'deathwatch': { checked: false, models: [
    ['watch-sergeant', 1], ['aegis-veteran', 1], ['breacher-veteran', 1], ['gunner-veteran', 1],
    ['marksman-veteran', 1]] },
  'elucidian-starstrider': { checked: false, models: [
    ['elucia-vhane', 1], ['canid', 1], ['death-cult-executioner', 1], ['lectro-maester', 1],
    ['rejuvenat-adept', 1], ['voidmaster', 1], ['voidsman', 4]] },
  'exaction-squad': { checked: false, models: [
    ['proctor-exactant', 1], ['castigator', 1], ['chirurgant', 1], ['gunner', 2], ['leashmaster', 1],
    ['cyber-mastiff', 1], ['marksman', 1], ['revelatum', 1], ['subductor', 1], ['vox-signifier', 1]] },
  'hunter-clade': { checked: false, models: [
    ['ranger-alpha', 1], ['ranger-diktat', 1], ['ranger-gunner', 1], ['ranger-surveyor', 1],
    ['vanguard-gunner', 1], ['vanguard-warrior', 1], ['ranger-warrior', 1], ['infiltrator-warrior', 1],
    ['ruststalker-warrior', 2]] },
  'imperial-navy-breacher': { checked: false, models: [
    ['sergeant-at-arms', 1], ['axejack', 1], ['endurant', 1], ['gunner', 2], ['grenadier', 1],
    ['hatchcutter', 1], ['surveyor', 1], ['void-jammer', 1], ['cat-unit', 1], ['gheistskull', 1],
    ['armsman', 1]] },
  'inquisitorial-agent': { checked: false, models: [
    ['interrogator', 1], ['tome-skull', 1], ['death-world-veteran', 1], ['enlightener', 1], ['hexorcist', 1],
    ['mystic', 1], ['pistolier', 1], ['questkeeper', 1], ['scion-gunner', 2], ['scion-medic', 1],
    ['scion-trooper', 1], ['scion-vox-operator', 1]] },
  'novitiates': { checked: false, models: [
    ['superior', 1], ['condemnor', 1], ['dialogus', 1], ['duellist', 1], ['exactor', 1], ['hospitaller', 1],
    ['penitent', 1], ['preceptor', 1], ['pronatus', 1], ['purgatus', 1]] },
  'phobos-strike-team': { checked: false, models: [
    ['incursor-sergeant', 1], ['incursor-marksman', 1], ['incursor-minelayer', 1], ['infiltrator-saboteur', 1],
    ['infiltrator-voxbreaker', 1], ['reiver-warrior', 1]] },
  'ratlings': { checked: false, models: [
    ['fixer', 1], ['battlemutt', 1], ['bullgryn', 1], ['ogryn', 1], ['big-shot', 1], ['bomber', 1],
    ['hardbit', 1], ['raider', 1], ['sneak', 1], ['sniper', 1], ['spotter', 1], ['stashmaster', 1],
    ['vox-thief', 1]] },
  'sanctifiers': { checked: false, models: [
    ['confessor', 1], ['cherub', 1], ['conflagrator', 1], ['death-cult-assassin', 1], ['drill-abbot', 1],
    ['persecutor', 1], ['miraculist', 1], ['missionary', 1], ['preacher', 1], ['reliquant', 1],
    ['salvationist', 1]] },
  'scout-squad': { checked: false, models: [
    ['sergeant', 1], ['heavy-gunner', 1], ['hunter', 1], ['sniper', 1], ['tracker', 1], ['warrior', 5]] },
  'tempestus-aquilons': { checked: false, models: [
    ['tempestor', 1], ['servo-sentry', 1], ['grenadier', 1], ['gunfighter', 1], ['gunner', 3],
    ['marksman', 1], ['precursor', 1], ['trooper', 1]] },
  'wolf-scouts': { checked: false, models: [
    ['pack-leader', 1], ['fangbearer', 1], ['frosteye', 1], ['gunner', 1], ['hunter', 1], ['trapmaster', 1]] },
  'blooded': { checked: false, models: [
    ['chieftain', 1], ['brimstone-grenadier', 1], ['butcher', 1], ['commsman', 1], ['corpseman', 1],
    ['flenser', 1], ['gunner', 2], ['ogryn', 1], ['sharpshooter', 1], ['thug', 1], ['trench-sweeper', 1],
    ['trooper', 1]] },
  'chaos-cult': { checked: false, models: [
    ['demagogue', 1], ['blessed-blade', 1], ['iconarch', 1], ['mindwitch', 1], ['devotee', 6], ['mutant', 3],
    ['torment', 1]] },
  'fellgor-ravager': { checked: false, models: [
    ['ironhorn', 1], ['deathknell', 1], ['fluxbray', 1], ['gnarlscar', 1], ['gorehorn', 1], ['herd-goad', 1],
    ['mangler', 1], ['shaman', 1], ['toxhorn', 1], ['vandal', 1]] },
  'gellerpox-infected': { checked: false, models: [
    ['vulgrar', 1], ['bloatspawn', 1], ['fleshscreamer', 1], ['lumberghast', 1], ['mutant', 4],
    ['glitchling', 4], ['cursemite', 2], ['eyestinger-swarm', 2], ['sludge-grub', 2]] },
  'goremonger': { checked: false, models: [
    ['blood-herald', 1], ['aspirant', 2], ['bloodtaker', 1], ['impaler', 1], ['inciter', 1],
    ['skullclaimer', 1], ['stalker', 1]] },
  'legionary': { checked: false, models: [
    ['aspiring-champion', 1], ['anointed', 1], ['balefire-acolyte', 1], ['butcher', 1], ['gunner', 1],
    ['heavy-gunner', 1]] },
  'murderwing': { checked: false, models: [
    ['chaos-lord', 1], ['curseclaw', 1], ['depredator', 1], ['huntmaster', 1], ['skysear', 1], ['shrieker', 1]] },
  'nemesis-claw': { checked: false, models: [
    ['visionary', 1], ['fearmonger', 1], ['gunner', 1], ['heavy-gunner', 1], ['screecher', 1], ['skinthief', 1]] },
  'plague-marines': { checked: false, models: [
    ['champion', 1], ['bombardier', 1], ['fighter', 1], ['heavy-gunner', 1], ['icon-bearer', 1],
    ['plaguecaster', 1]] },
  'warpcoven': { checked: false, models: [
    ['sorcerer-destiny', 1], ['sorcerer-warpfire', 1], ['rubric-gunner', 1], ['rubric-icon-bearer', 1],
    ['rubric-warrior', 1], ['tzaangor-champion', 1], ['tzaangor-horn-bearer', 1]] },
  'blades-of-khaine': { checked: false, models: [
    ['dire-avenger-exarch', 1], ['dire-avenger-warrior', 2], ['howling-banshee-exarch', 1],
    ['howling-banshee-warrior', 2], ['striking-scorpion-exarch', 1], ['striking-scorpion-warrior', 1]] },
  'brood-brother': { checked: false, models: [
    ['commander', 1], ['agitator', 1], ['gunner', 2], ['iconward', 1], ['knife-fighter', 1], ['medic', 1],
    ['sapper', 1], ['sniper', 1], ['veteran', 1], ['vox-operator', 1], ['trooper', 2], ['magus', 1]] },
  'canoptek-circle': { checked: false, models: [
    ['geomancer', 1], ['tomb-crawler', 1], ['macrocyte-accelerator', 1], ['macrocyte-reanimator', 1],
    ['macrocyte-warrior', 3]] },
  'corsair-voidscarred': { checked: false, models: [
    ['felarch', 1], ['gunner', 1], ['heavy-gunner', 1], ['kurnathi', 1], ['kurnite-hunter', 1],
    ['shade-runner', 1], ['soul-weaver', 1], ['starstorm-duellist', 1], ['way-seeker', 1]] },
  'farstalker-kinband': { checked: false, models: [
    ['kill-broker', 1], ['bow-hunter', 1], ['cold-blood', 1], ['cut-skin', 1], ['heavy-gunner', 1],
    ['hound', 2], ['long-sight', 1], ['pistolier', 1], ['stalker', 1], ['tracker', 1], ['warrior', 1]] },
  'hand-of-the-archon': { checked: false, models: [
    ['archsybarite', 1], ['agent', 1], ['crimson-duellist', 1], ['disciple-of-yaelindra', 1], ['elixicant', 1],
    ['flayer', 1], ['gunner', 1], ['heavy-gunner', 1], ['skysplinter-assassin', 1]] },
  'hearthkyn-salvagers': { checked: false, models: [
    ['theyn', 1], ['dozr', 1], ['field-medic', 1], ['grenadier', 1], ['gunner', 2], ['jump-pack-warrior', 1],
    ['kinlynk', 1], ['kognitaar', 1], ['lokatr', 1]] },
  'hernkyn-yaegir': { checked: false, models: [
    ['theyn', 1], ['bladekyn', 1], ['bombast', 1], ['gunner', 1], ['ironbraek', 1], ['riflekyn', 1],
    ['tracker', 1], ['warrior', 3]] },
  'hierotek-circle': { checked: false, models: [
    ['technomancer', 1], ['plasmacyte-accelerator', 1], ['plasmacyte-reanimator', 1], ['apprentek', 1],
    ['deathmark', 2], ['immortal-despotek', 1], ['immortal-guardian', 2]] },
  'kommandos': { checked: false, models: [
    ['boss-nob', 1], ['grot', 1], ['bomb-squig', 1], ['breacha-boy', 1], ['burna-boy', 1], ['comms-boy', 1],
    ['dakka-boy', 1], ['rokkit-boy', 1], ['slasha-boy', 1], ['snipa-boy', 1]] },
  'mandrakes': { checked: false, models: [
    ['nightfiend', 1], ['abyssal', 1], ['chooser', 1], ['dirgemaw', 1], ['shadeweaver', 1], ['warrior', 4]] },
  'pathfinders': { checked: false, models: [
    ['shasui', 1], ['blooded', 1], ['drone-controller', 1], ['transpectral-interference', 1],
    ['assault-grenadier', 1], ['comms-specialist', 1], ['medical-technician', 1], ['weapons-expert', 1],
    ['marksman', 1], ['shasla', 2], ['mb3-recon-drone', 1], ['mv7-marker-drone', 1]] },
  'raveners': { checked: false, models: [
    ['prime', 1], ['felltalon', 1], ['tremorscythe', 1], ['venomspitter', 1], ['wrecker', 1]] },
  'vespid-stingwings': { checked: false, models: [
    ['strain-leader', 1], ['oversight-drone', 1], ['longsting', 1], ['shadestrain', 1], ['skyblast', 1],
    ['swarmguard', 1], ['warrior', 4]] },
  'void-dancer-troupe': { checked: false, models: [
    ['lead-player', 1], ['death-jester', 1], ['shadowseer', 1], ['player', 5]] },
  'wrecka-krew': { checked: false, models: [
    ['boss-nob', 1], ['bomb-squig', 1], ['breaka-demolisha', 1], ['breaka-fighter', 1], ['breaka-krusha', 1],
    ['tankbusta-gunner', 1], ['tankbusta-rokkiteer', 1]] },
  'wyrmblade': { checked: false, models: [
    ['neophyte-leader', 1], ['kelermorph', 1], ['locus', 1], ['sanctus-sniper', 1], ['neophyte-gunner', 2],
    ['neophyte-heavy-gunner', 2], ['neophyte-icon-bearer', 1], ['neophyte-warrior', 5]] },
  'xv26-stealth-battlesuits': { checked: false, models: [
    ['shasvre', 1], ['designator', 1], ['infiltrator', 1], ['liberator', 1], ['lodestar', 1],
    ['neutraliser', 1], ['mv15-gun-drone', 1], ['mv75-marker-drone', 1]] },
};

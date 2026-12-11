'use strict';

function normaliserRace(s) {
  return (s || '').toLowerCase()
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/['']/g, ' ')
    .replace(/[-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ── Familles génériques — jamais d'alerte poids ───────────────────────────
const FAMILLES = {
  'berger':       ['Berger Allemand','Berger Australien','Berger Belge Malinois','Berger Belge Tervueren','Berger Belge Groenendael','Berger Belge Laekenois','Berger Blanc Suisse','Berger de Brie (Briard)','Berger de Beauce (Beauceron)','Berger des Pyrénées','Berger des Shetland'],
  'berger belge': ['Berger Belge Malinois','Berger Belge Tervueren','Berger Belge Groenendael','Berger Belge Laekenois'],
  'setter':       ['Setter Irlandais','Setter Anglais','Setter Gordon'],
  'caniche':      ['Caniche Standard','Caniche Moyen','Caniche Nain','Caniche Toy'],
  'braque':       ['Braque Allemand','Braque de Weimar','Braque d\'Auvergne','Braque du Bourbonnais','Braque Français','Braque Hongrois (Vizsla)'],
  'terrier':      ['Bedlington Terrier','Border Terrier','Boston Terrier','Bull Terrier','Bull Terrier Miniature','Cairn Terrier','Fox Terrier','Jack Russell Terrier','Skye Terrier','Staffordshire Bull Terrier','American Staffordshire Terrier','Westie (West Highland White Terrier)','Terrier Noir Russe','Yorkshire Terrier'],
  'teckel':       ['Teckel Standard','Teckel Nain','Teckel Kaninchen'],
  'dachshund':    ['Teckel Standard','Teckel Nain','Teckel Kaninchen'],
  'schnauzer':    ['Schnauzer Nain','Schnauzer Moyen'],
  'bouledogue':   ['Bouledogue Français','Bouledogue Anglais'],
  'bulldog':      ['Bouledogue Français','Bouledogue Anglais'],
  'bichon':       ['Bichon Frisé','Bichon Maltais','Bichon Havanais'],
  'spitz':        ['Spitz Nain (Poméranien)','Spitz Moyen','Grand Spitz','Wolfsspitz (Keeshond)'],
  'levrier':      ['Greyhound','Whippet','Galgo Espagnol','Saluki','Lévrier Afghan','Lévrier Irlandais'],
  'epagneul':     ['Cocker Anglais','Cocker Américain','Épagneul Breton','Épagneul Français','Épagneul Springer Anglais','Épagneul Nain Continental (Papillon)','Cavalier King Charles Spaniel'],
  'cocker':       ['Cocker Anglais','Cocker Américain'],
  'basset':       ['Basset Hound','Basset Fauve de Bretagne','Basset Artésien Normand'],
  'corgi':        ['Welsh Corgi Pembroke','Welsh Corgi Cardigan'],
};

// ── Référentiel des races ─────────────────────────────────────────────────
// Champs : nom, synonymes[], male:{min,max}, femelle:{min,max},
//          type_source ('standard'|'usage'|'estimation'), fci,
//          no_max (bool — alerte côté léger seulement)
const REFERENTIEL = [

  // ── Bergers et chiens de troupeau ────────────────────────────────────────
  { nom:'Berger Allemand',               synonymes:['berge allemand','german shepherd'],                                                   male:{min:30,max:40}, femelle:{min:22,max:32}, type_source:'standard',   fci:166 },
  { nom:'Berger Australien',             synonymes:['aussie'],                                                                              male:{min:23,max:29}, femelle:{min:16,max:25}, type_source:'estimation', fci:342 },
  { nom:'Berger Belge Malinois',         synonymes:['malinois'],                                                                            male:{min:25,max:30}, femelle:{min:20,max:25}, type_source:'standard',   fci:15  },
  { nom:'Berger Belge Tervueren',        synonymes:['tervueren','tervuren'],                                                                male:{min:25,max:30}, femelle:{min:20,max:25}, type_source:'standard',   fci:15  },
  { nom:'Berger Belge Groenendael',      synonymes:['groenendael'],                                                                         male:{min:25,max:30}, femelle:{min:20,max:25}, type_source:'standard',   fci:15  },
  { nom:'Berger Belge Laekenois',        synonymes:['laekenois'],                                                                           male:{min:25,max:30}, femelle:{min:20,max:25}, type_source:'estimation', fci:15  },
  { nom:'Berger Blanc Suisse',           synonymes:['berger blanc','white swiss shepherd'],                                                  male:{min:30,max:40}, femelle:{min:25,max:35}, type_source:'estimation', fci:347 },
  { nom:'Berger de Brie (Briard)',       synonymes:['briard','berger de brie'],                                                             male:{min:30,max:40}, femelle:{min:25,max:35}, type_source:'estimation', fci:113 },
  { nom:'Berger de Beauce (Beauceron)', synonymes:['beauceron','bas rouge','berger de beauce'],                                             male:{min:30,max:45}, femelle:{min:25,max:38}, type_source:'estimation', fci:44  },
  { nom:'Berger des Pyrénées',           synonymes:['berger des pyrenees','berger des pirenees','berger des pirenees','berger pyreneen'],   male:{min:8, max:15}, femelle:{min:7, max:13}, type_source:'standard',   fci:138 },
  { nom:'Berger des Shetland',           synonymes:['shetland sheepdog','shelti','sheltie'],                                                male:{min:6, max:12}, femelle:{min:6, max:10}, type_source:'estimation', fci:88  },
  { nom:'Border Collie',                 synonymes:[],                                                                                      male:{min:14,max:20}, femelle:{min:12,max:19}, type_source:'standard',   fci:297 },
  { nom:'Bouvier des Flandres',          synonymes:['bouvier flamand'],                                                                     male:{min:35,max:40}, femelle:{min:27,max:35}, type_source:'estimation', fci:191 },
  { nom:'Welsh Corgi Pembroke',          synonymes:['corgi pembroke','pembroke'],                                                           male:{min:10,max:12}, femelle:{min:9, max:11}, type_source:'standard',   fci:39  },
  { nom:'Welsh Corgi Cardigan',          synonymes:['corgi cardigan','cardigan'],                                                           male:{min:13,max:17}, femelle:{min:11,max:15}, type_source:'usage',      fci:38  },

  // ── Retrievers et chiens de rapport ──────────────────────────────────────
  { nom:'Labrador Retriever',            synonymes:['labrador','labradore'],                                                                male:{min:29,max:36}, femelle:{min:25,max:32}, type_source:'standard',   fci:122 },
  { nom:'Golden Retriever',             synonymes:['golden'],                                                                               male:{min:29,max:34}, femelle:{min:25,max:32}, type_source:'standard',   fci:111 },

  // ── Chiens courants et de chasse ─────────────────────────────────────────
  { nom:'Beagle',                        synonymes:[],                                                                                      male:{min:10,max:14}, femelle:{min:9, max:12}, type_source:'estimation', fci:161 },
  { nom:'Basset Hound',                  synonymes:['basset hound'],                                                                        male:{min:18,max:29}, femelle:{min:18,max:27}, type_source:'estimation', fci:163 },
  { nom:'Basset Fauve de Bretagne',      synonymes:['basset fauve'],                                                                        male:{min:16,max:18}, femelle:{min:16,max:18}, type_source:'usage',      fci:36  },
  { nom:'Basset Artésien Normand',       synonymes:['basset artesien normand','basset artesien'],                                           male:{min:8, max:13}, femelle:{min:8, max:13}, type_source:'usage',      fci:34  },
  { nom:'Braque Allemand',               synonymes:['braque allemand a poil court','deutsch kurzhaar'],                                     male:{min:25,max:32}, femelle:{min:20,max:27}, type_source:'estimation', fci:119 },
  { nom:'Braque de Weimar',             synonymes:['weimaraner','weimaranaire'],                                                            male:{min:30,max:40}, femelle:{min:25,max:35}, type_source:'estimation', fci:99  },
  { nom:"Braque d'Auvergne",            synonymes:["braque d auvergne"],                                                                   male:{min:22,max:28}, femelle:{min:18,max:24}, type_source:'estimation', fci:180 },
  { nom:'Braque du Bourbonnais',         synonymes:['braque du bourbonnais'],                                                               male:{min:16,max:24}, femelle:{min:16,max:24}, type_source:'estimation', fci:179 },
  { nom:'Braque Français',              synonymes:['braque francais'],                                                                      male:{min:22,max:32}, femelle:{min:20,max:28}, type_source:'estimation', fci:134 },
  { nom:'Braque Hongrois (Vizsla)',      synonymes:['vizsla','braque hongrois','vizla'],                                                    male:{min:22,max:30}, femelle:{min:18,max:25}, type_source:'estimation', fci:57  },
  { nom:'Épagneul Breton',              synonymes:['epagneul breton','breton'],                                                             male:{min:13,max:18}, femelle:{min:13,max:18}, type_source:'standard',   fci:95  },
  { nom:'Épagneul Français',            synonymes:['epagneul francais'],                                                                    male:{min:20,max:25}, femelle:{min:18,max:22}, type_source:'estimation', fci:175 },
  { nom:'Épagneul Springer Anglais',    synonymes:['springer spaniel anglais','springer spaniel','springer','english springer'],           male:{min:20,max:25}, femelle:{min:18,max:23}, type_source:'estimation', fci:128 },
  { nom:'Setter Irlandais',              synonymes:['irish setter','red setter'],                                                           male:{min:29,max:34}, femelle:{min:24,max:29}, type_source:'standard',   fci:120 },
  { nom:'Setter Anglais',               synonymes:['english setter'],                                                                       male:{min:25,max:36}, femelle:{min:20,max:32}, type_source:'estimation', fci:2   },
  { nom:'Setter Gordon',                 synonymes:['gordon setter'],                                                                        male:{min:25,max:32}, femelle:{min:20,max:28}, type_source:'usage',      fci:6   },
  { nom:'Cocker Anglais',               synonymes:['cocker spaniel','cocker anglais'],                                                      male:{min:12.7,max:14.5}, femelle:{min:11,max:13},   type_source:'standard',   fci:5   },
  { nom:'Cocker Américain',             synonymes:['american cocker','cocker americain'],                                                   male:{min:11,max:14}, femelle:{min:9, max:12}, type_source:'estimation', fci:167 },
  { nom:'Rhodesian Ridgeback',           synonymes:['ridgeback'],                                                                           male:{min:36,max:41}, femelle:{min:29,max:34}, type_source:'standard',   fci:146 },

  // ── Chiens de compagnie et nains ────────────────────────────────────────
  { nom:'Caniche Standard',              synonymes:['poodle standard'],                                                                     male:{min:20,max:32}, femelle:{min:18,max:28}, type_source:'estimation', fci:172 },
  { nom:'Caniche Moyen',                 synonymes:['poodle moyen'],                                                                        male:{min:10,max:15}, femelle:{min:10,max:15}, type_source:'usage',      fci:172 },
  { nom:'Caniche Nain',                  synonymes:['poodle nain'],                                                                         male:{min:4, max:7},  femelle:{min:4, max:7},  type_source:'usage',      fci:172 },
  { nom:'Caniche Toy',                   synonymes:['poodle toy'],                                                                          male:{min:2, max:4},  femelle:{min:2, max:4},  type_source:'standard',   fci:172 },
  { nom:'Cavalier King Charles Spaniel', synonymes:['cavalier king charles','cavalier'],                                                    male:{min:5.4,max:8}, femelle:{min:5.4,max:8}, type_source:'standard',   fci:136 },
  { nom:'Chihuahua',                     synonymes:['chiwawa','chihuaha','chiuaua','chiwuawa'],                                              male:{min:1, max:3},  femelle:{min:1, max:3},  type_source:'standard',   fci:218 },
  { nom:'Yorkshire Terrier',             synonymes:['yorkshire','yorkie','yorki'],                                                          male:{min:2, max:3.2},femelle:{min:2, max:3.2},type_source:'usage',      fci:86  },
  { nom:'Bichon Frisé',                  synonymes:['bichon frise'],                                                                        male:{min:3, max:5},  femelle:{min:3, max:5},  type_source:'standard',   fci:215 },
  { nom:'Bichon Maltais',               synonymes:['maltais','maltese'],                                                                    male:{min:2, max:4},  femelle:{min:2, max:4},  type_source:'estimation', fci:65  },
  { nom:'Bichon Havanais',              synonymes:['havanais','havanese'],                                                                   male:{min:3, max:6},  femelle:{min:3, max:6},  type_source:'estimation', fci:250 },
  { nom:'Coton de Tuléar',              synonymes:['coton de tulear','coton','cotton de tulear'],                                           male:{min:4, max:6},  femelle:{min:3.5,max:5}, type_source:'standard',   fci:283 },
  { nom:'Épagneul Nain Continental (Papillon)', synonymes:['papillon','epagneul nain continental','epagneul nain'],                        male:{min:1.5,max:4.5},femelle:{min:1.5,max:5}, type_source:'usage',     fci:77  },
  { nom:'Lhassa Apso',                   synonymes:['lhasa apso','lhassa'],                                                                 male:{min:6, max:8},  femelle:{min:5, max:7},  type_source:'estimation', fci:227 },
  { nom:'Shih Tzu',                      synonymes:['shitzu','shi tzu'],                                                                    male:{min:4, max:7.5},femelle:{min:4, max:7.5},type_source:'standard',   fci:208 },
  { nom:'Pékinois',                      synonymes:['pekinois','pekingese'],                                                                 male:{min:2, max:5},  femelle:{min:2, max:5},  type_source:'standard',   fci:207 },

  // ── Spitz ────────────────────────────────────────────────────────────────
  { nom:'Spitz Nain (Poméranien)',        synonymes:['spitz nain','pomeranien','pomeranian','pomeranie'],                                   male:{min:1.8,max:3.5},femelle:{min:1.8,max:3.5},type_source:'usage',   fci:97  },
  { nom:'Spitz Moyen',                    synonymes:['mittelspitz','mittlerspitz'],                                                          male:{min:7, max:11}, femelle:{min:7, max:11}, type_source:'standard',   fci:97  },
  { nom:'Grand Spitz',                    synonymes:['grossspitz'],                                                                          male:{min:15,max:20}, femelle:{min:15,max:20}, type_source:'usage',      fci:97  },
  { nom:'Wolfsspitz (Keeshond)',          synonymes:['wolfsspitz','keeshond'],                                                               male:{min:16,max:25}, femelle:{min:16,max:25}, type_source:'usage',      fci:97  },

  // ── Chiens nordiques et de traîneau ──────────────────────────────────────
  { nom:'Husky Sibérien',                 synonymes:['husky siberien','sibirsky husky'],                                                     male:{min:20,max:27}, femelle:{min:16,max:23}, type_source:'standard',   fci:270 },
  { nom:"Malamute d'Alaska",             synonymes:['malamute','alaskan malamute'],                                                          male:{min:36,max:43}, femelle:{min:32,max:38}, type_source:'estimation', fci:243 },
  { nom:'Samoyède',                       synonymes:['samoyede','samoyed'],                                                                  male:{min:20,max:30}, femelle:{min:16,max:20}, type_source:'estimation', fci:212 },
  { nom:'Akita (Akita Inu)',             synonymes:['akita inu','akita japonais'],                                                           male:{min:32,max:45}, femelle:{min:23,max:35}, type_source:'estimation', fci:255 },
  { nom:'Akita Américain',              synonymes:['grand akita','american akita','akita americain'],                                        male:{min:45,max:65}, femelle:{min:32,max:50}, type_source:'estimation', fci:344 },
  { nom:'Shiba Inu',                      synonymes:['shiba'],                                                                               male:{min:10,max:13}, femelle:{min:8, max:11}, type_source:'estimation', fci:257 },

  // ── Bouledogues et races brachycéphales ──────────────────────────────────
  { nom:'Bouledogue Français',            synonymes:['bouledogue francais','bulldog francais','frenchie','french bulldog'],                  male:{min:8, max:14}, femelle:{min:8, max:14}, type_source:'standard',   fci:101 },
  { nom:'Bouledogue Anglais',             synonymes:['bouledogue anglais','bulldog anglais','bulldog english','bulldog'],                    male:{min:24,max:25}, femelle:{min:22,max:23}, type_source:'standard',   fci:149 },
  { nom:'Carlin',                         synonymes:['pug'],                                                                                 male:{min:6, max:8},  femelle:{min:6, max:8},  type_source:'standard',   fci:253 },
  { nom:'Boxer',                          synonymes:[],                                                                                      male:{min:25,max:32}, femelle:{min:25,max:29}, type_source:'standard',   fci:144 },
  { nom:'Boston Terrier',                 synonymes:['boston bull'],                                                                         male:{min:4.5,max:11.5},femelle:{min:4.5,max:11.5},type_source:'usage', fci:140 },

  // ── Schnauzers ───────────────────────────────────────────────────────────
  { nom:'Schnauzer Nain',                 synonymes:['schnautzer nain','miniature schnauzer'],                                               male:{min:4.5,max:8}, femelle:{min:4.5,max:8}, type_source:'estimation', fci:183 },
  { nom:'Schnauzer Moyen',               synonymes:['schnautzer moyen','standard schnauzer'],                                                male:{min:14,max:20}, femelle:{min:14,max:20}, type_source:'estimation', fci:182 },

  // ── Teckels ──────────────────────────────────────────────────────────────
  { nom:'Teckel Standard',               synonymes:['dachshund standard','dackel'],                                                          male:{min:7, max:9},  femelle:{min:7, max:9},  type_source:'standard',   fci:148 },
  { nom:'Teckel Nain',                   synonymes:['dachshund nain'],                                                                       male:{min:3.5,max:7}, femelle:{min:3.5,max:7}, type_source:'standard',   fci:148 },
  { nom:'Teckel Kaninchen',             synonymes:['dachshund kaninchen','kaninchen'],                                                        male:{min:1.5,max:3.5},femelle:{min:1.5,max:3.5},type_source:'standard',fci:148 },

  // ── Terriers ────────────────────────────────────────────────────────────
  { nom:'Bedlington Terrier',            synonymes:['bedlington'],                                                                           male:{min:7.7,max:10.4},femelle:{min:7.7,max:10.4},type_source:'standard',fci:9  },
  { nom:'Border Terrier',                synonymes:[],                                                                                       male:{min:5.9,max:7.1},femelle:{min:5,  max:6.4}, type_source:'standard',   fci:10  },
  { nom:'Bull Terrier',                  synonymes:['bull-terrier'],                                                                         male:{min:22,max:30}, femelle:{min:22,max:30}, type_source:'usage',      fci:11  },
  { nom:'Bull Terrier Miniature',        synonymes:['mini bull','minibull','bull terrier miniature','bull terrier nain'],                    male:{min:5, max:12}, femelle:{min:5, max:12}, type_source:'usage',      fci:11  },
  { nom:'Cairn Terrier',                 synonymes:['cairn'],                                                                                male:{min:6, max:7.5},femelle:{min:6, max:7},  type_source:'standard',   fci:4   },
  { nom:'Fox Terrier',                   synonymes:['fox-terrier'],                                                                          male:{min:7, max:8.2},femelle:{min:6.4,max:7.3},type_source:'estimation',fci:12  },
  { nom:'Jack Russell Terrier',          synonymes:['jack russell','jack russel','jack-russell'],                                            male:{min:5, max:6},  femelle:{min:5, max:6},  type_source:'standard',   fci:345 },
  { nom:'Skye Terrier',                  synonymes:['skye'],                                                                                 male:{min:8.5,max:11},femelle:{min:7.5,max:10},type_source:'estimation', fci:75  },
  { nom:'Staffordshire Bull Terrier',    synonymes:['staffie','staffy'],                                                                     male:{min:13,max:17}, femelle:{min:11,max:15}, type_source:'standard',   fci:76  },
  { nom:'American Staffordshire Terrier',synonymes:['american staffordshire','amstaff','am staff','americain staffordshire'],                male:{min:25,max:30}, femelle:{min:20,max:25}, type_source:'estimation', fci:286 },
  { nom:'Westie (West Highland White Terrier)',synonymes:['westie','west highland white terrier','west highland'],                           male:{min:7, max:10}, femelle:{min:6, max:9},  type_source:'standard',   fci:85  },
  { nom:'Terrier Noir Russe',            synonymes:['black russian terrier'],                                                                male:{min:36,max:65}, femelle:{min:36,max:50}, type_source:'estimation', fci:327 },

  // ── Chiens de garde et de défense ────────────────────────────────────────
  { nom:'Rottweiler',                    synonymes:['rotwheiler','rotweileur'],                                                              male:{min:50,max:60}, femelle:{min:35,max:48}, type_source:'standard',   fci:147 },
  { nom:'Dobermann',                     synonymes:['doberman','dobermannpinscher'],                                                         male:{min:40,max:45}, femelle:{min:32,max:35}, type_source:'standard',   fci:143 },
  { nom:'Cane Corso',                    synonymes:[],                                                                                       male:{min:45,max:50}, femelle:{min:40,max:45}, type_source:'usage',      fci:343 },
  { nom:'Dogue de Bordeaux',             synonymes:['bordeaux mastiff'],                                                                     male:{min:50,max:68}, femelle:{min:45,max:58}, type_source:'estimation', fci:116, no_max:true },
  { nom:'Hovawart',                      synonymes:[],                                                                                       male:{min:30,max:40}, femelle:{min:25,max:35}, type_source:'estimation', fci:190 },
  { nom:'Pinscher Nain',                 synonymes:['pinscher miniature','nain pinscher'],                                                   male:{min:4, max:6},  femelle:{min:4, max:6},  type_source:'standard',   fci:185 },

  // ── Races géantes ────────────────────────────────────────────────────────
  { nom:'Dogue Allemand',                synonymes:['great dane','grand danois'],                                                            male:{min:54,max:90}, femelle:{min:45,max:70}, type_source:'estimation', fci:235 },
  { nom:'Bouvier Bernois',              synonymes:['bernois','berner sennenhund'],                                                           male:{min:40,max:55}, femelle:{min:36,max:48}, type_source:'estimation', fci:45  },
  { nom:'Terre-Neuve',                   synonymes:['terre neuve','newfoundland','terre-neuvien'],                                           male:{min:60,max:70}, femelle:{min:45,max:55}, type_source:'standard',   fci:50  },
  { nom:'Saint-Bernard',                 synonymes:['saint bernard','st-bernard'],                                                           male:{min:64,max:120},femelle:{min:54,max:90}, type_source:'estimation', fci:61,  no_max:true },
  { nom:'Montagne des Pyrénées',        synonymes:['montagne des pyrenees','patou','great pyrenees'],                                        male:{min:50,max:70}, femelle:{min:40,max:55}, type_source:'estimation', fci:137 },
  { nom:'Leonberg',                      synonymes:['leonberger'],                                                                           male:{min:60,max:77}, femelle:{min:50,max:61}, type_source:'standard',   fci:145 },
  { nom:'Mastiff Anglais',              synonymes:['mastiff','mastif','english mastiff'],                                                    male:{min:77,max:100},femelle:{min:54,max:77}, type_source:'estimation', fci:264, no_max:true },
  { nom:'Lévrier Irlandais',            synonymes:['levrier irlandais','irish wolfhound'],                                                   male:{min:54,max:70}, femelle:{min:41,max:55}, type_source:'standard',   fci:160 },

  // ── Lévriers ────────────────────────────────────────────────────────────
  { nom:'Greyhound',                     synonymes:['levrier anglais'],                                                                      male:{min:27,max:40}, femelle:{min:26,max:34}, type_source:'estimation', fci:158 },
  { nom:'Whippet',                       synonymes:[],                                                                                       male:{min:10,max:15}, femelle:{min:9, max:13}, type_source:'estimation', fci:162 },
  { nom:'Galgo Espagnol',               synonymes:['galgo','levrier espagnol'],                                                              male:{min:25,max:30}, femelle:{min:23,max:27}, type_source:'estimation', fci:285 },
  { nom:'Saluki',                        synonymes:['levrier persan'],                                                                       male:{min:20,max:27}, femelle:{min:16,max:20}, type_source:'estimation', fci:269 },
  { nom:'Lévrier Afghan',               synonymes:['levrier afghan','afghan hound'],                                                         male:{min:25,max:27}, femelle:{min:22,max:24}, type_source:'estimation', fci:228 },

  // ── Races diverses ───────────────────────────────────────────────────────
  { nom:'Dalmatien',                     synonymes:['dalmacien','dalmatian'],                                                                male:{min:27,max:32}, femelle:{min:24,max:29}, type_source:'standard',   fci:153 },
  { nom:'Shar Pei',                      synonymes:['sharpei','shar-pei'],                                                                   male:{min:18,max:25}, femelle:{min:18,max:25}, type_source:'estimation', fci:309 },
  { nom:'Chow-Chow',                     synonymes:['chow chow','chowchow','chow'],                                                          male:{min:25,max:32}, femelle:{min:20,max:27}, type_source:'estimation', fci:205 },
];

// Mots-clés indiquant une entrée spéciale — jamais d'alerte poids
const _SPECIAUX = new Set(['croise','metis','batard','mixed breed','corniaud','race inconnue','inconnu','autre','non renseigne']);

// ── Gabarit ───────────────────────────────────────────────────────────────
function gabaritFromRef(ref) {
  if (ref <= 5)  return 'très petit';
  if (ref <= 15) return 'petit';
  if (ref <= 30) return 'moyen';
  if (ref <= 50) return 'grand';
  return 'géant';
}

function poidsRefIndicatif(entry) {
  return (entry.male.min + entry.male.max + entry.femelle.min + entry.femelle.max) / 4;
}

function gabaritEntry(entry) {
  return gabaritFromRef(poidsRefIndicatif(entry));
}

// ── Recherche exacte ──────────────────────────────────────────────────────
function chercherRace(saisie) {
  if (!saisie) return null;
  const s = normaliserRace(saisie);
  if (!s) return null;
  for (const e of REFERENTIEL) {
    if (normaliserRace(e.nom) === s) return e;
    for (const syn of e.synonymes) {
      if (normaliserRace(syn) === s) return e;
    }
  }
  return null;
}

// ── Famille générique ─────────────────────────────────────────────────────
function estFamille(saisie) {
  if (!saisie) return false;
  const s = normaliserRace(saisie);
  for (const k of Object.keys(FAMILLES)) {
    if (normaliserRace(k) === s) return true;
  }
  return false;
}

// ── Extraction de races dans un tableau de tokens ─────────────────────────
function _extraireRaces(tokens) {
  const found = [];
  let remaining = [...tokens];
  while (remaining.length > 0 && found.length < 2) {
    let matched = false;
    for (let len = remaining.length; len >= 1; len--) {
      for (let i = 0; i <= remaining.length - len; i++) {
        const candidate = remaining.slice(i, i + len).join(' ');
        const entry = chercherRace(candidate);
        if (entry && !found.includes(entry.nom)) {
          found.push(entry.nom);
          remaining = [...remaining.slice(0, i), ...remaining.slice(i + len)];
          matched = true;
          break;
        }
      }
      if (matched) break;
    }
    if (!matched) break;
  }
  return found;
}

// ── Résoudre une saisie en 0–2 noms canoniques ───────────────────────────
// null  → race non reconnue (déclenche alerte H côté serveur)
// []    → famille générique, croisé sans races reconnues, entrée spéciale
// [X]   → une race reconnue
// [X,Y] → croisé avec deux races reconnues
function resolveRaces(saisie) {
  if (!saisie) return null;
  const s = normaliserRace(saisie);
  if (!s) return null;

  // Race directe
  const direct = chercherRace(saisie);
  if (direct) return [direct.nom];

  // Entrées spéciales explicites
  if (_SPECIAUX.has(s)) return [];

  // Famille générique seule
  if (estFamille(saisie)) return [];

  // Contient un marqueur de croisement → extraire les races dans les tokens
  const hasCroise = /crois[ee]?/.test(s) || / x /.test(s);
  if (hasCroise) {
    const tokens = s.replace(/crois[ee]?\s*/g, '').replace(/ x /g, ' ').trim().split(/\s+/).filter(Boolean);
    return _extraireRaces(tokens); // [] si aucune race reconnue
  }

  // Saisie multi-mots sans marqueur → essayer de trouver 1–2 races
  const words = s.split(/\s+/);
  if (words.length >= 2) {
    const found = _extraireRaces(words);
    if (found.length > 0) return found;
  }

  return null; // inconnu
}

// ── Alerte poids ──────────────────────────────────────────────────────────
// Renvoie {message, suggestion?} ou null.
function alertePoids(entry, poidsKg, ageTranche) {
  if (!entry || !poidsKg) return null;
  const poids = parseFloat(poidsKg);
  if (!poids || poids <= 0) return null;

  const ageNorm = normaliserRace(ageTranche || '');
  if (ageNorm.includes('moins de 6 mois') || ageNorm.includes('6 mois')) return null;

  const minRef = Math.min(entry.male.min, entry.femelle.min);
  const maxRef = Math.max(entry.male.max, entry.femelle.max);
  const gabarit = gabaritEntry(entry);

  const seuilBas = 0.70 * minRef;
  const multHaut = gabarit === 'très petit' ? 1.50 : 1.30;
  const seuilHaut = entry.no_max ? Infinity : multHaut * maxRef;

  const nomCourt = entry.nom.split(' (')[0];
  const fourchette = `${minRef}–${maxRef} kg`;

  if (poids < seuilBas) {
    return { message: `${poids} kg pour ${nomCourt}, c'est en dessous de la fourchette indicative (${fourchette} en général). Tu confirmes ?` };
  }
  if (poids > seuilHaut) {
    const result = { message: `${poids} kg pour ${nomCourt}, c'est au-dessus de la fourchette indicative (${fourchette} en général). Tu confirmes ?` };
    const suggestion = _raceSimilaire(entry, poids);
    if (suggestion) result.suggestion = `Ou voulais-tu dire ${suggestion} ?`;
    return result;
  }
  return null;
}

function _raceSimilaire(entry, poids) {
  const motsCles = normaliserRace(entry.nom).split(' ').filter(m => m.length >= 4);
  for (const autre of REFERENTIEL) {
    if (autre.nom === entry.nom) continue;
    const autreNorm = normaliserRace(autre.nom);
    if (!motsCles.some(m => autreNorm.includes(m))) continue;
    const minA = Math.min(autre.male.min, autre.femelle.min);
    const maxA = Math.max(autre.male.max, autre.femelle.max);
    if (poids >= minA && poids <= maxA) return autre.nom;
  }
  return null;
}

// ── Faits de race pour le prompt ──────────────────────────────────────────
function factsRace(nomCanonique) {
  const entry = REFERENTIEL.find(e => e.nom === nomCanonique);
  if (!entry) return '';
  const ref = poidsRefIndicatif(entry);
  const gabarit = gabaritFromRef(ref);
  const sexesDiff = entry.male.min !== entry.femelle.min || entry.male.max !== entry.femelle.max;
  const fourchette = sexesDiff
    ? `${entry.male.min}–${entry.male.max} kg (mâle) / ${entry.femelle.min}–${entry.femelle.max} kg (femelle)`
    : `${entry.male.min}–${entry.male.max} kg`;
  return `Race reconnue : ${entry.nom} — gabarit ${gabarit} — fourchette indicative : ${fourchette}.`;
}

module.exports = {
  REFERENTIEL,
  FAMILLES,
  normaliserRace,
  gabaritFromRef,
  gabaritEntry,
  poidsRefIndicatif,
  chercherRace,
  estFamille,
  resolveRaces,
  alertePoids,
  factsRace,
};

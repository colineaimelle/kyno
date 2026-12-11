# Référentiel des races — validé 2026-12-11

Branche : `charte-kyno`. Appliqué dans `api/_lib/races.js`.

## A. Source des poids (`type_source`)

| Valeur | Signification |
|---|---|
| `standard` | Le standard FCI donne explicitement la fourchette de poids |
| `usage` | Valeur issue du club de race, SCC ou pratique vétérinaire |
| `estimation` | Estimation depuis des sources générales — fourchette indicative |

Le numéro FCI est un **identifiant**, pas une source de poids sauf si le standard mentionne le poids.
Dans le prompt IA : toujours « fourchette indicative », jamais « standard de poids ».

## B. Gabarit et poids de référence

**Colonne** : `poids_reference_indicatif` (moy des 4 bornes)

| Gabarit | Fourchette |
|---|---|
| très petit | moy ≤ 5 kg |
| petit | 5 < moy ≤ 15 kg |
| moyen | 15 < moy ≤ 30 kg |
| grand | 30 < moy ≤ 50 kg |
| géant | moy > 50 kg |

## C. Règles d'alerte poids

```
Alerte basse  : poids < 70 % × min_ref
Alerte haute  : poids > 130 % × max_ref  (sauf très petit → 150 % × max_ref)
no_max = true  → jamais d'alerte haute (Saint-Bernard, Mastiff Anglais, Dogue de Bordeaux)
Teckel Standard : plafond normal à 9 kg → alerte > 11,7 kg (130 % de 9)
```

**Jamais d'alerte** pour : chiots (tranche "moins de 6 mois" ou "6 mois à 1 an"), croisés, familles génériques, race inconnue.

## D. Nouvelles races et changements de structure

### Races séparées / ajoutées

| Nom officiel | FCI | type_source | Note |
|---|---|---|---|
| Akita (Akita Inu) | 255 | estimation | ♂ 32–45 kg / ♀ 23–35 kg. "akita inu" → Akita |
| Akita Américain | 344 | estimation | ♂ 45–65 kg / ♀ 32–50 kg. "grand akita", "american akita" → Américain |
| Basset Fauve de Bretagne | 36 | estimation | ♂♀ 16–18 kg |
| Basset Artésien Normand | 34 | estimation | ♂♀ 8–13 kg |
| Welsh Corgi Cardigan | 38 | usage | ♂ 13–17 kg / ♀ 11–15 kg |
| Teckel Kaninchen | 148 | usage | ♂♀ 1,5–3,5 kg (< 3,5 kg FCI) |
| Bull Terrier | 11 | usage | ♂♀ 22–30 kg (validé Coline) |
| Bull Terrier Miniature | 11 | usage | ♂♀ 5–12 kg (validé Coline) |

**Règles de résolution "bull terrier"** :
- "bull terrier" seul → Bull Terrier (standard)
- "mini bull" / "minibull" / "bull terrier miniature" → Bull Terrier Miniature

### Entrée modifiée

| Ancien | Nouveau | Changement |
|---|---|---|
| Corgi Pembroke (avec "corgi" seul en synonyme) | Welsh Corgi Pembroke | Nom harmonisé ; "corgi" seul → famille |
| Épagneul Springer Anglais (manquait "springer spaniel anglais") | +synonyme "springer spaniel anglais" | Harmonisé |

## E. Valeurs mises à jour (validées)

| Race | Avant | Après | Source |
|---|---|---|---|
| Chihuahua | 1,5–3 | 1–3 | usage |
| Yorkshire Terrier | 2–3,1 | 2–3,2 | usage |
| Épagneul Nain Continental (Papillon) | ♂ 1,5–5 / ♀ 1,5–5 | ♂ 1,5–4,5 / ♀ 1,5–5 | usage |
| Caniche Moyen | 7–12 | 10–15 | usage |
| Spitz Nain (Poméranien) | 1,8–2,5 ♂ / 2–3,5 ♀ | 1,8–3,5 (les deux sexes) | usage |
| Grand Spitz | 15–18 | 15–20 | usage |
| Wolfsspitz | 17–20 | 16–25 | usage |
| Boston Terrier | 5–11 | 4,5–11,5 | usage |
| Cane Corso | ♂ 44–50 | ♂ 45–50 | usage |
| Chow-Chow | ♂ 20–32 | ♂ 25–32 | usage |
| Bouvier Bernois | ♂ 38–50 | ♂ 40–55 | usage |
| Dogue Allemand | ♀ 45–59 | ♀ 45–70 | usage |
| Welsh Corgi Cardigan | (nouvelle) | ♂ 13–17 / ♀ 11–15 | usage |
| Setter Gordon | ♂ 29–32 / ♀ 25–32 | ♂ 25–32 / ♀ 20–28 | usage |
| Hovawart | ♂ 30–50 / ♀ 25–40 | ♂ 30–40 / ♀ 25–35 | usage |

## F. Familles génériques — liste complète

Un mot générique seul ne déclenche **aucune alerte de poids**.

| Mot générique | Races incluses |
|---|---|
| `berger` | Berger Allemand, Australien, Belge (4), Blanc Suisse, de Brie, de Beauce, des Pyrénées, des Shetland |
| `berger belge` | Malinois, Tervueren, Groenendael, Laekenois |
| `setter` | Setter Irlandais, Anglais, Gordon |
| `caniche` | Standard, Moyen, Nain, Toy |
| `braque` | Allemand, de Weimar, d'Auvergne, du Bourbonnais, Français, Hongrois |
| `terrier` | Bedlington, Border, Boston, Bull, Bull Miniature, Cairn, Fox, Jack Russell, Skye, Staffordshire Bull, American Staffordshire, Yorkshire, Westie, Terrier Noir Russe |
| `teckel` / `dachshund` | Teckel Standard, Nain, Kaninchen |
| `schnauzer` | Nain, Moyen |
| `bouledogue` / `bulldog` | Français, Anglais |
| `bichon` | Frisé, Maltais, Havanais |
| `spitz` | Nain (Poméranien), Moyen, Grand, Wolfsspitz |
| `lévrier` / `levrier` | Greyhound, Whippet, Galgo, Saluki, Lévrier Afghan, Lévrier Irlandais |
| `épagneul` / `epagneul` | Cocker Anglais, Américain, Breton, Français, Nain Continental, Springer Anglais, Cavalier King Charles |
| `cocker` | Cocker Anglais, Cocker Américain |
| `basset` | Basset Hound, Basset Fauve de Bretagne, Basset Artésien Normand |
| `corgi` | Welsh Corgi Pembroke, Welsh Corgi Cardigan |

## G. Synonymes harmonisés

| Saisie | Résolution |
|---|---|
| `mitterspitz` | → Spitz Moyen (synonyme `mittelspitz` retenu) |
| `mittelspitz` | → Spitz Moyen |
| `weimaranaire` | → Braque de Weimar (faute conservée volontairement) |
| `springer spaniel anglais` | → Épagneul Springer Anglais |
| `welsh corgi pembroke` | → Welsh Corgi Pembroke |

## H. Alerte races non reconnues

Quand une saisie ne correspond à aucune race ni famille :
- Upsert dans `races_non_reconnues` (saisie_normalisee PK, nb_occurrences, premiere_vue, derniere_vue)
- Email à CONTACT_EMAIL : « Race non reconnue : <saisie_brute> (chien <nom>, <date>) »
- Un seul email par saisie normalisée unique

**Migration** : `migrations/add_races_reconnues_et_non_reconnues.sql` — à exécuter dans Supabase SQL Editor.

---

## Référentiel complet

Colonnes : `#` · `Nom officiel` · `Synonymes` · `♂ kg` · `♀ kg` · `Réf. indicatif` · `Gabarit` · `type_source` · `no_max?`

### Bergers et chiens de troupeau

| # | Nom | Synonymes | ♂ kg | ♀ kg | Réf. | Gabarit | Source |
|---|---|---|---|---|---|---|---|
| 1 | Berger Allemand | german shepherd | 30–40 | 22–32 | 31,0 | grand | estimation |
| 2 | Berger Australien | aussie | 23–29 | 16–25 | 23,3 | moyen | estimation |
| 3 | Berger Belge Malinois | malinois | 25–30 | 20–25 | 25,0 | moyen | estimation |
| 4 | Berger Belge Tervueren | tervueren, tervuren | 25–30 | 20–25 | 25,0 | moyen | estimation |
| 5 | Berger Belge Groenendael | groenendael | 25–30 | 20–25 | 25,0 | moyen | estimation |
| 6 | Berger Belge Laekenois | laekenois | 25–30 | 20–25 | 25,0 | moyen | estimation |
| 7 | Berger Blanc Suisse | berger blanc, white swiss shepherd | 30–40 | 25–35 | 32,5 | grand | estimation |
| 8 | Berger de Brie (Briard) | briard | 30–40 | 25–35 | 32,5 | grand | estimation |
| 9 | Berger de Beauce (Beauceron) | beauceron, bas rouge | 30–45 | 25–38 | 34,5 | grand | estimation |
| 10 | Berger des Pyrénées | berger des pyrenees, berger des pirénées, berger pyrénéen | 8–15 | 7–13 | 10,8 | petit | estimation |
| 11 | Berger des Shetland | shetland sheepdog, shelti, sheltie | 6–12 | 6–10 | 8,5 | petit | estimation |
| 12 | Border Collie | — | 14–20 | 12–19 | 16,3 | moyen | estimation |
| 13 | Bouvier des Flandres | bouvier flamand | 35–40 | 27–35 | 34,3 | grand | estimation |
| 14 | Welsh Corgi Pembroke | corgi pembroke, pembroke | 10–12 | 9–11 | 10,5 | petit | usage |
| 15 | Welsh Corgi Cardigan | corgi cardigan, cardigan | 13–17 | 11–15 | 14,0 | petit | usage |

### Retrievers et chiens de rapport

| # | Nom | Synonymes | ♂ kg | ♀ kg | Réf. | Gabarit | Source |
|---|---|---|---|---|---|---|---|
| 16 | Labrador Retriever | labrador, labradore | 29–36 | 25–32 | 30,5 | grand | estimation |
| 17 | Golden Retriever | golden | 29–34 | 25–32 | 30,0 | grand | estimation |

### Chiens courants et de chasse

| # | Nom | Synonymes | ♂ kg | ♀ kg | Réf. | Gabarit | Source |
|---|---|---|---|---|---|---|---|
| 18 | Beagle | — | 10–14 | 9–12 | 11,3 | petit | estimation |
| 19 | Basset Hound | basset hound | 18–29 | 18–27 | 23,0 | moyen | estimation |
| 20 | Basset Fauve de Bretagne | basset fauve | 16–18 | 16–18 | 17,0 | moyen | estimation |
| 21 | Basset Artésien Normand | basset artésien normand, basset artésien | 8–13 | 8–13 | 10,5 | petit | estimation |
| 22 | Braque Allemand | deutsch kurzhaar | 25–32 | 20–27 | 26,0 | moyen | estimation |
| 23 | Braque de Weimar | weimaraner, weimaranaire | 30–40 | 25–35 | 32,5 | grand | estimation |
| 24 | Braque d'Auvergne | braque d'auvergne | 22–28 | 18–24 | 23,0 | moyen | estimation |
| 25 | Braque du Bourbonnais | — | 16–24 | 16–24 | 20,0 | moyen | estimation |
| 26 | Braque Français | — | 22–32 | 20–28 | 25,5 | moyen | estimation |
| 27 | Braque Hongrois (Vizsla) | vizsla, vizla | 22–30 | 18–25 | 23,8 | moyen | estimation |
| 28 | Épagneul Breton | breton | 13–18 | 13–18 | 15,5 | moyen | estimation |
| 29 | Épagneul Français | — | 20–25 | 18–22 | 21,3 | moyen | estimation |
| 30 | Épagneul Springer Anglais | springer spaniel anglais, springer spaniel, springer, english springer | 20–25 | 18–23 | 21,5 | moyen | estimation |
| 31 | Setter Irlandais | irish setter, red setter | 29–34 | 24–29 | 29,0 | moyen | estimation |
| 32 | Setter Anglais | english setter | 25–36 | 20–32 | 28,3 | moyen | estimation |
| 33 | Setter Gordon | gordon setter | 25–32 | 20–28 | 26,3 | moyen | usage |
| 34 | Cocker Anglais | cocker anglais, cocker spaniel | 12,7–14,5 | 11–13 | 12,8 | petit | standard |
| 35 | Cocker Américain | american cocker | 11–14 | 9–12 | 11,5 | petit | estimation |
| 36 | Rhodesian Ridgeback | ridgeback | 36–41 | 29–34 | 35,0 | grand | estimation |

### Chiens de compagnie et nains

| # | Nom | Synonymes | ♂ kg | ♀ kg | Réf. | Gabarit | Source |
|---|---|---|---|---|---|---|---|
| 37 | Caniche Standard | poodle standard | 20–32 | 18–28 | 24,5 | moyen | estimation |
| 38 | Caniche Moyen | poodle moyen | 10–15 | 10–15 | 12,5 | petit | usage |
| 39 | Caniche Nain | poodle nain | 4–7 | 4–7 | 5,5 | petit | estimation |
| 40 | Caniche Toy | poodle toy | 2–4 | 2–4 | 3,0 | très petit | estimation |
| 41 | Cavalier King Charles Spaniel | cavalier king charles, cavalier | 5,4–8 | 5,4–8 | 6,7 | petit | standard |
| 42 | Chihuahua | chiwawa, chihuaha, chiuaua, chiwuawa | 1–3 | 1–3 | 2,0 | très petit | usage |
| 43 | Yorkshire Terrier | yorkshire, yorkie, yorki | 2–3,2 | 2–3,2 | 2,6 | très petit | usage |
| 44 | Bichon Frisé | bichon frise | 3–5 | 3–5 | 4,0 | très petit | estimation |
| 45 | Bichon Maltais | maltais, maltese | 2–4 | 2–4 | 3,0 | très petit | estimation |
| 46 | Bichon Havanais | havanais, havanese | 3–6 | 3–6 | 4,5 | très petit | estimation |
| 47 | Coton de Tuléar | coton de tulear, coton | 4–6 | 3,5–5 | 4,6 | très petit | estimation |
| 48 | Épagneul Nain Continental (Papillon) | papillon, epagneul nain continental, epagneul nain | 1,5–4,5 | 1,5–5 | 3,1 | très petit | usage |
| 49 | Lhassa Apso | lhasa apso, lhassa | 6–8 | 5–7 | 6,5 | petit | estimation |
| 50 | Shih Tzu | shitzu, shi tzu | 4–7,5 | 4–7,5 | 5,8 | petit | standard |
| 51 | Pékinois | pekinois, pekingese | 2–5 | 2–5 | 3,5 | très petit | estimation |

### Spitz

| # | Nom | Synonymes | ♂ kg | ♀ kg | Réf. | Gabarit | Source |
|---|---|---|---|---|---|---|---|
| 52 | Spitz Nain (Poméranien) | spitz nain, pomeranien, pomeranian, poméranie | 1,8–3,5 | 1,8–3,5 | 2,7 | très petit | usage |
| 53 | Spitz Moyen | mittelspitz, mitterspitz | 7–11 | 7–11 | 9,0 | petit | estimation |
| 54 | Grand Spitz | grossspitz | 15–20 | 15–20 | 17,5 | moyen | usage |
| 55 | Wolfsspitz (Keeshond) | keeshond | 16–25 | 16–25 | 20,5 | moyen | usage |

### Chiens nordiques et de traîneau

| # | Nom | Synonymes | ♂ kg | ♀ kg | Réf. | Gabarit | Source |
|---|---|---|---|---|---|---|---|
| 56 | Husky Sibérien | husky siberien, sibirsky husky | 20–27 | 16–23 | 21,5 | moyen | estimation |
| 57 | Malamute d'Alaska | malamute, alaskan malamute | 36–43 | 32–38 | 37,3 | grand | estimation |
| 58 | Samoyède | samoyede, samoyed | 20–30 | 16–20 | 21,5 | moyen | estimation |
| 59 | Akita (Akita Inu) | akita inu, akita japonais | 32–45 | 23–35 | 33,8 | grand | estimation |
| 60 | Akita Américain | grand akita, american akita, akita americain | 45–65 | 32–50 | 48,0 | grand | estimation |
| 61 | Shiba Inu | shiba | 10–13 | 8–11 | 10,5 | petit | estimation |

### Bouledogues et races brachycéphales

| # | Nom | Synonymes | ♂ kg | ♀ kg | Réf. | Gabarit | Source |
|---|---|---|---|---|---|---|---|
| 62 | Bouledogue Français | bulldog francais, frenchie, french bulldog | 8–14 | 8–14 | 11,0 | petit | standard |
| 63 | Bouledogue Anglais | bouledogue anglais, bulldog anglais, bulldog english, bulldog | 24–25 | 22–23 | 23,5 | moyen | estimation |
| 64 | Carlin | pug | 6–8 | 6–8 | 7,0 | petit | estimation |
| 65 | Boxer | — | 25–32 | 25–29 | 27,8 | moyen | estimation |
| 66 | Boston Terrier | boston bull | 4,5–11,5 | 4,5–11,5 | 8,0 | petit | usage |

### Schnauzers

| # | Nom | Synonymes | ♂ kg | ♀ kg | Réf. | Gabarit | Source |
|---|---|---|---|---|---|---|---|
| 67 | Schnauzer Nain | schnautzer nain, miniature schnauzer | 4,5–8 | 4,5–8 | 6,3 | petit | estimation |
| 68 | Schnauzer Moyen | schnautzer moyen, standard schnauzer | 14–20 | 14–20 | 17,0 | moyen | estimation |

### Teckels

| # | Nom | Synonymes | ♂ kg | ♀ kg | Réf. | Gabarit | Source |
|---|---|---|---|---|---|---|---|
| 69 | Teckel Standard | dachshund standard, dackel | 7–9 | 7–9 | 8,0 | petit | usage |
| 70 | Teckel Nain | dachshund nain | 3,5–7 | 3,5–7 | 5,3 | petit | usage |
| 71 | Teckel Kaninchen | dachshund kaninchen, kaninchen | 1,5–3,5 | 1,5–3,5 | 2,5 | très petit | usage |

### Terriers

| # | Nom | Synonymes | ♂ kg | ♀ kg | Réf. | Gabarit | Source |
|---|---|---|---|---|---|---|---|
| 72 | Bedlington Terrier | bedlington | 7,7–10,4 | 7,7–10,4 | 9,1 | petit | standard |
| 73 | Border Terrier | — | 5,9–7,1 | 5–6,4 | 6,1 | petit | standard |
| 74 | Bull Terrier | bull-terrier | 22–30 | 22–30 | 26,0 | moyen | usage (validé Coline) |
| 75 | Bull Terrier Miniature | mini bull, minibull, bull terrier miniature, bull terrier nain | 5–12 | 5–12 | 8,5 | petit | usage (validé Coline) |
| 76 | Cairn Terrier | cairn | 6–7,5 | 6–7 | 6,6 | petit | estimation |
| 77 | Fox Terrier | fox-terrier | 7–8,2 | 6,4–7,3 | 7,2 | petit | estimation |
| 78 | Jack Russell Terrier | jack russell, jack russel | 5–6 | 5–6 | 5,5 | petit | estimation |
| 79 | Skye Terrier | skye | 8,5–11 | 7,5–10 | 9,3 | petit | estimation |
| 80 | Staffordshire Bull Terrier | staffie, staffy | 13–17 | 11–15 | 14,0 | petit | standard |
| 81 | American Staffordshire Terrier | american staffordshire, amstaff, am staff | 25–30 | 20–25 | 25,0 | estimation |
| 82 | Westie (West Highland White Terrier) | westie, west highland white terrier, west highland | 7–10 | 6–9 | 8,0 | petit | estimation |
| 83 | Terrier Noir Russe | black russian terrier | 36–65 | 36–50 | 46,8 | grand | estimation |

### Chiens de garde et de défense

| # | Nom | Synonymes | ♂ kg | ♀ kg | Réf. | Gabarit | Source | no_max |
|---|---|---|---|---|---|---|---|---|
| 84 | Rottweiler | rotwheiler, rotweileur | 50–60 | 35–48 | 48,3 | grand | estimation | — |
| 85 | Dobermann | doberman, dobermannpinscher | 40–45 | 32–35 | 38,0 | grand | estimation | — |
| 86 | Cane Corso | — | 45–50 | 40–45 | 45,0 | grand | usage | — |
| 87 | Dogue de Bordeaux | bordeaux mastiff | 50–68 | 45–58 | 55,3 | géant | estimation | ✓ |
| 88 | Hovawart | — | 30–40 | 25–35 | 32,5 | grand | usage | — |
| 89 | Pinscher Nain | pinscher miniature, nain pinscher | 4–6 | 4–6 | 5,0 | très petit | estimation | — |

### Races géantes

| # | Nom | Synonymes | ♂ kg | ♀ kg | Réf. | Gabarit | Source | no_max |
|---|---|---|---|---|---|---|---|---|
| 90 | Dogue Allemand | great dane, grand danois | 54–90 | 45–70 | 64,8 | géant | usage | — |
| 91 | Bouvier Bernois | bernois, berner sennenhund | 40–55 | 36–48 | 44,8 | grand | usage | — |
| 92 | Terre-Neuve | terre neuve, newfoundland | 60–70 | 45–55 | 57,5 | géant | estimation | — |
| 93 | Saint-Bernard | saint bernard, st-bernard | 64–120 | 54–90 | 82,0 | géant | estimation | ✓ |
| 94 | Montagne des Pyrénées | montagne des pyrenees, patou, great pyrenees | 50–70 | 40–55 | 53,8 | géant | estimation | — |
| 95 | Leonberg | leonberger | 60–77 | 50–61 | 62,0 | géant | estimation | — |
| 96 | Mastiff Anglais | mastiff, mastif, english mastiff | 77–100 | 54–77 | 77,0 | géant | estimation | ✓ |
| 97 | Lévrier Irlandais | irish wolfhound | 54–70 | 41–55 | 55,0 | géant | estimation | — |

### Lévriers

| # | Nom | Synonymes | ♂ kg | ♀ kg | Réf. | Gabarit | Source |
|---|---|---|---|---|---|---|---|
| 98 | Greyhound | lévrier anglais | 27–40 | 26–34 | 31,8 | grand | estimation |
| 99 | Whippet | — | 10–15 | 9–13 | 11,8 | petit | estimation |
| 100 | Galgo Espagnol | galgo, lévrier espagnol | 25–30 | 23–27 | 26,3 | moyen | estimation |
| 101 | Saluki | lévrier persan | 20–27 | 16–20 | 20,8 | moyen | estimation |
| 102 | Lévrier Afghan | afghan hound | 25–27 | 22–24 | 24,5 | moyen | estimation |

### Races diverses

| # | Nom | Synonymes | ♂ kg | ♀ kg | Réf. | Gabarit | Source |
|---|---|---|---|---|---|---|---|
| 103 | Dalmatien | dalmacien, dalmatian | 27–32 | 24–29 | 28,0 | moyen | estimation |
| 104 | Shar Pei | sharpei | 18–25 | 18–25 | 21,5 | moyen | estimation |
| 105 | Chow-Chow | chow chow, chowchow, chow | 25–32 | 20–27 | 26,0 | moyen | usage |

### Entrées spéciales

| # | Nom | Synonymes | Gabarit | Note |
|---|---|---|---|---|
| 106 | Croisé | croisé, métis, bâtard, mixed breed, corniaud | — | Résolu via race1 + race2 séparées |
| 107 | Race inconnue | race inconnue, inconnu, autre, non renseigné | — | Pas d'alerte poids, aucune règle de race |

---

## Résumé

- **107 entrées** (105 races + Croisé + Race inconnue)
- **16 familles génériques** (mots seuls → jamais d'alerte poids)
- **3 races avec no_max** (Saint-Bernard, Mastiff Anglais, Dogue de Bordeaux)
- **8 races avec source=standard** (Cocker Anglais, Cavalier, Shih Tzu, Bouledogue Français, Bedlington, Border Terrier, Staffordshire Bull)
- Toutes les autres : `usage` ou `estimation`

# Documentation des algorithmes

Comment « Mon plan sport » personnalise tout à l'utilisateur : du niveau mesuré sur Strava jusqu'aux grammes de riz du dîner. Chaque fichier décrit un thème avec les formules et les tables **telles qu'elles sont dans le code** (fichiers sources indiqués en tête).

| # | Fichier | Contenu |
|---|---|---|
| 1 | [Niveau et zones](01-niveau-et-zones.md) | niveau par sport depuis Strava, vitesses par défaut, FC max et FC au seuil, zones FC, FTP et zones de puissance |
| 2 | [Objectifs et allures](02-objectifs-et-allures.md) | objectifs par sport, épreuves datées, affûtage, VDOT de Daniels, allures de course, réalisme du chrono visé, volumes de pointe, consignes de muscu |
| 3 | [Volume hebdo](03-volume-hebdo.md) | volume proposé, conversion km ↔ temps, montée progressive, courbe de pic, durée de chaque séance |
| 4 | [Périodisation et placement](04-periodisation-et-placement.md) | durée du plan, blocs et phases, rôles des séances, type de la séance de qualité, choix des jours, muscu, Jour J |
| 5 | [Contenu des séances](05-contenu-des-seances.md) | séries d'intervalles, séances à allure, côtes, course/marche, natation, distances, séance modifiée, séance perso |
| 6 | [Glucides, eau et ravito](06-glucides-eau-ravito.md) | glucides par séance, eau pendant l'effort, bidons, iso, gels, barres, caféine |
| 7 | [Nutrition du jour](07-nutrition-du-jour.md) | calories (Mifflin-St Jeor, MET, kJ), objectif, protéines, glucides, lipides, eau du jour, poids |
| 8 | [Repas et portions](08-repas-et-portions.md) | répartition par repas, idées de repas, lecture d'une phrase, calcul des portions, journal |
| 9 | [Suivi et review](09-suivi-et-review.md) | statut des séances, ce que chaque séance attend, note /10, activités hors plan |
| 10 | [Triathlon](10-triathlon.md) | formats, volume partagé, semaine type, enchaînements, séances à l'allure de l'épreuve, dernière semaine, jour J |

## Le chemin des données en une image

```
Strava (12 sem.) ──► niveau, vitesse/allure, FCS, FTP ──┐
Onboarding ──► sports, jours, objectifs, volume, ravito ─┼─► générateur de plan
                                                         │     (phases, volume, séances)
                                                         ▼
                                     séance : type, durée, distance, zones, allures, glucides
                                          │                  │                    │
                                          ▼                  ▼                    ▼
                                   ravito (bidons,     nutrition du jour    review /10 de
                                   gels, eau)          (kcal, macros, eau)  l'activité Strava
                                                             │
                                                             ▼
                                                 repas et portions en grammes
```

## Mettre à jour cette doc

Ces fichiers décrivent le code au 19/12/2026. Quand tu changes une constante ou une formule dans `src/lib/` ou `src/data/`, mets à jour le fichier correspondant (le tableau ci-dessus dit lequel).

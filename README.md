# Vélo 12 semaines 🚴

Application web installable (PWA, React + Vite) pour suivre le plan vélo de 12 semaines (14/12/2026 – 07/03/2027), synchronisée avec Strava.

**App :** https://noehoste.github.io/veloNoeVpt/

## Fonctionnalités

- **Accueil** : semaine et phase en cours, heures faites vs prévues, séance du jour avec cible FC et glucides, check-in du matin (FC au réveil, malade, douleurs après la course) avec les règles d'adaptation, part du temps en Z1+Z2 (objectif ~80 %), heures des 12 semaines.
- **Plan** : les 12 semaines par bloc, chaque jour avec durée prévue vs réalisée (Strava), statut et détail de la séance (tempo, seuil, VO2max, sprints, vélocité, force, tests).
- **Activités** : sorties et courses Strava, fiche détaillée avec tracé, FC, puissance, vitesse, altitude, cadence, temps par zone et tours.
- **Progrès** : saisie des tests A et B (S1, S8, S12) avec comparaison à S1, recalcul des zones depuis la FCS mesurée, répartition par zone semaine par semaine.
- **Nutrition** : calories, macros et eau du jour selon la séance ; **journal des repas** en texte libre (« 2 steaks au fromage de 120 g chacun avec quelques pommes de terre et de la salade » → quantités, calories et macros, modifiables), plats complets (lasagnes, burger, poke…), **photo du plat** gardée avec le repas, et analyse IA optionnelle texte + photo (clé API Anthropic dans ⚙️ Réglages) ; reste à manger du jour ; calculateur de portions ; suivi du poids.
- **Guide** : zones FC, tableau des glucides, principes, règles d'adaptation, course à pied, sorties en groupe.
- **Réglages** (⚙️) : Strava, FCS / FC max / FC au réveil, installation, exports `.ics`, `.csv`, `.json`.

Le temps par zone est calculé à partir de la FC seconde par seconde (streams Strava), stocké sous forme d'histogramme : changer la FCS recalcule toutes les sorties sans rien re-télécharger.

## Connecter Strava

1. Crée une application sur https://www.strava.com/settings/api — *Authorization Callback Domain* : `noehoste.github.io`
   (la même application Strava peut servir pour plusieurs apps sur ce domaine).
2. Dans l'app → ⚙️ Réglages, colle le *Client ID* et le *Client Secret*, puis **Connecter avec Strava**.

Les identifiants et jetons restent dans le navigateur de l'appareil, jamais dans ce repo.

## Développement

```bash
npm install
npm run dev
```

Déploiement automatique sur GitHub Pages à chaque push sur `main`.

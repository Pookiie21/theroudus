# Les Theroudus

Carnet de scores familial : 5 Rois, Tarot, Splendor, Smile Life, jeu des chips, Skyjo et autres.

Site statique, aucune compilation : GitHub Pages sert le dossier tel quel.

- `index.html` : l'appli
- `scores.js` : les parties de départ
- `local.js` : enregistrement des scores (carnet partagé Firebase, ou navigateur seul), export et import

Avec le lien familial, les scores sont partagés en direct entre tous les téléphones (Firebase, projet `theroudus`).
Sans ce lien, ils restent sur l'appareil. Le lien et `firestore.rules` contiennent le code secret : ils ne sont pas dans ce dépôt.
Changer les règles : `firebase deploy --only firestore:rules --project theroudus`.

Images du Tarot (`img/`) : PySolFC, T. Kirk, licence GPL-2+.

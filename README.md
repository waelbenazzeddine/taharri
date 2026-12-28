<p align="center">
  <img src="assets/lunar-crescent.webp" alt="Croissant lunaire dans un ciel noir, illustration numérique tramée" width="100%">
</p>

<h1 align="center">Calculateur de zakat al-maal manquée</h1>

<p align="center">
  Estimer, année par année, la zakat dont on ne s'est pas acquitté,<br>
  même lorsque l'historique patrimonial est incomplet.
</p>

<p align="center">
  <a href="https://github.com/waelbenazzeddine/missed-zakat-calculator/archive/refs/heads/main.zip"><strong>Télécharger l'application</strong></a>
</p>

## Utilisation

Télécharger le dépôt, décompresser l'archive et ouvrir `index.html` dans un navigateur. Aucune installation ni configuration de serveur n'est nécessaire.

Les calculs sont effectués dans le navigateur. Les bibliothèques d'interface et de graphiques sont chargées depuis des CDN.

## Fonctionnalités

- Calcul de la zakat manquée année par année, selon le calendrier lunaire hégirien.
- Reconstitution de l'historique patrimonial à partir de valeurs exactes ou de fourchettes.
- Conversion automatique de la valeur de l'or à partir des cours historiques.
- Estimation majorante en cas d'incertitude.
- Sauvegarde et reprise des saisies par import/export JSON.
- Graphiques interactifs du patrimoine, du nisab et de la zakat cumulée.
- Modes clair et sombre.

## Organisation du code

| Fichier | Rôle |
| --- | --- |
| [`index.html`](index.html) | Interface, logique de calcul et données historiques intégrées. |
| [`prepare_data.py`](prepare_data.py) | Récupération et préparation des cours historiques de l'or et des taux de change USD/EUR. |
| [`metal_prices_data.js`](metal_prices_data.js) | Données historiques générées par le script de préparation. |

Le script Python complète les valeurs manquantes de la série temporelle par propagation de la dernière valeur disponible (forward fill).

## Hypothèses du calculateur

- **Calendrier :** lunaire (hégirien), à partir d'un calendrier tabulaire islamique.
- **Hawl :** position hanafite (pas de réinitialisation si la richesse tombe sous le nisab en cours d'année).
- **Taux :** 2,5 % de la richesse nette soumise à la zakat.
- **Nisab :** basé sur 87,48 g d'or.

> Le calculateur fournit une **estimation majorante** de la zakat à verser.

## Sources des données

- Cours historiques de l'or : [LBMA](https://www.lbma.org.uk/), via datahub.io.
- Taux de change USD/EUR : [Banque centrale européenne](https://www.ecb.europa.eu/).
- Calendrier hégirien : algorithme tabulaire islamique.

## Licence

[MIT](LICENSE)

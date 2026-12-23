# Grimoire INS/MV — Feuille de personnage In Nomine Satanis / Magna Veritas 4e

Application pour téléphone, tablette et ordinateur qui crée et gère tes personnages d'**In Nomine Satanis / Magna Veritas, 4e édition**. Elle fonctionne **sans internet** une fois ouverte une première fois.

## Ce que fait l'appli

- **Générateur de personnage**, trois méthodes comme dans le livre de règles :
  - **Création rapide** : ange ou démon → profil (Baroudeur/Sauvage, Filou, Charmeur/Corrupteur, Érudit, Martial/Violent, Missionnaire/Inquisiteur) → supérieur (les 52 archanges et princes-démons du livre, ceux qui conviennent au profil en tête ; un tiroir par supérieur affiche sa fiche complète avant de choisir) → spécialités et langues → deux pouvoirs tirés au d66 (doublons et lignes interdites à ton camp relancés automatiquement ; le MJ peut aussi choisir sur la table).
  - **Création intermédiaire** : création rapide, puis retouches avec les mêmes PA.
  - **Création sur mesure** : 100 PA (ange) ou 80 PA (démon) à répartir avec les boutons + et –. Un bandeau affiche les PA restants et vérifie les quotas (caractéristiques, talents, pouvoirs, PP) et les niveaux maximum.
- **Autres personnages** (création sur mesure) :
  - livre de base, chapitre 5 : humain normal, humain héroïque, serviteur de Dieu, soldat de Dieu, fils/fille de Dieu, mort-vivant, familier, incube/succube, démon de combat ;
  - **Les Petites Apocalypses** (troisième Force) : psioniques (5 niveaux de puissance, talents psioniques), héros païens (4 niveaux, pouvoirs par panthéon, runes vikings), anges et démons renégats (apostats compris), fées et monstres ;
  - **Bibles à Dudule** : nouveaux supérieurs (Catherine, Georges, Victor, Eli, Hassan, Khalid, Marie-Jolie, Hornet, Zanag, Daiàl, Majùj) et leurs pouvoirs propres.
  - **Création maison** : Claude, archange de l'intelligence artificielle, avec une fiche complète (aussi en création rapide) et ses pouvoirs Assistant et Automate (sources dans `tools/pouvoirs/sources/maison*.json` et `tools/hierarchie/sources/superieurs-maison.json`).
- **Fiche** : caractéristiques (niveaux 2, 2+, 3…), valeurs annexes calculées (PF, PP, seuils BL/BG/BF/MS), talents principaux, secondaires et exotiques avec niveau de base automatique, spécialités, hobbies, métiers, langues. Toucher une valeur lance un test. Le bouton « i » d'une caractéristique ouvre sa fiche (livre de base p. 31-35, résumée) : niveaux, applications, tables, et valeurs calculées pour le personnage (poids porté et lancé, apnée, jeûne…) ; aussi dans Biblio › Caracs. Chaque talent a la même fiche (p. 36-39, résumée) : usages, règles, exemples de spécialités, seuils du personnage par difficulté ; aussi dans Biblio › Talents.
- **Lanceur de dés** : d66+6 sur la **table Unique-Multiple**, difficultés (facile → légendaire), modificateurs, prise de risque, tests opposés, malus des blessures. Calcul de la marge de réussite (doubles et triples avec la Foi/Chance), 111 et 666 selon ton camp.
- **Combat** : jauges de PF et de PP, blessures (« Encaisser un coup » calcule la gravité d'après tes seuils, le type de coup, les protections et les immunités, retire les PF, puis propose les pouvoirs de riposte), refermer une blessure par la Médecine ou en dépensant des PP, attaque avec les armes en main ou au corps à corps (table 20, dans un tiroir ; poing américain, bottes ferrées et casque selon l'équipement ; niveau de dommage calculé : MR + puissance + Force), défense, protection portée, et les **pouvoirs utiles au combat** (attaques physiques ou qui blessent, protections et bonus comme Armure corporelle, Esquive acrobatique, Furie) avec leur coût en PP. **Effets actifs** : un pouvoir activé (Armure corporelle, Champ de force, Rebond, Furie, Feu prométhéen, Arme exaltée, Esquive acrobatique…) devient un effet en cours, et chaque carte du Combat affiche et applique ce qui la concerne (puissance, précision, Force, Défense, protection, y compris dans « Encaisser un coup »). **Talents en combat** (p. 37-48) : Humour (+2 colonnes, une fois par combat), Intimidation, Médecine, lutte (agripper, immobiliser, étrangler…), embuscade, chute, poursuite, avec leurs jets et leurs effets.
- **Tablette** : dès 760 px de large, Combat et Sac passent sur deux colonnes, comme les listes de pouvoirs, la Biblio et la Vie privée ; le portail affiche son menu à gauche ; talents sur trois colonnes dès 1100 px. Le mode MJ suit : personnages côte à côte, synopsis à côté des scènes, initiative à côté des adversaires.
- **Sac** : armes (ajout, suppression, « En main » pour les retrouver dans l'onglet Combat ou « Rangée »), armures et boucliers (« Portée » ou « Rangée », protection totale), équipement avec quantités, possessions (biens, planques, contacts, ressources).
- **Pouvoirs** : les pouvoirs du personnage avec description, bouton « Activer » qui dépense les PP, test de pouvoir ; les pouvoirs qui durent restent affichés comme actifs dans Fiche, Combat et Pouvoirs (Renouveler, Arrêter), les Augmentations relèvent la caractéristique et ses talents, les membres exotiques et les Arts martiaux s'ajoutent aux attaques, les pouvoirs qui suivent un coup réussi (Poison, Douleur, Éventration…) sont proposés sous les dommages, les attaques mentales et spirituelles donnent leur effet et leur durée selon la MR finale, les PP absorbés et les soins mettent la fiche à jour, les pouvoirs d'attaque physique calculent leurs dommages, les bonus de colonnes s'appliquent aux jets concernés (ou se cochent selon la situation) ; pouvoirs de grade par domaine.
- **Portail de l'administration** : un seul onglet, en faux site officiel, nommé selon le camp affiché (**MyHeaven** pour l'Administration céleste, **MyFuckingHell** pour l'infernale, **MyAdmin** pour le Bureau des non-alignés ; un infiltré voit celui de sa couverture). L'accueil montre la carte d'agent, ce qui attend une réponse et les démarches, chacune sur sa page ; la Vie privée est une déclaration à remplir, avec sa progression.
- **Messagerie** (portail › Ma messagerie, et onglet Administration du MJ), d'après « Faire passer des informations » (livre de base, p. 92-93) : discussion directe avec le contact ; pour le reste, dossiers déposés auprès des services d'un supérieur (objet, traitement ordinaire, urgent ou confidentiel, relance après une semaine : règles maison). Le MJ a une file unique ; l'appli tire en secret la transmission, le délai et les fuites, et il répond au nom du service ou du supérieur en personne.
- **Notifications** (MJ et joueurs) : bandeau de 8 secondes dans tous les onglets, chiffre rouge jusqu'à la lecture, et au choix vibreur (Android), son, notification du système quand l'appli est ouverte en arrière-plan. Rien n'arrive appli fermée : il faudrait un serveur d'envoi.
- **Pages du portail** : identité, supérieur, type et grade en lecture seule après la création (récupération des PP, gain de PA, domaines ; titre du grade, difficulté d'invocation, facteur de communication, comportement à l'invocation et table de blâmes des 63 supérieurs), bouton **Invoquer** (test de Foi contre la difficulté du supérieur, avec la table de modificateurs du livre et le résultat selon la MR), **Règles de la hiérarchie** (invocation, communication, récompenses, avertissements, blâmes), tirage d'une **récompense** de l'administration (d66), grade, points d'administration avec historique et annulation, **sanctions en cours** (avertissements, blâmes, mesures disciplinaires) dans Ma hiérarchie, décidées par le MJ : en lecture seule avec demande d'amende honorable quand il tient l'administration, notées à la main sinon, possessions, notes.
- **Journal de campagne** (repris du Grimoire Dragonbane, sans carte ni croquis) : une page par séance (numéro, date, titre, résumé, PNJ rencontrés, lieux visités, PA et récompenses), des pistes à cocher (celles en cours restent en haut), une fiche par **PNJ** (image, rôle, nature, attitude, où le trouver, notes, mort, lieux où il se trouve, sessions où on l'a croisé) et par **lieu important** (type, accès, notes, image, PNJ sur place, terminé). Recherche dans tout le journal. Sans table, il est rangé dans la fiche (`c.jrnl`) ; quand le personnage est à une table, c'est le journal de la table (`state.journal`, `state.npcs`, `state.lieux` du document `groups/{code}`, modifiés par transaction) : joueurs et MJ le complètent en direct, l'onglet **Historique** (`state.jlog`) liste qui a modifié quoi, et « Verser mon journal perso » y copie le journal tenu avant. **Notes secrètes** : chaque joueur a ses notes 🔒 sur chaque session, PNJ et lieu, rangées dans sa fiche (`c.secret.s/n/l`) et non dans le journal partagé ; elles partent avec la fiche vers la table, où seul le MJ les affiche (comme toute la fiche, elles restent techniquement dans le document de la table). Le MJ a ses **notes du MJ** 👑, gardées sur son appareil avec ses notes de personnage (`insmv.tables`) et jamais envoyées. **Scènes reliées au journal** (côté MJ, table ouverte) : le lieu d'une scène peut être relié à un lieu du journal (`scène.jl[table]`) et chaque PNJ de scène à une fiche PNJ du journal (`pnj.jn[table]`) ; la scène affiche alors ce que savent les joueurs (fiche partagée, notes secrètes) et « Révéler aux joueurs » crée la fiche du PNJ dans le journal partagé (nom seulement), reliée à la dernière session. Les liens restent dans le scénario, sur l'appareil du MJ. **Scène jouée inscrite dans la session** : à la fin d'une scène (table ouverte), le MJ coche ce qui part dans la dernière session du journal (lieu relié, PNJ, ligne de résumé ajoutée par l'opération `j:append`) ; la scène retient sa session (`scène.played[table]`) et la page de session du MJ liste les scènes jouées. **Documents de scène** : le MJ ajoute à une scène des images (lettre reçue, photo, plan) avec une transcription facultative, gardées sur son appareil (IndexedDB, `js/docstore.js`), et les montre à un, plusieurs ou tous les joueurs de la table (`groups/{code}/docs/{id}`, règle ci-dessous). Le document s'ouvre aussitôt chez les destinataires et reste dans leur onglet Journal › Documents ; le MJ peut le retirer. Les images ne partent pas dans l'export d'un scénario. Côté MJ : onglet Journal › Journal de campagne. Les images sont réduites (le document de la table est limité à 1 Mo).
- **Biblio** : les 305 pouvoirs avec un résumé d'une phrase (filtrés selon ce qui est accessible au personnage, coût en PA), tous les supérieurs avec leur présentation (résumée des livrets INS, MV et des Bibles à Dudule), les talents, les armes et armures, un résumé des règles (table UM, MR, tests opposés, combat : initiative, surprise et embuscade, actions, dégâts, blessures ; grades).
- **Trois modes de fiche** (bouton en haut) : **Jeu** (verrouillé), **PA** (dépenser les points d'administration gagnés : caractéristique 2 PA/rang, talent 1 PA avec un rang secondaire offert, pouvoir selon son coût, PP 1 PA, dans les limites du grade ; un **conseiller de l'administration** propose les meilleurs achats d'après le supérieur, les conditions du grade suivant et les effets réels de chaque achat, avec une orientation au choix, un plan d'achat pour le budget et un avertissement quand il vaut mieux garder des PA), **Libre** (corriger sans coût).
- **Personnages rangés par table** : toucher le nom en haut de l'écran ouvre le sélecteur « Personnages et tables », comme dans la fiche Dragonbane. Un bloc par table de jeu (code, 👑 si tu en es le MJ) avec **Mener la partie**, tes personnages qui y jouent et **Nouveau personnage dans cette table** (créé puis partagé avec le MJ), puis les personnages sans table. Les tables de MJ créées sur un autre appareil réapparaissent toutes seules une fois connecté.
- **Rejoindre une table** : depuis l'accueil ou le sélecteur, avec le code du MJ ou son lien d'invitation (`…/?table=CODE`), sans avoir de personnage. Le générateur ne propose alors que les types et supérieurs permis par le MJ et affiche son mot aux joueurs ; la fiche est partagée à la fin de la création.
- **Infiltrés** : un ange de Mathias peut passer pour un démon, un démon de Zanag pour un ange. Le MJ envoie un lien secret (`…/?table=CODE&infiltre=mathias`) à un joueur, qui choisit une couverture : sa fiche affiche un faux camp et un faux supérieur, le MJ voit la vérité (« 🤫 Infiltré »). Le vrai camp reste celui des règles et des dés.
- **Module maître de jeu** (menu ⋮ > Mode maître de jeu, sélecteur > Mener la partie, ou depuis l'accueil), organisé par table en cinq onglets : **Joueurs**, **Combat** (initiative, ordre du tour, combats en cours, préparés ou improvisés), **Scénarios**, **Journal** et **Outils** (tables aléatoires, bestiaire). Le MJ crée une **table**, choisit ce qui est permis à la création (carte **Création des personnages** : types, supérieurs, mot aux joueurs ; tout est permis au départ) et donne son code ou son lien d'invitation aux joueurs ; un personnage déjà créé se partage depuis son portail (page « Ma table de jeu »). Une fiche qui sort de ces choix est signalée « Hors liste », sans être bloquée. Le MJ voit alors toutes les fiches **en direct** :
  - **vue d'ensemble** : PF et PP actuels, blessures ouvertes et malus, Défense, Perception, Volonté, Foi, seuils de blessure, limitations ;
  - **comparatif** : caractéristiques et talents clés de tout le groupe dans un tableau ; toucher une valeur lance le test en secret (avec le malus de blessure du personnage) ;
  - **fiche détaillée** en lecture seule : identité, supérieur, talents, pouvoirs avec description, armes (attaque lançable), protections, limitations, possessions, notes du joueur (sauf s'il les garde privées) ;
  - **administration** (à activer par table) : le MJ tient les PA dans un registre secret (`users/{MJ}/insmv/mj-{table}`), évalue les missions, traite les demandes des joueurs (demander, exiger, autre requête) selon le livre p. 93-96, avec date de campagne, délai d'une semaine, avertissements et promotions signalés, sanctions données (tirées dans les tables du livre ou écrites) et levées par lui seul ; récompenses matérielles des p. 84-89 (armes, armures et objets magiques, talismans, lieux, couvertures, serviteurs, familiers), données sur demande ou librement ;
  - **notes de MJ** privées par personnage, gardées sur l'appareil du MJ.
  - **scénarios et combats préparés** (onglet « Scénarios », fonctionne sans connexion ; le bestiaire est dans l'onglet « Outils ») : synopsis et secrets du MJ, scènes (lieu, déroulement), et pour chaque combat les adversaires à la manière de la feuille « Tousktabeuzouinpourjoué » — nom (source), nombre d'exemplaires, attaques (arme du livre ou libre, niveau, précision, puissance), Défense, Volonté, Foi, Perception, seuils BL/BG/BF/MS et PF calculés selon le type (modifiables), PP, protection, pouvoirs avec description, talents utiles, notes ; rappel des PNJ à Esquive acrobatique / Volonté supra-normale (prévenir les joueurs). Un PNJ peut être repris d'un personnage du Grimoire. Un **bestiaire** garde les types d'ennemis réutilisables (sbire de la Mafia, démon de Baal…) : on les prépare une fois, puis on les ajoute à une scène en choisissant combien il en faut (ou en renfort pendant un combat) ; un PNJ de scène peut aussi être enregistré dans le bestiaire. Le bouton **PNJ rapide** du bestiaire crée un ange ou un démon type de n'importe quel supérieur, de 10 PP (grade 0) à 40 PP (grade 3), selon les profils et les tables d'évolution du livret de l'écran du maître (caractéristiques, talents regroupés Attaque/Défense/Physique/Mental/Social, pouvoirs gagnés selon les PP, armes bénies ou maudites, membres exotiques). Le **bestiaire des livres** propose 111 adversaires prêts à l'emploi (dont les groupes d'humains, les sections de soldats de Dieu et les morts-vivants de l'écran du maître) relevés dans les livres et scénarios (troupes du livre de base, PNJ rapides psioniques et héros païens des Petites Apocalypses, démons de combat, démons de grade 0 à 2 par prince, vampires, néo-zombies, chiens de Tindalos, soldats, miliciens… avec la page de référence) ; les attaques notées « seuil/RU+X/M+Y » dans les livres sont reprises telles quelles. Le bestiaire s'exporte et s'importe en fichier. **Lancer le combat** crée une fiche de suivi par adversaire : PF, PP, blessures et malus, « Encaisser un coup », jets d'attaque (niveau de dommage calculé) et de défense, pouvoirs (PP dépensés), compteur de rounds, renforts, et rappel des PJ de la table ouverte. Export/import du scénario en fichier JSON. Le bouton **Scénarios des livres** ouvre la bibliothèque des 100 scénarios du dossier `scenarios/`, classés par livre avec recherche ; un toucher l'ajoute à « Mes scénarios » (ses PNJ restent dans le scénario, sans encombrer le bestiaire). Ces scénarios couvrent les 16 de la campagne Fire and Ice, ceux d'Angelots en gelée, Jésus Reviens !, On Ferme, Les Petites Apocalypses, des livrets INS et MV et de l'écran du maître — scènes, PNJ chiffrés (avec leurs types de bestiaire), choix possibles et récompenses, résumés pour le MJ. En tête de la bibliothèque, les **éditions 2026** (scénarios remis au goût du jour, fichiers `scenarios/2026-*.json`) forment leurs propres campagnes : Fire and Ice, Jésus Reviens !, Angelots en gelée, Angelots en Suisse romande (Genève, Fribourg), On Ferme !, Les Petites Apocalypses et les scénarios indépendants (livrets INS et MV, écran). Leurs scènes, lieux, choix possibles et PNJ chiffrés viennent du texte 2026 et de ses fiches de personnages (noms, rôles et équipement d'aujourd'hui) ; chaque PNJ est placé dans les scènes qui le citent, prêt à être relié au journal de la table comme le lieu de la scène.
  - **journal des choix** (onglet « Journal ») : la mémoire de la campagne, propre à chaque table (« Toutes les tables » pour tout voir). Le MJ note ce que les PJ ont fait ou décidé (choix, promesse, dette ou faveur, ennemi, allié, secret découvert, affaire avec le supérieur, mort), les personnages concernés et la **suite** à leur faire vivre. Une suite non refermée est un **fil en suspens** ; on choisit le scénario où la faire ressortir, et elle s'affiche en tête de ce scénario. Filtres par personnage et par scénario, « Refermer le fil » (avec la façon dont il s'est terminé). Dans une scène, le MJ prépare les **choix possibles** (dilemme et options, chacune avec sa conséquence) : le jour de la partie, il touche l'option choisie et c'est noté. Bouton « Noter un choix » aussi pendant un combat. Le journal s'exporte et s'importe ; l'export d'un scénario emporte les choix qui le concernent.
  - **tables aléatoires** (onglet « Outils ») : 80 tables relevées dans les livres, classées par rubrique avec recherche et filtre par camp — morts et Marches (Petites Apocalypses), délai de réincarnation et couleur d'aura (règles), événements de guerre, pasteurs et citations bibliques (Bible à Dudule), sous-intrigues, questionnaires de vie privée et croyance des humains (On Ferme !), cadeaux bonus de chaque supérieur, tables des campagnes Fire and Ice et Jésus Reviens ! ; « Tirer » donne le résultat (modificateur au jet quand la table en prévoit), « Noter dans le journal » l'ajoute à la mémoire de la campagne.
  La table utilise la même base Firebase et le même mécanisme de groupe que le Grimoire WFRP : chacun doit être connecté (compte Google ou e-mail + mot de passe).
- Plusieurs personnages, export/import en fichier JSON, impression de la fiche.
- **Manuel** (bouton « ? » en haut de l'écran) : un manuel du joueur depuis la fiche, un manuel du maître de jeu depuis le mode MJ.

Les données des règles viennent des livres du dossier `Bouquins` (scans passés à la reconnaissance de texte). Les tables, coûts et supérieurs ont été relus sur les pages ; les longues descriptions de pouvoirs peuvent contenir quelques coquilles.

## Lancer l'appli sur l'ordinateur

Dans le dossier de l'appli :

```bash
python -m http.server 8766
```

puis ouvrir <http://localhost:8766>.

## Mettre l'appli en ligne (GitHub Pages, gratuit)

1. Crée un dépôt public sur GitHub, par exemple `grimoire-insmv`.
2. Envoie-y tout le contenu du dossier **sauf** le dossier `Bouquins` (les PDF ne sont pas nécessaires).
3. **Settings** > **Pages** > Branch `main`, dossier `/ (root)` > **Save**.
4. L'appli est en ligne à `https://TON-PSEUDO.github.io/grimoire-insmv/`. Sur Android, menu de Chrome > **Ajouter à l'écran d'accueil**. Sur iPad / iPhone, ouvrir l'adresse dans Safari > bouton **Partager** > **Sur l'écran d'accueil**.

## Sauvegarde en ligne (Firebase gratuit)

La version en ligne utilise déjà le projet Firebase du Grimoire WFRP (`js/config.js`) : touche le nuage en haut de l'écran et connecte-toi avec ton compte Google, ou avec un e-mail et un mot de passe (pratique sur iPad ou sans compte Google : « Créer un compte » dans la fenêtre de connexion). Tes personnages sont alors synchronisés entre tes appareils.

La connexion par e-mail demande d'avoir activé **Adresse e-mail/Mot de passe** dans Firebase (**Authentication** > **Sign-in method**) ; sinon l'appli affiche « Connexion par e-mail non activée ».

Pour utiliser un autre projet Firebase :

1. Sur <https://console.firebase.google.com>, crée un projet (ou réutilise celui du Grimoire WFRP).
2. **Authentication** > **Sign-in method** : activer **Google** et **Adresse e-mail/Mot de passe** ; dans **Paramètres** > **Domaines autorisés**, ajouter `TON-PSEUDO.github.io`.
3. **Firestore Database** > créer la base (mode production), puis dans **Règles** :

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /users/{uid}/{document=**} {
         allow read, write: if request.auth != null && request.auth.uid == uid;
       }
     }
   }
   ```

4. **Paramètres du projet** > **Vos applications** > ajouter une application Web, copier la configuration, puis la coller dans l'appli (Menu ⋮ > **Sauvegarde en ligne**) ou dans `js/config.js`.

Les personnages sont rangés dans `users/{ton-compte}/insmv`, à part de ceux du Grimoire WFRP.

### Documents montrés aux joueurs (règle à ajouter)

Les documents de scène (lettre, photo, plan) que le MJ montre à un, plusieurs ou tous les joueurs sont rangés dans `groups/{code de la table}/docs/{id}`. Pour qu'un joueur ne puisse lire que ceux qui lui sont destinés, ajoute cette règle dans Firebase (**Firestore Database** › **Règles**, à l'intérieur de `match /databases/{database}/documents { … }`), puis **Publier** :

```
// Documents de scène INS/MV : lisibles seulement par le MJ qui les montre et les comptes destinataires
match /groups/{id}/docs/{did} {
  allow read: if request.auth != null
    && (request.auth.uid == resource.data.gm || request.auth.uid in resource.data.to);
  allow create: if request.auth != null
    && request.resource.data.gm == request.auth.uid
    && request.auth.uid in get(/databases/$(database)/documents/groups/$(id)).data.members;
  allow update: if request.auth != null
    && resource.data.gm == request.auth.uid && request.resource.data.gm == request.auth.uid;
  allow delete: if request.auth != null && resource.data.gm == request.auth.uid;
}
```

Sans cette règle, « Montrer aux joueurs » affiche « Refusé par Firebase ». Ne mets pas ces documents dans `groups/{id}/media` : la règle des images du journal Dragonbane ouvre ce dossier à tous les membres du groupe. Vérifie aussi qu'aucune règle plus large (par exemple `match /groups/{id}/{document=**}`) n'autorise déjà tout le monde : Firestore accepte une lecture dès qu'**une** règle l'autorise.

## Mot de passe du mode maître de jeu

Par défaut, tout le monde peut ouvrir le mode maître de jeu. Pour le réserver au MJ :

```
node tools/mj-motdepasse.mjs
```

Le script demande le mot de passe (sans l'afficher) et écrit son empreinte dans `js/config.js` ; commit et push pour la publier. L'appli demande alors le mot de passe à l'entrée du mode MJ, une seule fois par appareil ; le bouton ✕ en haut du mode MJ le reverrouille (pratique avant de prêter sa tablette). `node tools/mj-motdepasse.mjs --off` retire le verrou.

« Retrouver une de ses tables » (mode MJ) ne fonctionne qu'avec le compte qui a créé la table : un joueur qui connaît le code ne peut pas l'ouvrir en MJ. C'est un verrou de confort entre amis : les fichiers de l'appli (dont les scénarios des livres) restent lisibles dans le dépôt GitHub public.

## Organisation du code

| Fichier | Rôle |
|---|---|
| `js/rules.js` | Règles : niveaux et rangs, table UM, coûts, profils, tables de pouvoirs, types de personnages, armes |
| `js/data/superieurs.js` | Archanges et princes-démons (création rapide, récupération, domaines) |
| `js/data/pouvoirs.js` | Pouvoirs (accès, coûts, qualités, descriptions) |
| `js/data/caracs.js` | Fiches des caractéristiques (livre de base p. 31-35) |
| `js/data/talents.js` | Fiches des talents (livre de base p. 36-39) |
| `js/app.js` | Interface : fiche, combat, pouvoirs, portail, biblio, dés, générateur |
| `js/store.js`, `js/cloud.js` | Enregistrement sur l'appareil et synchro Firebase |
| `js/messages.js` | Messagerie avec la hiérarchie : dossiers, traitements, transmission, délais, fuites, relances |
| `js/notif.js` | Notifications : bandeau, vibreur, son, notification du système, réglages de l'appareil |
| `js/adm.js` | Administration : règles des demandes, registre des PA du MJ, réponses appliquées aux fiches |
| `js/recompenses.js` | Récompenses matérielles : catalogue, coûts, restrictions, inscription sur la fiche |
| `js/table.js` | Table de jeu : partage des fiches avec le MJ (collection Firestore `groups`) |
| `sw.js` | Fonctionnement hors ligne (penser à changer `CACHE` après une mise à jour) |

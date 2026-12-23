// Manuels utilisateur, ouverts par le bouton « ? » en haut de l'écran :
// MANUEL_JOUEUR depuis la fiche de personnage, MANUEL_MJ depuis le mode maître de jeu.
// Chaque rubrique : { id, titre, html }. Le HTML est écrit ici (pas de données utilisateur).
export const MANUEL_JOUEUR = [
  { id: 'debut', titre: 'Premiers pas', html: `
    <p>Le Grimoire crée et gère tes personnages d'<b>In Nomine Satanis / Magna Veritas</b> (4<sup>e</sup> édition). Tout est enregistré <b>sur ton appareil</b> et l'appli fonctionne <b>sans internet</b> une fois ouverte une première fois.</p>
    <ul>
      <li><b>Créer un personnage</b> : sur l'accueil, ou menu ⋮ › Nouveau personnage.</li>
      <li><b>Changer de personnage</b> : touche le nom en haut (ou l'icône dossier). Tes personnages sont rangés <b>par table de jeu</b>, puis « Sans table » ; « Nouveau personnage dans cette table » le crée et le partage tout de suite avec le MJ.</li>
      <li><b>Menu ⋮</b> (en haut à droite) : export, import, impression, mode maître de jeu, sauvegarde en ligne, suppression.</li>
      <li>En bas, les onglets <b>Fiche</b>, <b>Combat</b>, <b>Pouvoirs</b>, <b>Sac</b>, le <b>portail de ton administration</b> (<b>MyHeaven</b> pour un ange, <b>MyFuckingHell</b> pour un démon, <b>MyAdmin</b> pour les autres), <b>Journal</b> (journal de campagne) et <b>Biblio</b>.</li>
    </ul>
    <p class="small muted">Le mode maître de jeu est réservé au MJ ; il a son propre manuel (bouton « ? » dans le mode MJ).</p>` },
  { id: 'installer', titre: 'Installer l\'appli sur l\'écran d\'accueil', html: `
    <ul>
      <li><b>iPad / iPhone</b> : ouvre l'adresse dans Safari › bouton <b>Partager</b> (carré avec une flèche) › <b>Sur l'écran d'accueil</b> › Ajouter.</li>
      <li><b>Android</b> : menu de Chrome (⋮) › <b>Ajouter à l'écran d'accueil</b> ou <b>Installer l'application</b>.</li>
      <li><b>Ordinateur</b> : dans Chrome ou Edge, icône d'installation à droite de la barre d'adresse.</li>
    </ul>
    <p class="small muted">Sur iPad, les données de l'appli installée sont séparées de celles de Safari : installe-la d'abord, puis crée tes personnages dedans (ou passe par la sauvegarde en ligne, ou l'export / import).</p>` },
  { id: 'creation', titre: 'Créer un personnage', html: `
    <ul>
      <li><b>Création rapide</b> : ange ou démon › profil › supérieur › spécialités et langues › deux pouvoirs tirés au d66. Idéal pour commencer.</li>
      <li><b>Création intermédiaire</b> : la création rapide, puis des retouches avec les mêmes PA.</li>
      <li><b>Création sur mesure</b> : 100 PA (ange) ou 80 PA (démon) à répartir avec + et –. Le bandeau du haut indique les PA restants et vérifie les quotas.</li>
    </ul>
    <p>La création sur mesure propose aussi les <b>autres personnages</b> : humains, serviteurs et soldats de Dieu, morts-vivants, familiers, psioniques, héros païens, renégats, fées…</p>` },
  { id: 'fiche', titre: 'La fiche et ses trois modes', html: `
    <p>Le bouton à côté du dé, en haut, change le mode de la fiche :</p>
    <ul>
      <li><b>Jeu</b> : tout est verrouillé ; <b>toucher une valeur lance un test</b>.</li>
      <li><b>PA</b> : dépenser les points d'administration gagnés en partie (caractéristique 2 PA/rang, talent 1 PA, pouvoir selon son coût, PP 1 PA), dans les limites du grade. La carte « Conseils de l'administration » suggère les meilleurs achats (rang offert, conditions du grade suivant, talents du supérieur, rendement) et peut proposer un plan pour tout le budget.</li>
      <li><b>Libre</b> : corriger ou recopier un personnage existant, sans coût.</li>
    </ul>
    <p>Le petit <b>i</b> dans le coin d'une caractéristique ouvre sa fiche du livre de base : ce qu'elle représente, ce que vaut ton niveau, ses applications (soulever, lancer, apnée, distances de perception…). Chaque talent a le même <b>i</b> : à quoi il sert, ses règles particulières, des exemples de spécialités et tes seuils selon la difficulté. Tout est aussi dans <b>Biblio › Caracs</b> et <b>Biblio › Talents</b>.</p>
    <p>Les valeurs annexes (PF, PP, seuils de blessure) sont calculées automatiquement.</p>` },
  { id: 'des', titre: 'Lancer les dés', html: `
    <ul>
      <li>Touche une caractéristique, un talent ou un pouvoir sur la fiche (mode Jeu), ou l'icône <b>dé</b> en haut pour un lancer libre.</li>
      <li>Choisis la <b>difficulté</b>, les modificateurs et la <b>prise de risque</b> ; le malus des blessures ouvertes est appliqué tout seul.</li>
      <li>L'appli lance le d66+6 : les deux premiers dés forment le résultat (à comparer au seuil), le troisième est le <b>RU</b>. Elle calcule la marge de réussite, les doubles et triples (avec la Foi ou la Chance), et le 111 / 666 selon ton camp.</li>
    </ul>
    <p class="small muted">Les règles complètes (table Unique-Multiple, difficultés, MR, combat) sont dans l'onglet <b>Biblio › Règles</b>.</p>` },
  { id: 'combat', titre: 'Combat, blessures et pouvoirs', html: `
    <ul>
      <li><b>Combat</b> : jauges de PF et de PP, blessures, attaque avec les armes <b>en main</b> ou au <b>corps à corps</b> (toutes ces attaques sont dans un tiroir de la carte Attaques ; poing américain, bottes ferrées et casque y ajoutent les leurs s'ils sont dans l'équipement du Sac ; niveau de dommage calculé), défense, protection portée et <b>pouvoirs de combat</b> (attaques, protections, bonus) avec leur coût en PP.</li>
      <li><b>Effets actifs</b> : « Activer » sur Armure corporelle, Furie, Feu prométhéen, Esquive acrobatique… crée un effet en cours, affiché dans la carte État (Renouveler, Arrêter). Chaque carte montre en violet ce qui s'y applique et l'applique : puissance, précision et Force dans Attaques, colonnes de Défense au jet de défense (Esquive : seulement le prochain), protection dans la carte Protection et dans « Encaisser un coup » (décoche un pouvoir qui ne protège pas contre ce type de coup). États : étourdi à 0 PF, assommé à −5.</li>
      <li><b>Pouvoirs qui durent</b> : tout pouvoir constant activé reste affiché en haut de la <b>Fiche</b>, des <b>Pouvoirs</b> et dans la carte État du <b>Combat</b>, avec Renouveler et Arrêter ; l'appli ne compte pas le temps. Sans effet chiffré, il est montré comme simple rappel : applique-le toi-même.</li>
      <li><b>Augmentations</b> (Force, Agilité…) : la caractéristique et ses talents montent, en violet sur la Fiche, et tous les jets en tiennent compte. PF, PP et seuils de blessure ne changent pas. Furie et Forme de combat augmentent la Force, mais pas Athlétisme ni Intimidation.</li>
      <li><b>Membres exotiques</b> (griffes, crocs, queue…) : « Activer » ajoute le membre à la carte Attaques, au Corps à corps ; « Rentrer » coûte 1 PP.</li>
      <li><b>Pouvoirs d'attaque</b> (Jet de flammes, Trait d'énergie, Éclats de glace…) : « Attaquer » dépense les PP, ajoute la précision et calcule les dommages. À distance, l'appli prend le meilleur niveau entre Tir et le pouvoir. <b>Test</b> lance la même attaque sans dépenser de PP.</li>
      <li><b>Bonus aux jets</b> (Caméléon, Obscurité, Invisibilité, Corps de rêve, Némésis…) : ils s'ajoutent tout seuls aux jets concernés. Si le bonus dépend de la situation, touche sa case dans la fenêtre de jet, sous « Pouvoirs, selon la situation ». Triche, Coup de bol et Volonté supra-normale servent pour un seul jet.</li>
      <li><b>Arts martiaux</b> : une attaque de plus dans la carte Attaques, avec une option au choix (Déferlement, Imparable, Mortelle, Paralysante) dont les PP sont dépensés au lancer.</li>
      <li><b>Sur tablette</b>, Combat et Sac s'affichent sur deux colonnes, et le portail garde son menu à gauche.</li>
      <li>En bas des cartes, la ligne <b>§ Rappel des règles</b> ouvre les règles utiles, et <b>? Aide</b> explique comment se servir de la carte. Touche la ligne pour l'ouvrir ou la refermer.</li>
      <li><b>Talents en combat</b> (le « i » explique leur usage au combat) : Humour (si tu l'as), Intimidation, Médecine, lutte au Corps à corps, embuscade, chute et poursuite. Après un jet réussi, touche le bouton du résultat si la cible n'a pas résisté : l'effet s'affiche dans la carte État, et le +2 de l'Humour s'ajoute tout seul à ta prochaine attaque. <b>Nouveau combat</b> remet ces effets à zéro.</li>
      <li><b>Sac</b> : ajouter ou retirer des armes (« En main » ou « Rangée »), des armures et boucliers (« Portée » ou « Rangée »), l'équipement avec sa quantité, et les possessions (biens, planques, contacts).</li>
      <li><b>Encaisser un coup</b> : saisis les dégâts reçus, l'appli trouve la gravité d'après tes seuils, coche la blessure et retire les PF. Choisis le <b>type de coup</b> (solide, feu, glace, électricité…) : seules les protections utiles comptent, et une immunité divise les dégâts par deux. Avec un Champ de force actif, l’appli propose son test à partir d’une blessure grave.</li>
      <li><b>Réagir à une blessure</b> : si tu as Conversion physique, Vengeance toxique ou un Rebond actif, l’appli te les propose dès que la blessure est notée.</li>
      <li><b>Après une attaque réussie</b> : Poison, Maladie, Douleur, Éventration, Maîtrise martiale et Frappe ultime apparaissent sous les dommages, quand l’attaque le permet. Un appui dépense les PP et lance le test ; « Revenir à l’attaque » ramène aux dommages.</li>
      <li><b>Attaques mentales et spirituelles</b> (Charme, Peur, Paralysie, Sommeil…) : l’appli dit avec quoi la cible résiste. Après ton jet, règle la <b>MR de la cible</b> (0 si elle rate) : l’effet et sa durée s’affichent, dés compris. Une case divise ta MR par deux si la cible a Protection de l’esprit ou de l’âme.</li>
      <li><b>PP regagnés</b> : avec les Absorptions, le Baiser vampirique et la Conversion mentale, un bouton ajoute les PP gagnés. Pour l’usage gratuit (une fois par heure de jeu), passe par « Test » au lieu d’« Activer ».</li>
      <li><b>Soins</b> : Guérison demande quelle blessure soigner, puis règle la difficulté. La personne soignée touche <b>Guérison reçue</b> sur sa propre fiche : la blessure disparaît et rend ses PF. Avec Régénération, chaque blessure a son bouton « Régénérer » (un cran de moins par heure).</li>
      <li>Une blessure se referme par la Médecine ou en dépensant des PP.</li>
      <li><b>Pouvoirs</b> : description de chaque pouvoir, bouton <b>Activer</b> qui dépense les PP, test de pouvoir.</li>
    </ul>` },
  { id: 'carnet', titre: 'MyHeaven, MyFuckingHell, MyAdmin : ton portail', html: `
    <ul>
      <li>Un seul onglet, le <b>site de ton administration</b>, dont le nom suit ton camp.</li>
      <li>L'accueil montre ta carte d'agent, ce qui attend une réponse et tes démarches : identité, hiérarchie, administration, messagerie, vie privée, table de jeu, notes. Touche l'onglet en bas pour y revenir.</li>
      <li><b>Mon identité</b>, <b>Ma hiérarchie</b> (type, supérieur, grade et caractéristique d'âme, en lecture seule après la création ; pour corriger une erreur : menu ⋮, « Reprendre en création sur mesure ») et <b>Mes notes</b> (les possessions sont dans le Sac).</li>
      <li><b>Ma vie privée</b> : questionnaire d'On Ferme ! pour les anges et les démons, et background du personnage.</li>
      <li>Bouton <b>Invoquer</b>, dans Ma hiérarchie : test de Foi contre la difficulté de ton supérieur, avec les modificateurs du livre.</li>
      <li><b>Mes points d'administration</b> avec historique.</li>
      <li><b>Sanctions</b> : c'est le MJ qui décide des avertissements, blâmes et mesures disciplinaires. Ils s'affichent en haut de Ma hiérarchie, seulement s'il y en a. Si le MJ tient l'administration, <b>Faire amende honorable</b> lui demande de lever un blâme ; sinon, note toi-même ce qu'il a décidé, en bas de la page.</li>
      <li><b>Ma table de jeu</b> : pour partager ta fiche avec le maître de jeu (voir plus bas).</li>
    </ul>` },
  { id: 'sync', titre: 'Sauvegarde en ligne et connexion', html: `
    <p>La pastille ronde en haut indique l'état de la sauvegarde en ligne :</p>
    <ul>
      <li><b>verte</b> : synchronisé ;</li>
      <li><b>dorée</b> : modifications en cours d'envoi ;</li>
      <li><b>rouge</b> : pas connecté ou erreur — touche-la pour te connecter.</li>
    </ul>
    <p>Connexion avec un <b>compte Google</b>, ou avec un <b>e-mail et un mot de passe</b> (n'importe quelle adresse : iCloud, Gmail, Outlook…). Pas encore de compte ? « Créer un compte » dans la fenêtre de connexion. Mot de passe oublié ? Le lien envoie un e-mail de réinitialisation.</p>
    <p>Une fois connecté, tes personnages se retrouvent sur tous tes appareils. Sans compte, tout fonctionne quand même, mais seulement sur cet appareil.</p>` },
  { id: 'table', titre: 'Rejoindre la table du MJ', html: `
    <p><b>Tu n'as pas encore de personnage</b> : sur l'accueil (ou en touchant le nom en haut), <b>Rejoindre une table avec un code</b>, ou ouvre simplement le <b>lien d'invitation</b> du MJ. Tu lis son mot sur la campagne, puis <b>Créer mon personnage</b> : seuls les types et les supérieurs qu'il a prévus sont proposés, et ta fiche lui est partagée à la fin.</p>
    <p><b>Tu as déjà un personnage</b> :</p>
    <ol>
      <li>Le maître de jeu te donne le <b>code de la table</b> (6 lettres et chiffres).</li>
      <li>Dans le <b>portail</b> de ton personnage, page « Ma table de jeu », saisis le code et touche <b>Partager ma fiche</b>.</li>
      <li>Ta fiche apparaît chez le MJ et se met à jour toute seule pendant la partie.</li>
    </ol>
    <p><b>Infiltré</b> 🤫 : si le MJ t'envoie un lien secret, ou si ton supérieur est Mathias ou Zanag, tu peux avoir une <b>couverture</b>. Ta fiche affiche alors un faux camp et un faux supérieur. L'œil de la page Ma hiérarchie, dans le portail, montre ta vraie identité ; « Reprendre ma couverture » la cache de nouveau. Seul le MJ est prévenu.</p>
    <p><b>« Hors liste »</b> dans la page « Ma table de jeu » : ton type de personnage ou ton supérieur n'est pas dans les choix du MJ. Rien n'est bloqué, parles-en avec lui.</p>
    <p class="small muted">Il faut être connecté (Google ou e-mail). Tu peux garder tes notes privées : elles ne sont alors pas envoyées au MJ.</p>` },
  { id: 'chat', titre: 'Messagerie : écrire à sa hiérarchie', html: `
    <p>Page <b>Ma messagerie</b> du portail, si ton MJ tient l'administration de la table (d'après le livre de base, p. 92-93).</p>
    <ul>
      <li><b>Mon contact</b> : discussion directe, pour l'ordre de mission et le rapport.</li>
      <li><b>Ouvrir un dossier</b> : pour tout le reste, tu écris aux <b>services</b> d'un supérieur de ton camp, pas à lui. Choisis le service, l'objet et le traitement, puis expose les faits.</li>
      <li><b>Traitement</b> (règle maison) : <b>ordinaire</b> ; <b>urgent</b>, plus rapide mais plus indiscret ; <b>confidentiel</b>, plus discret mais plus lent.</li>
      <li>Ton dossier est « En cours d'instruction » jusqu'à la réponse. S'il s'est perdu, tu n'en sais rien. Après une semaine de campagne sans réponse, tu peux <b>relancer</b> le service (règle maison).</li>
      <li>Parler à un supérieur en l'invoquant, ou passer un message à l'autre camp, se joue à la table.</li>
      <li>Sous couverture, les dossiers de ton vrai supérieur et de ton vrai camp sont cachés.</li>
    </ul>` },
  { id: 'notif', titre: 'Notifications', html: `
    <ul>
      <li>Un <b>bandeau</b> en haut de l'écran signale un message de ton contact, d'un service ou de l'administration. Touche-le pour ouvrir l'échange. Il disparaît après 8 secondes, sauf si un supérieur t'écrit en personne.</li>
      <li>Un <b>chiffre rouge</b> reste sur l'onglet de ton portail jusqu'à la lecture.</li>
      <li>Menu ⋮ › <b>Notifications</b> : vibreur (Android), son, et affichage par le système quand l'appli est ouverte en arrière-plan. Le texte du message n'est jamais montré.</li>
      <li>Appli fermée ou téléphone en veille depuis un moment : rien n'arrive, mais le bandeau t'attend au retour.</li>
    </ul>` },
  { id: 'adm', titre: 'Administration : demander et exiger', html: `
    <p>Si ton MJ tient l'administration de la table, tu ne vois plus tes PA : la page <b>Mes demandes</b> les remplace dans le portail.</p>
    <ul>
      <li><b>Demander une récompense</b> : elle est tirée au hasard. Plus tu es bien noté, plus c'est sûr.</li>
      <li><b>Exiger une récompense</b> : tu la choisis, mais elle coûte le double. Si tu n'as pas assez de PA, c'est refusé. Tu peux aussi exiger une arme magique, un talisman, une planque ou un serviteur.</li>
      <li><b>Autre requête</b> : matériel, couverture, renseignement, levée d'un blâme… Le MJ répond librement.</li>
      <li>Une seule demande à la fois, traitée en une semaine de jeu. La réponse s'affiche toute seule et l'amélioration est inscrite sur ta fiche.</li>
      <li>Un rang de talent obtenu offre un rang de talent secondaire : le bouton doré de la carte permet de le placer.</li>
      <li><b>Armes et armures magiques</b> : elles arrivent dans ton Sac. <b>Invoquer</b> paie les PP pour une minute, « +1 min » les garde plus longtemps, « Renvoyer » les range.</li>
      <li><b>Objets magiques</b> : marque-les « Porté » dans le Sac pour qu'ils agissent. Un talisman s'active comme un pouvoir, dans l'onglet Pouvoirs.</li>
      <li><b>Serviteurs et familiers</b> : dans le Sac et l'onglet Combat. « Fiche » donne leurs caractéristiques et lance leurs jets.</li>
    </ul>` },
  { id: 'journal', titre: 'Journal de campagne', html: `
    <ul>
      <li>Onglet <b>Journal</b> : une page par séance (numéro, date, titre, résumé, PNJ rencontrés, lieux visités, PA et récompenses) et des <b>pistes</b> à cocher ; celles en cours restent affichées en haut.</li>
      <li><b>PNJ</b> : chacun a sa fiche (image ou photo, rôle, nature humain/ange/démon/Troisième Force, attitude, où le trouver, notes, mort) et est relié aux sessions où on le croise. Tape son nom dans « PNJ rencontrés » d'une session pour le relier ou le créer.</li>
      <li><b>Lieux</b> : type, accès, notes, image (plan, photo), PNJ sur place, sessions où vous y êtes passés, « terminé » quand il n'y a plus rien à y faire.</li>
      <li>Sans table, le journal est rangé dans la fiche du personnage. Quand le personnage est à une table, c'est le <b>journal de la table</b> qui s'affiche : les autres joueurs et le MJ le voient et le complètent en direct, et l'onglet <b>Historique</b> dit qui a modifié quoi. « Verser mon journal perso » y copie ce que tu avais noté avant.</li>
      <li><b>Mes notes secrètes</b> 🔒 (journal de table) : sur chaque session, PNJ et lieu, ce que tu gardes pour toi. Elles restent dans ta fiche, n'entrent pas dans le journal partagé et seul le MJ les voit.</li>
      <li>Recherche dans tout le journal. Les images sont réduites pour tenir dans le document de la table.</li>
      <li><b>📜 Documents</b> (journal de table) : les lettres, photos et plans que le MJ t'a montrés. Un nouveau document s'ouvre tout seul quand le MJ te le montre ; touche l'image pour l'agrandir, ou <b>⛶ Plein écran</b> (✕ pour revenir). Il est aussi listé sur la page de la session où il a été montré.</li>
    </ul>` },
  { id: 'fichiers', titre: 'Export, import et impression', html: `
    <ul>
      <li><b>Exporter</b> (menu ⋮) : un fichier JSON d'un personnage ou de tous, pour faire une copie ou l'envoyer à quelqu'un.</li>
      <li><b>Importer un fichier</b> : récupère des personnages exportés.</li>
      <li><b>Imprimer la fiche</b> : version papier simplifiée.</li>
    </ul>` },
  { id: 'faq', titre: 'Problèmes fréquents', html: `
    <ul>
      <li><b>Mes personnages ont disparu sur un autre appareil</b> : connecte-toi avec le même compte (pastille en haut), ils reviennent.</li>
      <li><b>L'appli ne montre pas les nouveautés</b> : ferme-la complètement et rouvre-la avec internet (parfois deux fois).</li>
      <li><b>La connexion Google ne revient pas à l'appli (iPad)</b> : utilise plutôt un e-mail et un mot de passe.</li>
      <li><b>« Accès refusé » ou « Hors ligne »</b> : vérifie ta connexion internet, puis touche la pastille pour réessayer.</li>
    </ul>` },
];

export const MANUEL_MJ = [
  { id: 'acces', titre: 'Accéder au mode MJ', html: `
    <ul>
      <li>Bouton <b>Mode maître de jeu</b> sur l'accueil, ou menu ⋮ › Mode maître de jeu.</li>
      <li>Si un <b>mot de passe MJ</b> est défini, il est demandé une seule fois par appareil.</li>
      <li>La <b>croix</b> en haut du mode MJ le reverrouille sur cet appareil : pratique avant de prêter sa tablette à un joueur.</li>
      <li>Le <b>nom de la table</b> en haut (ou l'icône dossier) ouvre le sélecteur : « Mener la partie » sur une autre de tes tables, ou retour à un de tes personnages. « Quitter le mode MJ » ramène à l'écran joueur.</li>
      <li>Depuis l'écran joueur, le même sélecteur propose <b>Mener la partie</b> sur chaque table dont tu es le MJ.</li>
    </ul>
    <p class="small muted">Choisir ou changer le mot de passe : <code>node tools/mj-motdepasse.mjs</code> dans le dossier du projet, puis publier (voir le README).</p>` },
  { id: 'table', titre: 'Créer une table et inviter les joueurs', html: `
    <ol>
      <li>Connecte-toi (pastille en haut de l'écran joueur, compte Google ou e-mail).</li>
      <li>Onglet <b>Joueurs</b> (sans table ouverte) : donne un nom (campagne ou groupe) et touche <b>Créer</b>.</li>
      <li>Carte <b>Création des personnages</b> › <b>Choisir ce qui est permis</b> : coche les types de personnages et les supérieurs de ta campagne, et laisse un mot aux joueurs. Au départ tout est permis ; tu peux changer d'avis plus tard, avec le même code.</li>
      <li>Donne le <b>code</b> à tes joueurs, ou envoie-leur le <b>lien d'invitation</b>. Ils touchent « Rejoindre une table avec un code » et créent leur personnage ; ceux qui en ont déjà un le partagent depuis leur portail, page « Ma table de jeu ».</li>
    </ol>
    <p><b>Inviter un infiltré…</b> copie un lien secret pour un seul joueur : un ange de Mathias parmi les démons, ou un démon de Zanag parmi les anges. Il choisit sa couverture parmi les supérieurs permis à la table. Tu vois sa vraie fiche avec l'étiquette « 🤫 Infiltré » ; les règles de la table n'en disent rien. Évite de montrer ton écran MJ aux joueurs.</p>
    <p>Un personnage qui sort de tes choix n'est ni bloqué ni modifié : il porte l'étiquette <b>« Hors liste »</b>. Les membres de la table peuvent lire ces réglages : n'y mets pas de secret de scénario.</p>
    <p><b>Sur un autre appareil</b>, tes tables de MJ réapparaissent toutes seules dans le sélecteur une fois connecté avec le même compte. Sinon, saisis le code dans « Retrouver une table » (seulement avec le compte qui a créé la table).</p>` },
  { id: 'suivi', titre: 'Suivre les fiches en direct', html: `
    <ul>
      <li><b>Vue d'ensemble</b> : PF et PP actuels, blessures ouvertes et malus, Défense, Perception, Volonté, Foi, seuils de blessure, limitations.</li>
      <li><b>Comparatif</b> : caractéristiques et talents clés du groupe dans un tableau ; toucher une valeur lance le test <b>en secret</b>, avec le malus de blessure du personnage.</li>
      <li><b>Fiche détaillée</b> (toucher le nom) : identité, supérieur, talents, pouvoirs, armes (attaque lançable), protections, possessions, notes du joueur s'il ne les garde pas privées.</li>
      <li><b>Notes de MJ</b> par personnage : privées, gardées sur ton appareil uniquement.</li>
      <li>« Changer de table » pour passer à une autre campagne ; la corbeille oublie une table sur cet appareil.</li>
    </ul>` },
  { id: 'adm', titre: 'Administration : PA et demandes', html: `
    <p>Onglet <b>Joueurs</b> › <b>Administration</b> (livre de base, p. 92-96). Une fois activée, tu tiens les PA des anges et des démons dans un registre que toi seul peux lire.</p>
    <ul>
      <li><b>Fin de mission</b> : un verdict par personnage (PA proposés, modifiables), l'avis du supérieur et son critère de promotion. Le joueur ne reçoit que le verdict et ton mot.</li>
      <li><b>Demandes</b> : l'appli applique la règle et tire les dés ; tu peux tout changer. « Répondre dans une semaine » garde la réponse jusqu'à la date voulue, « Envoyer maintenant » la fait partir tout de suite. L'effet s'inscrit sur la fiche du joueur.</li>
      <li><b>Récompenser</b> (dans le Registre) : donne une récompense sans attendre de demande. Armes, armures et objets magiques, talismans, lieux, couvertures, serviteurs et familiers (livre de base, p. 84-89) sont proposés avec leur coût. C'est gratuit, sauf si tu indiques des PA.</li>
      <li><b>Date de la campagne</b> : avance-la au fil du jeu. Les réponses arrivées à échéance partent alors toutes seules.</li>
      <li><b>À régler</b> : avertissement à infliger (-5 PA), avertissement à lever (0 PA), conditions de grade remplies depuis l'activation.</li>
      <li><b>Messagerie</b> : une seule file montre les dossiers à traiter, arrivés ou en route, et les messages au contact, pour toute l'équipe. <b>Traiter</b> applique les tables de la p. 92-93 (chances, délai, fuites) ; tu peux tout corriger ou décider sans dés. À sa date d'arrivée, le dossier attend ta réponse, signée par le service ou, plus rarement, par <b>le supérieur en personne</b>. Tu peux aussi écrire le premier. Le joueur ne sait rien du résultat des dés.</li>
      <li><b>Registre</b> : total, historique, correction, sanctions en cours.</li>
      <li><b>Sanctionner</b> (dans le Registre) : avertissement, blâme ou mesure disciplinaire, tiré dans la table du livre ou écrit par toi. <b>Lever</b>, à côté d'une sanction, la retire quand tu veux. Le joueur est prévenu, mais ne peut ni en ajouter ni en retirer.</li>
      <li>À l'invocation, le modificateur dû aux PA s'applique sans être montré au joueur : le seuil reste caché.</li>
    </ul>
    <p class="small muted">Le mode Libre permet toujours à un joueur de corriger sa fiche. Tous les joueurs doivent avoir la dernière version de l'appli.</p>` },
  { id: 'notif', titre: 'Notifications', html: `
    <ul>
      <li>Quand un joueur ouvre ou relance un dossier, écrit à son contact ou dépose une demande, un <b>bandeau</b> s'affiche 8 secondes, dans tous les onglets. Touche-le pour y aller. Il attend si une fenêtre est ouverte (un jet, par exemple).</li>
      <li>Quand tu avances la date, il signale aussi les dossiers arrivés.</li>
      <li>Le <b>chiffre rouge</b> de l'onglet Joueurs compte tout ce qui t'attend à l'administration.</li>
      <li>La cloche, en haut, règle le vibreur (Android), le son et l'affichage par le système.</li>
      <li>Appli fermée ou téléphone en veille depuis un moment : rien n'arrive, mais le bandeau t'attend au retour.</li>
    </ul>` },
  { id: 'scenarios', titre: 'Scénarios et scènes', html: `
    <ul>
      <li>Onglet <b>Scénarios</b> : synopsis, secrets du MJ, scènes (lieu, déroulement) et combats préparés. Tout fonctionne <b>sans connexion</b> et reste sur ton appareil.</li>
      <li><b>Scénarios des livres</b> : la bibliothèque des scénarios publiés, classés par livre avec recherche ; un toucher en ajoute une copie à « Mes scénarios ».</li>
      <li>Dans une scène, prépare les <b>choix possibles</b> (dilemme et options) : le jour de la partie, touche l'option choisie et elle est notée dans la mémoire de la campagne.</li>
      <li><b>Vie privée</b> (onglet Joueurs d'une table) : les réponses des joueurs au questionnaire de vie privée, regroupées (qui a une famille qui se doute de quelque chose, qui a un patron à qui rendre des comptes…), avec une idée d'accroche par réponse à noter au journal, une recherche dans les réponses et les backgrounds, et la liste de ceux qui n'ont pas encore rempli.</li>
      <li><b>Camp de la table</b> (carte de la table, onglet Joueurs) : Démons, Anges, Troisième Force ou tous ; par défaut il est déduit des fiches des joueurs. La bibliothèque des scénarios, « Mes scénarios » et les tables aléatoires ne proposent alors que ce camp (« Voir tout » pour le reste).</li>
      <li><b>Où en est la partie</b> : les joueurs sont libres : les scènes se jouent <b>dans n'importe quel ordre</b>. <b>Jouer cette scène</b> la marque « en cours » et la place juste après les scènes jouées (le haut de la liste devient l'historique de la partie, dans l'ordre réellement joué) ; si une autre scène était en cours, l'appli demande si elle est terminée (elle passe dans l'historique) ou non (elle reste à jouer, juste après). <b>Scène suivante</b> marque la scène en cours jouée et passe à la prochaine scène non jouée. <b>Scène imprévue</b> crée sur le moment la scène que les joueurs improvisent (attaquer une armurerie…) et en fait la scène en cours. <b>＋ Insérer une scène ici</b>, entre deux scènes à jouer, en prépare une à l'endroit voulu. <b>Fin du scénario</b> (dernière scène) ou <b>Terminer le scénario</b> (à tout moment) le marque terminé, avec un badge dans la liste ; <b>Rejouer</b> le remet à zéro. La scène en cours s'affiche en tête du scénario, dans la liste des scénarios et en premier dans l'onglet Combat. Lancer le combat d'une scène en fait aussi la scène en cours.</li>
      <li><b>Tables aléatoires</b> : les tables écrites pour un scénario des livres (événements en temps de guerre, incidents du Centre de Tri, Chez Régis, rumeurs sur les Pink Queens) apparaissent d'elles-mêmes dans ce scénario. <b>Table aléatoire</b> accroche n'importe quelle table d'Outils au scénario ou à une scène, pour la tirer sans quitter la partie.</li>
      <li>Export / import d'un scénario en fichier JSON (il emporte les choix qui le concernent).</li>
      <li><b>Documents</b> : dans une scène, « Document » ajoute une image (lettre reçue, photo, plan) avec un titre et une transcription facultative. Pendant la partie, ouvre-le puis <b>Montrer aux joueurs</b> : coche un, plusieurs ou tous les personnages de la table. Il s'ouvre aussitôt chez eux et seuls les destinataires peuvent le lire ; décoche tout pour le retirer. Il est rattaché à la dernière session du journal de la table (crée la session du jour avant), où il apparaît dans « Documents montrés ». <b>⛶ Plein écran</b> pour le montrer sur ta tablette. Les images restent sur ton appareil et ne partent pas dans l'export du scénario.</li>
      <li><b>Scène jouée → journal</b> (table ouverte) : quand une scène se termine, l'appli propose de l'inscrire dans la dernière session du journal de la table (ou d'en créer une). Tu coches le lieu relié, les PNJ (ceux pas encore révélés peuvent l'être sous le nom que les joueurs connaissent) et tu écris une ligne de résumé : rien n'est recopié de tes notes. La scène affiche alors « Jouée · S3 », et la page de la session liste les <b>🎬 scènes jouées</b> (visible par toi seul). « Ne plus proposer pour ce scénario » coupe la question ; le bouton <b>📖 Inscrire dans la session</b> reste sur chaque scène jouée.</li>
      <li>Les scènes <b>jouées</b> sont repliées en tiroir : seule leur ligne de titre reste, pour arriver directement sur la scène en cours. Touche le titre pour déplier ou replier.</li>
    </ul>` },
  { id: 'pnj', titre: 'PNJ et bestiaire', html: `
    <ul>
      <li>Chaque combat liste ses adversaires : attaques, Défense, Volonté, Foi, Perception, seuils BL/BG/BF/MS et PF (calculés selon le type, modifiables), PP, protection, pouvoirs, talents utiles.</li>
      <li>Un PNJ peut être repris d'un personnage du Grimoire.</li>
      <li>Le <b>bestiaire</b> (onglet <b>Outils</b>) garde les types d'ennemis réutilisables : prépare-les une fois, puis ajoute-les à une scène en choisissant combien il en faut.</li>
      <li><b>PNJ rapide</b> : un ange ou un démon type de n'importe quel supérieur, de 10 PP (grade 0) à 40 PP (grade 3), un psionique (par conpsi) ou un héros païen (par panthéon), débutant ou confirmé, ou un humain ou une créature type des livres.</li>
      <li><b>Bestiaire des livres</b> : plus d'une centaine d'adversaires prêts à l'emploi, avec la page de référence.</li>
      <li>Le bestiaire s'exporte et s'importe en fichier.</li>
    </ul>` },
  { id: 'combat', titre: 'Mener un combat', html: `
    <ol>
      <li>Onglet <b>Combat</b> : reprends un combat en cours, lance un combat préparé, ou un <b>combat improvisé</b> (adversaires tirés du bestiaire ou PNJ rapide). Depuis une scène, <b>Lancer le combat</b> ouvre aussi cet onglet.</li>
      <li><b>Initiative</b> : Agilité, Volonté ou Perception, situation de surprise ; l'ordre du tour s'affiche avec les PJ de la table, <b>Tour suivant</b> passe au suivant (et au round suivant). Touche un résultat pour saisir la MR annoncée par un joueur.</li>
      <li>Pour chaque adversaire : jets d'attaque (niveau de dommage calculé) et de défense, pouvoirs (PP dépensés), <b>Encaisser un coup</b> (gravité et PF retirés d'après ses seuils).</li>
      <li>Compteur de rounds, <b>renforts</b> à ajouter en cours de route, rappel des PJ de la table ouverte.</li>
      <li><b>Noter un choix</b> pendant le combat, pour la mémoire de la campagne.</li>
    </ol>
    <p class="small muted">Pense à prévenir les joueurs des PNJ à Esquive acrobatique ou Volonté supra-normale (rappel affiché). Les règles de combat sont sur l'écran joueur, Biblio › Règles.</p>` },
  { id: 'memoire', titre: 'Journal (choix des joueurs)', html: `
    <ul>
      <li>Onglet <b>Journal</b> : la mémoire de la campagne, <b>propre à chaque table</b>. Les choix notés quand une table est ouverte lui sont rattachés ; « Toutes les tables » montre tout le journal.</li>
      <li>Note ce que les PJ ont fait ou décidé : choix, promesse, dette ou faveur, ennemi, allié, secret découvert, affaire avec le supérieur, mort.</li>
      <li>Indique les personnages concernés et la <b>suite</b> à leur faire vivre : tant qu'elle n'est pas refermée, c'est un <b>fil en suspens</b>.</li>
      <li>Choisis le scénario où le faire ressortir : il s'affichera en tête de ce scénario.</li>
      <li>Filtres par personnage et par scénario ; <b>Refermer le fil</b> en notant comment il s'est terminé.</li>
      <li>Le journal s'exporte et s'importe.</li>
    </ul>` },
  { id: 'campagne', titre: 'Journal de campagne (partagé)', html: `
    <ul>
      <li>Onglet <b>Journal</b> › <b>Journal de campagne</b> : le même journal que celui des joueurs de la table ouverte (sessions, pistes, PNJ, lieux). Tu le lis et le complètes en direct ; tes modifications sont signées « MJ » dans l'historique.</li>
      <li>Il est partagé : ce que les joueurs ne doivent pas voir va dans les <b>Notes du MJ</b> 👑 de chaque session, PNJ et lieu, gardées sur cet appareil et jamais envoyées.</li>
      <li>Sous tes notes, tu lis les <b>notes secrètes des joueurs</b> 🔒 sur la même session, le même PNJ ou le même lieu. La recherche les parcourt aussi.</li>
      <li><b>Scènes reliées au journal</b> : chaque scène d'un scénario a un bloc « Journal de la table » (table ouverte). <b>Relier le lieu</b> à un lieu du journal (ou en créer un, visible des joueurs) : tu vois ses notes et ce que les joueurs en savent. Pour chaque PNJ de la scène, <b>👁</b> propose de le <b>révéler aux joueurs</b> (seul le nom que tu choisis part dans le journal, relié à la dernière session, jamais ses caractéristiques ni tes notes) ou de le relier à une fiche que les joueurs ont déjà créée. La fiche du PNJ de scène montre alors sa fiche du journal et les notes secrètes des joueurs.</li>
      <li>Les liens sont rangés dans le scénario, sur ton appareil, et propres à chaque table : un même scénario joué à deux tables garde des liens séparés.</li>
    </ul>` },
  { id: 'tables', titre: 'Tables aléatoires', html: `
    <ul>
      <li>Onglet <b>Outils</b>, carte Tables aléatoires : les tables des livres, classées par rubrique, avec recherche et filtre par camp.</li>
      <li><b>Tirer</b> donne le résultat (avec le modificateur au jet quand la table en prévoit), <b>Relancer</b> pour un autre tirage.</li>
      <li><b>Noter dans le journal</b> ajoute le résultat à la mémoire de la campagne.</li>
    </ul>` },
  { id: 'des', titre: 'Lancer les dés', html: `
    <p>L'icône <b>dé</b> en haut ouvre le lanceur libre (1d6, 2d6, d66, d666, ou un test sur la table Unique-Multiple). Dans le comparatif et les fiches, toucher une valeur lance le test du personnage en secret.</p>` },
  { id: 'faq', titre: 'Problèmes fréquents', html: `
    <ul>
      <li><b>Je ne vois pas les fiches des joueurs</b> : vérifie que tu es connecté, qu'ils ont saisi le bon code et touché « Partager ma fiche », et qu'ils sont connectés eux aussi.</li>
      <li><b>« Seul le compte qui a créé cette table… »</b> : reconnecte-toi avec le compte utilisé pour créer la table.</li>
      <li><b>Mes scénarios ne sont pas sur ma tablette</b> : ils restent sur l'appareil où ils ont été créés ; passe par l'export / import du scénario.</li>
      <li><b>« Limite gratuite de Firebase atteinte »</b> : réessaie le lendemain.</li>
    </ul>` },
];

// Les caractéristiques (livret de règles INS/MV 4e, p. 31-35, tables 5 à 14).
// Textes résumés ; chiffres et tables relevés sur le livre.
// niv : [niveau, description] ; apps : [titre, texte] ; tables : { t: titre, h: en-têtes, l: lignes }
export const CARAC_INFO = {
  fo: {
    page: '31-33',
    d: 'Puissance musculaire, mais aussi vitesse, détente, endurance et brutalité au combat. Elle sert à faire mal et à encaisser les coups.',
    niv: [
      [0, 'Enfant ou vieillard ; porte environ 2 kg.'],
      [1, 'Humain sédentaire, employé de bureau ; porte environ 10 kg.'],
      [2, 'Humain en bonne forme ; porte environ 50 kg.'],
      [3, 'Athlète de haut niveau ou métier physique ; porte environ 100 kg.'],
      [4, 'Porte environ 500 kg, survit à un combat à mains nues contre un ours.'],
      [5, 'Porte environ 1 tonne, rattrape un cheval à la course.'],
      [6, 'Porte environ 2 tonnes, lance une petite voiture à quelques mètres.'],
      [7, 'Porte environ 5 tonnes (un éléphant mâle).'],
      [8, 'Porte environ 20 tonnes (un conteneur de six mètres).'],
      [9, 'Porte environ 100 tonnes (un Concorde à vide).'],
    ],
    apps: [
      ['Soulever', 'Le poids indiqué se porte à deux mains en marchant, sans courir, si l\'objet offre des prises. On peut soulever le double, mais presque sans bouger et pas longtemps.'],
      ['Casser', 'Test de Force ; la difficulté dépend de la solidité de l\'objet (matière, épaisseur, moyens employés). Déraciner un arbre : de Très difficile à Légendaire selon sa taille. S\'en servir comme arme est en général impossible, sauf pour le lancer.'],
      ['Lancer', 'Un objet au poids maximum se lance à bout portant (précision –8) ; un niveau de Force en dessous, à portée très courte (–6) ; deux niveaux en dessous, à portée courte (–4 en général). Si l\'objet figure dans la table des armes à distance, elle est prioritaire.'],
      ['Lancer quelqu\'un', 'Il faut d\'abord l\'attraper et le maîtriser (Corps à corps). La personne lancée fait un test d\'Acrobatie pour se rétablir ; en cas d\'échec, elle subit une attaque de puissance +0 (non létale si elle tombe sur du mou).'],
      ['Retenir son souffle', 'Une minute au niveau 2 en restant actif, doublée à chaque niveau. Ensuite : blessure fatale.'],
      ['Jeûner', 'Au niveau 2 : 1 jour sans boire, ou 4 jours sans manger en buvant ; durée doublée à chaque niveau. Blessure légère après une période, grave après deux, fatale après trois, mort après quatre.'],
      ['Chaleur et froid', 'Même principe que le jeûne, sans protection. Désert : période de 1 jour, insensible à partir de Force 5. Régions arctiques : période de 4 heures, insensible à partir de Force 6. À ajuster selon le lieu et les conditions.'],
    ],
    tables: [
      { t: 'Solidité des objets', h: ['Objet', 'Difficulté'], l: [
        ['Papier, pare-brise (avec un objet contondant)', 'Triviale'], ['Bout de bois, fourchette', 'Facile'],
        ['Porte intérieure, barre de fer, pare-brise (à mains nues)', 'Difficile'], ['Porte extérieure solide, gros bloc de glace', 'Très difficile'],
        ['Mur, arme à feu (à mains nues)', 'Incroyable'], ['Fortification, gros bloc de pierre', 'Légendaire']] },
      { t: 'Puissance des objets lancés', h: ['Poids', 'Puissance'], l: [
        ['2 kg', '–8'], ['10 kg', '–4'], ['50 kg', '–2'], ['100 kg', '+0'], ['500 kg', '+2'], ['1 tonne', '+4'], ['2 tonnes', '+6'], ['5 tonnes', '+8'],
        ['20 tonnes', '+12, attaque de zone (très courte)'], ['100 tonnes', '+16, attaque de zone (courte)']],
      note: 'Un objet mou est non létal, comme une attaque à mains nues.' },
    ],
  },
  ag: {
    page: '33',
    d: 'Finesse du contrôle du corps : souplesse, coordination, jeu de jambes, réflexes. C\'est la caractéristique principale du combat au contact.',
    niv: [
      [0, 'Vieillard.'],
      [1, 'Humain rouillé, qui ne saute pas à plus de trente centimètres.'],
      [2, 'Assez souple pour toucher ses orteils jambes tendues.'],
      [3, 'Danseur, contorsionniste, acrobate.'],
      [4, 'Court sur une corde tendue, parfaitement ambidextre.'],
      [5, 'Double salto arrière sans élan, souplesse de chat.'],
      [6, 'Pare les balles d\'armes à feu (au risque de se blesser les mains).'],
    ],
  },
  pe: {
    page: '33-34',
    d: 'Les cinq sens, le sixième sens, l\'orientation et l\'observation. Elle sert à fouiller un lieu, trouver des indices, ne pas se perdre, et à la précision des attaques à distance.',
    niv: [
      [0, 'Aveugle.'],
      [1, 'Myope, un peu sourd, peu observateur.'],
      [2, 'Humain attentif aux sens normaux.'],
      [3, 'Artiste, contrôleur aérien, tireur d\'élite.'],
      [4, 'Voit et entend quatre fois mieux qu\'un humain, à l\'aise dans la pénombre.'],
      [5, 'Huit fois mieux ; sent les écarts de température, odorat de chien de chasse, retrouve le nord d\'instinct.'],
      [6, 'Seize fois mieux ; voit dans le noir et le brouillard, sent le champ magnétique, se repère grossièrement par écholocation.'],
    ],
    apps: [
      ['Niveau effectif', 'Distance, climat et éclairage modifient la Perception. Le niveau obtenu indique les détails perçus (table ci-dessous) et peut servir à un test, au choix du MJ. À réserver aux cas où cela compte.'],
      ['Distance', 'Par catégorie au-delà de la portée de base du sens utilisé : –2 rangs (un niveau). Par catégorie en deçà : +2 rangs.'],
      ['Climat', 'Mauvaises conditions : –1 rang ou plus. Brouillard : –2 rangs et portée de base de la vue courte (très courte s\'il est épais).'],
      ['Éclairage', 'Réduit (pleine lune, rue éclairée) : portée de base de la vue très courte. Faible (nuit sans lune) : très courte et –2 rangs. Noir complet : la vue ne sert à rien.'],
    ],
    tables: [
      { t: 'Distances de perception', h: ['Portée', 'Distance', 'Base pour'], l: [
        ['Combat', 'moins de 2 m', '—'], ['Très courte', '2 à 4 m', 'l\'odorat'], ['Courte', '4 à 10 m', 'l\'ouïe'], ['Moyenne', '10 à 20 m', 'la vue'],
        ['Longue', '20 à 100 m', '—'], ['Extrême', '100 m à 1 km × niveau de Perception', '—']] },
      { t: 'Qualité de perception', h: ['Niv. effectif', 'Vue', 'Ouïe', 'Odorat'], l: [
        ['0', 'vagues silhouettes', 'bruit assourdissant, coup de feu', 'odeurs très fortes'],
        ['1', 'panneau d\'autoroute', 'hurlements', 'odeurs fortes'],
        ['2', 'reconnaît quelqu\'un', 'cris, combat', 'parfum excessif'],
        ['3', 'nom d\'une rue', 'paroles', 'parfum léger'],
        ['4', 'couleur des yeux', 'chuchotements, pas', 'légère sueur'],
        ['5', 'lit un livre', 'bruit ténu', 'humain normal'],
        ['6', 'repère une aiguille', 'battement de paupière', 'reconnaît quelqu\'un']] },
    ],
  },
  vo: {
    page: '34',
    d: 'Puissance et résistance mentales. Elle défend contre les pouvoirs mentaux, la peur, la torture et l\'intimidation, et mesure la conviction du personnage. Ce n\'est pas l\'intelligence.',
    niv: [
      [0, 'Membre d\'une secte.'],
      [1, 'Humain passif et crédule, sans courage.'],
      [2, 'Humain au caractère assez fort.'],
      [3, 'Intellectuel sûr de ses idées, mystique ferme dans ses croyances.'],
      [4, 'Ignore les besoins du corps, implacable une fois lancé.'],
      [5, 'Reste concentré quelles que soient les conditions, même en flammes et en chute libre.'],
      [6, 'Un démon plonge la main dans l\'eau bénite sans broncher, un ange résiste à toutes les tentations.'],
    ],
  },
  pr: {
    page: '34-35',
    d: 'Beauté, élégance, autorité naturelle ou aura charismatique, surtout chez les créatures surnaturelles. Elle influe sur toutes les interactions sociales.',
    niv: [
      [0, 'Incapable d\'entrer en contact avec les autres.'],
      [1, 'Peu à l\'aise en société, passe inaperçu.'],
      [2, 'Passant ordinaire, ni beau ni laid.'],
      [3, 'Acteur, mannequin, reine de beauté.'],
      [4, 'Fait tourner les têtes, paraît bien habillé même en haillons.'],
      [5, 'Semble familier dès la première rencontre, inspire confiance et confidences.'],
      [6, 'Idéal de beauté à la limite de l\'humain ; marque ceux à qui il parle et impose ses avis sans peine.'],
    ],
  },
  foi: {
    page: '34-35',
    d: 'La force de l\'âme, qui permet de résister aux attaques spirituelles. Plus une âme est dense, plus l\'univers penche en sa faveur : c\'est le bonus des doubles et des triples. La Foi est la version alignée de la Chance : en Dieu pour les anges, en Satan pour les démons. Elle marque une appartenance, pas forcément une grande piété.',
    niv: [
      [0, 'Animal.'],
      [1, 'Humain malchanceux. Avatar possible sur une marche éthérée (Rêves et Cauchemars, purgatoire).'],
      [2, 'Humain moyen ; minimum pour un ange ou un démon. Avatar possible au paradis ou en enfer.'],
      [3, 'Mystique, joueur professionnel, sorcier. Minimum pour passer grade 2.'],
      [4, 'Sorcier expérimenté, saint.'],
      [5, 'Minimum pour passer grade 3.'],
      [6, 'Ange pur ou démon impur.'],
      [7, 'Avatar possible sur une marche matérielle comme la Terre (interdit par le Grand Jeu, sauf aux archanges et princes-démons).'],
    ],
    apps: [
      ['Ce que la Foi ajoute', 'Elle fonctionne comme la Chance, et sert aussi à invoquer son supérieur et au traitement après la mort. Quelques rares humains ont la vraie Foi, comme les soldats de Dieu ; aller à la messe ne suffit pas.'],
      ['Les marches', 'Elles sont plus ou moins concrètes. L\'âme domine la matière dans les marches éthérées (paradis, enfer, et plus encore purgatoire et Rêves et Cauchemars) ; la Terre est une marche matérielle, ou dense.'],
      ['Âme liée à un corps', 'C\'est le cas des humains, et des anges et démons incarnés sur Terre. Ceux-ci ne peuvent pas quitter leur corps d\'accueil, donc pas créer d\'avatar. Une âme qui s\'en libérerait serait aussitôt renvoyée au paradis ou en enfer.'],
      ['Avatar', 'Si la puissance de l\'âme atteint la densité de la marche, elle peut s\'y fabriquer un corps artificiel. C\'est en quelque sorte le vrai corps des anges et des démons.'],
      ['Âme libre', 'Une âme sans corps et trop faible pour un avatar est attirée vers une marche assez éthérée : purgatoire pour les humains, paradis ou enfer pour les anges et démons. Elle peut aussi rester coincée sur Terre ou finir dans une marche intermédiaire.'],
    ],
  },
};

const POIDS = ['2 kg', '10 kg', '50 kg', '100 kg', '500 kg', '1 tonne', '2 tonnes', '5 tonnes', '20 tonnes', '100 tonnes'];
const PUISS = ['–8', '–4', '–2', '+0', '+2', '+4', '+6', '+8', '+12 (zone)', '+16 (zone)'];
const nb = (x) => String(+x.toFixed(2)).replace('.', ',');
const duree = (min) => (min < 1 ? `${nb(min * 60)} s` : min < 60 ? `${nb(min)} min` : min < 1440 ? `${nb(min / 60)} h` : `${nb(min / 1440)} jour${min >= 2880 ? 's' : ''}`);

// Valeurs du livre calculées pour un niveau (entier) : [libellé, valeur]
export function caracChiffres(k, n) {
  if (k === 'pe') return n > 0 ? [['Portée extrême', `jusqu'à ${n} km`]] : [];
  if (k !== 'fo') return [];
  const f = Math.max(0, Math.min(9, n)); const x = 2 ** (n - 2); // base au niveau 2, doublée à chaque niveau
  const lance = [['à bout portant', '–8'], ['à portée très courte', '–6'], ['à portée courte', '–4']]
    .map(([p, prec], i) => (f - i >= 0 ? `${POIDS[f - i]} ${p} (précision ${prec}, puissance ${PUISS[f - i]})` : '')).filter(Boolean);
  return [
    ['Porter', `environ ${POIDS[f]}`], ['Lancer', lance.join(' ; ')],
    ['Apnée', duree(x)], ['Sans boire', duree(1440 * x)], ['Sans manger', duree(4 * 1440 * x)],
    ['Désert', n >= 5 ? 'insensible' : duree(1440 * x)], ['Grand froid', n >= 6 ? 'insensible' : duree(240 * x)],
  ];
}

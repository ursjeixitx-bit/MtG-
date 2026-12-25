/* Histoire : 13 chapitres. Étapes :
   go   : aller à un endroit          say  : dialogue
   fight: battre des ennemis          car  : monter dans un véhicule
   drive: conduire jusqu'à un endroit cops : semer la police
   race : course de rue */
const K = 'Kayo', M = 'Mama Ngozi', Z = 'Zoé', P = 'Inspecteur Malu', B = 'Bako', R = 'Kader', S = 'Sefu';

export const CHAPTERS = [
  { title: 'Le retour', reward: 300, steps: [
    { go: 'Maison de Mama Ngozi', txt: 'Rentre chez Mama Ngozi' },
    { say: [[M, 'Kayo ! Cinq ans sans nouvelles, et tu arrives sans même prévenir ?'], [K, 'Je suis là pour rester, Mama.'], [M, 'Alors mange quelque chose, et va voir Zoé. Elle t’a attendu, elle aussi.']] },
    { go: 'Garage de Zoé', txt: 'Va voir Zoé au garage' },
    { say: [[Z, 'Regardez qui revient ! Port-Soleil a changé. Les Requins tiennent le nord.'], [K, 'Et les Lions ?'], [Z, 'Bako les tient encore. Tiens, prends la voiture rouge devant.']] }
  ] },
  { title: 'Reprendre le volant', reward: 400, steps: [
    { car: 'sport', at: 'Garage de Zoé', txt: 'Monte dans la voiture de Zoé' },
    { drive: 'QG Lions', txt: 'Conduis jusqu’au QG des Lions' },
    { say: [[B, 'Kayo ! On te croyait parti pour de bon.'], [K, 'Qui commande les Requins maintenant ?'], [B, 'Kader. Et il n’aime pas les revenants.']] }
  ] },
  { title: 'La dette', reward: 500, steps: [
    { say: [[M, 'Kayo, les Requins sont passés. Ils veulent de l’argent chaque semaine.'], [K, 'Ils ne reviendront pas.']] },
    { fight: 3, gang: 'Requins', at: 'Resto Chez Tantine', txt: 'Chasse les racketteurs du resto' },
    { go: 'Maison de Mama Ngozi', txt: 'Retourne rassurer Mama' }
  ] },
  { title: 'L’inspecteur', reward: 500, steps: [
    { go: 'Commissariat', txt: 'Malu te convoque au commissariat' },
    { say: [[P, 'Trois Requins à l’hôpital. Je sais que c’est toi.'], [K, 'Vous savez aussi qui rackette ma mère.'], [P, 'Apporte-moi des preuves, et je regarderai ailleurs.']] },
    { drive: 'Armurerie du Port', txt: 'Passe à l’armurerie' },
    { say: [[K, 'Juste de quoi me défendre.']], gun: 40 }
  ] },
  { title: 'La livraison de Zoé', reward: 700, steps: [
    { car: 'camion', at: 'Garage de Zoé', txt: 'Monte dans le camion de pièces' },
    { drive: 'Garage Lumière', txt: 'Livre les pièces à Port-Lumière' },
    { fight: 4, gang: 'Panthères', at: 'Garage Lumière', txt: 'Les Panthères veulent la cargaison' }
  ] },
  { title: 'Le pont du nord', reward: 900, steps: [
    { say: [[B, 'Les Requins cachent leur caisse au nord. On y va ?'], [K, 'On y va.']] },
    { drive: 'Grill du Nord', txt: 'Rejoins le quartier nord' },
    { fight: 5, gang: 'Requins', at: 'Grill du Nord', txt: 'Bats les gardes de la caisse' },
    { cops: 2, txt: 'Quelqu’un a appelé la police : sème-la' },
    { go: 'QG Lions', txt: 'Rapporte la caisse aux Lions' }
  ] },
  { title: 'La course de Kader', reward: 1000, steps: [
    { say: [[R, 'Tu aimes courir, revenant ? Bats mes pilotes, et on parlera.']] },
    { car: 'sport', at: 'Garage de Zoé', txt: 'Prends la voiture de course' },
    { race: true, txt: 'Gagne la course contre les Requins' },
    { say: [[R, 'Tu as eu de la chance. La prochaine fois, ce sera à mains nues.']] }
  ] },
  { title: 'Preuves', reward: 1100, steps: [
    { say: [[P, 'Les comptes de Kader sont à la Banque Centrale. Il me les faut.']] },
    { go: 'Banque Centrale', txt: 'Récupère les documents à la banque' },
    { cops: 3, txt: 'L’alarme ! Sème la police' },
    { go: 'Commissariat', txt: 'Remets les preuves à Malu' },
    { say: [[P, 'Avec ça, Kader tombe. Mais il ne se laissera pas prendre.']] }
  ] },
  { title: 'Zoé en danger', reward: 1200, steps: [
    { say: [[Z, 'Kayo ! Ils sont au garage ! Viens vite !']] },
    { fight: 6, gang: 'Requins', at: 'Garage de Zoé', txt: 'Défends le garage' },
    { say: [[Z, 'Merci. Je pensais que tu repartirais au premier problème.'], [K, 'Plus jamais.']] }
  ] },
  { title: 'La chute de Kader', reward: 2000, steps: [
    { drive: 'QG Requins', txt: 'Va au QG des Requins' },
    { say: [[R, 'Seul ? Tu es fou.'], [K, 'Pas seul. Les Lions sont là.']] },
    { fight: 6, gang: 'Requins', boss: 'Kader', at: 'QG Requins', txt: 'Bats Kader et ses hommes' },
    { say: [[P, 'Kader, vous êtes en état d’arrestation.'], [R, 'Mon frère va sortir. Et il n’oublie rien.']] }
  ] },
  { title: 'Le Serpent sort de prison', reward: 1500, steps: [
    { say: [[P, 'Mauvaise nouvelle. Sefu, le Serpent, vient de sortir de prison.'], [K, 'Où va-t-il ?']] },
    { drive: 'Commissariat', txt: 'Retrouve Malu' },
    { drive: 'Maison de Mama Ngozi', txt: 'Fonce chez Mama avant lui' },
    { fight: 5, gang: 'Mambas', at: 'Maison de Mama Ngozi', txt: 'Protège la maison' }
  ] },
  { title: 'La revanche des Requins', reward: 2000, steps: [
    { say: [[B, 'Les Requins se reforment à Kisanga, avec l’argent du Serpent.']] },
    { drive: 'Maquis Kisanga', txt: 'Traverse le pont vers Kisanga' },
    { fight: 8, gang: 'Requins', at: 'Maquis Kisanga', txt: 'Brise la nouvelle bande' },
    { cops: 3, txt: 'Sème la police' }
  ] },
  { title: 'Le Serpent', reward: 5000, steps: [
    { say: [[S, 'Tu as pris mon frère. Viens me chercher à Zamba, dans la savane.']] },
    { drive: 'Case à manger Zamba', txt: 'Rejoins Zamba, au sud' },
    { fight: 9, gang: 'Mambas', boss: 'Sefu', at: 'Case à manger Zamba', txt: 'Affronte le Serpent' },
    { say: [[P, 'C’est terminé, Sefu.'], [M, 'Mon fils est rentré. Pour de bon, cette fois.'], [K, 'Port-Soleil est chez moi.']] }
  ] }
];

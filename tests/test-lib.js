// Tests des fonctions de lib.js, avec des données inventées.
// Lancement : node tests/test-lib.js
// Ce dépôt est public : aucun texte du vrai projet ne doit apparaître ici.

'use strict';
var assert = require('assert');
var P = require('../lib.js');

var reussis = 0;
function test(nom, f) {
  try { f(); reussis++; console.log('ok   ' + nom); }
  catch (e) { console.log('ÉCHEC ' + nom + '\n     ' + e.message); process.exitCode = 1; }
}

var QUESTION = [
  '# Quelle couleur pour la porte ?',
  '',
  '- Date : 2026-01-02',
  '- Demandé par : session essai',
  '- Tâche bloquée : Peindre la porte',
  '- État : en_attente',
  '',
  '## Contexte',
  '',
  'La porte est grise.',
  '',
  '## Option 1 : Rouge',
  '',
  'Une porte rouge.',
  '',
  '- Pour : se voit',
  '- Contre : criard',
  '- Coût : un pot',
  '',
  '## Option 2 : Bleue',
  '',
  'Une porte bleue.',
  '',
  '## Recommandation',
  '',
  'Option 2, parce que c\'est calme.',
  '',
  '## Réponse de Lucas',
  '',
  '(vide tant que Lucas n\'a pas répondu)',
  '',
  '## Notes de Lucas',
  '',
  '(vide)',
  ''
].join('\n');

test('une question vide se lit en attente', function () {
  var d = P.lireDecision(QUESTION, 'q.md', 'main');
  assert.strictEqual(d.etat, 'en_attente');
  assert.strictEqual(d.repondue, false);
  assert.strictEqual(d.reflexion, false);
  assert.strictEqual(d.reponse, '');
  assert.strictEqual(d.notes, '');
  assert.strictEqual(d.options.length, 2);
  assert.strictEqual(d.recommandee, 2);
});

test('écrire une réponse ne change que l\'état et les deux sections', function () {
  var md = P.ecrireReponse(QUESTION, { etat: 'repondue', reponse: 'Option 2 : Bleue', notes: 'Bleu nuit.\n- pas trop clair\n# pas un titre' });
  var avant = QUESTION.split('\n'), apres = md.split('\n');
  assert.strictEqual(apres[5], '- État : repondue');
  // Tout ce qui précède la réponse est identique, à la ligne d'état près.
  var i = avant.indexOf('## Réponse de Lucas');
  for (var k = 0; k < i; k++) if (k !== 5) assert.strictEqual(apres[k], avant[k], 'ligne ' + (k + 1));
  assert.ok(md.indexOf('## Réponse de Lucas\n\nOption 2 : Bleue\n\n## Notes de Lucas\n\nBleu nuit.\n- pas trop clair\n\\# pas un titre\n') > 0);
  assert.ok(/\n$/.test(md) && !/\n\n$/.test(md));
  var d = P.lireDecision(md, 'q.md', 'main');
  assert.strictEqual(d.repondue, true);
  assert.strictEqual(d.reponse, 'Option 2 : Bleue');
  assert.strictEqual(d.notes, 'Bleu nuit.\n- pas trop clair\n# pas un titre');
  assert.strictEqual(d.options.length, 2, 'la ligne « # » de la note ne crée pas de section');
});

test('garder en réflexion n\'écrit pas de réponse', function () {
  var md = P.ecrireReponse(QUESTION, { etat: 'en_reflexion', reponse: null, notes: 'J\'hésite.' });
  var d = P.lireDecision(md, 'q.md', 'main');
  assert.strictEqual(d.reflexion, true);
  assert.strictEqual(d.repondue, false);
  assert.strictEqual(d.reponse, '');
  assert.strictEqual(d.notes, 'J\'hésite.');
  assert.ok(md.indexOf('(vide tant que Lucas n\'a pas répondu)') > 0);
});

test('une note vide redevient « (vide) »', function () {
  var md = P.ecrireReponse(P.ecrireReponse(QUESTION, { etat: 'repondue', reponse: 'Option 1 : Rouge', notes: 'x' }),
    { etat: 'repondue', reponse: 'Option 1 : Rouge', notes: '   ' });
  assert.ok(md.indexOf('## Notes de Lucas\n\n(vide)\n') > 0);
  assert.strictEqual(P.lireDecision(md, 'q.md', 'main').notes, '');
});

test('les sections et l\'état manquants sont ajoutés', function () {
  var md = P.ecrireReponse('# Question courte\n\n## Option 1 : A\n\n## Option 2 : B\n', { etat: 'repondue', reponse: 'Option 1 : A', notes: '' });
  var d = P.lireDecision(md, 'q.md', 'main');
  assert.strictEqual(d.etat, 'repondue');
  assert.strictEqual(d.reponse, 'Option 1 : A');
  assert.strictEqual(d.options.length, 2);
  assert.ok(md.indexOf('# Question courte\n\n- État : repondue\n') === 0);
});

test('les fins de ligne Windows sont gardées', function () {
  var md = P.ecrireReponse(QUESTION.replace(/\n/g, '\r\n'), { etat: 'repondue', reponse: 'Option 1 : Rouge', notes: 'a\nb' });
  assert.ok(md.indexOf('\n') === md.indexOf('\r\n') + 1);
  assert.ok(!/[^\r]\n/.test(md));
  assert.strictEqual(P.lireDecision(md, 'q.md', 'main').notes, 'a\nb');
});

var TACHES = [
  '# Tâches',
  '',
  '| Tâche | État | Qui | Produit | Preuve |',
  '|---|---|---|---|---|',
  '| Peindre la porte | a_faire | | La porte | |',
  '| Huiler la **charnière** | en_cours | Lucas | | |',
  '| Sans état |  | | | |',
  ''
].join('\n');

test('changer l\'état d\'une tâche ne touche que sa cellule', function () {
  var md = P.changerEtatTache(TACHES, 'Peindre la porte', 'a_faire', 'en_cours');
  var avant = TACHES.split('\n'), apres = md.split('\n');
  assert.strictEqual(apres[4], '| Peindre la porte | en_cours | | La porte | |');
  apres.forEach(function (l, k) { if (k !== 4) assert.strictEqual(l, avant[k]); });
  assert.strictEqual(P.lireTaches(md)[0].etat, 'en_cours');
});

test('une tâche mise en forme et une tâche sans état se retrouvent', function () {
  var md = P.changerEtatTache(TACHES, 'Huiler la charnière', 'en_cours', 'fait');
  assert.ok(md.indexOf('| Huiler la **charnière** | fait | Lucas | | |') > 0);
  md = P.changerEtatTache(TACHES, 'Sans état', 'a_faire', 'attend_lucas');
  assert.ok(md.indexOf('| Sans état | attend_lucas | | | |') > 0);
});

test('un état changé entre-temps est refusé', function () {
  assert.throws(function () { P.changerEtatTache(TACHES, 'Peindre la porte', 'en_cours', 'fait'); }, function (e) { return e.code === 'change'; });
});

test('une tâche absente ou en double est refusée', function () {
  assert.throws(function () { P.changerEtatTache(TACHES, 'Inconnue', 'a_faire', 'fait'); }, function (e) { return e.code === 'introuvable'; });
  var double = TACHES + '| Peindre la porte | fait | | | |\n';
  assert.throws(function () { P.changerEtatTache(double, 'Peindre la porte', 'a_faire', 'fait'); }, function (e) { return e.code === 'ambigu'; });
});

test('la première idée crée le fichier', function () {
  var md = P.ajouterIdee(null, '2026-01-02', 'Un chat dans le bunker');
  assert.strictEqual(md, '# Idées\n\nLes idées notées par Lucas, la plus récente en bas. L\'application de pilotage écrit dans ce fichier.\n\n- 2026-01-02 : Un chat dans le bunker\n');
  assert.deepStrictEqual(P.lireIdees(md), [{ date: '2026-01-02', texte: 'Un chat dans le bunker' }]);
});

test('les idées suivantes s\'ajoutent à la fin, sur plusieurs lignes', function () {
  var md = P.ajouterIdee(null, '2026-01-02', 'Un');
  md = P.ajouterIdee(md, '2026-01-03', 'Deux\n\n# trois\n  - quatre  ');
  assert.ok(/- 2026-01-02 : Un\n- 2026-01-03 : Deux\n  # trois\n  - quatre\n$/.test(md));
  var idees = P.lireIdees(md);
  assert.strictEqual(idees.length, 2);
  assert.strictEqual(idees[1].texte, 'Deux\n# trois\n- quatre');
});

test('une idée vide est refusée', function () {
  assert.throws(function () { P.ajouterIdee(null, '2026-01-02', '  \n '); }, function (e) { return e.code === 'vide'; });
});

test('une idée s\'ajoute après un fichier écrit à la main', function () {
  var md = P.ajouterIdee('# Idées\n\nUn texte.\n\n\n', '2026-01-02', 'A');
  assert.strictEqual(md, '# Idées\n\nUn texte.\n\n- 2026-01-02 : A\n');
});

test('le codage en base 64 garde les accents', function () {
  var t = 'Été, cœur, « guillemets », 🎮\n';
  assert.strictEqual(P.depuisBase64(P.versBase64(t)), t);
  assert.strictEqual(P.versBase64('é'), Buffer.from('é').toString('base64'));
  assert.strictEqual(P.depuisBase64(Buffer.from(t).toString('base64').replace(/(.{10})/g, '$1\n')), t);
});

test('la date du jour', function () {
  assert.strictEqual(P.dateDuJour(new Date(2026, 0, 2, 23, 59)), '2026-01-02');
});

var PROFILS = ['# Profils', '', '| Profil | Modèle | Effort | Usage | Déclencheur | Secret |', '|---|---|---|---|---|---|',
  '| rapide | Petit | moyen | Le simple | trig_01ABC | CLAUDE_RAPIDE |',
  '| lent | Grand | élevé | | | CLAUDE_LENT |',
  '| Mauvais Nom | Grand | élevé | | trig_01X | |', ''].join('\n');

test('les profils : prêt seulement avec un déclencheur, nom en minuscules sans espace', function () {
  assert.deepStrictEqual(P.lireProfils(PROFILS), [
    { profil: 'rapide', modele: 'Petit', effort: 'moyen', usage: 'Le simple', pret: true },
    { profil: 'lent', modele: 'Grand', effort: 'élevé', usage: '', pret: false }
  ]);
  assert.deepStrictEqual(P.lireProfils(null), []);
});

var LANCEMENTS = ['# Lancements', '', '| Date | Tâche | Profil | Résultat | Session | Demande |', '|---|---|---|---|---|---|',
  '| 2026-01-02T10:00:00Z | Peindre la porte | rapide | lancee | https://claude.ai/code/session_01A | d1 |',
  '| 2026-01-02T11:00:00Z | Huiler | lent | echec : jeton refusé | | d2 |',
  '| 2026-01-02T12:00:00Z | Peindre la porte | lent | lancee | javascript:alert(1) | d3 |',
  '| 2026-01-02T13:00:00Z | Huiler | rapide | lancee | https://claude.ai/code/session_01B | d4 |', ''].join('\n');

test('les lancements : réussite, échec, et une adresse qui ne mène pas à claude.ai est écartée', function () {
  var l = P.lireLancements(LANCEMENTS);
  assert.strictEqual(l.length, 4);
  assert.deepStrictEqual(l[0], { date: '2026-01-02T10:00:00Z', tache: 'Peindre la porte', profil: 'rapide', resultat: 'lancee', reussi: true, adresse: 'https://claude.ai/code/session_01A', demande: 'd1' });
  assert.strictEqual(l[1].reussi, false);
  assert.strictEqual(l[1].resultat, 'echec : jeton refusé');
  assert.strictEqual(l[2].adresse, '');
  assert.strictEqual(l[2].reussi, false);
});

test('le dernier lancement d\'une tâche est le plus bas dans le fichier', function () {
  var l = P.lireLancements(LANCEMENTS);
  assert.strictEqual(P.dernierLancement(l, 'Huiler').demande, 'd4');
  assert.strictEqual(P.dernierLancement(l, 'Peindre la porte').demande, 'd3');
  assert.strictEqual(P.dernierLancement(l, 'Inconnue'), null);
  assert.strictEqual(P.dernierLancement(l, 'Peindre la porte', true).demande, 'd1');
  assert.strictEqual(P.dernierLancement(l, 'Huiler', true).demande, 'd4');
});

// ---------- Fiches de tâche ----------

test('le nom d\'une fiche : minuscules, sans accent ni espace, 60 caractères au plus', function () {
  assert.strictEqual(P.nomFiche('Peindre la porte'), 'peindre-la-porte');
  assert.strictEqual(P.nomFiche('Écrire l\'œuvre du « Grand Chêne » : 3 étagères'), 'ecrire-l-oeuvre-du-grand-chene-3-etageres');
  assert.strictEqual(P.nomFiche('Créer le dépôt `jeu-test` à partir de `kit/`'), 'creer-le-depot-jeu-test-a-partir-de-kit');
  var long = P.nomFiche('Application, version 9 : décrire une très longue tâche avant de la lancer (texte, images, fichiers)');
  assert.ok(long.length <= 60, long);
  assert.strictEqual(long, 'application-version-9-decrire-une-tres-longue-tache-avant');
  assert.strictEqual(P.nomFiche('!!!'), 'tache');
  assert.strictEqual(P.nomFiche('Con'), 'con-tache', 'un nom que Windows refuse');
});

test('deux tâches qui donnent le même nom de fiche ne se mélangent pas', function () {
  assert.strictEqual(P.nomFiche('Peindre la porte !', ['peindre-la-porte']), 'peindre-la-porte-2');
  assert.strictEqual(P.nomFiche('Peindre la porte ?', ['peindre-la-porte', 'peindre-la-porte-2']), 'peindre-la-porte-3');
});

test('le nom d\'une pièce jointe garde son extension, en minuscules', function () {
  assert.strictEqual(P.nomPiece('Photo de la Porte (1).JPG'), 'photo-de-la-porte-1.jpg');
  assert.strictEqual(P.nomPiece('plan.pdf', ['plan.pdf']), 'plan-2.pdf');
  assert.strictEqual(P.nomPiece('archive.tar.gz'), 'archive-tar.gz');
  assert.strictEqual(P.nomPiece('sans extension'), 'sans-extension');
  assert.strictEqual(P.nomPiece('été.docx'), 'ete.docx');
  assert.strictEqual(P.nomPiece('.pdf'), 'piece.pdf');
  assert.strictEqual(P.nomPiece('nul.txt'), 'nul-piece.txt');
});

test('une fiche se crée, se lit, et garde le texte de Lucas tel quel', function () {
  var md = P.ecrireFiche(null, { tache: 'Peindre la porte', texte: 'En rouge.\n# pas un titre\n- une puce', dossier: 'pilotage/fiches/peindre-la-porte' });
  assert.strictEqual(md, '# Fiche : Peindre la porte\n\n- Tâche : Peindre la porte\n\n' +
    'Écrite par Lucas depuis l\'application de pilotage. Ses pièces jointes sont dans le dossier `pilotage/fiches/peindre-la-porte/`.\n\n' +
    '## Précisions de Lucas\n\nEn rouge.\n\\# pas un titre\n- une puce\n');
  assert.deepStrictEqual(P.lireFiche(md), { tache: 'Peindre la porte', texte: 'En rouge.\n# pas un titre\n- une puce' });
  var vide = P.ecrireFiche(null, { tache: 'Huiler : la charnière', texte: '', dossier: 'pilotage/fiches/huiler-la-charniere' });
  assert.ok(vide.indexOf('## Précisions de Lucas\n\n(vide)\n') > 0);
  assert.deepStrictEqual(P.lireFiche(vide), { tache: 'Huiler : la charnière', texte: '' });
});

test('changer le texte ou le nom d\'une fiche ne touche pas au reste', function () {
  var md = P.ecrireFiche(null, { tache: 'A', texte: 'Un', dossier: 'pilotage/fiches/a' }).replace('## Précisions', 'Une ligne ajoutée à la main.\n\n## Précisions') + '\n## Autre\n\nGardé.\n';
  var md2 = P.ecrireFiche(md, { tache: 'A', texte: 'Deux', dossier: 'pilotage/fiches/a' });
  assert.ok(md2.indexOf('Une ligne ajoutée à la main.') > 0 && md2.indexOf('## Autre\n\nGardé.') > 0);
  assert.strictEqual(P.lireFiche(md2).texte, 'Deux');
  var md3 = P.ecrireFiche(md2, { tache: 'B', texte: null, dossier: 'pilotage/fiches/a' });
  assert.deepStrictEqual(P.lireFiche(md3), { tache: 'B', texte: 'Deux' });
  assert.ok(/^# Fiche : B\n/.test(md3));
  assert.ok(md3.indexOf('`pilotage/fiches/a/`') > 0, 'le dossier ne change pas');
  assert.throws(function () { P.ecrireFiche('# X\n\nSans ligne.\n', { tache: 'A', texte: '' }); }, function (e) { return e.code === 'introuvable'; });
});

var TACHES_FICHE = ['# Tâches', '', '| Tâche | État | Qui | Produit | Preuve |', '|---|---|---|---|---|',
  '| Peindre la porte | a_faire | | La `porte` | |',
  '| Huiler | en_cours | Lucas | | |', ''].join('\n');

test('le nom et le produit d\'une tâche se lisent tels qu\'écrits, puis se changent sans toucher au reste', function () {
  var avant = P.lireLigneTache(TACHES_FICHE, 'Peindre la porte');
  assert.deepStrictEqual(avant, { tache: 'Peindre la porte', produit: 'La `porte`' });
  var md = P.modifierLigneTache(TACHES_FICHE, 'Peindre la porte', avant, { tache: 'Peindre la porte en rouge', produit: 'La `porte` rouge' });
  var a = TACHES_FICHE.split('\n'), b = md.split('\n');
  assert.deepStrictEqual(b.filter(function (l, i) { return l !== a[i]; }), ['| Peindre la porte en rouge | a_faire | | La `porte` rouge | |']);
  var vide = P.modifierLigneTache(TACHES_FICHE, 'Peindre la porte', avant, { tache: 'Peindre la porte', produit: '' });
  assert.ok(vide.indexOf('| Peindre la porte | a_faire | | | |') > 0);
});

test('modifier une tâche : refus d\'un nom vide, d\'un « | », d\'un doublon, ou d\'une ligne changée entre-temps', function () {
  var avant = P.lireLigneTache(TACHES_FICHE, 'Peindre la porte');
  var code = function (nouveau, attendu) {
    try { P.modifierLigneTache(TACHES_FICHE, 'Peindre la porte', attendu || avant, nouveau); } catch (e) { return e.code; }
    return 'aucune erreur';
  };
  assert.strictEqual(code({ tache: '  ', produit: '' }), 'vide');
  assert.strictEqual(code({ tache: 'A | B', produit: '' }), 'invalide');
  assert.strictEqual(code({ tache: 'A', produit: 'x\ny' }), 'invalide');
  assert.strictEqual(code({ tache: 'Huiler', produit: '' }), 'doublon');
  assert.strictEqual(code({ tache: 'A', produit: '' }, { tache: 'Peindre la porte', produit: 'La porte' }), 'change');
  assert.throws(function () { P.lireLigneTache(TACHES_FICHE, 'Inconnue'); }, function (e) { return e.code === 'introuvable'; });
});

test('le codage en base 64 d\'un fichier binaire garde chaque octet', function () {
  var octets = new Uint8Array(20000);
  for (var i = 0; i < octets.length; i++) octets[i] = (i * 37) % 256;
  assert.strictEqual(P.octetsVersBase64(octets), Buffer.from(octets).toString('base64'));
});

test('les tailles en français', function () {
  assert.strictEqual(P.tailleLisible(512), '512 o');
  assert.strictEqual(P.tailleLisible(2048), '2 ko');
  assert.strictEqual(P.tailleLisible(5 * 1024 * 1024), '5,0 Mo');
});

// ---------- Modules et dispositions ----------

test('les dispositions par défaut : Aujourd\'hui, Conception, Construction, Revue de la semaine et Téléphone', function () {
  var d = P.dispositionsParDefaut();
  assert.deepStrictEqual(d.liste.map(function (x) { return x.nom; }), ['Aujourd\'hui', 'Conception', 'Construction', 'Revue de la semaine', 'Téléphone']);
  assert.deepStrictEqual(d.active, { large: 'aujourdhui', etroit: 'telephone' });
  assert.deepStrictEqual(d.liste[4].modules.map(function (m) { return m.type; }), ['decider', 'noter', 'fusions', 'sessions']);
  d.liste.forEach(function (x) { x.modules.forEach(function (m) { assert.ok(P.moduleConnu(m.type), m.type); }); });
  assert.notStrictEqual(P.dispositionsParDefaut().liste, d.liste, 'une copie neuve à chaque appel');
  // Relues telles quelles, elles ne changent pas.
  assert.deepStrictEqual(P.lireDispositions(JSON.stringify(d)), d);
});

test('une mémoire vide ou illisible redonne les dispositions par défaut', function () {
  var defaut = P.dispositionsParDefaut();
  [null, '', 'pas du json', '42', '{"liste": "non"}', '{"liste": []}', '{"liste": [{"id": "Majuscules", "nom": "x", "modules": []}]}'].forEach(function (t) {
    assert.deepStrictEqual(P.lireDispositions(t), defaut, String(t));
  });
});

test('une disposition abîmée est réparée : ce qui est inconnu ou en double est écarté', function () {
  var d = P.lireDispositions(JSON.stringify({
    active: { large: 'inconnue', etroit: 'a' },
    liste: [
      { id: 'a', nom: '  Ma   disposition ', modules: [
        { type: 'sessions', largeur: 'immense', hauteur: 'grande', theme: 'sombre', lum: 70 },
        { type: 'sessions', largeur: 'tiers' },
        { type: 'galerie' },
        null,
        { type: 'taches', largeur: 'pleine', theme: 'violet', lum: 20 },
        { type: 'lecons', theme: 'clair', lum: 400 },
        { type: 'idees', theme: 'page', lum: 50 }
      ] },
      { id: 'a', nom: 'Double', modules: [] },
      { id: 'b', nom: '   ', modules: [] },
      { id: 'c', nom: 'Sans modules' }
    ]
  }));
  assert.deepStrictEqual(d.liste.map(function (x) { return x.id; }), ['a', 'c']);
  assert.strictEqual(d.liste[0].nom, 'Ma disposition');
  assert.deepStrictEqual(d.liste[0].modules, [
    { type: 'sessions', largeur: 'moitie', hauteur: 'grande', theme: 'sombre', lum: 70 },
    { type: 'taches', largeur: 'pleine', hauteur: 'auto', theme: 'page', lum: null },
    { type: 'lecons', largeur: 'moitie', hauteur: 'auto', theme: 'clair', lum: null },
    { type: 'idees', largeur: 'moitie', hauteur: 'auto', theme: 'page', lum: null }
  ]);
  assert.deepStrictEqual(d.liste[1].modules, []);
  assert.deepStrictEqual(d.active, { large: 'a', etroit: 'a' }, 'une disposition active inconnue retombe sur la première');
});

test('déplacer un module rend une nouvelle liste, sans toucher à l\'ancienne', function () {
  var l = ['a', 'b', 'c', 'd'];
  assert.deepStrictEqual(P.deplacer(l, 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepStrictEqual(P.deplacer(l, 3, 0), ['d', 'a', 'b', 'c']);
  assert.deepStrictEqual(P.deplacer(l, 1, 1), l);
  assert.deepStrictEqual(P.deplacer(l, 1, 99), ['a', 'c', 'd', 'b']);
  assert.deepStrictEqual(P.deplacer(l, 9, 0), l);
  assert.deepStrictEqual(l, ['a', 'b', 'c', 'd']);
});

test('l\'identifiant d\'une nouvelle disposition vient de son nom, sans prendre celui d\'une autre', function () {
  assert.strictEqual(P.idDisposition('Copie de Revue de la semaine', []), 'copie-de-revue-de-la-semaine');
  assert.strictEqual(P.idDisposition('Conception', ['conception']), 'conception-2');
  assert.strictEqual(P.idDisposition('!!!', []), 'disposition');
  assert.ok(/^[a-z0-9-]{1,40}$/.test(P.idDisposition('Une disposition au nom vraiment très très très long', [])));
});

test('les couleurs d\'un thème : l\'écart entre le fond et les cartes ne dépend pas de la luminosité', function () {
  var clarte = function (hsl) { return Number(/ ([\d.]+)%\)$/.exec(hsl)[1]); };
  ['clair', 'sombre'].forEach(function (t) {
    var bas = P.surfaces(t, 0), haut = P.surfaces(t, 100);
    assert.ok(clarte(haut['--carte']) > clarte(bas['--carte']), t + ' : plus lumineux à droite');
    assert.strictEqual((clarte(bas['--carte']) - clarte(bas['--fond'])).toFixed(1), (clarte(haut['--carte']) - clarte(haut['--fond'])).toFixed(1));
  });
  assert.ok(clarte(P.surfaces('sombre', 100)['--carte']) < clarte(P.surfaces('clair', 0)['--carte']), 'le sombre le plus clair reste plus sombre que le clair le plus doux');
});

test('un fichier d\'état se lit : le lieu, et l\'adresse seulement si elle mène à une session de claude.ai', function () {
  var nuage = P.lireEtat(JSON.stringify({ branche: 'x', session: 'abc', evenement: 'Stop', lieu: 'nuage', date: '2026-01-02T03:04:05Z', adresse: 'https://claude.ai/code/cse_01ESSAI' }), 'claude/essai');
  assert.deepStrictEqual(nuage, { branche: 'claude/essai', evenement: 'Stop', lieu: 'nuage', date: '2026-01-02T03:04:05Z', session: 'abc', adresse: 'https://claude.ai/code/cse_01ESSAI' });
  assert.strictEqual(P.lireEtat('{"lieu":"pc","adresse":"https://claude.ai/code/session_01PC"}', 'b').lieu, 'pc');
  assert.strictEqual(P.lireEtat('{"lieu":"local"}', 'b').lieu, 'pc', 'les anciens fichiers du PC disaient « local »');
  assert.strictEqual(P.lireEtat('{}', 'b').lieu, '');
  assert.strictEqual(P.lireEtat('{}', 'b').adresse, '', 'un ancien fichier sans adresse');
  ['https://claude.ai/code/', 'https://claude.ai/code/a/b', 'https://exemple.fr/code/cse_1', 'javascript:alert(1)', 'https://claude.ai/code/cse_1"><b>', 'http://claude.ai/code/cse_1', 42]
    .forEach(function (a) { assert.strictEqual(P.lireEtat(JSON.stringify({ adresse: a }), 'b').adresse, '', String(a)); });
  assert.strictEqual(P.lireEtat('{"evenement": 3, "date": null}', 'b').evenement, '', 'un champ qui n\'est pas du texte est vidé');
  assert.strictEqual(P.lireEtat('pas du json', 'b'), null);
  assert.strictEqual(P.lireEtat('[1]', 'b'), null);
  assert.strictEqual(P.lireEtat('null', 'b'), null);
});

test('la demande pour le PC porte le nom exact de la tâche sur sa première ligne, et les règles à suivre', function () {
  var t = P.demandePC('Poser l\'étagère du `haut`');
  var lignes = t.split('\n');
  assert.strictEqual(lignes[0], 'Tâche : Poser l\'étagère du `haut`');
  assert.ok(/git pull --ff-only origin main/.test(t), 'récupérer main d\'abord');
  assert.ok(/« Une session sur le PC »/.test(t), 'renvoie à la section de CLAUDE.md');
  assert.ok(/jamais sur main/.test(t));
  assert.ok(/sans la fusionner/.test(t));
  assert.strictEqual(lignes.filter(function (l) { return /^Tâche : /.test(l); }).length, 1, 'une seule ligne « Tâche »');
});

console.log('\n' + reussis + ' tests réussis.');

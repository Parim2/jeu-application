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

console.log('\n' + reussis + ' tests réussis.');

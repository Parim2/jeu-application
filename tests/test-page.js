// Test de la page entière dans un vrai navigateur (Chromium piloté par Playwright), face à un faux GitHub.
// Lancement : node tests/test-page.js   (Playwright et Chromium doivent être installés sur la machine)
// Les données sont inventées : ce dépôt est public.

'use strict';
var http = require('http');
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var assert = require('assert');
var chromium = require('playwright').chromium;

var RACINE = path.join(__dirname, '..');
var DEPOT = '/repos/Parim2/jeu-conception-pilotage';
var SORTIE = process.env.CAPTURES || '';

// ---------- Données inventées ----------

function question(titre, etat, options) {
  return ['# ' + titre, '', '- Date : 2026-01-05', '- Demandé par : session essai', '- Tâche bloquée : Peindre la porte', '- État : ' + etat, '',
    '## Contexte', '', 'La porte est grise.', '']
    .concat(options.map(function (o, i) { return '## Option ' + (i + 1) + ' : ' + o + '\n\nDescription ' + o + '.\n\n- Pour : oui\n- Contre : non\n- Coût : un pot\n'; }))
    .concat(['## Recommandation', '', 'Option 2, parce que c\'est calme.', '', '## Réponse de Lucas', '', '(vide tant que Lucas n\'a pas répondu)', '', '## Notes de Lucas', '', '(vide)', ''])
    .join('\n');
}

var TACHES = ['# Tâches', '', '| Tâche | État | Qui | Produit | Preuve |', '|---|---|---|---|---|',
  '| Peindre la porte | a_faire | | La porte | |',
  '| Huiler la charnière | en_cours | Lucas | | |',
  '| Ranger l\'atelier | fait | | | |', ''].join('\n');

var PROFILS = ['# Profils', '', '| Profil | Modèle | Effort | Usage | Déclencheur | Secret |', '|---|---|---|---|---|---|',
  '| rapide | Petit | moyen | Le simple | trig_01ESSAI | CLAUDE_RAPIDE |',
  '| lent | Grand | élevé | Le difficile | | CLAUDE_LENT |', ''].join('\n');

var ENTETE_LANCEMENTS = ['# Lancements', '', '| Date | Tâche | Profil | Résultat | Session | Demande |', '|---|---|---|---|---|---|'].join('\n');
var LANCEMENTS = ENTETE_LANCEMENTS + '\n| 2026-01-03T10:00:00Z | Ranger l\'atelier | rapide | lancee | https://claude.ai/code/session_01ANCIEN | ancien |\n';

var COMMUNS = {
  'pilotage/taches.md': TACHES,
  'pilotage/profils.md': PROFILS,
  'pilotage/lancements.md': LANCEMENTS,
  'pilotage/decisions-en-attente/MODELE.md': question('(modèle)', 'en_attente', ['A', 'B']),
  'pilotage/decisions-en-attente/2026-01-05-poignee.md': question('Quelle poignée ?', 'en_attente', ['Ronde', 'Longue']),
  'pilotage/decisions-en-attente/2026-01-04-serrure.md': question('Quelle serrure ?', 'en_attente', ['À clé', 'À code', 'Aucune']),
  'pilotage/passations/2026-01-01-debut.md': '# Passation\n\n## Ce qui est fait\n\n- Rien encore\n',
  'pilotage/lecons/LISEZ-MOI.md': '# Leçons\n'
};

function copie(o, ajout) { var r = {}; Object.keys(o).forEach(function (k) { r[k] = o[k]; }); Object.keys(ajout || {}).forEach(function (k) { r[k] = ajout[k]; }); return r; }

function nouveauGithub() {
  var g = {
    branches: {
      main: copie(COMMUNS),
      'claude/essai-lore': copie(COMMUNS, {
        'pilotage/decisions-en-attente/2026-01-06-couleur.md': question('<img src=x onerror="window.piege=1"> Quelle couleur ?', 'en_attente', ['Rouge', 'Bleue']),
        'pilotage/etat/claude-essai-lore.json': JSON.stringify({ branche: 'claude/essai-lore', evenement: 'Stop', lieu: 'nuage', date: new Date().toISOString() })
      }),
      'fusion-prete': copie(COMMUNS, { 'notes/nouveau.md': 'Nouveau\n' }),
      'brouillon': copie(COMMUNS),
      'bloquee': copie(COMMUNS),
      'bougee': copie(COMMUNS)
    },
    tetes: {},
    pulls: [
      { number: 7, title: 'Ajoute une note', branche: 'fusion-prete', body: '## Ce qui a été vérifié\n\n- Le texte <b>gras</b>\n' },
      { number: 8, title: 'Travail en cours', branche: 'brouillon', draft: true },
      { number: 9, title: 'Fusion en conflit', branche: 'bloquee', bloquee: true },
      { number: 10, title: 'Branche qui bouge', branche: 'bougee' }
    ],
    appels: [],
    lancements: [],
    refuserActions: false
  };
  Object.keys(g.branches).forEach(function (b) { g.tetes[b] = 1; });
  return g;
}

// Fait ce que ferait le programme GitHub « Lancer une session » : une ligne de plus dans pilotage/lancements.md, sur main.
function programme(g, corps, resultat, adresse) {
  g.branches.main['pilotage/lancements.md'] += '| ' + new Date().toISOString().slice(0, 19) + 'Z | ' + corps.inputs.tache + ' | ' + corps.inputs.profil + ' | ' + resultat + ' | ' + (adresse || '') + ' | ' + corps.inputs.demande + ' |\n';
  avancer(g, 'main');
}

function sha(t) { return crypto.createHash('sha1').update(t).digest('hex'); }
function tete(g, b) { return sha(b + ':' + g.tetes[b]); }
function avancer(g, b) { g.tetes[b]++; }

// ---------- Le faux GitHub ----------

var CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, X-GitHub-Api-Version',
  'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS'
};

function repondre(route, statut, corps, texte) {
  return route.fulfill({ status: statut, headers: copie(CORS, { 'Content-Type': texte ? 'text/plain; charset=utf-8' : 'application/json' }),
    body: texte ? corps : (corps === null ? '' : JSON.stringify(corps)) });
}

function servir(g, route) {
  var req = route.request();
  var url = new URL(req.url());
  var methode = req.method();
  if (methode === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
  var corps = req.postData() ? JSON.parse(req.postData()) : null;
  var entetes = req.headers();
  var chemin = decodeURIComponent(url.pathname);
  g.appels.push({ methode: methode, chemin: chemin, ref: url.searchParams.get('ref'), corps: corps, jeton: entetes.authorization });
  if (chemin.indexOf(DEPOT) !== 0) return repondre(route, 404, { message: 'Not Found' });
  var reste = chemin.slice(DEPOT.length);
  var m;

  if (reste === '/branches') return repondre(route, 200, Object.keys(g.branches).map(function (b) { return { name: b, commit: { sha: tete(g, b) } }; }));

  if (reste === '/pulls' && methode === 'GET') {
    return repondre(route, 200, g.pulls.filter(function (p) { return !p.ferme; }).map(function (p) {
      return { number: p.number, title: p.title, body: p.body || null, draft: !!p.draft, html_url: 'https://github.com/x/pull/' + p.number,
        updated_at: new Date().toISOString(), head: { ref: p.branche, sha: tete(g, p.branche), repo: { full_name: 'Parim2/jeu-conception-pilotage' } } };
    }));
  }

  if ((m = /^\/pulls\/(\d+)\/merge$/.exec(reste)) && methode === 'PUT') {
    var p = g.pulls.filter(function (x) { return x.number === Number(m[1]) && !x.ferme; })[0];
    if (!p) return repondre(route, 404, { message: 'Not Found' });
    if (p.bloquee) return repondre(route, 405, { message: 'Pull Request is not mergeable' });
    if (corps.sha && corps.sha !== tete(g, p.branche)) return repondre(route, 409, { message: 'Head branch was modified. Review and try the merge again.' });
    var source = g.branches[p.branche];
    Object.keys(source).forEach(function (f) { g.branches.main[f] = source[f]; });
    avancer(g, 'main'); p.ferme = true;
    return repondre(route, 200, { merged: true, sha: tete(g, 'main') });
  }

  if (reste === '/actions/workflows/lancer-session.yml/dispatches' && methode === 'POST') {
    if (g.refuserActions) return repondre(route, 403, { message: 'Resource not accessible by personal access token' });
    g.lancements.push(corps);
    return repondre(route, 204, null);
  }

  if ((m = /^\/git\/refs\/heads\/(.+)$/.exec(reste)) && methode === 'DELETE') {
    if (!g.branches[m[1]]) return repondre(route, 422, { message: 'Reference does not exist' });
    delete g.branches[m[1]];
    return repondre(route, 204, null);
  }

  if ((m = /^\/contents\/(.+)$/.exec(reste))) {
    var fichierChemin = m[1];
    if (methode === 'GET') {
      var b = g.branches[url.searchParams.get('ref')];
      if (!b) return repondre(route, 404, { message: 'No commit found for the ref' });
      if (b[fichierChemin] !== undefined) {
        if (/raw/.test(entetes.accept || '')) return repondre(route, 200, b[fichierChemin], true);
        return repondre(route, 200, { type: 'file', name: path.basename(fichierChemin), path: fichierChemin, sha: sha(b[fichierChemin]), encoding: 'base64',
          content: Buffer.from(b[fichierChemin]).toString('base64').replace(/(.{60})/g, '$1\n'), html_url: 'https://github.com/x/blob/' + fichierChemin });
      }
      var enfants = {};
      Object.keys(b).forEach(function (f) {
        if (f.indexOf(fichierChemin + '/') !== 0) return;
        var suite = f.slice(fichierChemin.length + 1).split('/');
        var p2 = fichierChemin + '/' + suite[0];
        enfants[p2] = suite.length === 1 ? { type: 'file', name: suite[0], path: p2, sha: sha(b[f]), html_url: 'https://github.com/x/blob/' + p2 } : { type: 'dir', name: suite[0], path: p2 };
      });
      var liste = Object.keys(enfants).map(function (k) { return enfants[k]; });
      return liste.length ? repondre(route, 200, liste) : repondre(route, 404, { message: 'Not Found' });
    }
    if (methode === 'PUT') {
      var br = g.branches[corps.branch];
      if (!br) return repondre(route, 404, { message: 'Branch not found' });
      var existe = br[fichierChemin] !== undefined;
      if (existe && !corps.sha) return repondre(route, 422, { message: '"sha" wasn\'t supplied.' });
      if (existe && corps.sha !== sha(br[fichierChemin])) return repondre(route, 409, { message: 'does not match' });
      br[fichierChemin] = Buffer.from(corps.content, 'base64').toString('utf8');
      avancer(g, corps.branch);
      return repondre(route, existe ? 200 : 201, { content: { path: fichierChemin, sha: sha(br[fichierChemin]) }, commit: { sha: tete(g, corps.branch) } });
    }
  }
  return repondre(route, 404, { message: 'Not Found' });
}

// ---------- Le serveur des fichiers de la page ----------

function serveur() {
  return new Promise(function (ok) {
    var s = http.createServer(function (req, res) {
      var f = path.join(RACINE, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      if (f.endsWith('/')) f += 'index.html';
      fs.readFile(f, function (err, data) {
        if (err) { res.writeHead(404); res.end(); return; }
        var types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
        res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' });
        res.end(data);
      });
    });
    s.listen(0, '127.0.0.1', function () { ok(s); });
  });
}

// ---------- Les essais ----------

var reussis = 0;
async function essai(nom, f) {
  try { await f(); reussis++; console.log('ok   ' + nom); }
  catch (e) { console.log('ÉCHEC ' + nom + '\n     ' + (e && e.stack || e)); process.exitCode = 1; }
}

async function ouvrir(navigateur, adresse, g, reglages, options) {
  var contexte = await navigateur.newContext(options || { viewport: { width: 1280, height: 900 } });
  await contexte.addInitScript(function (r) {
    if (!localStorage.getItem('atelier.reglages')) localStorage.setItem('atelier.reglages', JSON.stringify(r));
  }, reglages);
  var page = await contexte.newPage();
  page.erreurs = [];
  page.on('pageerror', function (e) { page.erreurs.push(String(e)); });
  page.on('console', function (m) { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) page.erreurs.push(m.text()); });
  await page.route('https://fonts.googleapis.com/**', function (r) { return r.fulfill({ status: 200, contentType: 'text/css', body: '' }); });
  await page.route('https://api.github.com/**', function (r) { return servir(g, r); });
  await page.goto(adresse);
  await page.waitForSelector('text=Attend ta réponse');
  return page;
}

function menu(page, nom) { return page.locator('.menu-liens button', { hasText: nom }).click(); }
function compteur(page, nom) { return page.locator('.compteur', { hasText: nom }).locator('.valeur').textContent(); }
async function capture(page, nom) { if (SORTIE) await page.screenshot({ path: path.join(SORTIE, nom + '.png'), fullPage: true }); }

(async function () {
  var s = await serveur();
  var adresse = 'http://127.0.0.1:' + s.address().port + '/';
  var navigateur = await chromium.launch();
  var DEUX = { jeton: 'LECTURE', jetonEcriture: 'ECRITURE' };
  var g = nouveauGithub();
  var page = await ouvrir(navigateur, adresse, g, DEUX);

  await essai('la page charge, lit avec le jeton de lecture, et affiche les titres comme du texte', async function () {
    assert.strictEqual(await compteur(page, 'Attend ta réponse'), '3');
    assert.ok(g.appels.filter(function (a) { return a.methode === 'GET'; }).every(function (a) { return a.jeton === 'Bearer LECTURE'; }));
    assert.strictEqual(await page.evaluate(function () { return window.piege; }), undefined);
    assert.ok(await page.locator('text=<img src=x').count() > 0);
    assert.strictEqual(await page.locator('#contenu img').count(), 0);
  });

  await essai('répondre à une question d\'une session écrit sur sa branche, avec le jeton d\'écriture', async function () {
    var chemin = 'pilotage/decisions-en-attente/2026-01-06-couleur.md';
    var avant = g.branches['claude/essai-lore'][chemin];
    await menu(page, 'À décider');
    await page.locator('.ligne', { hasText: 'Quelle couleur' }).getByRole('button', { name: 'Lire et répondre' }).click();
    await page.getByLabel('Option 2 : Bleue (recommandée)').check();
    await page.getByLabel('Ta note (facultative)').fill('Bleu nuit.\n# pas un titre');
    await capture(page, '1-question-remplie');
    await page.getByRole('button', { name: 'Envoyer ma réponse' }).click();
    await page.waitForSelector('.succes');
    assert.match(await page.locator('.succes').textContent(), /branche « claude\/essai-lore »/);
    var put = g.appels.filter(function (a) { return a.methode === 'PUT'; });
    assert.strictEqual(put.length, 1);
    assert.strictEqual(put[0].corps.branch, 'claude/essai-lore');
    assert.strictEqual(put[0].jeton, 'Bearer ECRITURE');
    assert.strictEqual(put[0].corps.sha, sha(avant));
    var apres = g.branches['claude/essai-lore'][chemin];
    assert.ok(apres.indexOf('- État : repondue\n') > 0);
    assert.ok(apres.indexOf('## Réponse de Lucas\n\nOption 2 : Bleue\n\n## Notes de Lucas\n\nBleu nuit.\n\\# pas un titre\n') > 0);
    assert.strictEqual(g.branches.main[chemin], undefined, 'rien sur la branche principale');
    var a = avant.split('\n'), b = apres.split('\n');
    assert.strictEqual(a.slice(0, a.indexOf('## Réponse de Lucas')).filter(function (l, i) { return l !== b[i]; }).length, 1, 'seule la ligne d\'état change avant la réponse');
    await page.waitForSelector('text=Changer ta réponse');
    assert.ok(await page.locator('.pastille', { hasText: 'Répondue' }).count() > 0);
    await capture(page, '2-question-repondue');
  });

  await essai('une question changée sur GitHub depuis l\'affichage n\'est pas écrasée', async function () {
    var chemin = 'pilotage/decisions-en-attente/2026-01-05-poignee.md';
    await menu(page, 'À décider');
    await page.locator('.ligne', { hasText: 'Quelle poignée' }).getByRole('button').click();
    // Une session modifie la question pendant que Lucas la lit.
    g.branches.main[chemin] = g.branches.main[chemin].replace('La porte est grise.', 'La porte est grise et lourde.');
    avancer(g, 'main');
    var n = g.appels.filter(function (a) { return a.methode === 'PUT'; }).length;
    await page.getByLabel('Option 1 : Ronde').check();
    await page.getByRole('button', { name: 'Envoyer ma réponse' }).click();
    await page.waitForSelector('.erreur');
    assert.match(await page.locator('.erreur').textContent(), /a changé sur GitHub/);
    assert.strictEqual(g.appels.filter(function (a) { return a.methode === 'PUT'; }).length, n, 'aucune écriture');
    assert.ok(g.branches.main[chemin].indexOf('en_attente') > 0);
    // La relecture montre la nouvelle version ; un second envoi passe.
    await page.waitForSelector('text=La porte est grise et lourde.');
    await page.getByRole('button', { name: 'Envoyer ma réponse' }).click();
    await page.waitForSelector('.succes');
    assert.ok(g.branches.main[chemin].indexOf('Option 1 : Ronde') > 0);
    assert.ok(g.branches.main[chemin].indexOf('lourde') > 0);
  });

  await essai('« Aucune de ces options » exige une note', async function () {
    await menu(page, 'À décider');
    await page.locator('.ligne', { hasText: 'Quelle serrure' }).getByRole('button').click();
    await page.getByLabel('Aucune de ces options').check();
    await page.getByRole('button', { name: 'Envoyer ma réponse' }).click();
    assert.match(await page.locator('.erreur').textContent(), /explique ta réponse/);
  });

  await essai('garder en réflexion enregistre la note, sans réponse, et sort la question du compteur', async function () {
    var chemin = 'pilotage/decisions-en-attente/2026-01-04-serrure.md';
    await page.getByLabel('Ta note (facultative)').fill('J\'hésite entre deux.');
    await page.getByRole('button', { name: 'Garder en réflexion' }).click();
    await page.waitForSelector('.succes');
    var md = g.branches.main[chemin];
    assert.ok(md.indexOf('- État : en_reflexion') > 0);
    assert.ok(md.indexOf('(vide tant que Lucas n\'a pas répondu)') > 0);
    assert.ok(md.indexOf('J\'hésite entre deux.') > 0);
    await menu(page, 'Aujourd\'hui');
    assert.strictEqual(await compteur(page, 'Attend ta réponse'), '0');
    await page.waitForSelector('text=1 question gardée en réflexion');
  });

  await essai('changer l\'état d\'une tâche n\'écrit que sa cellule, sur la branche principale', async function () {
    await menu(page, 'Tâches');
    await page.getByLabel('État de la tâche « Peindre la porte »').selectOption('en_cours');
    await page.waitForSelector('.succes');
    var put = g.appels.filter(function (a) { return a.methode === 'PUT' && /taches\.md$/.test(a.chemin); });
    assert.strictEqual(put[put.length - 1].corps.branch, 'main');
    var a = TACHES.split('\n'), b = g.branches.main['pilotage/taches.md'].split('\n');
    assert.deepStrictEqual(b.filter(function (l, i) { return l !== a[i]; }), ['| Peindre la porte | en_cours | | La porte | |']);
    await page.waitForSelector('.colonne:has(h3:text("En cours")) >> text=Peindre la porte');
    await capture(page, '3-taches');
  });

  await essai('un état de tâche changé entre-temps n\'est pas écrasé', async function () {
    g.branches.main['pilotage/taches.md'] = g.branches.main['pilotage/taches.md'].replace('| Huiler la charnière | en_cours |', '| Huiler la charnière | fait |');
    // Pas d'avancée de tête : l'application ne voit pas encore le changement.
    await page.getByLabel('État de la tâche « Huiler la charnière »').selectOption('a_verifier');
    await page.waitForSelector('.erreur');
    assert.match(await page.locator('.erreur').textContent(), /a changé sur GitHub/);
    assert.ok(g.branches.main['pilotage/taches.md'].indexOf('| Huiler la charnière | fait |') > 0);
  });

  await essai('noter une idée crée pilotage/idees.md, puis ajoute à la fin', async function () {
    await menu(page, 'Idées');
    await page.waitForSelector('text=Aucune idée notée');
    await page.getByLabel('Ton idée').fill('Un chat dans le bunker');
    await page.getByRole('button', { name: 'Noter l\'idée' }).click();
    await page.waitForSelector('.succes');
    await page.getByLabel('Ton idée').fill('Une radio qui grésille\nquand une créature approche');
    await page.getByRole('button', { name: 'Noter l\'idée' }).click();
    await page.waitForFunction(function () { return document.querySelectorAll('.ligne').length === 2; });
    var md = g.branches.main['pilotage/idees.md'];
    assert.match(md, /^# Idées\n\n.*\n\n- \d{4}-\d{2}-\d{2} : Un chat dans le bunker\n- \d{4}-\d{2}-\d{2} : Une radio qui grésille\n  quand une créature approche\n$/);
    assert.match(await page.locator('.ligne').first().textContent(), /^Une radio/);
    assert.strictEqual(await page.getByLabel('Ton idée').inputValue(), '');
    await capture(page, '4-idees');
  });

  await essai('accepter une fusion demande une confirmation, fusionne et supprime la branche', async function () {
    await menu(page, 'Fusions');
    assert.strictEqual(await page.locator('.ligne', { hasText: 'Travail en cours' }).getByRole('button', { name: 'Accepter…' }).count(), 0, 'pas de bouton sur un brouillon');
    await page.locator('.ligne', { hasText: 'Ajoute une note' }).getByRole('button', { name: 'Accepter…' }).click();
    await page.waitForSelector('text=Accepter la fusion n° 7 ?');
    assert.ok(await page.locator('.confirmation >> text=Le texte <b>gras</b>').count() > 0);
    assert.ok(await page.getByLabel(/Supprimer la branche « fusion-prete »/).isChecked());
    await capture(page, '5-confirmation-fusion');
    var n = g.appels.length;
    await page.getByRole('button', { name: 'Annuler' }).click();
    assert.strictEqual(g.appels.slice(n).filter(function (a) { return a.methode !== 'GET'; }).length, 0, 'Annuler n\'écrit rien');
    await page.locator('.ligne', { hasText: 'Ajoute une note' }).getByRole('button', { name: 'Accepter…' }).click();
    var teteVue = tete(g, 'fusion-prete');
    await page.getByRole('button', { name: 'Oui, fusionner n° 7' }).click();
    await page.waitForSelector('.succes');
    var fusion = g.appels.filter(function (a) { return /\/pulls\/7\/merge$/.test(a.chemin); })[0];
    assert.deepStrictEqual(fusion.corps, { merge_method: 'merge', sha: teteVue });
    assert.strictEqual(fusion.jeton, 'Bearer ECRITURE');
    assert.ok(g.appels.some(function (a) { return a.methode === 'DELETE' && /refs\/heads\/fusion-prete$/.test(a.chemin); }));
    assert.strictEqual(g.branches['fusion-prete'], undefined);
    assert.strictEqual(g.branches.main['notes/nouveau.md'], 'Nouveau\n');
    assert.match(await page.locator('.succes').textContent(), /n° 7 .* acceptée\. La branche « fusion-prete » est supprimée\./);
    await page.waitForFunction(function () { return ![].some.call(document.querySelectorAll('.ligne'), function (l) { return l.textContent.includes('Ajoute une note'); }); });
  });

  await essai('une fusion refusée par GitHub, ou une branche qui a bougé, est expliquée', async function () {
    await page.locator('.ligne', { hasText: 'Fusion en conflit' }).getByRole('button', { name: 'Accepter…' }).click();
    await page.getByRole('button', { name: 'Oui, fusionner n° 9' }).click();
    await page.waitForSelector('.erreur');
    assert.match(await page.locator('.erreur').textContent(), /refuse cette fusion/);
    await page.getByRole('button', { name: 'Annuler' }).click();
    await page.locator('.ligne', { hasText: 'Branche qui bouge' }).getByRole('button', { name: 'Accepter…' }).click();
    avancer(g, 'bougee');
    await page.getByRole('button', { name: 'Oui, fusionner n° 10' }).click();
    await page.waitForSelector('.erreur');
    assert.match(await page.locator('.erreur').textContent(), /nouveaux changements/);
    assert.ok(g.branches.bougee, 'la branche est toujours là');
    assert.ok(!g.pulls[3].ferme);
  });

  await essai('une demande bloquée par le navigateur est expliquée en français', async function () {
    // Le navigateur coupe l'envoi (comme une extension qui bloque) : fetch échoue sans réponse.
    await page.route(/contents\/pilotage\/taches\.md$/, function (r) { return r.request().method() === 'PUT' ? r.abort('blockedbyclient') : r.fallback(); });
    await menu(page, 'Tâches');
    await page.getByLabel('État de la tâche « Ranger l\'atelier »').selectOption('a_faire');
    await page.waitForSelector('.erreur');
    var texte = await page.locator('.erreur').textContent();
    assert.match(texte, /^Aucune réponse de GitHub .* bloqué la demande .* pendant l'envoi/);
    assert.ok(texte.indexOf('Failed to fetch') < 0);
    assert.ok(g.branches.main['pilotage/taches.md'].indexOf('| Ranger l\'atelier | fait |') > 0);
    await page.unroute(/contents\/pilotage\/taches\.md$/);
    page.erreurs = page.erreurs.filter(function (e) { return !/ERR_BLOCKED_BY_CLIENT/.test(e); });
  });

  await essai('lancer une session : choisir un profil prêt, la demande part vers GitHub Actions, puis « Ouvrir dans Claude » apparaît', async function () {
    await menu(page, 'Tâches');
    await page.evaluate(function () { window.ouvertures = []; window.open = function (u, n, f) { window.ouvertures.push([u, n, f]); return null; }; });
    var rangee = page.locator('.tache', { hasText: 'Ranger l\'atelier' });
    assert.strictEqual(await rangee.getByRole('button', { name: 'Lancer…' }).count(), 0, 'pas de lancement sur une tâche faite');
    await rangee.getByRole('link', { name: 'Ouvrir dans Claude' }).click();
    var o = await page.evaluate(function () { return window.ouvertures; });
    assert.strictEqual(o.length, 1);
    assert.strictEqual(o[0][0], 'https://claude.ai/code/session_01ANCIEN');
    assert.match(o[0][2], /noopener/);
    assert.match(o[0][2], /popup/);

    var porte = function () { return page.locator('.tache', { hasText: 'Peindre la porte' }); };
    var n = g.appels.length;
    await porte().getByRole('button', { name: 'Lancer…' }).click();
    assert.strictEqual(await page.locator('#profil-lancement').inputValue(), 'rapide');
    assert.strictEqual(await page.locator('#profil-lancement option[value="lent"]').isDisabled(), true, 'un profil sans déclencheur est grisé');
    await porte().getByRole('button', { name: 'Annuler' }).click();
    assert.strictEqual(g.appels.slice(n).filter(function (a) { return a.methode !== 'GET'; }).length, 0, 'Annuler n\'envoie rien');

    await porte().getByRole('button', { name: 'Lancer…' }).click();
    await capture(page, '9-lancer-profil');
    await porte().getByRole('button', { name: 'Lancer la session' }).click();
    await page.waitForSelector('.succes:has-text("Lancement demandé")');
    var envoi = g.appels.filter(function (a) { return a.methode === 'POST'; });
    assert.strictEqual(envoi.length, 1);
    assert.strictEqual(envoi[0].jeton, 'Bearer ECRITURE');
    assert.strictEqual(envoi[0].corps.ref, 'main');
    assert.strictEqual(envoi[0].corps.inputs.tache, 'Peindre la porte');
    assert.strictEqual(envoi[0].corps.inputs.profil, 'rapide');
    assert.match(envoi[0].corps.inputs.demande, /^[a-z0-9]{6,}$/);
    await porte().locator('text=Lancement…').waitFor();

    programme(g, g.lancements[0], 'lancee', 'https://claude.ai/code/session_01NOUVEAU');
    await page.getByRole('button', { name: 'Actualiser' }).click();
    await porte().getByRole('link', { name: 'Ouvrir dans Claude' }).waitFor();
    assert.strictEqual(await porte().locator('text=Lancement…').count(), 0);
    assert.strictEqual(await porte().getByRole('link', { name: 'Ouvrir dans Claude' }).getAttribute('href'), 'https://claude.ai/code/session_01NOUVEAU');
    await capture(page, '10-lancee');
  });

  await essai('un lancement refusé par GitHub est expliqué ; un échec du programme s\'affiche, en gardant la dernière session', async function () {
    var porte = function () { return page.locator('.tache', { hasText: 'Peindre la porte' }); };
    g.refuserActions = true;
    await porte().getByRole('button', { name: 'Lancer…' }).click();
    await porte().getByRole('button', { name: 'Lancer la session' }).click();
    await page.waitForSelector('.erreur:has-text("droit Actions en écriture")');
    g.refuserActions = false;
    await porte().getByRole('button', { name: 'Annuler' }).click();

    programme(g, { inputs: { tache: 'Peindre la porte', profil: 'rapide', demande: 'zz' } }, 'echec : jeton refusé <img src=x onerror="window.piege2=1">', '');
    await page.getByRole('button', { name: 'Actualiser' }).click();
    await porte().locator('text=Échec du lancement').waitFor();
    assert.match(await porte().textContent(), /jeton refusé <img/);
    assert.strictEqual(await page.evaluate(function () { return window.piege2; }), undefined);
    assert.strictEqual(await porte().getByRole('link', { name: 'Ouvrir dans Claude' }).getAttribute('href'), 'https://claude.ai/code/session_01NOUVEAU');
    await capture(page, '11-echec-lancement');
  });

  await essai('aucune erreur dans la console de la page', async function () {
    assert.deepStrictEqual(page.erreurs, []);
  });
  await page.context().close();

  await essai('sans jeton d\'écriture, rien ne propose d\'écrire', async function () {
    var g2 = nouveauGithub();
    var p = await ouvrir(navigateur, adresse, g2, { jeton: 'LECTURE' });
    assert.strictEqual(await p.locator('select').count(), 0);
    assert.strictEqual(await p.getByRole('button', { name: 'Lancer…' }).count(), 0);
    assert.strictEqual(await p.getByRole('link', { name: 'Ouvrir dans Claude' }).count(), 1, 'ouvrir une session reste possible en lecture');
    await menu(p, 'Fusions');
    assert.strictEqual(await p.getByRole('button', { name: 'Accepter…' }).count(), 0);
    await menu(p, 'À décider');
    await p.locator('.ligne').first().getByRole('button', { name: 'Lire les options' }).click();
    await p.waitForSelector('text=ajoute un jeton d\'écriture');
    assert.strictEqual(await p.locator('textarea').count(), 0);
    assert.ok(g2.appels.every(function (a) { return a.methode === 'GET' || a.methode === 'OPTIONS'; }));
    assert.deepStrictEqual(p.erreurs, []);
    await p.context().close();
  });

  await essai('le jeton d\'écriture seul suffit pour lire', async function () {
    var g3 = nouveauGithub();
    var p = await ouvrir(navigateur, adresse, g3, { jetonEcriture: 'ECRITURE' });
    assert.ok(g3.appels.length > 0 && g3.appels.every(function (a) { return a.jeton === 'Bearer ECRITURE'; }));
    await p.context().close();
  });

  await essai('sur un téléphone, la question et sa réponse se lisent en entier', async function () {
    var g4 = nouveauGithub();
    var tel = require('playwright').devices['iPhone 13'];
    var p = await ouvrir(navigateur, adresse, g4, DEUX, tel);
    await menu(p, 'À décider');
    await p.locator('.ligne', { hasText: 'Quelle serrure' }).getByRole('button').click();
    await p.getByLabel('Option 3 : Aucune').check();
    var largeur = await p.evaluate(function () { return document.documentElement.scrollWidth; });
    assert.ok(largeur <= tel.viewport.width, 'pas de défilement horizontal (' + largeur + ')');
    await capture(p, '6-telephone-question');
    await menu(p, 'Idées');
    await capture(p, '7-telephone-idees');
    await menu(p, 'Fusions');
    await p.locator('.ligne', { hasText: 'Ajoute une note' }).getByRole('button', { name: 'Accepter…' }).click();
    await capture(p, '8-telephone-fusion');
    await menu(p, 'Tâches');
    await p.locator('.tache', { hasText: 'Peindre la porte' }).getByRole('button', { name: 'Lancer…' }).click();
    assert.ok(await p.evaluate(function () { return document.documentElement.scrollWidth; }) <= tel.viewport.width, 'le choix du profil tient dans l\'écran');
    await capture(p, '12-telephone-lancer');
    assert.ok(await p.evaluate(function () { return document.documentElement.scrollWidth; }) <= tel.viewport.width);
    await p.context().close();
  });

  await navigateur.close();
  s.close();
  console.log('\n' + reussis + ' essais réussis.');
})();

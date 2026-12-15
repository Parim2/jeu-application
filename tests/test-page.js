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
  '| Ranger l\'atelier | fait | | | |',
  '| Poser l\'étagère | a_faire | | Une `étagère` | |', ''].join('\n');

// Une image PNG de 1 × 1 pixel, et le début d'un PDF avec des octets qui ne sont pas du texte.
var PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64');
var PDF = Buffer.concat([Buffer.from('%PDF-1.4\n%'), Buffer.from([0xE2, 0xE3, 0xCF, 0xD3, 0x00, 0xFF, 0x80]), Buffer.from('\n1 0 obj\n')]);

function fiche(tache, texte, dossier) {
  return '# Fiche : ' + tache + '\n\n- Tâche : ' + tache + '\n\nÉcrite par Lucas depuis l\'application de pilotage. Ses pièces jointes sont dans le dossier `' + dossier + '/`.\n\n## Précisions de Lucas\n\n' + texte + '\n';
}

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
// Sur la branche principale seulement : une fiche avec une image, et une fiche orpheline dont le nom est celui qu'aurait « Poser l'étagère ».
var FICHES = {
  'pilotage/fiches/ranger-l-atelier.md': fiche('Ranger l\'atelier', 'Les outils au mur.\nLa sciure <b>dehors</b>.', 'pilotage/fiches/ranger-l-atelier'),
  'pilotage/fiches/ranger-l-atelier/mur.png': PNG,
  'pilotage/fiches/poser-l-etagere.md': fiche('Poser l\'étagère du haut', '(vide)', 'pilotage/fiches/poser-l-etagere')
};

function copie(o, ajout) { var r = {}; Object.keys(o).forEach(function (k) { r[k] = o[k]; }); Object.keys(ajout || {}).forEach(function (k) { r[k] = ajout[k]; }); return r; }

function nouveauGithub() {
  var g = {
    branches: {
      main: copie(COMMUNS, FICHES),
      'claude/essai-lore': copie(COMMUNS, {
        'pilotage/decisions-en-attente/2026-01-06-couleur.md': question('<img src=x onerror="window.piege=1"> Quelle couleur ?', 'en_attente', ['Rouge', 'Bleue']),
        'pilotage/etat/claude-essai-lore.json': JSON.stringify({ branche: 'claude/essai-lore', evenement: 'Stop', lieu: 'nuage', date: new Date().toISOString(), adresse: 'https://claude.ai/code/cse_01NUAGE' })
      }),
      // Une session du PC reliée par Remote Control, qui attend une réponse, et un ancien fichier du PC avec une adresse piégée.
      'claude/essai-pc': copie(COMMUNS, {
        'pilotage/etat/claude-essai-pc.json': JSON.stringify({ branche: 'claude/essai-pc', evenement: 'Notification', lieu: 'pc', date: new Date().toISOString(), adresse: 'https://claude.ai/code/session_01PC' })
      }),
      'ancien-pc': copie(COMMUNS, {
        'pilotage/etat/ancien-pc.json': JSON.stringify({ branche: 'ancien-pc', evenement: 'Stop', lieu: 'local', date: new Date().toISOString(), adresse: 'javascript:window.piege=2' })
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
    refuserActions: false,
    arbres: {},            // empreinte d'un dossier -> la liste de ses fichiers, comme GitHub la rend
    enAttente: {},         // arbres et enregistrements créés par les appels « Git », pas encore sur une branche
    bougerAvantBranche: 0  // nombre de fois où la branche principale bouge juste avant d'être avancée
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
// Le texte reste du texte ; le reste (images, PDF) est gardé en octets.
function estTexte(chemin) { return /\.(md|json|txt|yml)$/.test(chemin); }
function decoder(chemin, b64) { var o = Buffer.from(b64, 'base64'); return estTexte(chemin) ? o.toString('utf8') : o; }
function taille(c) { return Buffer.isBuffer(c) ? c.length : Buffer.byteLength(c); }

// La liste des fichiers sous un dossier, comme l'appel git/trees de GitHub avec recursive=1. Elle est rangée sous son empreinte.
function arbre(g, branche, dossier) {
  var b = g.branches[branche], entrees = {}, signature = [];
  Object.keys(b).sort().forEach(function (f) {
    if (f.indexOf(dossier + '/') !== 0) return;
    var reste = f.slice(dossier.length + 1).split('/');
    for (var i = 1; i < reste.length; i++) entrees[reste.slice(0, i).join('/')] = { path: reste.slice(0, i).join('/'), type: 'tree', sha: 'd' };
    entrees[reste.join('/')] = { path: reste.join('/'), type: 'blob', sha: sha(b[f]), size: taille(b[f]) };
    signature.push(f + ':' + sha(b[f]));
  });
  var empreinte = sha('arbre:' + signature.join('|'));
  g.arbres[empreinte] = Object.keys(entrees).sort().map(function (k) { return entrees[k]; });
  return empreinte;
}
function tete(g, b) { return sha(b + ':' + g.tetes[b]); }
function avancer(g, b) { g.tetes[b]++; }

// ---------- Le faux GitHub ----------

var CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, X-GitHub-Api-Version',
  'Access-Control-Allow-Methods': 'GET, PUT, POST, PATCH, DELETE, OPTIONS'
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

  // Les appels « Git » : lire la tête d'une branche, créer un arbre et un enregistrement, avancer la branche.
  if ((m = /^\/git\/trees\/([^/]+)$/.exec(reste)) && methode === 'GET') {
    if (!g.arbres[m[1]]) return repondre(route, 404, { message: 'Not Found' });
    return repondre(route, 200, { sha: m[1], tree: g.arbres[m[1]], truncated: false });
  }
  if (reste === '/git/ref/heads/main' && methode === 'GET') return repondre(route, 200, { ref: 'refs/heads/main', object: { type: 'commit', sha: tete(g, 'main') } });
  if ((m = /^\/git\/commits\/([^/]+)$/.exec(reste)) && methode === 'GET') {
    if (m[1] !== tete(g, 'main')) return repondre(route, 404, { message: 'Not Found' });
    return repondre(route, 200, { sha: m[1], tree: { sha: 'arbre-de-' + m[1] } });
  }
  if (reste === '/git/trees' && methode === 'POST') {
    var idArbre = 'arbre-' + Object.keys(g.enAttente).length;
    g.enAttente[idArbre] = corps;
    return repondre(route, 201, { sha: idArbre });
  }
  if (reste === '/git/commits' && methode === 'POST') {
    var idEnr = 'enregistrement-' + Object.keys(g.enAttente).length;
    g.enAttente[idEnr] = corps;
    return repondre(route, 201, { sha: idEnr });
  }
  if (reste === '/git/refs/heads/main' && methode === 'PATCH') {
    if (g.bougerAvantBranche > 0) { g.bougerAvantBranche--; avancer(g, 'main'); }
    var enr = g.enAttente[corps.sha];
    if (!enr) return repondre(route, 422, { message: 'Object does not exist' });
    if (corps.force || enr.parents[0] !== tete(g, 'main')) return repondre(route, 422, { message: 'Update is not a fast forward' });
    if (g.enAttente[enr.tree].base_tree !== 'arbre-de-' + enr.parents[0]) return repondre(route, 422, { message: 'mauvais arbre de base' });
    g.enAttente[enr.tree].tree.forEach(function (e) { g.branches.main[e.path] = e.content; });
    avancer(g, 'main');
    return repondre(route, 200, { ref: 'refs/heads/main', object: { sha: tete(g, 'main') } });
  }

  if ((m = /^\/git\/refs\/heads\/(.+)$/.exec(reste)) && methode === 'DELETE') {
    if (!g.branches[m[1]]) return repondre(route, 422, { message: 'Reference does not exist' });
    delete g.branches[m[1]];
    return repondre(route, 204, null);
  }

  if ((m = /^\/contents\/(.+)$/.exec(reste))) {
    var fichierChemin = m[1];
    if (methode === 'GET') {
      var ref = url.searchParams.get('ref');
      var b = g.branches[ref] || (ref === tete(g, 'main') ? g.branches.main : undefined);
      if (!b) return repondre(route, 404, { message: 'No commit found for the ref' });
      if (b[fichierChemin] !== undefined) {
        if (/raw/.test(entetes.accept || '')) {
          if (Buffer.isBuffer(b[fichierChemin])) return route.fulfill({ status: 200, headers: copie(CORS, { 'Content-Type': 'application/octet-stream' }), body: b[fichierChemin] });
          return repondre(route, 200, b[fichierChemin], true);
        }
        return repondre(route, 200, { type: 'file', name: path.basename(fichierChemin), path: fichierChemin, sha: sha(b[fichierChemin]), encoding: 'base64',
          content: Buffer.from(b[fichierChemin]).toString('base64').replace(/(.{60})/g, '$1\n'), html_url: 'https://github.com/x/blob/' + fichierChemin });
      }
      var enfants = {};
      Object.keys(b).forEach(function (f) {
        if (f.indexOf(fichierChemin + '/') !== 0) return;
        var suite = f.slice(fichierChemin.length + 1).split('/');
        var p2 = fichierChemin + '/' + suite[0];
        enfants[p2] = suite.length === 1 ? { type: 'file', name: suite[0], path: p2, sha: sha(b[f]), html_url: 'https://github.com/x/blob/' + p2 } : { type: 'dir', name: suite[0], path: p2, sha: arbre(g, ref, p2) };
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
      br[fichierChemin] = decoder(fichierChemin, corps.content);
      avancer(g, corps.branch);
      return repondre(route, existe ? 200 : 201, { content: { path: fichierChemin, sha: sha(br[fichierChemin]) }, commit: { sha: tete(g, corps.branch) } });
    }
    if (methode === 'DELETE') {
      var bd = g.branches[corps.branch];
      if (!bd || bd[fichierChemin] === undefined) return repondre(route, 404, { message: 'Not Found' });
      if (corps.sha !== sha(bd[fichierChemin])) return repondre(route, 409, { message: 'does not match' });
      delete bd[fichierChemin];
      avancer(g, corps.branch);
      return repondre(route, 200, { content: null, commit: { sha: tete(g, corps.branch) } });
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

// Le faux GitHub est branché sur tout le contexte : une fenêtre détachée le voit aussi.
async function ouvrir(navigateur, adresse, g, reglages, options, avant) {
  var contexte = await navigateur.newContext(options || { viewport: { width: 1280, height: 900 } });
  await contexte.addInitScript(function (r) {
    if (!localStorage.getItem('atelier.reglages')) localStorage.setItem('atelier.reglages', JSON.stringify(r));
  }, reglages);
  if (avant) await contexte.addInitScript(avant);
  var page = await contexte.newPage();
  page.erreurs = [];
  page.on('pageerror', function (e) { page.erreurs.push(String(e)); });
  page.on('console', function (m) { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) page.erreurs.push(m.text()); });
  await contexte.route('https://fonts.googleapis.com/**', function (r) { return r.fulfill({ status: 200, contentType: 'text/css', body: '' }); });
  await contexte.route('https://api.github.com/**', function (r) { return servir(g, r); });
  await page.goto(adresse);
  await page.waitForSelector('#horodatage:has-text("Vérifié")');
  return page;
}

// Les dimensions d'une image JPEG, lues dans son en-tête.
function dimensionsJpeg(o) {
  for (var i = 2; i + 9 < o.length;) {
    if (o[i] !== 0xFF) return null;
    var t = o[i + 1];
    if (t >= 0xC0 && t <= 0xC3) return { largeur: o.readUInt16BE(i + 7), hauteur: o.readUInt16BE(i + 5) };
    i += 2 + o.readUInt16BE(i + 2);
  }
  return null;
}
function ecritures(g) { return g.appels.filter(function (a) { return a.methode !== 'GET' && a.methode !== 'OPTIONS'; }); }
function differences(avant, apres) { var a = avant.split('\n'); return apres.split('\n').filter(function (l, i) { return l !== a[i]; }); }

// Ouvre une rubrique ou une disposition. Sur un téléphone, par la barre d'onglets, ou par « Plus » si elle n'y est pas.
async function menu(page, nom) {
  var onglets = page.locator('#onglets');
  if (await onglets.isVisible()) {
    var onglet = onglets.getByRole('button', { name: nom, exact: false });
    if (await onglet.count()) return onglet.first().click();
    await onglets.getByRole('button', { name: 'Plus' }).click();
  }
  return page.locator('.menu-liens button', { hasText: nom }).first().click();
}
function compteur(page, nom) { return page.locator('.compteur', { hasText: nom }).locator('.valeur').textContent(); }
// Attend la fin des animations de mise à jour : une capture prise pendant l'une d'elles montre deux écrans mêlés.
async function capture(page, nom) {
  if (!SORTIE) return;
  await page.waitForFunction(function () { return document.getAnimations().every(function (a) { return a.playState !== 'running'; }); });
  await page.screenshot({ path: path.join(SORTIE, nom + '.png'), fullPage: true });
}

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

  // ---------- La fiche d'une tâche ----------

  var retourPieces = function () { return page.locator('.carte', { has: page.locator('h2', { hasText: 'Pièces jointes' }) }).locator('.succes, .erreur'); };
  var DOSSIER = 'pilotage/fiches/poser-l-etagere-2/';

  await essai('une tâche qui a une fiche le montre ; « Préciser… » ouvre son texte et l\'aperçu de son image', async function () {
    await menu(page, 'Tâches');
    var rangee = page.locator('.tache', { hasText: 'Ranger l\'atelier' });
    assert.strictEqual(await rangee.locator('.pastille', { hasText: 'Fiche · 1 pièce' }).count(), 1);
    assert.strictEqual(await page.locator('.tache', { hasText: 'Poser l\'étagère' }).locator('.pastille', { hasText: 'Fiche' }).count(), 0, 'une fiche orpheline ne s\'attache à aucune tâche');
    await rangee.getByRole('button', { name: 'Préciser…' }).click();
    await page.locator('h1', { hasText: 'Ranger l\'atelier' }).waitFor();
    assert.strictEqual(await page.getByLabel(/Tes précisions/).inputValue(), 'Les outils au mur.\nLa sciure <b>dehors</b>.');
    await page.waitForFunction(function () { var i = document.querySelector('img.apercu'); return i && i.complete && i.naturalWidth === 1; });
    assert.match(await page.locator('img.apercu').getAttribute('src'), /^blob:/);
    assert.ok(await page.getByLabel('Nom de la tâche').isDisabled(), 'une tâche déjà lancée ne se renomme pas');
    await page.waitForSelector('text=Une session déjà lancée ne voit pas');
    assert.strictEqual(await page.locator('#fiche-photo').count(), 0, 'pas de bouton photo sur un ordinateur');
    await capture(page, '13-fiche-existante');
  });

  await essai('le produit d\'une tâche déjà lancée se change, dans sa seule cellule', async function () {
    var avant = g.branches.main['pilotage/taches.md'];
    assert.strictEqual(await page.getByLabel(/^Produit/).inputValue(), '', 'la cellule vide reste vide');
    await page.getByLabel(/^Produit/).fill('Un atelier `rangé`');
    await page.getByRole('button', { name: 'Enregistrer la tâche' }).click();
    await page.waitForSelector('.succes:has-text("Le produit est enregistré")');
    assert.deepStrictEqual(differences(avant, g.branches.main['pilotage/taches.md']), ['| Ranger l\'atelier | fait | | Un atelier `rangé` | |']);
  });

  await essai('écrire la fiche d\'une tâche crée pilotage/fiches/<nom>.md sur la branche principale, sans prendre le nom d\'une autre fiche', async function () {
    await page.getByRole('button', { name: 'Retour à la liste des tâches' }).click();
    await page.locator('.tache', { hasText: 'Poser l\'étagère' }).getByRole('button', { name: 'Préciser…' }).click();
    await page.waitForSelector('text=pas encore écrite');
    await page.getByLabel(/Tes précisions/).fill('Elle doit tenir 20 kg.\n# pas un titre');
    await page.getByRole('button', { name: 'Enregistrer le texte' }).click();
    await page.waitForSelector('.succes:has-text("Fiche enregistrée")');
    assert.strictEqual(g.branches.main[DOSSIER.slice(0, -1) + '.md'], fiche('Poser l\'étagère', 'Elle doit tenir 20 kg.\n\\# pas un titre', 'pilotage/fiches/poser-l-etagere-2'));
    assert.ok(g.branches.main['pilotage/fiches/poser-l-etagere.md'].indexOf('du haut') > 0, 'l\'autre fiche est intacte');
    var put = ecritures(g).pop();
    assert.strictEqual(put.corps.branch, 'main');
    assert.strictEqual(put.jeton, 'Bearer ECRITURE');
    assert.match(put.corps.message, /Nouvelle fiche pour la tâche « Poser l'étagère »/);
    await page.waitForSelector('text=pilotage/fiches/poser-l-etagere-2.md, sur la branche principale');
  });

  await essai('des fichiers de l\'ordinateur s\'ajoutent dans le dossier de la fiche, octet pour octet ; un fichier trop lourd est refusé', async function () {
    var n = ecritures(g).length;
    await page.locator('#fiche-fichiers').setInputFiles([
      { name: 'Mur du fond.PNG', mimeType: 'image/png', buffer: PNG },
      { name: 'Plan.pdf', mimeType: 'application/pdf', buffer: PDF },
      { name: 'Plan.pdf', mimeType: 'application/pdf', buffer: PDF },
      { name: 'Vidéo.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(6 * 1024 * 1024, 1) }
    ]);
    await retourPieces().waitFor();
    var texte = await retourPieces().textContent();
    assert.match(texte, /^Ajoutées sur la branche principale : mur-du-fond\.png, plan\.pdf, plan-2\.pdf\./);
    assert.match(texte, /« Vidéo\.mp4 » pèse 6,0 Mo : la limite est de 5,0 Mo par pièce jointe\. Garde-le sur ton ordinateur/);
    assert.ok(PNG.equals(g.branches.main[DOSSIER + 'mur-du-fond.png']));
    assert.ok(PDF.equals(g.branches.main[DOSSIER + 'plan.pdf']));
    assert.ok(PDF.equals(g.branches.main[DOSSIER + 'plan-2.pdf']));
    assert.strictEqual(Object.keys(g.branches.main).filter(function (f) { return /mp4$/.test(f); }).length, 0);
    var envoyes = ecritures(g).slice(n);
    assert.strictEqual(envoyes.length, 3);
    assert.ok(envoyes.every(function (a) { return a.methode === 'PUT' && a.corps.branch === 'main' && !a.corps.sha; }));
    await page.waitForSelector('h2:has-text("Pièces jointes · 3")');
  });

  await essai('une grande photo est réduite à 2 576 px en JPEG ; un format que le navigateur ne sait pas ouvrir part tel quel', async function () {
    var b64 = await page.evaluate(function () {
      var c = document.createElement('canvas'); c.width = 4000; c.height = 3000;
      var x = c.getContext('2d'); x.fillStyle = '#c33'; x.fillRect(0, 0, 4000, 3000); x.fillStyle = '#fff'; x.fillRect(200, 200, 900, 700);
      return c.toDataURL('image/jpeg', 0.95).split(',')[1];
    });
    await page.locator('#fiche-fichiers').setInputFiles([
      { name: 'IMG_2041.jpeg', mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') },
      { name: 'IMG_2042.HEIC', mimeType: 'image/heic', buffer: Buffer.from('pas vraiment une image') }
    ]);
    await page.waitForSelector('.succes:has-text("img-2041.jpg")');
    var texte = await retourPieces().textContent();
    assert.match(texte, /img-2041\.jpg \(réduite à 2576 × 1932 px, en JPEG\)/);
    assert.match(texte, /img-2042\.heic \(envoyée telle quelle/);
    assert.deepStrictEqual(dimensionsJpeg(g.branches.main[DOSSIER + 'img-2041.jpg']), { largeur: 2576, hauteur: 1932 });
    assert.strictEqual(g.branches.main[DOSSIER + 'img-2042.heic'].toString(), 'pas vraiment une image');
    await page.waitForFunction(function () { return [].some.call(document.querySelectorAll('img.apercu'), function (i) { return i.naturalWidth === 2576; }); });
    await capture(page, '15-fiche-pieces');
  });

  await essai('retirer une pièce jointe demande une confirmation, puis la supprime de la branche principale', async function () {
    await page.locator('.ligne.piece', { hasText: 'plan-2.pdf' }).getByRole('button', { name: 'Retirer…' }).click();
    await page.waitForSelector('text=Retirer « plan-2.pdf » de la fiche ?');
    await capture(page, '16-retirer');
    var n = ecritures(g).length;
    await page.locator('.confirmer-retrait').getByRole('button', { name: 'Annuler' }).click();
    assert.strictEqual(ecritures(g).length, n, 'Annuler n\'écrit rien');
    await page.locator('.ligne.piece', { hasText: 'plan-2.pdf' }).getByRole('button', { name: 'Retirer…' }).click();
    await page.getByRole('button', { name: 'Oui, retirer' }).click();
    await page.waitForSelector('.succes:has-text("« plan-2.pdf » est retirée")');
    var del = ecritures(g).slice(n);
    assert.strictEqual(del.length, 1);
    assert.strictEqual(del[0].methode, 'DELETE');
    assert.strictEqual(del[0].chemin, '/repos/Parim2/jeu-conception-pilotage/contents/' + DOSSIER + 'plan-2.pdf');
    assert.strictEqual(del[0].corps.sha, sha(PDF));
    assert.strictEqual(del[0].corps.branch, 'main');
    assert.strictEqual(g.branches.main[DOSSIER + 'plan-2.pdf'], undefined);
    assert.ok(g.branches.main[DOSSIER + 'plan.pdf'], 'l\'autre PDF reste');
    await page.waitForSelector('h2:has-text("Pièces jointes · 4")');
  });

  await essai('renommer une tâche jamais lancée change sa ligne et la ligne « Tâche » de sa fiche, en un seul enregistrement', async function () {
    g.bougerAvantBranche = 1; // la branche principale bouge pendant l'enregistrement : l'application recommence une fois
    var avant = g.branches.main['pilotage/taches.md'];
    var n = ecritures(g).length;
    assert.strictEqual(await page.getByLabel(/^Produit/).inputValue(), 'Une `étagère`');
    await page.getByLabel('Nom de la tâche').fill('Poser l\'étagère en chêne');
    await page.getByLabel(/^Produit/).fill('Une `étagère` en chêne');
    await page.getByRole('button', { name: 'Enregistrer la tâche' }).click();
    await page.waitForSelector('.succes:has-text("sa fiche a suivi")');
    assert.deepStrictEqual(differences(avant, g.branches.main['pilotage/taches.md']), ['| Poser l\'étagère en chêne | a_faire | | Une `étagère` en chêne | |']);
    assert.strictEqual(g.branches.main[DOSSIER.slice(0, -1) + '.md'], fiche('Poser l\'étagère en chêne', 'Elle doit tenir 20 kg.\n\\# pas un titre', 'pilotage/fiches/poser-l-etagere-2'));
    var faits = ecritures(g).slice(n).map(function (a) { return a.methode + ' ' + a.chemin.replace('/repos/Parim2/jeu-conception-pilotage', ''); });
    assert.deepStrictEqual(faits, ['POST /git/trees', 'POST /git/commits', 'PATCH /git/refs/heads/main', 'POST /git/trees', 'POST /git/commits', 'PATCH /git/refs/heads/main']);
    assert.strictEqual(ecritures(g).pop().corps.force, false);
    await page.locator('h1', { hasText: 'Poser l\'étagère en chêne' }).waitFor();
    await page.waitForSelector('h2:has-text("Pièces jointes · 4")');
    await page.getByRole('button', { name: 'Retour à la liste des tâches' }).click();
    assert.strictEqual(await page.locator('.tache', { hasText: 'Poser l\'étagère en chêne' }).locator('.pastille', { hasText: 'Fiche · 4 pièces' }).count(), 1);
  });

  await essai('un nom déjà pris par une autre tâche est refusé, sans rien écrire', async function () {
    await page.locator('.tache', { hasText: 'Poser l\'étagère en chêne' }).getByRole('button', { name: 'Préciser…' }).click();
    var avant = g.branches.main['pilotage/taches.md'];
    var n = ecritures(g).length;
    await page.getByLabel('Nom de la tâche').fill('Peindre la porte');
    await page.getByRole('button', { name: 'Enregistrer la tâche' }).click();
    await page.waitForSelector('.erreur:has-text("Une autre tâche s\'appelle déjà « Peindre la porte »")');
    assert.strictEqual(g.branches.main['pilotage/taches.md'], avant);
    assert.strictEqual(ecritures(g).slice(n).filter(function (a) { return a.methode === 'PATCH'; }).length, 0);
    await page.getByLabel('Nom de la tâche').fill('Poser l\'étagère en chêne');
  });

  await essai('une fiche changée sur GitHub depuis l\'affichage n\'est pas écrasée, et le texte tapé est gardé', async function () {
    var chemin = DOSSIER.slice(0, -1) + '.md';
    g.branches.main[chemin] = g.branches.main[chemin].replace('20 kg', '30 kg'); // sans avancer la tête : l'application ne le voit pas
    await page.getByLabel(/Tes précisions/).fill('Mon nouveau texte');
    await page.getByRole('button', { name: 'Enregistrer le texte' }).click();
    await page.waitForSelector('.erreur:has-text("La fiche a changé sur GitHub")');
    assert.ok(g.branches.main[chemin].indexOf('30 kg') > 0);
    assert.strictEqual(await page.getByLabel(/Tes précisions/).inputValue(), 'Mon nouveau texte');
    avancer(g, 'main');
    await page.getByRole('button', { name: 'Actualiser' }).click();
    await page.getByRole('button', { name: 'Reprendre la version de GitHub' }).click();
    assert.match(await page.getByLabel(/Tes précisions/).inputValue(), /30 kg/);
  });

  await essai('les sessions du PC s\'affichent « Sur le PC » ; « Ouvrir dans Claude » ouvre l\'adresse de leur fichier d\'état, jamais une adresse douteuse', async function () {
    await menu(page, 'Sessions');
    await page.evaluate(function () { window.ouvertures = []; window.open = function (u, n, f) { window.ouvertures.push([u, n, f]); return null; }; });
    var ligne = function (b) { return page.locator('.ligne', { has: page.locator('.nom', { hasText: new RegExp('^' + b + '$') }) }); };
    assert.match(await ligne('claude/essai-pc').textContent(), /Sur le PC/);
    assert.match(await ligne('claude/essai-pc').locator('.pastille').textContent(), /Attend/);
    assert.match(await ligne('claude/essai-lore').textContent(), /Dans le nuage/);
    assert.match(await ligne('ancien-pc').textContent(), /Sur le PC/, 'un ancien fichier « local » est une session du PC');
    await ligne('claude/essai-pc').getByRole('link', { name: 'Ouvrir dans Claude' }).click();
    await ligne('claude/essai-lore').getByRole('link', { name: 'Ouvrir dans Claude' }).click();
    var o = await page.evaluate(function () { return window.ouvertures; });
    assert.deepStrictEqual(o.map(function (x) { return x[0]; }), ['https://claude.ai/code/session_01PC', 'https://claude.ai/code/cse_01NUAGE']);
    assert.match(o[0][2], /noopener/);
    assert.match(o[0][2], /popup/);
    assert.strictEqual(await ligne('ancien-pc').getByRole('link', { name: 'Ouvrir dans Claude' }).count(), 0, 'une adresse douteuse n\'est pas proposée');
    assert.strictEqual(await page.locator('a[href^="javascript"]').count(), 0);
    assert.strictEqual(await page.evaluate(function () { return window.piege; }), undefined);
    await capture(page, '11-sessions-pc');
  });

  await essai('« Lancer sur le PC… » montre la demande et la copie dans le presse-papiers, sans rien écrire sur GitHub', async function () {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: adresse.replace(/\/$/, '') });
    await menu(page, 'Tâches');
    var porte = function () { return page.locator('.tache', { hasText: 'Peindre la porte' }); };
    assert.strictEqual(await page.locator('.tache', { hasText: 'Ranger l\'atelier' }).getByRole('button', { name: 'Lancer sur le PC…' }).count(), 0, 'pas sur une tâche faite');
    var n = ecritures(g).length;
    await porte().getByRole('button', { name: 'Lancer sur le PC…' }).click();
    var attendu = require('../lib.js').demandePC('Peindre la porte');
    assert.strictEqual(await page.locator('#demande-pc').inputValue(), attendu);
    assert.strictEqual(await page.locator('#demande-pc').getAttribute('readonly'), '');
    assert.match(await porte().locator('.etapes').textContent(), /Worktree/);
    var lien = porte().getByRole('link', { name: 'claude.ai/code', exact: true });
    assert.strictEqual(await lien.getAttribute('href'), 'https://claude.ai/code');
    assert.strictEqual(await lien.getAttribute('target'), '_blank');
    await capture(page, '12-lancer-sur-le-pc');
    await porte().getByRole('button', { name: 'Copier la demande' }).click();
    await porte().locator('.succes', { hasText: 'Demande copiée' }).waitFor();
    assert.strictEqual(await page.evaluate(function () { return navigator.clipboard.readText(); }), attendu);

    // Le navigateur refuse la copie : le texte est sélectionné pour une copie à la main.
    await page.evaluate(function () { navigator.clipboard.writeText = function () { return Promise.reject(new Error('refus')); }; });
    await porte().getByRole('button', { name: 'Copier la demande' }).click();
    await porte().locator('.erreur', { hasText: 'refusé la copie' }).waitFor();
    var choix = await page.evaluate(function () { var z = document.activeElement; return [z.id, z.selectionStart, z.selectionEnd, z.value.length]; });
    assert.deepStrictEqual(choix, ['demande-pc', 0, attendu.length, attendu.length]);

    await porte().getByRole('button', { name: 'Fermer' }).click();
    assert.strictEqual(await page.locator('#demande-pc').count(), 0);
    assert.strictEqual(ecritures(g).length, n, 'rien n\'est écrit sur GitHub');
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
    assert.strictEqual(await p.locator('.tache').getByRole('link', { name: 'Ouvrir dans Claude' }).count(), 1, 'ouvrir une session reste possible en lecture');
    var porteLecture = p.locator('.tache', { hasText: 'Peindre la porte' });
    await porteLecture.getByRole('button', { name: 'Lancer sur le PC…' }).click();
    assert.match(await p.locator('#demande-pc').inputValue(), /^Tâche : Peindre la porte\n/, 'la demande pour le PC n\'écrit rien : elle reste proposée en lecture');
    await porteLecture.getByRole('button', { name: 'Fermer' }).click();
    assert.strictEqual(await p.getByRole('button', { name: 'Préciser…' }).count(), 0);
    await p.locator('.tache', { hasText: 'Ranger l\'atelier' }).getByRole('button', { name: 'Voir la fiche' }).click();
    await p.waitForSelector('text=Les outils au mur.');
    assert.strictEqual(await p.locator('textarea, input[type=file], input[type=text]').count(), 0);
    assert.strictEqual(await p.getByRole('button', { name: 'Retirer…' }).count(), 0);
    await p.waitForFunction(function () { var i = document.querySelector('img.apercu'); return i && i.naturalWidth === 1; });
    assert.ok(g2.appels.filter(function (a) { return /mur\.png$/.test(a.chemin); }).every(function (a) { return a.jeton === 'Bearer LECTURE'; }));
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

  await essai('sur un téléphone, la fiche tient dans l\'écran et une photo prise s\'ajoute', async function () {
    var g5 = nouveauGithub();
    var tel = require('playwright').devices['iPhone 13'];
    var p = await ouvrir(navigateur, adresse, g5, DEUX, tel);
    await menu(p, 'Tâches');
    await p.locator('.tache', { hasText: 'Ranger l\'atelier' }).getByRole('button', { name: 'Préciser…' }).click();
    var photo = p.locator('#fiche-photo');
    assert.strictEqual(await photo.getAttribute('capture'), 'environment');
    assert.strictEqual(await photo.getAttribute('accept'), 'image/*');
    await p.waitForFunction(function () { var i = document.querySelector('img.apercu'); return i && i.naturalWidth === 1; });
    assert.ok(await p.evaluate(function () { return document.documentElement.scrollWidth; }) <= tel.viewport.width, 'pas de défilement horizontal');
    await capture(p, '17-telephone-fiche');
    await photo.setInputFiles({ name: 'image.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(await p.evaluate(function () {
      var c = document.createElement('canvas'); c.width = 3024; c.height = 4032; c.getContext('2d').fillRect(0, 0, 10, 10);
      return c.toDataURL('image/jpeg', 0.8).split(',')[1];
    }), 'base64') });
    await p.waitForSelector('.succes:has-text("image.jpg (réduite à 1932 × 2576 px, en JPEG)")');
    assert.deepStrictEqual(dimensionsJpeg(g5.branches.main['pilotage/fiches/ranger-l-atelier/image.jpg']), { largeur: 1932, hauteur: 2576 });
    await p.locator('.ligne.piece', { hasText: 'mur.png' }).getByRole('button', { name: 'Retirer…' }).click();
    assert.ok(await p.evaluate(function () { return document.documentElement.scrollWidth; }) <= tel.viewport.width, 'la confirmation du retrait tient dans l\'écran');
    await capture(p, '18-telephone-retirer');
    assert.deepStrictEqual(p.erreurs, []);
    await p.context().close();
  });

  await essai('en thème sombre, la fiche se lit', async function () {
    var g6 = nouveauGithub();
    var p = await ouvrir(navigateur, adresse, g6, { jetonEcriture: 'ECRITURE', theme: 'sombre' });
    assert.strictEqual(await p.evaluate(function () { return document.documentElement.getAttribute('data-theme'); }), 'sombre');
    await menu(p, 'Tâches');
    await capture(p, '19-sombre-taches');
    await p.locator('.tache', { hasText: 'Ranger l\'atelier' }).getByRole('button', { name: 'Préciser…' }).click();
    await p.waitForFunction(function () { var i = document.querySelector('img.apercu'); return i && i.naturalWidth === 1; });
    await capture(p, '20-sombre-fiche');
    assert.deepStrictEqual(p.erreurs, []);
    await p.context().close();
  });

  // ---------- Les sessions du PC (partie 6) ----------

  await essai('sur un téléphone, en clair et en sombre : les sessions du PC et la demande pour le PC tiennent dans l\'écran', async function () {
    var tel = require('playwright').devices['iPhone 13'];
    var clarteDe = function (rgb) { var c = rgb.match(/\d+/g).map(Number); return (Math.max(c[0], c[1], c[2]) + Math.min(c[0], c[1], c[2])) / 2; };
    var largeurOk = function (p) { return p.evaluate(function () { return document.documentElement.scrollWidth; }).then(function (l) { return l <= tel.viewport.width; }); };
    var themes = ['clair', 'sombre'];
    for (var i = 0; i < themes.length; i++) {
      var p = await ouvrir(navigateur, adresse, nouveauGithub(), { jetonEcriture: 'ECRITURE', theme: themes[i] }, tel);
      // Sur l'accueil « Téléphone », le module « Sessions récentes » montre la session du PC et son lien.
      var pc = p.locator('.module[data-type="sessions"] .ligne', { hasText: 'claude/essai-pc' });
      assert.match(await pc.textContent(), /Sur le PC/);
      assert.strictEqual(await pc.getByRole('link', { name: 'Ouvrir dans Claude' }).count(), 1);
      assert.ok(await largeurOk(p), 'l\'accueil tient dans l\'écran (' + themes[i] + ')');
      await capture(p, '21-telephone-sessions-' + themes[i]);
      await menu(p, 'Tâches');
      await p.locator('.tache', { hasText: 'Peindre la porte' }).getByRole('button', { name: 'Lancer sur le PC…' }).click();
      var zone = p.locator('#demande-pc');
      await zone.waitFor();
      assert.ok(await largeurOk(p), 'la demande tient dans l\'écran (' + themes[i] + ')');
      var boite = await zone.boundingBox();
      assert.ok(boite.x >= 0 && boite.x + boite.width <= tel.viewport.width, 'le champ tient dans la largeur');
      var couleurs = await zone.evaluate(function (e) { var s = getComputedStyle(e); return [s.backgroundColor, s.color]; });
      if (themes[i] === 'sombre') assert.ok(clarteDe(couleurs[0]) < 70 && clarteDe(couleurs[1]) > 180, 'texte clair sur fond sombre : ' + couleurs);
      else assert.ok(clarteDe(couleurs[0]) > 180 && clarteDe(couleurs[1]) < 80, 'texte sombre sur fond clair : ' + couleurs);
      await capture(p, '22-telephone-demande-pc-' + themes[i]);
      assert.deepStrictEqual(p.erreurs, []);
      await p.context().close();
    }
  });

  await essai('en thème sombre, sur ordinateur : la liste des sessions et la demande pour le PC se lisent', async function () {
    var p = await ouvrir(navigateur, adresse, nouveauGithub(), { jetonEcriture: 'ECRITURE', theme: 'sombre' });
    await menu(p, 'Sessions');
    await p.locator('.ligne', { hasText: 'claude/essai-pc' }).getByRole('link', { name: 'Ouvrir dans Claude' }).waitFor();
    await capture(p, '23-sombre-sessions');
    await menu(p, 'Tâches');
    await p.locator('.tache', { hasText: 'Peindre la porte' }).getByRole('button', { name: 'Lancer sur le PC…' }).click();
    await capture(p, '24-sombre-demande-pc');
    assert.deepStrictEqual(p.erreurs, []);
    await p.context().close();
  });

  // ---------- Modules et dispositions (partie 5) ----------

  // Après un changement, la page redessine par une transition animée : on attend qu'elle soit finie avant de lire.
  var calme = function (p) { return p.waitForFunction(function () { return !document.documentElement.matches(':active-view-transition'); }); };
  var titre = async function (p) { await calme(p); return p.locator('h1').textContent(); };
  var attribut = async function (loc, nom) { await calme(loc.page()); return loc.getAttribute(nom); };
  var typesAffiches = async function (p) { await calme(p); return p.locator('.grille-modules > .module').evaluateAll(function (l) { return l.map(function (e) { return e.getAttribute('data-type'); }); }); };
  var memoire = async function (p) { await calme(p); return p.evaluate(function () { return JSON.parse(localStorage.getItem('atelier.dispositions') || 'null'); }); };
  var module = function (p, type) { return p.locator('.grille-modules > .module[data-type="' + type + '"]'); };
  var fond = async function (loc) { await calme(loc.page()); return loc.evaluate(function (e) { return getComputedStyle(e).backgroundColor; }); };
  // La clarté d'une couleur « rgb(r, g, b) », de 0 à 255.
  var clarte = function (rgb) { var c = rgb.match(/\d+/g).map(Number); return (Math.max(c[0], c[1], c[2]) + Math.min(c[0], c[1], c[2])) / 2; };

  await essai('l\'accueil est la disposition « Aujourd\'hui », faite de modules ; le menu liste les cinq dispositions', async function () {
    var g7 = nouveauGithub();
    var p = await ouvrir(navigateur, adresse, g7, DEUX);
    assert.deepStrictEqual(await p.locator('#menu-liens [aria-labelledby="titre-dispositions"] button').allTextContents(),
      ['Aujourd\'hui', 'Conception', 'Construction', 'Revue de la semaine', 'Téléphone']);
    assert.deepStrictEqual(await typesAffiches(p), ['compteurs', 'decider', 'sessions', 'taches', 'fusions', 'passation']);
    assert.strictEqual(await titre(p), 'Aujourd\'hui');
    assert.strictEqual(await compteur(p, 'Attend ta réponse'), '3');
    assert.strictEqual(await p.locator('.module-reglages').count(), 0, 'rien ne se déplace par erreur hors du mode modification');
    await capture(p, '21-accueil-modules');
    await menu(p, 'Conception');
    assert.deepStrictEqual(await typesAffiches(p), ['decider', 'noter', 'idees', 'passation', 'lecons']);
    await capture(p, '22-conception');
    await menu(p, 'Construction');
    assert.deepStrictEqual(await typesAffiches(p), ['compteurs', 'sessions', 'fusions', 'taches']);
    await p.reload();
    await p.waitForSelector('#horodatage:has-text("Vérifié")');
    assert.strictEqual(await titre(p), 'Construction', 'le choix est gardé après un rechargement');
    // « Ouvrir en grand » mène à la rubrique.
    await module(p, 'fusions').getByRole('button', { name: 'Ouvrir en grand' }).click();
    await p.waitForSelector('h1:has-text("Fusions")');
    assert.deepStrictEqual(p.erreurs, []);
    await p.context().close();
  });

  await essai('en mode modification : ajouter, retirer, élargir, avancer et reculer un module, tout gardé dans le navigateur, rien écrit sur GitHub', async function () {
    var g8 = nouveauGithub();
    var p = await ouvrir(navigateur, adresse, g8, DEUX);
    await menu(p, 'Construction');
    await p.getByRole('button', { name: 'Modifier la disposition' }).click();
    await p.getByLabel('Ajouter un module').selectOption({ label: 'Leçons' });
    await p.getByRole('button', { name: 'Ajouter', exact: true }).click();
    assert.deepStrictEqual(await typesAffiches(p), ['compteurs', 'sessions', 'fusions', 'taches', 'lecons']);
    assert.strictEqual(await p.getByLabel('Ajouter un module').locator('option', { hasText: 'Leçons' }).count(), 0, 'un module ne s\'ajoute qu\'une fois');
    await p.getByRole('button', { name: 'Retirer « Compteurs »' }).click();
    await p.getByRole('button', { name: 'Avancer « Leçons »' }).click();
    await p.getByRole('button', { name: 'Reculer « Sessions récentes »' }).click();
    assert.deepStrictEqual(await typesAffiches(p), ['fusions', 'sessions', 'lecons', 'taches']);
    assert.ok(await p.getByRole('button', { name: 'Avancer « Fusions à relire »' }).isDisabled());
    await p.locator('#largeur-lecons').selectOption('pleine');
    await p.locator('#hauteur-taches').selectOption('moyenne');
    assert.match(await attribut(module(p, 'lecons'), 'class'), /largeur-pleine/);
    var l = await module(p, 'lecons').boundingBox(), gr = await p.locator('.grille-modules').boundingBox();
    assert.ok(Math.abs(l.width - gr.width) < 2, 'un module « Toute la ligne » prend la largeur de la grille');
    var corps = await module(p, 'taches').locator('.module-corps').boundingBox();
    assert.ok(corps.height <= 362, 'une hauteur moyenne défile au-delà de 360 px (' + corps.height + ')');
    await capture(p, '23-modification');
    await p.getByRole('button', { name: 'Terminer' }).click();
    var m = await memoire(p);
    var c = m.liste.filter(function (d) { return d.id === 'construction'; })[0];
    assert.deepStrictEqual(c.modules.map(function (x) { return x.type + ':' + x.largeur + ':' + x.hauteur; }),
      ['fusions:moitie:auto', 'sessions:moitie:auto', 'lecons:pleine:auto', 'taches:pleine:moyenne']);
    assert.deepStrictEqual(ecritures(g8), [], 'les dispositions ne s\'écrivent pas dans le dépôt');
    assert.deepStrictEqual(p.erreurs, []);
    await p.context().close();
  });

  await essai('glisser un module à la souris le pose avant celui visé', async function () {
    var g9 = nouveauGithub();
    var p = await ouvrir(navigateur, adresse, g9, DEUX, { viewport: { width: 1280, height: 4000 } });
    await p.getByRole('button', { name: 'Modifier la disposition' }).click();
    var poignee = await module(p, 'fusions').locator('.poignee').boundingBox();
    var cible = await module(p, 'decider').boundingBox();
    await p.mouse.move(poignee.x + poignee.width / 2, poignee.y + poignee.height / 2);
    await p.mouse.down();
    await p.mouse.move(cible.x + 20, cible.y + cible.height / 2, { steps: 12 });
    assert.match(await attribut(module(p, 'decider'), 'class'), /cible-avant/, 'la place visée est montrée');
    await p.mouse.up();
    assert.deepStrictEqual(await typesAffiches(p), ['compteurs', 'fusions', 'decider', 'sessions', 'taches', 'passation']);
    // Et après le dernier : la moitié droite d'un module.
    poignee = await module(p, 'compteurs').locator('.poignee').boundingBox();
    cible = await module(p, 'passation').boundingBox();
    await p.mouse.move(poignee.x + poignee.width / 2, poignee.y + poignee.height / 2);
    await p.mouse.down();
    await p.mouse.move(cible.x + cible.width - 20, cible.y + cible.height / 2, { steps: 12 });
    await p.mouse.up();
    assert.deepStrictEqual(await typesAffiches(p), ['fusions', 'decider', 'sessions', 'taches', 'passation', 'compteurs']);
    assert.deepStrictEqual((await memoire(p)).liste[0].modules.map(function (x) { return x.type; }), ['fusions', 'decider', 'sessions', 'taches', 'passation', 'compteurs']);
    assert.deepStrictEqual(p.erreurs, []);
    await p.context().close();
  });

  await essai('renommer, copier puis supprimer une disposition, après une confirmation', async function () {
    var g10 = nouveauGithub();
    var p = await ouvrir(navigateur, adresse, g10, DEUX);
    await menu(p, 'Revue de la semaine');
    await p.getByRole('button', { name: 'Modifier la disposition' }).click();
    await p.getByLabel('Son nom').fill('  ');
    await p.getByRole('button', { name: 'Renommer' }).click();
    await p.waitForSelector('.erreur:has-text("ne peut pas être vide")');
    await p.getByLabel('Son nom').fill('Revue du <b>lundi</b>');
    await p.getByRole('button', { name: 'Renommer' }).click();
    assert.strictEqual(await titre(p), 'Revue du <b>lundi</b>', 'le nom s\'affiche comme du texte');
    await p.getByRole('button', { name: 'Nouvelle disposition, copie de celle-ci' }).click();
    assert.strictEqual(await titre(p), 'Copie de Revue du <b>lundi</b>');
    assert.deepStrictEqual(await typesAffiches(p), ['passations', 'lecons', 'taches', 'idees', 'fusions']);
    await p.getByRole('button', { name: 'Supprimer cette disposition…' }).click();
    await p.getByRole('button', { name: /^Oui, supprimer/ }).click();
    var m = await memoire(p);
    assert.deepStrictEqual(m.liste.map(function (d) { return d.nom; }), ['Aujourd\'hui', 'Conception', 'Construction', 'Revue du <b>lundi</b>', 'Téléphone']);
    assert.strictEqual(await titre(p), 'Aujourd\'hui', 'on retombe sur une disposition qui existe');
    // Les dispositions d'origine reviennent depuis les réglages, après une confirmation.
    await menu(p, 'Réglages');
    await p.getByRole('button', { name: 'Remettre les dispositions d\'origine…' }).click();
    await p.getByRole('button', { name: 'Oui, remettre les dispositions d\'origine' }).click();
    assert.strictEqual((await memoire(p)).liste[3].nom, 'Revue de la semaine');
    assert.deepStrictEqual(ecritures(g10), []);
    assert.deepStrictEqual(p.erreurs, []);
    await p.context().close();
  });

  await essai('une mémoire de dispositions abîmée ne casse pas la page', async function () {
    var g11 = nouveauGithub();
    var p = await ouvrir(navigateur, adresse, g11, DEUX, null, function () {
      localStorage.setItem('atelier.dispositions', '{"liste": [{"id": "x", "nom": "Ma vue", "modules": [{"type": "inconnu"}, {"type": "lecons", "largeur": "immense"}]}], "active": 7}');
    });
    assert.strictEqual(await titre(p), 'Ma vue');
    assert.deepStrictEqual(await typesAffiches(p), ['lecons']);
    assert.deepStrictEqual(p.erreurs, []);
    await p.context().close();
  });

  await essai('un module a son propre thème et sa luminosité, sans changer la page', async function () {
    var g12 = nouveauGithub();
    var p = await ouvrir(navigateur, adresse, g12, { jetonEcriture: 'ECRITURE', theme: 'clair' });
    var avant = await fond(module(p, 'sessions'));
    await p.getByRole('button', { name: 'Modifier la disposition' }).click();
    await p.locator('#theme-sessions').selectOption('sombre');
    assert.strictEqual(await attribut(module(p, 'sessions'), 'data-theme'), 'sombre');
    assert.strictEqual(await p.evaluate(function () { return document.documentElement.getAttribute('data-theme'); }), 'clair', 'la page reste claire');
    var sombre = await fond(module(p, 'sessions'));
    assert.ok(clarte(sombre) < 70 && clarte(avant) > 180, 'le module passe au sombre (' + avant + ' puis ' + sombre + ')');
    var texte = await module(p, 'sessions').locator('h2').evaluate(function (e) { return getComputedStyle(e).color; });
    assert.ok(clarte(texte) > 180, 'son texte passe au clair (' + texte + ')');
    assert.ok(clarte(await fond(module(p, 'decider'))) > 180, 'les autres modules restent clairs');
    await p.locator('#lum-sessions').fill('100');
    var plus = await fond(module(p, 'sessions'));
    assert.ok(clarte(plus) > clarte(sombre), 'la luminosité du module se règle (' + sombre + ' puis ' + plus + ')');
    await p.locator('#lum-sessions').dispatchEvent('change');
    var s12 = (await memoire(p)).liste[0].modules.filter(function (x) { return x.type === 'sessions'; })[0];
    assert.deepStrictEqual([s12.theme, s12.lum], ['sombre', 100]);
    await p.getByRole('button', { name: 'Terminer' }).click();
    await capture(p, '24-module-sombre');
    // Retour à « Comme la page ».
    await p.getByRole('button', { name: 'Modifier la disposition' }).click();
    await p.locator('#theme-sessions').selectOption('page');
    assert.strictEqual(await attribut(module(p, 'sessions'), 'data-theme'), null);
    assert.deepStrictEqual(p.erreurs, []);
    await p.context().close();
  });

  await essai('détacher un module l\'ouvre seul dans sa propre fenêtre, qui lit GitHub et suit ses réglages ; « Ramener ici » la ferme', async function () {
    var g13 = nouveauGithub();
    var p = await ouvrir(navigateur, adresse, g13, DEUX);
    var attente = p.waitForEvent('popup');
    await module(p, 'sessions').getByRole('button', { name: 'Détacher' }).click();
    var f = await attente;
    assert.match(f.url(), /\?disposition=aujourdhui&module=sessions$/);
    f.erreurs = [];
    f.on('pageerror', function (e) { f.erreurs.push(String(e)); });
    await f.waitForSelector('#horodatage:has-text("Vérifié")');
    assert.strictEqual(await f.locator('.module').count(), 1);
    assert.strictEqual(await f.locator('.module h2').textContent(), 'Sessions récentes');
    assert.ok(await f.locator('text=claude/essai-lore').count() > 0, 'la fenêtre lit le dépôt elle-même');
    assert.strictEqual(await f.title(), 'Atelier · Sessions récentes · Aujourd\'hui');
    assert.ok(!(await f.locator('#menu-liens').isVisible()), 'pas de menu dans la fenêtre détachée');
    await capture(f, '25-fenetre-detachee');
    // La fenêtre principale garde sa place, marquée « dans une autre fenêtre ».
    await p.waitForSelector('.module.detache[data-type="sessions"]');
    assert.strictEqual(await module(p, 'sessions').locator('text=claude/essai-lore').count(), 0);
    await capture(p, '26-principale-avec-detache');
    // Un thème choisi dans la fenêtre principale passe à la fenêtre détachée.
    await p.getByRole('button', { name: 'Modifier la disposition' }).click();
    await p.locator('#theme-sessions').selectOption('sombre');
    await f.waitForFunction(function () { return document.documentElement.getAttribute('data-theme') === 'sombre'; });
    await capture(f, '27-fenetre-detachee-sombre');
    // « Ouvrir en grand ici » montre la rubrique dans la fenêtre, avec un retour au module.
    await f.getByRole('button', { name: 'Ouvrir en grand ici' }).click();
    await f.waitForSelector('h1:has-text("Sessions")');
    await f.getByRole('button', { name: 'Retour au module « Sessions récentes »' }).click();
    await f.waitForSelector('.module[data-type="sessions"]');
    // « Ramener ici » ferme la fenêtre détachée, et le module revient.
    var fermee = f.waitForEvent('close');
    await module(p, 'sessions').getByRole('button', { name: 'Ramener ici' }).click();
    await fermee;
    assert.ok(await module(p, 'sessions').locator('text=claude/essai-lore').count() > 0);
    assert.deepStrictEqual(f.erreurs, []);
    // Une fenêtre fermée à la main libère aussi sa place.
    attente = p.waitForEvent('popup');
    await p.getByRole('button', { name: 'Terminer' }).click();
    await module(p, 'fusions').getByRole('button', { name: 'Détacher' }).click();
    f = await attente;
    await f.waitForSelector('#horodatage:has-text("Vérifié")');
    await p.waitForSelector('.module.detache[data-type="fusions"]');
    await f.close({ runBeforeUnload: true });
    await p.waitForSelector('.module[data-type="fusions"]:not(.detache)');
    assert.deepStrictEqual(p.erreurs, []);
    await p.context().close();
  });

  await essai('sur un téléphone : la disposition « Téléphone » d\'office, la barre d\'onglets en bas, « Plus » ouvre le menu, et une idée se note', async function () {
    var g14 = nouveauGithub();
    var tel = require('playwright').devices['iPhone 13'];
    var p = await ouvrir(navigateur, adresse, g14, DEUX, tel);
    assert.strictEqual(await titre(p), 'Téléphone');
    assert.deepStrictEqual(await typesAffiches(p), ['decider', 'noter', 'fusions', 'sessions']);
    assert.ok(await p.locator('#onglets').isVisible());
    assert.ok(!(await p.locator('#menu-liens').isVisible()), 'le menu complet est rangé derrière « Plus »');
    var barre = await p.locator('#onglets').boundingBox();
    assert.ok(Math.abs(barre.y + barre.height - tel.viewport.height) < 2, 'la barre est collée en bas de l\'écran');
    assert.strictEqual(await p.locator('#onglets button', { hasText: 'À décider' }).locator('.pastille').textContent(), '3');
    assert.strictEqual(await p.getByRole('button', { name: 'Détacher' }).count(), 0, 'pas de fenêtre détachée sur un téléphone');
    assert.ok(await p.evaluate(function () { return document.documentElement.scrollWidth; }) <= tel.viewport.width, 'pas de défilement horizontal');
    await capture(p, '28-telephone-accueil');
    // Lire une question en entier depuis le module, puis revenir.
    await module(p, 'decider').locator('.ligne', { hasText: 'Quelle serrure' }).getByRole('button').click();
    await p.waitForSelector('text=Option 3');
    assert.strictEqual(await p.locator('#onglets button[aria-current="page"]').textContent(), 'À décider3');
    await p.locator('#onglets').getByRole('button', { name: 'Accueil' }).click();
    // Noter une idée depuis le module.
    await module(p, 'noter').getByLabel('Ton idée').fill('Une idée du téléphone');
    await module(p, 'noter').getByRole('button', { name: 'Noter l\'idée' }).click();
    await p.waitForSelector('.succes');
    assert.match(g14.branches.main['pilotage/idees.md'], /Une idée du téléphone/);
    // « Plus » ouvre le menu : les dispositions et les rubriques.
    await p.locator('#onglets').getByRole('button', { name: 'Plus' }).click();
    assert.ok(await p.locator('#menu-liens').isVisible());
    assert.ok(await p.evaluate(function () { return document.documentElement.scrollWidth; }) <= tel.viewport.width, 'le menu ouvert tient dans l\'écran');
    await capture(p, '29-telephone-plus');
    await p.locator('#menu-liens button', { hasText: 'Construction' }).click();
    assert.strictEqual(await titre(p), 'Construction');
    assert.ok(!(await p.locator('#menu-liens').isVisible()), 'le menu se referme après un choix');
    assert.deepStrictEqual((await memoire(p)).active, { large: 'aujourdhui', etroit: 'construction' }, 'le téléphone garde son propre choix');
    // Le mode modification marche aussi au doigt : « Avancer », « Reculer ».
    await p.getByRole('button', { name: 'Modifier la disposition' }).click();
    await p.getByRole('button', { name: 'Avancer « Fusions à relire »' }).click();
    assert.deepStrictEqual(await typesAffiches(p), ['compteurs', 'fusions', 'sessions', 'taches']);
    assert.ok(await p.evaluate(function () { return document.documentElement.scrollWidth; }) <= tel.viewport.width, 'le mode modification tient dans l\'écran');
    await capture(p, '30-telephone-modification');
    assert.deepStrictEqual(p.erreurs, []);
    await p.context().close();
  });

  await essai('en thème sombre : l\'accueil se lit, et un module peut rester clair', async function () {
    var g15 = nouveauGithub();
    var p = await ouvrir(navigateur, adresse, g15, { jetonEcriture: 'ECRITURE', theme: 'sombre' });
    assert.ok(clarte(await fond(module(p, 'decider'))) < 70);
    await capture(p, '31-sombre-accueil');
    await p.getByRole('button', { name: 'Modifier la disposition' }).click();
    await p.locator('#theme-decider').selectOption('clair');
    assert.ok(clarte(await fond(module(p, 'decider'))) > 180, 'le module passe au clair dans une page sombre');
    var texte = await module(p, 'decider').locator('.ligne .nom').first().evaluate(function (e) { return getComputedStyle(e).color; });
    assert.ok(clarte(texte) < 80, 'son texte passe au sombre (' + texte + ')');
    await capture(p, '32-sombre-module-clair');
    var tel = require('playwright').devices['iPhone 13'];
    var p2 = await ouvrir(navigateur, adresse, nouveauGithub(), { jetonEcriture: 'ECRITURE', theme: 'sombre' }, tel);
    await capture(p2, '33-telephone-sombre');
    assert.deepStrictEqual(p.erreurs.concat(p2.erreurs), []);
    await p.context().close(); await p2.context().close();
  });

  await navigateur.close();
  s.close();
  console.log('\n' + reussis + ' essais réussis.');
})();

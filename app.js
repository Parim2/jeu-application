// Atelier : application de pilotage, première version, en lecture seule.
// Elle lit le dépôt de pilotage sur GitHub et n'y écrit jamais.

(function () {
  'use strict';

  var P = window.Pilotage;
  var CLE = 'atelier.reglages';
  var BRANCHE_PRINCIPALE = 'main';
  var RECENT = 48 * 3600 * 1000;

  var reglages = lireReglages();
  var donnees = null;
  var erreur = '';
  var enCours = false;
  var vue = 'aujourdhui';
  var decisionOuverte = null;
  var empreinte = '';
  var dernierAffichage = 0;
  var VEILLE = 20000;

  var RUBRIQUES = [
    ['aujourdhui', 'Aujourd\'hui'], ['taches', 'Tâches'], ['decider', 'À décider'],
    ['sessions', 'Sessions'], ['fusions', 'Fusions'], ['passations', 'Passations'],
    ['lecons', 'Leçons'], ['reglages', 'Réglages']
  ];
  var ETATS = [
    ['a_faire', 'À faire'], ['en_cours', 'En cours'], ['a_verifier', 'À vérifier'],
    ['attend_lucas', 'Attend Lucas'], ['fait', 'Fait']
  ];

  // ---------- Réglages, gardés dans ce navigateur seulement ----------

  function lireReglages() {
    var v = {};
    try { v = JSON.parse(localStorage.getItem(CLE) || '{}') || {}; } catch (e) { v = {}; }
    var theme = ['auto', 'clair', 'sombre'].indexOf(v.theme) >= 0 ? v.theme : 'auto';
    var niveau = function (x, defaut) { x = Number(x); return isFinite(x) && x >= 0 && x <= 100 ? x : defaut; };
    return {
      proprietaire: v.proprietaire || 'Parim2', depot: v.depot || 'jeu-conception-pilotage', jeton: v.jeton || '', theme: theme,
      lumClair: niveau(v.lumClair === undefined ? NaN : v.lumClair, 50), lumSombre: niveau(v.lumSombre === undefined ? NaN : v.lumSombre, 30)
    };
  }

  function enregistrerReglages() {
    try { localStorage.setItem(CLE, JSON.stringify(reglages)); return true; } catch (e) { return false; }
  }

  // ---------- Thème clair ou sombre ----------

  var prefereSombre = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function themeActif() {
    if (reglages.theme !== 'auto') return reglages.theme;
    return prefereSombre && prefereSombre.matches ? 'sombre' : 'clair';
  }

  // Les surfaces sont calculées à partir d'un seul niveau de luminosité, réglable.
  // L'écart entre le fond, les creux et les cartes reste constant : le contraste ne dépend pas du niveau.
  function appliquerTheme() {
    var racine = document.documentElement;
    var t = themeActif();
    var gris = function (l, sat) { return 'hsl(222 ' + sat + '% ' + Math.max(0, Math.min(100, l)).toFixed(1) + '%)'; };
    var c;
    racine.setAttribute('data-theme', t);
    if (t === 'sombre') {
      c = 6 + reglages.lumSombre * 0.16;
      racine.style.setProperty('--carte', gris(c, 16));
      racine.style.setProperty('--fond', gris(c - 5, 18));
      racine.style.setProperty('--creux', gris(c - 5, 18));
      racine.style.setProperty('--trait', gris(c + 9, 14));
      racine.style.setProperty('--trait-fort', gris(c + 17, 12));
    } else {
      c = 78 + reglages.lumClair * 0.22;
      racine.style.setProperty('--carte', gris(c, 18));
      racine.style.setProperty('--fond', gris(c - 14, 16));
      racine.style.setProperty('--creux', gris(c - 9, 16));
      racine.style.setProperty('--trait', gris(c - 28, 12));
      racine.style.setProperty('--trait-fort', gris(c - 40, 10));
    }
  }

  if (prefereSombre && prefereSombre.addEventListener) prefereSombre.addEventListener('change', appliquerTheme);

    // ---------- Petite fabrique d'éléments : tout texte passe par textContent ----------

  function h(balise, attributs) {
    var e = document.createElement(balise);
    var a = attributs || {};
    Object.keys(a).forEach(function (cle) {
      var v = a[cle];
      if (v === null || v === undefined || v === false) return;
      if (cle === 'classe') e.className = v;
      else if (cle === 'clic') e.addEventListener('click', v);
      else if (cle.indexOf('sur:') === 0) e.addEventListener(cle.slice(4), v);
      else e.setAttribute(cle, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) ajouter(e, arguments[i]);
    return e;
  }

  function ajouter(parent, enfant) {
    if (enfant === null || enfant === undefined || enfant === false) return;
    if (Array.isArray(enfant)) { enfant.forEach(function (x) { ajouter(parent, x); }); return; }
    parent.appendChild(typeof enfant === 'string' || typeof enfant === 'number' ? document.createTextNode(String(enfant)) : enfant);
  }

  function lienExterne(url, texte, classe) {
    return h('a', { href: url, target: '_blank', rel: 'noopener', classe: classe || 'lien-bouton' }, texte);
  }

  // ---------- Appels à GitHub ----------

  function racineApi() {
    return '/repos/' + encodeURIComponent(reglages.proprietaire) + '/' + encodeURIComponent(reglages.depot);
  }

  function appel(chemin, brut) {
    return fetch('https://api.github.com' + chemin, {
      headers: {
        'Accept': brut ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        'Authorization': 'Bearer ' + reglages.jeton,
        'X-GitHub-Api-Version': '2022-11-28'
      }
    }).then(function (r) {
      if (r.status === 404) return null;
      if (r.status === 401) throw new Error('Le jeton est refusé ou expiré. Vérifie-le dans les réglages.');
      if (r.status === 403) throw new Error('GitHub refuse l\'accès : le jeton n\'a pas les droits nécessaires, ou la limite d\'appels est atteinte.');
      if (!r.ok) throw new Error('GitHub a répondu par une erreur ' + r.status + '.');
      return brut ? r.text() : r.json();
    });
  }

  function cheminContenu(chemin, branche) {
    return racineApi() + '/contents/' + chemin.split('/').map(encodeURIComponent).join('/') + '?ref=' + encodeURIComponent(branche);
  }
  function fichier(chemin, branche) { return appel(cheminContenu(chemin, branche), true); }
  function dossier(chemin, branche) {
    return appel(cheminContenu(chemin, branche), false).then(function (r) { return Array.isArray(r) ? r : []; });
  }
  function notes(liste) {
    return liste.filter(function (f) { return f.type === 'file' && /\.md$/.test(f.name) && f.name !== 'MODELE.md' && f.name !== 'LISEZ-MOI.md'; });
  }

  // ---------- Chargement ----------

  // Résume l'état du dépôt en une ligne : la tête de chaque branche et chaque fusion ouverte.
  // Si cette ligne n'a pas changé, rien n'a bougé sur GitHub.
  function empreinteDe(branches, fusions) {
    return (branches || []).map(function (b) { return b.name + ':' + (b.commit ? b.commit.sha : ''); }).sort().join('|') +
      '#' + (fusions || []).map(function (p) { return p.number + ':' + p.updated_at; }).sort().join('|');
  }

  // silencieux : l'écran reste tel quel pendant la lecture, puis les éléments se déplacent.
  function charger(silencieux) {
    if (!reglages.jeton) { donnees = null; erreur = ''; afficher(); return Promise.resolve(); }
    if (enCours) return Promise.resolve();
    enCours = true;
    if (!silencieux) { erreur = ''; afficher(); }

    var d = { taches: [], decisions: [], sessions: [], fusions: [], passations: [], lecons: [], derniere: null, a: Date.now() };
    var decisions = {}, passations = {}, contenus = {};

    function parBranche(b) {
      var principale = b === BRANCHE_PRINCIPALE;
      return Promise.all([
        dossier('pilotage/decisions-en-attente', b),
        dossier('pilotage/passations', b),
        principale ? null : fichier('pilotage/etat/' + P.nomEtat(b) + '.json', b)
      ]).then(function (r) {
        // La branche principale fait foi. Une branche n'apporte que ce qui n'y est pas encore.
        notes(r[1]).forEach(function (f) {
          if (principale || !passations[f.path]) passations[f.path] = { nom: f.name, chemin: f.path, branche: b, url: f.html_url };
        });
        if (r[2]) {
          try {
            var e = JSON.parse(r[2]);
            d.sessions.push({ branche: b, evenement: e.evenement || '', lieu: e.lieu || '', date: e.date || '', session: e.session || '' });
          } catch (x) { /* fichier d'état illisible : ignoré */ }
        }
        return Promise.all(notes(r[0]).map(function (f) {
          if (!contenus[f.sha]) contenus[f.sha] = fichier(f.path, b);
          return contenus[f.sha].then(function (md) {
            if (md === null) return;
            if (!principale && decisions[f.path] && decisions[f.path].branche === BRANCHE_PRINCIPALE) return;
            if (!principale && decisions[f.path]) return;
            var dec = P.lireDecision(md, f.path, b);
            dec.url = f.html_url;
            decisions[f.path] = dec;
          });
        }));
      });
    }

    return Promise.all([
      appel(racineApi() + '/branches?per_page=100', false),
      fichier('pilotage/taches.md', BRANCHE_PRINCIPALE),
      appel(racineApi() + '/pulls?state=open&per_page=50', false),
      dossier('pilotage/lecons', BRANCHE_PRINCIPALE)
    ]).then(function (r) {
      if (r[0] === null) throw new Error('Dépôt introuvable. Vérifie son nom et les droits du jeton dans les réglages.');
      var branches = r[0].map(function (b) { return b.name; });
      d.empreinte = empreinteDe(r[0], r[2]);
      d.taches = P.lireTaches(r[1] || '');
      d.fusions = (r[2] || []).map(function (p) {
        return { numero: p.number, titre: p.title, branche: p.head ? p.head.ref : '', url: p.html_url, date: p.updated_at, brouillon: !!p.draft };
      });
      d.lecons = notes(r[3]).map(function (f) { return { nom: f.name, url: f.html_url }; });
      // La branche principale d'abord, puis les autres.
      return parBranche(BRANCHE_PRINCIPALE).then(function () {
        return Promise.all(branches.filter(function (b) { return b !== BRANCHE_PRINCIPALE; }).map(parBranche));
      });
    }).then(function () {
      d.decisions = Object.keys(decisions).map(function (k) { return decisions[k]; })
        .sort(function (x, y) { return (x.repondue - y.repondue) || (x.chemin < y.chemin ? 1 : -1); });
      d.passations = Object.keys(passations).map(function (k) { return passations[k]; })
        .sort(function (x, y) { return x.nom < y.nom ? 1 : -1; });
      d.sessions.sort(function (x, y) { return x.date < y.date ? 1 : -1; });
      if (!d.passations.length) return null;
      return fichier(d.passations[0].chemin, d.passations[0].branche).then(function (md) { d.derniere = md; });
    }).then(function () {
      donnees = d; empreinte = d.empreinte; erreur = '';
    }).catch(function (e) {
      // En veille, une panne passagère ne remplace pas l'écran par une erreur.
      if (!silencieux || !donnees) erreur = (e && e.message) || 'Le chargement a échoué.';
    }).then(function () {
      enCours = false;
      if (silencieux) afficherAnime(); else afficher();
    });
  }

  // Veille : deux appels légers pour savoir si quelque chose a bougé. Le chargement complet ne part que si oui.
  function saisieEnCours() {
    var e = document.activeElement;
    return !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA');
  }

  function veiller() {
    if (!reglages.jeton || enCours || !donnees || vue === 'reglages' || document.visibilityState !== 'visible') return;
    Promise.all([
      appel(racineApi() + '/branches?per_page=100', false),
      appel(racineApi() + '/pulls?state=open&per_page=50', false)
    ]).then(function (r) {
      if (r[0] === null) return;
      if (empreinteDe(r[0], r[1]) !== empreinte) { charger(true); return; }
      donnees.a = Date.now();
      if (Date.now() - dernierAffichage > 60000 && !saisieEnCours()) afficher(); else horodater();
    }).catch(function () { /* on réessaiera au prochain tour */ });
  }

  // ---------- Morceaux d'affichage ----------

  // Donne à un élément un nom stable, pour que le navigateur le fasse glisser vers sa nouvelle place.
  var nomsUtilises = {};
  function glisse(prefixe, texte) {
    var n = 5381, i;
    for (i = 0; i < texte.length; i++) n = ((n * 33) ^ texte.charCodeAt(i)) >>> 0;
    var nom = prefixe + '-' + n.toString(36);
    if (nomsUtilises[nom]) return null;
    nomsUtilises[nom] = true;
    return 'view-transition-name: ' + nom;
  }

  function recente(s) { var t = Date.parse(s.date); return !isNaN(t) && Date.now() - t < RECENT; }
  function enAttente() { return donnees.decisions.filter(function (x) { return !x.repondue; }); }
  function fusionDe(branche) { return donnees.fusions.filter(function (f) { return f.branche === branche; })[0]; }

  function pastilleSession(s) {
    if (!recente(s)) return h('span', { classe: 'pastille' }, 'Ancienne');
    if (s.evenement === 'Notification') return h('span', { classe: 'pastille ambre' }, 'Attend');
    return h('span', { classe: 'pastille bleu' }, 'Tour terminé');
  }

  function ligneSession(s) {
    var f = fusionDe(s.branche);
    return h('div', { classe: 'ligne', style: glisse('s', s.branche) },
      pastilleSession(s),
      h('div', { classe: 'corps' },
        h('div', { classe: 'nom' }, s.branche),
        h('div', { classe: 'detail' }, (s.lieu === 'nuage' ? 'Dans le nuage' : 'Sur le PC') + ' · dernier tour ' + (P.ilYA(s.date) || 'à une date inconnue'))),
      f ? lienExterne(f.url, 'Fusion n° ' + f.numero) : null,
      lienExterne('https://github.com/' + reglages.proprietaire + '/' + reglages.depot + '/tree/' + encodeURIComponent(s.branche).replace(/%2F/g, '/'), 'Voir la branche'));
  }

  function ligneDecision(dec) {
    return h('div', { classe: 'ligne' + (dec.repondue ? '' : ' alerte'), style: glisse('d', dec.chemin) },
      h('div', { classe: 'corps' },
        h('div', { classe: 'nom' }, dec.titre),
        h('div', { classe: 'detail' }, [dec.options.length + ' options', dec.demandePar, dec.date].filter(Boolean).join(' · '))),
      dec.repondue ? h('span', { classe: 'pastille vert' }, 'Répondue') : null,
      h('button', { classe: 'bouton' + (dec.repondue ? '' : ' plein'), type: 'button', clic: function () { decisionOuverte = dec.chemin; aller('decider'); } }, 'Lire les options'));
  }

  function ligneFusion(f) {
    return h('div', { classe: 'ligne', style: glisse('f', String(f.numero)) },
      h('span', { classe: 'pastille ' + (f.brouillon ? '' : 'vert') }, f.brouillon ? 'Brouillon' : 'À relire'),
      h('div', { classe: 'corps' },
        h('div', { classe: 'nom' }, 'N° ' + f.numero + ' · ' + f.titre),
        h('div', { classe: 'detail' }, f.branche + ' · ' + P.ilYA(f.date))),
      lienExterne(f.url, 'Ouvrir sur GitHub'));
  }

  function tableauTaches() {
    var connus = ETATS.map(function (e) { return e[0]; });
    return h('div', { classe: 'tableau' }, ETATS.map(function (e) {
      var liste = donnees.taches.filter(function (t) { return t.etat === e[0] || (e[0] === 'a_faire' && connus.indexOf(t.etat) < 0); });
      return h('div', { classe: 'colonne' },
        h('h3', {}, e[1] + ' · ' + liste.length),
        liste.length ? liste.map(function (t) {
          return h('div', { classe: 'tache', style: glisse('t', t.tache) }, t.tache, t.qui ? h('div', { classe: 'qui' }, t.qui) : null);
        }) : h('p', { classe: 'vide' }, 'Rien'));
    }));
  }

  // Affiche un texte markdown simple : titres, listes, paragraphes.
  function texteMarkdown(md) {
    var bloc = h('div', { classe: 'texte' });
    var liste = null;
    String(md || '').split(/\r?\n/).forEach(function (l) {
      var t = /^#{1,6}\s+(.*)$/.exec(l), p = /^\s*-\s+(.*)$/.exec(l);
      if (p) { if (!liste) { liste = h('ul'); bloc.appendChild(liste); } liste.appendChild(h('li', {}, P.texteSimple(p[1]))); return; }
      liste = null;
      if (t) bloc.appendChild(h('h3', {}, P.texteSimple(t[1])));
      else if (l.trim()) bloc.appendChild(h('p', {}, P.texteSimple(l)));
    });
    return bloc;
  }

  function carte(titre, classe, contenu, vide) {
    var plein = Array.isArray(contenu) ? contenu.length : !!contenu;
    return h('section', { classe: 'carte ' + (classe || '') }, h('h2', {}, titre), plein ? contenu : h('p', { classe: 'vide' }, vide));
  }

  function entete(titre, sousTitre) {
    return h('div', {}, h('h1', { classe: 'titre' }, titre), sousTitre ? h('p', { classe: 'sous-titre' }, sousTitre) : null);
  }

  // ---------- Vues ----------

  function vueAujourdhui() {
    var attente = enAttente();
    var recentes = donnees.sessions.filter(recente);
    var compteur = function (nom, valeur, alerte) {
      return h('div', { classe: 'compteur' + (alerte ? ' alerte' : '') }, h('div', { classe: 'nom' }, nom), h('div', { classe: 'valeur' }, String(valeur)));
    };
    return [
      entete('Aujourd\'hui', reglages.proprietaire + '/' + reglages.depot),
      h('div', { classe: 'rangee' },
        compteur('Tâches en cours', donnees.taches.filter(function (t) { return t.etat === 'en_cours'; }).length),
        compteur('Attend ta réponse', attente.length, attente.length > 0),
        compteur('Sessions récentes', recentes.length),
        compteur('Fusions à relire', donnees.fusions.length, donnees.fusions.length > 0)),
      h('div', { classe: 'rangee' },
        carte('À décider', 'moyen', attente.map(ligneDecision), 'Aucune question en attente.'),
        carte('Sessions', 'large', recentes.map(ligneSession), 'Aucune session depuis deux jours.')),
      carte('Tâches', '', donnees.taches.length ? tableauTaches() : null, 'Le fichier pilotage/taches.md est vide ou introuvable.'),
      h('div', { classe: 'rangee' },
        carte('Fusions à relire', 'moyen', donnees.fusions.map(ligneFusion), 'Aucune fusion ouverte.'),
        carte('Dernière passation', 'moyen', donnees.derniere ? [h('p', { classe: 'discret' }, donnees.passations[0].nom), texteMarkdown(donnees.derniere)] : null, 'Aucune note de passation pour l\'instant.'))
    ];
  }

  function vueDecision(dec) {
    return [
      h('div', {}, h('button', { classe: 'lien-bouton', type: 'button', clic: function () { decisionOuverte = null; afficher(); } }, 'Retour à la liste « À décider »')),
      entete(dec.titre, [dec.demandePar && ('Demandé par ' + dec.demandePar), dec.options.length + ' options', dec.tache && ('bloque « ' + dec.tache + ' »')].filter(Boolean).join(' · ')),
      h('div', {}, dec.repondue ? h('span', { classe: 'pastille vert' }, 'Répondue') : h('span', { classe: 'pastille ambre' }, 'En attente de ta réponse')),
      h('section', { classe: 'carte' },
        h('h2', {}, 'Le contexte'),
        h('p', {}, dec.contexte || 'Aucun contexte écrit.'),
        dec.engage.length ? [h('h3', {}, 'Ce que la décision engage'), h('ul', {}, dec.engage.map(function (x) { return h('li', {}, x); }))] : null),
      h('div', { classe: 'options' }, dec.options.map(function (o) {
        var conseillee = dec.recommandee === o.numero;
        return h('article', { classe: 'option' + (conseillee ? ' conseillee' : '') },
          h('div', {}, h('span', { classe: 'pastille' + (conseillee ? ' bleu' : '') }, 'Option ' + o.numero + (conseillee ? ' · recommandée' : ''))),
          h('h3', {}, o.titre),
          o.description ? h('p', {}, o.description) : null,
          o.pour.length ? [h('div', { classe: 'pour' }, 'Pour'), h('ul', {}, o.pour.map(function (x) { return h('li', {}, x); }))] : null,
          o.contre.length ? [h('div', { classe: 'contre' }, 'Contre'), h('ul', {}, o.contre.map(function (x) { return h('li', {}, x); }))] : null,
          o.cout ? h('p', { classe: 'discret' }, 'Coût : ' + o.cout) : null);
      })),
      h('section', { classe: 'carte' },
        h('h2', {}, 'La recommandation'), h('p', {}, dec.recommandation || 'Aucune recommandation écrite.'),
        h('h2', {}, 'Ta réponse'), h('p', {}, dec.reponse || 'Pas encore de réponse.'),
        dec.notes ? [h('h2', {}, 'Tes notes'), h('p', {}, dec.notes)] : null,
        h('p', { classe: 'discret' }, 'Cette version ne fait que lire. Pour répondre, écris ta réponse dans la session concernée, ou dans le fichier sur GitHub. Branche : ' + dec.branche + '.'),
        h('div', {}, lienExterne(dec.url, 'Ouvrir le fichier sur GitHub', 'bouton')))
    ];
  }

  function vueDecider() {
    if (decisionOuverte) {
      var dec = donnees.decisions.filter(function (x) { return x.chemin === decisionOuverte; })[0];
      if (dec) return vueDecision(dec);
      decisionOuverte = null;
    }
    return [entete('À décider', 'Une question par fichier, avec ses options.'),
      carte('Questions', '', donnees.decisions.map(ligneDecision), 'Aucune question pour l\'instant.')];
  }

  function vueReglages(message) {
    var champ = function (id, nom, valeur, type, aide) {
      return h('div', { classe: 'champ' }, h('label', { for: id }, nom),
        h('input', { id: id, type: type || 'text', value: valeur, autocomplete: 'off', spellcheck: 'false' }),
        aide ? h('p', { classe: 'discret' }, aide) : null);
    };
    var lire = function (id) { return document.getElementById(id).value.trim(); };
    return [
      entete('Réglages', 'Gardés dans ce navigateur seulement. À refaire une fois sur chaque appareil.'),
      message ? h('div', { classe: 'erreur', role: 'alert' }, message) : null,
      h('section', { classe: 'carte' },
        champ('r-proprietaire', 'Compte GitHub', reglages.proprietaire),
        champ('r-depot', 'Dépôt de pilotage', reglages.depot),
        champ('r-jeton', 'Jeton de lecture', reglages.jeton, 'password', 'Un jeton « fine-grained », limité à ce seul dépôt, avec les droits Contents et Pull requests en lecture seule.'),
        h('div', { classe: 'rangee' },
          h('button', { classe: 'bouton plein', type: 'button', clic: function () {
            reglages.proprietaire = lire('r-proprietaire'); reglages.depot = lire('r-depot'); reglages.jeton = lire('r-jeton');
            var garde = enregistrerReglages();
            vue = 'aujourdhui';
            charger().then(function () { if (!garde) { erreur = 'Ce navigateur refuse de garder les réglages : il faudra les ressaisir à la prochaine ouverture.'; afficher(); } });
          } }, 'Enregistrer et charger'),
          h('button', { classe: 'bouton', type: 'button', clic: function () {
            reglages.jeton = ''; enregistrerReglages(); donnees = null; afficher();
          } }, 'Oublier le jeton'))),
      h('section', { classe: 'carte' },
        h('h2', {}, 'Apparence'),
        h('div', { classe: 'rangee', role: 'group', 'aria-label': 'Thème' }, [['auto', 'Comme l\'appareil'], ['clair', 'Clair'], ['sombre', 'Sombre']].map(function (t) {
          return h('button', { classe: 'bouton', type: 'button', 'aria-pressed': reglages.theme === t[0] ? 'true' : 'false', clic: function () {
            reglages.theme = t[0]; enregistrerReglages(); appliquerTheme(); afficher();
          } }, t[1]);
        })),
        [['lumClair', 'Luminosité du thème clair'], ['lumSombre', 'Luminosité du thème sombre']].map(function (r) {
          return h('div', { classe: 'champ' },
            h('label', { for: 'r-' + r[0] }, r[1]),
            h('input', { id: 'r-' + r[0], type: 'range', min: '0', max: '100', step: '1', value: String(reglages[r[0]]),
              'sur:input': function (ev) { reglages[r[0]] = Number(ev.target.value); appliquerTheme(); },
              'sur:change': function () { enregistrerReglages(); } }));
        }),
        h('p', { classe: 'discret' }, 'À gauche, plus doux et plus gris. À droite, plus lumineux. Les choix sont gardés dans ce navigateur.')),
      h('section', { classe: 'carte' },
        h('h2', {}, 'Ce que fait cette version'),
        h('ul', {},
          h('li', {}, 'Elle lit le dépôt sur GitHub et n\'y écrit jamais.'),
          h('li', {}, 'Le jeton n\'est envoyé qu\'à api.github.com.'),
          h('li', {}, 'L\'état d\'une session arrive à chaque fin de tour, pas en direct.'),
          h('li', {}, 'Elle vérifie GitHub toutes les 20 secondes tant que la page est visible, et se met à jour seule quand quelque chose a bougé.'),
          h('li', {}, 'La branche principale fait foi : une branche n\'ajoute que les fichiers qui n\'y sont pas encore.')))
    ];
  }

  function contenuVue() {
    if (vue === 'reglages' || !reglages.jeton) return vueReglages(reglages.jeton ? '' : 'Colle un jeton de lecture pour commencer.');
    if (!donnees) return [entete('Atelier', enCours ? 'Chargement…' : 'Rien à afficher pour l\'instant.')];
    if (vue === 'taches') return [entete('Tâches', 'Lu dans pilotage/taches.md, sur la branche principale.'), carte('Par état', '', donnees.taches.length ? tableauTaches() : null, 'Aucune tâche.')];
    if (vue === 'decider') return vueDecider();
    if (vue === 'sessions') return [entete('Sessions', 'Une ligne par branche qui a un fichier d\'état.'), carte('Toutes les sessions', '', donnees.sessions.map(ligneSession), 'Aucune session.')];
    if (vue === 'fusions') return [entete('Fusions', 'Les demandes de fusion ouvertes. Toi seul les acceptes.'), carte('À relire', '', donnees.fusions.map(ligneFusion), 'Aucune fusion ouverte.')];
    if (vue === 'passations') return [entete('Passations', 'Une note par fin de session.'),
      carte('Dernière note', '', donnees.derniere ? [h('p', { classe: 'discret' }, donnees.passations[0].nom), texteMarkdown(donnees.derniere)] : null, 'Aucune note pour l\'instant.'),
      carte('Toutes les notes', '', donnees.passations.map(function (p) {
        return h('div', { classe: 'ligne' }, h('div', { classe: 'corps' }, h('div', { classe: 'nom' }, p.nom), h('div', { classe: 'detail' }, 'Branche ' + p.branche)), lienExterne(p.url, 'Ouvrir sur GitHub'));
      }), 'Aucune note.')];
    if (vue === 'lecons') return [entete('Leçons', 'Les pièges déjà rencontrés.'),
      carte('Toutes les leçons', '', donnees.lecons.map(function (l) {
        return h('div', { classe: 'ligne' }, h('div', { classe: 'corps' }, h('div', { classe: 'nom' }, l.nom)), lienExterne(l.url, 'Ouvrir sur GitHub'));
      }), 'Aucune leçon pour l\'instant.')];
    return vueAujourdhui();
  }

  function aller(v) {
    if (v !== 'decider') decisionOuverte = null;
    vue = v; afficher();
    var c = document.getElementById('contenu');
    c.focus(); window.scrollTo(0, 0);
  }

  function horodater() {
    document.getElementById('horodatage').textContent = enCours && !donnees ? 'Chargement…' : (donnees ? 'Vérifié ' + P.ilYA(new Date(donnees.a).toISOString()) : '');
  }

  // Redessine en laissant le navigateur animer le passage de l'ancien écran au nouveau.
  function afficherAnime() {
    var calme = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (document.startViewTransition && !calme && !saisieEnCours()) document.startViewTransition(afficher);
    else afficher();
  }

  function afficher() {
    nomsUtilises = {};
    dernierAffichage = Date.now();
    var menu = document.getElementById('menu-liens');
    menu.textContent = '';
    RUBRIQUES.forEach(function (r) {
      var compte = null;
      if (donnees && r[0] === 'decider' && enAttente().length) compte = enAttente().length;
      if (donnees && r[0] === 'fusions' && donnees.fusions.length) compte = donnees.fusions.length;
      menu.appendChild(h('button', { type: 'button', 'aria-current': vue === r[0] ? 'page' : null, clic: function () { aller(r[0]); } },
        r[1], compte ? h('span', { classe: 'pastille ambre' }, String(compte)) : null));
    });
    var c = document.getElementById('contenu');
    c.textContent = '';
    if (erreur) c.appendChild(h('div', { classe: 'erreur', role: 'alert' }, erreur));
    ajouter(c, contenuVue());
    horodater();
  }

  document.getElementById('actualiser').addEventListener('click', function () { charger(); });
  setInterval(veiller, VEILLE);
  document.addEventListener('visibilitychange', veiller);
  window.addEventListener('focus', veiller);

  appliquerTheme();
  afficher();
  charger();
})();

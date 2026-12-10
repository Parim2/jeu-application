// Atelier : application de pilotage.
// Elle lit le dépôt de pilotage sur GitHub. Avec un jeton d'écriture, elle y écrit aussi :
// réponses aux questions, idées, états des tâches, fusions acceptées par Lucas.
// Elle lance aussi une session Claude pour une tâche, par le programme GitHub « Lancer une session ».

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
  var relancer = false;            // une relecture demandée pendant une autre
  var affichageEnAttente = false;  // des données neuves attendent la fin d'une saisie

  // Écriture : brouillons des formulaires, envois en cours, messages de retour.
  var brouillons = {};             // réponse en cours de saisie, par chemin de question
  var brouillonIdee = '';
  var envois = {};                 // clé d'action -> vrai pendant l'envoi
  var retours = {};                // clé d'action -> { texte, type: 'ok' | 'erreur' }
  var fusionOuverte = null;        // numéro de la fusion dont on affiche la confirmation
  var supprimerBranche = true;

  // Lancement d'une session : la tâche dont le choix du profil est ouvert, le profil choisi,
  // et les lancements demandés dont le résultat n'est pas encore arrivé dans pilotage/lancements.md.
  var lancementOuvert = null;
  var profilChoisi = '';
  var lancementsDemandes = {};     // nom de tâche -> { demande, a }
  var ATTENTE_LANCEMENT = 5 * 60 * 1000;
  var PROGRAMME = 'lancer-session.yml';

  var RUBRIQUES = [
    ['aujourdhui', 'Aujourd\'hui'], ['taches', 'Tâches'], ['decider', 'À décider'], ['idees', 'Idées'],
    ['sessions', 'Sessions'], ['fusions', 'Fusions'], ['passations', 'Passations'],
    ['lecons', 'Leçons'], ['reglages', 'Réglages']
  ];
  var ETATS = [
    ['a_faire', 'À faire'], ['en_cours', 'En cours'], ['a_verifier', 'À vérifier'],
    ['attend_lucas', 'Attend Lucas'], ['fait', 'Fait']
  ];
  function libelleEtat(e) {
    var x = ETATS.filter(function (k) { return k[0] === e; })[0];
    return x ? x[1] : e;
  }

  // ---------- Réglages, gardés dans ce navigateur seulement ----------

  function lireReglages() {
    var v = {};
    try { v = JSON.parse(localStorage.getItem(CLE) || '{}') || {}; } catch (e) { v = {}; }
    var theme = ['auto', 'clair', 'sombre'].indexOf(v.theme) >= 0 ? v.theme : 'auto';
    var niveau = function (x, defaut) { x = Number(x); return isFinite(x) && x >= 0 && x <= 100 ? x : defaut; };
    return {
      proprietaire: v.proprietaire || 'Parim2', depot: v.depot || 'jeu-conception-pilotage', jeton: v.jeton || '', jetonEcriture: v.jetonEcriture || '', theme: theme,
      lumClair: niveau(v.lumClair === undefined ? NaN : v.lumClair, 50), lumSombre: niveau(v.lumSombre === undefined ? NaN : v.lumSombre, 30)
    };
  }

  function enregistrerReglages() {
    try { localStorage.setItem(CLE, JSON.stringify(reglages)); return true; } catch (e) { return false; }
  }

  // Le jeton d'écriture sait aussi lire : il suffit seul.
  function jetonLecture() { return reglages.jeton || reglages.jetonEcriture; }
  function peutEcrire() { return !!reglages.jetonEcriture; }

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

  // cache: 'no-cache' : le navigateur redemande toujours à GitHub si la réponse a changé,
  // pour ne jamais afficher une version gardée en mémoire après une écriture.
  // Quand fetch échoue sans réponse, le navigateur ne dit que « Failed to fetch ».
  // On le remplace par une explication en français.
  var SANS_REPONSE = 'Aucune réponse de GitHub : la connexion a pu être coupée, ou ce navigateur a bloqué la demande (une extension, un bloqueur de publicités ou un antivirus).';
  function sansReponse(suite) {
    return function () { throw erreurCode(SANS_REPONSE + (suite ? ' ' + suite : ''), 'reseau'); };
  }

  function appel(chemin, brut) {
    return fetch('https://api.github.com' + chemin, {
      cache: 'no-cache',
      headers: {
        'Accept': brut ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        'Authorization': 'Bearer ' + jetonLecture(),
        'X-GitHub-Api-Version': '2022-11-28'
      }
    }).then(null, sansReponse()).then(function (r) {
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

  // ---------- Écriture sur GitHub, avec le jeton d'écriture ----------

  function erreurCode(message, code, statut) {
    var e = new Error(message);
    e.code = code; e.status = statut;
    return e;
  }

  // Un appel qui écrit (ou une lecture fraîche avant d'écrire). absentPermis : une réponse 404 rend null.
  function ecrire(methode, chemin, corps, absentPermis) {
    return fetch('https://api.github.com' + chemin, {
      method: methode,
      cache: 'no-store',
      headers: {
        'Accept': 'application/vnd.github+json',
        'Authorization': 'Bearer ' + reglages.jetonEcriture,
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json'
      },
      body: corps ? JSON.stringify(corps) : undefined
    }).then(null, sansReponse(methode === 'GET'
      ? 'C\'était pendant la lecture : rien n\'a été écrit.'
      : 'C\'était pendant l\'envoi : la page va être relue, vérifie si le changement est passé.')).then(function (r) {
      if (r.status === 404 && absentPermis) return null;
      if (r.ok) return r.status === 204 ? null : r.json();
      return r.json().catch(function () { return {}; }).then(function (j) {
        var detail = j && j.message ? ' GitHub a répondu : « ' + j.message + ' ».' : '';
        var textes = {
          401: 'Le jeton d\'écriture est refusé ou expiré. Vérifie-le dans les réglages.',
          403: 'GitHub refuse l\'écriture : le jeton d\'écriture n\'a pas les droits nécessaires (Contents et Pull requests en écriture), ou la limite d\'appels est atteinte.',
          404: 'GitHub ne trouve pas la cible : la branche a peut-être été supprimée, ou le jeton d\'écriture n\'a pas accès à ce dépôt.',
          409: 'Le fichier a changé sur GitHub pendant l\'écriture.',
          422: 'GitHub a refusé la demande.'
        };
        var err = erreurCode((textes[r.status] || 'GitHub a répondu par une erreur ' + r.status + '.') + detail, r.status === 409 ? 'conflit' : 'http', r.status);
        err.detail = detail;
        throw err;
      });
    });
  }

  function cheminFichier(chemin) {
    return racineApi() + '/contents/' + chemin.split('/').map(encodeURIComponent).join('/');
  }

  // Lit la version actuelle d'un fichier, la transforme, et l'écrit en un enregistrement.
  // GitHub refuse l'écriture si le fichier a changé depuis la lecture : rien n'est jamais écrasé sans le savoir.
  // shaAttendu : l'empreinte de la version que Lucas a sous les yeux. Si le fichier a changé depuis, rien n'est écrit.
  // Sans shaAttendu, un changement survenu entre la lecture et l'écriture provoque un seul nouvel essai.
  function modifierFichier(chemin, branche, transformer, message, shaAttendu) {
    var resultat = null;
    function essai(n) {
      return ecrire('GET', cheminFichier(chemin) + '?ref=' + encodeURIComponent(branche), null, true).then(function (f) {
        if (f && f.type !== 'file') throw erreurCode('« ' + chemin + ' » n\'est pas un fichier.', 'http');
        var contenu = f ? P.depuisBase64(f.content) : null;
        if (shaAttendu && (!f || f.sha !== shaAttendu)) throw erreurCode('Le fichier a changé sur GitHub.', 'change');
        var nouveau = transformer(contenu);
        var corps = { message: message, content: P.versBase64(nouveau), branch: branche };
        if (f) corps.sha = f.sha;
        return ecrire('PUT', cheminFichier(chemin), corps).then(function (r) {
          resultat = { contenu: nouveau, sha: r && r.content ? r.content.sha : '' };
          return resultat;
        });
      }).catch(function (e) {
        if (n === 0 && !shaAttendu && (e.status === 409 || e.status === 422)) return essai(1);
        throw e;
      });
    }
    return essai(0);
  }

  function retour(cle, texte, type) { retours[cle] = { texte: texte, type: type }; }

  function blocRetour(cle) {
    var r = retours[cle];
    if (!r) return null;
    return h('div', { classe: r.type === 'ok' ? 'succes' : 'erreur', role: r.type === 'ok' ? 'status' : 'alert' }, r.texte);
  }

  // ---------- Les actions d'écriture ----------

  function brouillonDe(dec) {
    if (!brouillons[dec.chemin]) {
      var m = /option\s+(\d+)/i.exec(dec.reponse || '');
      brouillons[dec.chemin] = {
        choix: m ? m[1] : (/^aucune/i.test(dec.reponse || '') ? 'aucune' : ''),
        notes: dec.notes || ''
      };
    }
    return brouillons[dec.chemin];
  }

  // mode : 'reponse' (choisir une option) ou 'reflexion' (garder la question de côté, avec une note).
  function repondre(dec, mode) {
    var cle = 'decision:' + dec.chemin;
    var b = brouillonDe(dec);
    var reponse = null;
    if (mode === 'reponse') {
      if (!b.choix) { retour(cle, 'Choisis une option, ou « Aucune de ces options ».', 'erreur'); afficher(); return; }
      if (b.choix === 'aucune') {
        if (!b.notes.trim()) { retour(cle, 'Tu n\'as choisi aucune option : explique ta réponse dans la note.', 'erreur'); afficher(); return; }
        reponse = 'Aucune des options proposées : voir les notes de Lucas.';
      } else {
        var o = dec.options.filter(function (x) { return String(x.numero) === b.choix; })[0];
        reponse = 'Option ' + b.choix + (o ? ' : ' + o.titre : '');
      }
    }
    var etat = mode === 'reponse' ? 'repondue' : 'en_reflexion';
    var message = (mode === 'reponse' ? 'Réponse de Lucas' : 'Question gardée en réflexion') + ' : « ' + dec.titre + ' » (depuis l\'application)';
    envois[cle] = true; delete retours[cle]; afficher();
    modifierFichier(dec.chemin, dec.branche, function (md) {
      if (md === null) throw erreurCode('La question n\'existe plus sur la branche « ' + dec.branche + ' ».', 'absent');
      return P.ecrireReponse(md, { etat: etat, reponse: reponse, notes: b.notes });
    }, message, dec.sha).then(function (r) {
      // On affiche tout de suite la version écrite, sans attendre la relecture.
      var nouvelle = P.lireDecision(r.contenu, dec.chemin, dec.branche);
      nouvelle.url = dec.url; nouvelle.sha = r.sha;
      var liste = donnees ? donnees.decisions : [];
      for (var i = 0; i < liste.length; i++) if (liste[i].chemin === dec.chemin) liste[i] = nouvelle;
      delete brouillons[dec.chemin];
      retour(cle, (mode === 'reponse' ? 'Réponse enregistrée' : 'Question gardée en réflexion') + ' sur la branche « ' + dec.branche + ' ».', 'ok');
    }).catch(function (e) {
      if (e.code === 'change') retour(cle, 'La question a changé sur GitHub depuis que tu l\'as ouverte. Elle va être relue : vérifie-la, puis renvoie ta réponse. Ta note est gardée.', 'erreur');
      else retour(cle, e.message || 'L\'écriture a échoué.', 'erreur');
    }).then(function () {
      delete envois[cle];
      afficher();
      charger(true);
    });
  }

  function changerEtat(t, nouveau) {
    var cle = 'taches';
    var ancien = t.etat;
    if (nouveau === ancien) return;
    envois['tache:' + t.tache] = true; delete retours[cle]; afficher();
    modifierFichier('pilotage/taches.md', BRANCHE_PRINCIPALE, function (md) {
      if (md === null) throw erreurCode('Le fichier pilotage/taches.md est introuvable.', 'absent');
      return P.changerEtatTache(md, t.tache, ancien, nouveau);
    }, 'Tâche « ' + t.tache + ' » : ' + ancien + ' → ' + nouveau + ' (depuis l\'application)').then(function (r) {
      if (donnees) donnees.taches = P.lireTaches(r.contenu);
      retour(cle, 'La tâche « ' + t.tache + ' » est passée à « ' + libelleEtat(nouveau) + ' ».', 'ok');
    }).catch(function (e) {
      retour(cle, e.code === 'change' ? e.message + ' La liste va être relue.' : (e.message || 'L\'écriture a échoué.'), 'erreur');
    }).then(function () {
      delete envois['tache:' + t.tache];
      afficherAnime();
      charger(true);
    });
  }

  function noterIdee() {
    var cle = 'idee';
    var texte = brouillonIdee.trim();
    if (!texte) { retour(cle, 'Écris d\'abord ton idée.', 'erreur'); afficher(); return; }
    envois[cle] = true; delete retours[cle]; afficher();
    modifierFichier('pilotage/idees.md', BRANCHE_PRINCIPALE, function (md) {
      return P.ajouterIdee(md, P.dateDuJour(new Date()), texte);
    }, 'Idée notée depuis l\'application').then(function (r) {
      if (donnees) donnees.idees = P.lireIdees(r.contenu);
      brouillonIdee = '';
      retour(cle, 'Idée notée dans pilotage/idees.md.', 'ok');
    }).catch(function (e) {
      retour(cle, (e.message || 'L\'écriture a échoué.') + ' Ton texte est gardé.', 'erreur');
    }).then(function () {
      delete envois[cle];
      afficher();
      charger(true);
    });
  }

  // Accepter une fusion. Le « sha » envoyé est la dernière version de la branche que Lucas a vue :
  // si la branche a reçu d'autres changements depuis, GitHub refuse.
  function fusionner(f) {
    var cle = 'fusions';
    var supprimer = supprimerBranche && f.memeDepot;
    envois['fusion:' + f.numero] = true; delete retours[cle]; afficher();
    ecrire('PUT', racineApi() + '/pulls/' + f.numero + '/merge', f.sha ? { merge_method: 'merge', sha: f.sha } : { merge_method: 'merge' }).then(function () {
      var fait = 'La fusion n° ' + f.numero + ' « ' + f.titre + ' » est acceptée.';
      if (!supprimer) return fait;
      return ecrire('DELETE', racineApi() + '/git/refs/heads/' + f.branche.split('/').map(encodeURIComponent).join('/')).then(function () {
        return fait + ' La branche « ' + f.branche + ' » est supprimée.';
      }, function (e) {
        return fait + ' Mais la branche « ' + f.branche + ' » n\'a pas pu être supprimée : ' + e.message;
      });
    }).then(function (texte) {
      fusionOuverte = null;
      if (donnees) donnees.fusions = donnees.fusions.filter(function (x) { return x.numero !== f.numero; });
      retour(cle, texte, 'ok');
    }).catch(function (e) {
      var texte = e.message || 'La fusion a échoué.';
      if (e.status === 409) texte = 'La branche « ' + f.branche + ' » a reçu de nouveaux changements depuis l\'affichage. La liste va être relue : relis la fusion avant de l\'accepter.';
      else if (e.status === 405) texte = 'GitHub refuse cette fusion pour l\'instant : un conflit à résoudre, des vérifications en cours, ou une règle du dépôt. Ouvre-la sur GitHub pour voir pourquoi.';
      if (e.status === 409) fusionOuverte = null;
      retour(cle, texte, 'erreur');
    }).then(function () {
      delete envois['fusion:' + f.numero];
      afficher();
      charger(true);
    });
  }

  // Lancer une session : l'application démarre le programme GitHub « Lancer une session » du dépôt de pilotage.
  // C'est lui qui appelle Claude, avec un jeton gardé dans un secret GitHub : ce jeton ne passe jamais par le navigateur.
  // Le résultat arrive ensuite dans pilotage/lancements.md, que la veille relit.
  function lancer(t, profil) {
    var cle = 'lancement';
    if (!profil) { retour(cle, 'Choisis un profil.', 'erreur'); afficher(); return; }
    var demande = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    envois['lancer:' + t.tache] = true; delete retours[cle]; afficher();
    ecrire('POST', racineApi() + '/actions/workflows/' + PROGRAMME + '/dispatches',
      { ref: BRANCHE_PRINCIPALE, inputs: { tache: t.tache, profil: profil, demande: demande } }).then(function () {
      lancementsDemandes[t.tache] = { demande: demande, a: Date.now() };
      lancementOuvert = null;
      retour(cle, 'Lancement demandé pour « ' + t.tache + ' », profil « ' + profil + ' ». Le bouton « Ouvrir dans Claude » apparaîtra sur la tâche, en général en moins d\'une minute.', 'ok');
    }).catch(function (e) {
      var texte = e.message || 'La demande de lancement a échoué.';
      if (e.status === 403 || e.status === 404) {
        texte = 'GitHub refuse de démarrer le programme « Lancer une session » : le jeton d\'écriture n\'a pas le droit Actions en écriture, ou le fichier .github/workflows/' + PROGRAMME + ' n\'est pas sur la branche principale.' + (e.detail || '');
      } else if (e.status === 422) {
        texte = 'GitHub refuse la demande de lancement : le programme ne connaît peut-être pas ces réglages.' + (e.detail || '');
      }
      retour(cle, texte, 'erreur');
    }).then(function () {
      delete envois['lancer:' + t.tache];
      afficher();
    });
  }

  // Ouvre la session dans sa propre fenêtre, que Lucas range où il veut. Sur un téléphone, c'est un onglet.
  function ouvrirDansClaude(adresse) {
    window.open(adresse, '_blank', 'noopener,popup,width=1200,height=900');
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
    if (!jetonLecture()) { donnees = null; erreur = ''; afficher(); return Promise.resolve(); }
    if (enCours) { relancer = true; return Promise.resolve(); }
    enCours = true;
    if (!silencieux) { erreur = ''; afficher(); }

    var d = { taches: [], decisions: [], idees: [], sessions: [], fusions: [], passations: [], lecons: [], profils: [], lancements: [], derniere: null, a: Date.now() };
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
            dec.sha = f.sha;
            decisions[f.path] = dec;
          });
        }));
      });
    }

    return Promise.all([
      appel(racineApi() + '/branches?per_page=100', false),
      fichier('pilotage/taches.md', BRANCHE_PRINCIPALE),
      appel(racineApi() + '/pulls?state=open&per_page=50', false),
      dossier('pilotage/lecons', BRANCHE_PRINCIPALE),
      fichier('pilotage/idees.md', BRANCHE_PRINCIPALE),
      fichier('pilotage/profils.md', BRANCHE_PRINCIPALE),
      fichier('pilotage/lancements.md', BRANCHE_PRINCIPALE)
    ]).then(function (r) {
      if (r[0] === null) throw new Error('Dépôt introuvable. Vérifie son nom et les droits du jeton dans les réglages.');
      var branches = r[0].map(function (b) { return b.name; });
      d.empreinte = empreinteDe(r[0], r[2]);
      d.taches = P.lireTaches(r[1] || '');
      d.fusions = (r[2] || []).map(function (p) {
        var depot = (reglages.proprietaire + '/' + reglages.depot).toLowerCase();
        return {
          numero: p.number, titre: p.title, branche: p.head ? p.head.ref : '', url: p.html_url, date: p.updated_at, brouillon: !!p.draft,
          sha: p.head ? p.head.sha : '', description: p.body || '',
          memeDepot: !!(p.head && p.head.repo && String(p.head.repo.full_name).toLowerCase() === depot)
        };
      });
      d.idees = P.lireIdees(r[4] || '');
      d.profils = P.lireProfils(r[5] || '');
      d.lancements = P.lireLancements(r[6] || '');
      // Un lancement demandé dont la ligne est arrivée n'est plus en attente.
      Object.keys(lancementsDemandes).forEach(function (tache) {
        var x = lancementsDemandes[tache];
        if (d.lancements.some(function (l) { return l.demande === x.demande; })) delete lancementsDemandes[tache];
      });
      d.lecons = notes(r[3]).map(function (f) { return { nom: f.name, url: f.html_url }; });
      // La branche principale d'abord, puis les autres.
      return parBranche(BRANCHE_PRINCIPALE).then(function () {
        return Promise.all(branches.filter(function (b) { return b !== BRANCHE_PRINCIPALE; }).map(parBranche));
      });
    }).then(function () {
      var rang = function (x) { return x.repondue ? 2 : (x.reflexion ? 1 : 0); };
      d.decisions = Object.keys(decisions).map(function (k) { return decisions[k]; })
        .sort(function (x, y) { return (rang(x) - rang(y)) || (x.chemin < y.chemin ? 1 : -1); });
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
      // Pendant une saisie, l'écran ne bouge pas : il sera redessiné à la fin de la saisie.
      if (saisieEnCours()) affichageEnAttente = true;
      else if (silencieux) afficherAnime(); else afficher();
      if (relancer) { relancer = false; charger(true); }
    });
  }

  // Veille : deux appels légers pour savoir si quelque chose a bougé. Le chargement complet ne part que si oui.
  function saisieEnCours() {
    var e = document.activeElement;
    return !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT');
  }

  function veiller() {
    if (affichageEnAttente && !saisieEnCours() && !enCours) afficherAnime();
    if (!jetonLecture() || enCours || !donnees || vue === 'reglages' || document.visibilityState !== 'visible') return;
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
  function enAttente() { return donnees.decisions.filter(function (x) { return !x.repondue && !x.reflexion; }); }
  function enReflexion() { return donnees.decisions.filter(function (x) { return x.reflexion; }); }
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
    var attend = !dec.repondue && !dec.reflexion;
    return h('div', { classe: 'ligne' + (attend ? ' alerte' : ''), style: glisse('d', dec.chemin) },
      h('div', { classe: 'corps' },
        h('div', { classe: 'nom' }, dec.titre),
        h('div', { classe: 'detail' }, [dec.options.length + ' options', dec.demandePar, dec.date].filter(Boolean).join(' · '))),
      dec.repondue ? h('span', { classe: 'pastille vert' }, 'Répondue') : null,
      dec.reflexion ? h('span', { classe: 'pastille bleu' }, 'En réflexion') : null,
      h('button', { classe: 'bouton' + (attend ? ' plein' : ''), type: 'button', clic: function () { decisionOuverte = dec.chemin; aller('decider'); } }, attend && peutEcrire() ? 'Lire et répondre' : 'Lire les options'));
  }

  function ligneFusion(f) {
    var envoi = !!envois['fusion:' + f.numero];
    var ouverte = fusionOuverte === f.numero;
    var ligne = h('div', { classe: 'ligne', style: glisse('f', String(f.numero)) },
      h('span', { classe: 'pastille ' + (f.brouillon ? '' : 'vert') }, f.brouillon ? 'Brouillon' : 'À relire'),
      h('div', { classe: 'corps' },
        h('div', { classe: 'nom' }, 'N° ' + f.numero + ' · ' + f.titre),
        h('div', { classe: 'detail' }, f.branche + ' · ' + P.ilYA(f.date))),
      lienExterne(f.url, 'Ouvrir sur GitHub'),
      peutEcrire() && !f.brouillon && !ouverte ? h('button', { classe: 'bouton', type: 'button', clic: function () {
        fusionOuverte = f.numero; supprimerBranche = true; delete retours.fusions; afficher();
      } }, 'Accepter…') : null);
    if (!ouverte) return ligne;
    // La confirmation : Lucas voit ce qu'il accepte, et confirme à chaque fois.
    return h('div', { classe: 'confirmation' },
      ligne,
      h('h3', {}, 'Accepter la fusion n° ' + f.numero + ' ?'),
      h('p', {}, 'Les changements de la branche « ' + f.branche + ' » entreront dans la branche principale « ' + BRANCHE_PRINCIPALE + ' ». Ce geste ne s\'annule pas depuis l\'application.'),
      f.description ? h('div', { classe: 'description' }, h('div', { classe: 'discret' }, 'Ce que dit la demande de fusion :'), texteMarkdown(f.description)) : null,
      f.memeDepot ? h('label', { classe: 'case' },
        h('input', { type: 'checkbox', checked: supprimerBranche, disabled: envoi, 'sur:change': function (ev) { supprimerBranche = ev.target.checked; } }),
        'Supprimer la branche « ' + f.branche + ' » après la fusion (GitHub permet de la restaurer depuis la page de la fusion)') : null,
      h('div', { classe: 'rangee' },
        h('button', { classe: 'bouton plein', type: 'button', disabled: envoi, clic: function () { fusionner(f); } }, envoi ? 'Fusion en cours…' : 'Oui, fusionner n° ' + f.numero),
        h('button', { classe: 'bouton', type: 'button', disabled: envoi, clic: function () { fusionOuverte = null; afficher(); } }, 'Annuler')));
  }

  // Une liste dans une carte, avec le message du dernier geste au-dessus.
  function listeAvecRetour(cle, elements, vide) {
    var r = blocRetour(cle);
    if (!elements.length) return [r, h('p', { classe: 'vide' }, vide)];
    return [r].concat(elements);
  }

  function tableauTaches() {
    var connus = ETATS.map(function (e) { return e[0]; });
    return h('div', { classe: 'tableau' }, ETATS.map(function (e) {
      var liste = donnees.taches.filter(function (t) { return t.etat === e[0] || (e[0] === 'a_faire' && connus.indexOf(t.etat) < 0); });
      return h('div', { classe: 'colonne' },
        h('h3', {}, e[1] + ' · ' + liste.length),
        liste.length ? liste.map(function (t) {
          return h('div', { classe: 'tache', style: glisse('t', t.tache) }, t.tache, t.qui ? h('div', { classe: 'qui' }, t.qui) : null,
            peutEcrire() ? choixEtat(t) : null, blocLancement(t));
        }) : h('p', { classe: 'vide' }, 'Rien'));
    }));
  }

  // Sous chaque tâche : le dernier lancement (« Ouvrir dans Claude » ou l'échec), et le bouton « Lancer… ».
  function blocLancement(t) {
    var dernier = P.dernierLancement(donnees.lancements, t.tache);
    var reussi = P.dernierLancement(donnees.lancements, t.tache, true);
    var demande = lancementsDemandes[t.tache];
    var envoi = !!envois['lancer:' + t.tache];
    var parties = [];
    if (demande && Date.now() - demande.a < ATTENTE_LANCEMENT) {
      parties.push(h('div', { classe: 'detail' }, h('span', { classe: 'pastille ambre' }, 'Lancement…')));
    } else if (demande) {
      parties.push(h('div', { classe: 'detail' }, 'Pas encore de nouvelles du lancement. ',
        lienExterne('https://github.com/' + reglages.proprietaire + '/' + reglages.depot + '/actions/workflows/' + PROGRAMME, 'Voir sur GitHub', 'lien')));
    }
    if (dernier && !dernier.reussi) {
      parties.push(h('div', { classe: 'detail' }, h('span', { classe: 'pastille rouge' }, 'Échec du lancement'), ' ', dernier.resultat.replace(/^echec\s*:\s*/, '')));
    }
    if (reussi) {
      parties.push(h('div', { classe: 'detail' }, 'Session lancée ' + (P.ilYA(reussi.date) || '') + ' · ' + reussi.profil));
      parties.push(h('a', { classe: 'bouton plein petit', href: reussi.adresse, target: '_blank', rel: 'noopener',
        clic: function (ev) { ev.preventDefault(); ouvrirDansClaude(reussi.adresse); } }, 'Ouvrir dans Claude'));
    }
    if (peutEcrire() && t.etat !== 'fait' && donnees.profils.length) {
      if (lancementOuvert !== t.tache) {
        parties.push(h('button', { classe: 'bouton petit', type: 'button', disabled: envoi, clic: function () {
          lancementOuvert = t.tache; delete retours.lancement;
          var prets = donnees.profils.filter(function (p) { return p.pret; });
          profilChoisi = prets.length ? prets[0].profil : '';
          afficher();
        } }, 'Lancer…'));
      } else {
        parties.push(h('div', { classe: 'confirmation lancement' },
          h('label', { for: 'profil-lancement' }, 'Profil (modèle et effort)'),
          h('select', { id: 'profil-lancement', classe: 'choix-etat', disabled: envoi, 'sur:change': function (ev) { profilChoisi = ev.target.value; } },
            donnees.profils.map(function (p) {
              return h('option', { value: p.profil, selected: p.profil === profilChoisi, disabled: !p.pret },
                p.modele + ', effort ' + p.effort + (p.usage ? ' · ' + p.usage : '') + (p.pret ? '' : ' (pas prêt)'));
            })),
          h('p', { classe: 'discret' }, 'Chaque lancement crée une nouvelle session, qui consomme ton abonnement Claude.'),
          h('div', { classe: 'rangee' },
            h('button', { classe: 'bouton plein petit', type: 'button', disabled: envoi || !profilChoisi, clic: function () { lancer(t, profilChoisi); } }, envoi ? 'Envoi…' : 'Lancer la session'),
            h('button', { classe: 'bouton petit', type: 'button', disabled: envoi, clic: function () { lancementOuvert = null; afficher(); } }, 'Annuler'))));
      }
    }
    return parties.length ? h('div', { classe: 'bloc-lancement' }, parties) : null;
  }

  // La liste déroulante qui change l'état d'une tâche. Le choix s'écrit aussitôt dans pilotage/taches.md.
  function choixEtat(t) {
    var envoi = !!envois['tache:' + t.tache];
    var connu = ETATS.some(function (e) { return e[0] === t.etat; });
    var options = (connu ? [] : [[t.etat, t.etat + ' (inconnu)']]).concat(ETATS);
    return h('select', { classe: 'choix-etat', 'aria-label': 'État de la tâche « ' + t.tache + ' »', disabled: envoi,
      'sur:change': function (ev) { changerEtat(t, ev.target.value); } },
      options.map(function (e) { return h('option', { value: e[0], selected: e[0] === t.etat }, envoi && e[0] === t.etat ? 'Enregistrement…' : e[1]); }));
  }

  function carteTaches(titre) {
    return carte(titre, '', donnees.taches.length ? [blocRetour('taches'), blocRetour('lancement'), tableauTaches()] : null, 'Le fichier pilotage/taches.md est vide ou introuvable.');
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
        carte('À décider', 'moyen', attente.length || enReflexion().length ? attente.map(ligneDecision).concat(enReflexion().length ? [h('p', { classe: 'discret' },
          enReflexion().length + (enReflexion().length > 1 ? ' questions gardées' : ' question gardée') + ' en réflexion, dans « À décider ».')] : []) : null, 'Aucune question en attente.'),
        carte('Sessions', 'large', recentes.map(ligneSession), 'Aucune session depuis deux jours.')),
      carteTaches('Tâches'),
      h('div', { classe: 'rangee' },
        carte('Fusions à relire', 'moyen', listeAvecRetour('fusions', donnees.fusions.map(ligneFusion), 'Aucune fusion ouverte.')),
        carte('Dernière passation', 'moyen', donnees.derniere ? [h('p', { classe: 'discret' }, donnees.passations[0].nom), texteMarkdown(donnees.derniere)] : null, 'Aucune note de passation pour l\'instant.'))
    ];
  }

  function vueDecision(dec) {
    return [
      h('div', {}, h('button', { classe: 'lien-bouton', type: 'button', clic: function () { decisionOuverte = null; afficher(); } }, 'Retour à la liste « À décider »')),
      entete(dec.titre, [dec.demandePar && ('Demandé par ' + dec.demandePar), dec.options.length + ' options', dec.tache && ('bloque « ' + dec.tache + ' »')].filter(Boolean).join(' · ')),
      h('div', {}, dec.repondue ? h('span', { classe: 'pastille vert' }, 'Répondue') :
        dec.reflexion ? h('span', { classe: 'pastille bleu' }, 'En réflexion') : h('span', { classe: 'pastille ambre' }, 'En attente de ta réponse')),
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
        h('h2', {}, 'Ta réponse'), h('p', { classe: 'libre' }, dec.reponse || 'Pas encore de réponse.'),
        dec.notes ? [h('h2', {}, 'Tes notes'), h('p', { classe: 'libre' }, dec.notes)] : null,
        h('div', {}, lienExterne(dec.url, 'Ouvrir le fichier sur GitHub', 'bouton'))),
      formulaireReponse(dec)
    ];
  }

  function formulaireReponse(dec) {
    var cle = 'decision:' + dec.chemin;
    if (!peutEcrire()) {
      return h('section', { classe: 'carte' }, h('h2', {}, 'Répondre'),
        blocRetour(cle),
        h('p', {}, 'Pour répondre d\'ici, ajoute un jeton d\'écriture dans les réglages. Sinon, écris ta réponse dans la session concernée, ou dans le fichier sur GitHub (branche « ' + dec.branche + ' »).'));
    }
    var b = brouillonDe(dec);
    var envoi = !!envois[cle];
    var nom = 'choix-' + dec.chemin;
    var choix = dec.options.map(function (o) { return [String(o.numero), 'Option ' + o.numero + ' : ' + o.titre + (dec.recommandee === o.numero ? ' (recommandée)' : '')]; })
      .concat([['aucune', 'Aucune de ces options (je m\'explique dans la note)']]);
    return h('section', { classe: 'carte' },
      h('h2', {}, dec.repondue ? 'Changer ta réponse' : 'Répondre'),
      h('fieldset', { classe: 'choix', disabled: envoi },
        h('legend', {}, 'Ton choix'),
        choix.map(function (c) {
          return h('label', {},
            h('input', { type: 'radio', name: nom, value: c[0], checked: b.choix === c[0], 'sur:change': function () { b.choix = c[0]; } }),
            h('span', {}, c[1]));
        })),
      h('div', { classe: 'champ' },
        h('label', { for: 'note-reponse' }, 'Ta note (facultative)'),
        h('textarea', { id: 'note-reponse', rows: '4', disabled: envoi, 'sur:input': function (ev) { b.notes = ev.target.value; } }, b.notes)),
      blocRetour(cle),
      h('div', { classe: 'rangee' },
        h('button', { classe: 'bouton plein', type: 'button', disabled: envoi, clic: function () { repondre(dec, 'reponse'); } }, envoi ? 'Envoi…' : 'Envoyer ma réponse'),
        h('button', { classe: 'bouton', type: 'button', disabled: envoi, clic: function () { repondre(dec, 'reflexion'); } }, 'Garder en réflexion')),
      h('p', { classe: 'discret' }, 'S\'écrit dans le fichier de la question, sur la branche « ' + dec.branche + ' ». « Garder en réflexion » enregistre seulement ta note, sans choisir.'));
  }

  function vueIdees() {
    var cle = 'idee';
    var envoi = !!envois[cle];
    var liste = donnees.idees.slice().reverse();
    return [
      entete('Idées', 'Notées dans pilotage/idees.md, sur la branche principale.'),
      h('section', { classe: 'carte' },
        h('h2', {}, 'Noter une idée'),
        peutEcrire() ? [
          h('div', { classe: 'champ' },
            h('label', { for: 'idee' }, 'Ton idée'),
            h('textarea', { id: 'idee', rows: '3', disabled: envoi, 'sur:input': function (ev) { brouillonIdee = ev.target.value; } }, brouillonIdee)),
          blocRetour(cle),
          h('div', {}, h('button', { classe: 'bouton plein', type: 'button', disabled: envoi, clic: noterIdee }, envoi ? 'Envoi…' : 'Noter l\'idée'))
        ] : h('p', {}, 'Pour noter une idée d\'ici, ajoute un jeton d\'écriture dans les réglages.')),
      carte('Les idées, la plus récente en haut', '', liste.map(function (i) {
        return h('div', { classe: 'ligne' }, h('div', { classe: 'corps' }, h('div', { classe: 'libre' }, i.texte), i.date ? h('div', { classe: 'detail' }, i.date) : null));
      }), 'Aucune idée notée pour l\'instant.')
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
        champ('r-jeton', 'Jeton de lecture (facultatif avec un jeton d\'écriture)', reglages.jeton, 'password', 'Un jeton « fine-grained », limité à ce seul dépôt, avec les droits Contents et Pull requests en lecture seule.'),
        champ('r-jeton-ecriture', 'Jeton d\'écriture', reglages.jetonEcriture, 'password', 'Un jeton « fine-grained », limité à ce seul dépôt, avec les droits Contents, Pull requests et Actions en lecture et écriture. Il sert à répondre, noter une idée, changer l\'état d\'une tâche, accepter une fusion et lancer une session. Il sait aussi lire : seul, il suffit.'),
        h('div', { classe: 'rangee' },
          h('button', { classe: 'bouton plein', type: 'button', clic: function () {
            reglages.proprietaire = lire('r-proprietaire'); reglages.depot = lire('r-depot'); reglages.jeton = lire('r-jeton'); reglages.jetonEcriture = lire('r-jeton-ecriture');
            var garde = enregistrerReglages();
            vue = 'aujourdhui';
            charger().then(function () { if (!garde) { erreur = 'Ce navigateur refuse de garder les réglages : il faudra les ressaisir à la prochaine ouverture.'; afficher(); } });
          } }, 'Enregistrer et charger'),
          h('button', { classe: 'bouton', type: 'button', clic: function () {
            reglages.jeton = ''; reglages.jetonEcriture = ''; enregistrerReglages(); donnees = null; afficher();
          } }, 'Oublier les jetons'))),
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
          h('li', {}, 'Elle lit le dépôt sur GitHub. Avec un jeton d\'écriture, elle y écrit tes réponses, tes idées, les états des tâches, et les fusions que tu acceptes.'),
          h('li', {}, 'Une réponse s\'écrit sur la branche où se trouve la question. Une idée et un état de tâche s\'écrivent directement sur la branche principale.'),
          h('li', {}, 'Elle n\'écrase jamais un fichier changé entre-temps : GitHub refuse, et elle te le dit.'),
          h('li', {}, '« Lancer… » sur une tâche démarre le programme GitHub « Lancer une session » du dépôt de pilotage, qui crée la session sur ton abonnement Claude. « Ouvrir dans Claude » l\'ouvre ensuite dans sa propre fenêtre.'),
          h('li', {}, 'Les jetons restent dans ce navigateur et ne sont envoyés qu\'à api.github.com.'),
          h('li', {}, 'L\'état d\'une session arrive à chaque fin de tour, pas en direct.'),
          h('li', {}, 'Elle vérifie GitHub toutes les 20 secondes tant que la page est visible, et se met à jour seule quand quelque chose a bougé.'),
          h('li', {}, 'La branche principale fait foi : une branche n\'ajoute que les fichiers qui n\'y sont pas encore.')))
    ];
  }

  function contenuVue() {
    if (vue === 'reglages' || !jetonLecture()) return vueReglages(jetonLecture() ? '' : 'Colle un jeton pour commencer : un jeton d\'écriture, ou un jeton de lecture.');
    if (!donnees) return [entete('Atelier', enCours ? 'Chargement…' : 'Rien à afficher pour l\'instant.')];
    if (vue === 'taches') return [entete('Tâches', 'Lu dans pilotage/taches.md, sur la branche principale.' + (peutEcrire() ? ' Un état choisi s\'y écrit aussitôt.' : '')), carteTaches('Par état')];
    if (vue === 'decider') return vueDecider();
    if (vue === 'idees') return vueIdees();
    if (vue === 'sessions') return [entete('Sessions', 'Une ligne par branche qui a un fichier d\'état.'), carte('Toutes les sessions', '', donnees.sessions.map(ligneSession), 'Aucune session.')];
    if (vue === 'fusions') return [entete('Fusions', 'Les demandes de fusion ouvertes. Toi seul les acceptes.'), carte('À relire', '', listeAvecRetour('fusions', donnees.fusions.map(ligneFusion), 'Aucune fusion ouverte.'))];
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
    retours = {}; fusionOuverte = null; lancementOuvert = null;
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
    if (document.startViewTransition && !calme && !saisieEnCours()) {
      // Une transition interrompue par la suivante est sautée : ce n'est pas une erreur.
      var t = document.startViewTransition(afficher);
      if (t && t.ready) t.ready.catch(function () {});
    } else afficher();
  }

  function afficher() {
    nomsUtilises = {};
    affichageEnAttente = false;
    dernierAffichage = Date.now();
    var menu = document.getElementById('menu-liens');
    menu.textContent = '';
    RUBRIQUES.forEach(function (r) {
      var compte = null;
      if (donnees && r[0] === 'decider' && enAttente().length) compte = enAttente().length;
      if (donnees && r[0] === 'fusions' && donnees.fusions.length) compte = donnees.fusions.length;
      menu.appendChild(h('button', { type: 'button', 'aria-current': vue === r[0] ? 'page' : null, clic: function () { decisionOuverte = null; aller(r[0]); } },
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

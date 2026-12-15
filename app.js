// Atelier : application de pilotage.
// Elle lit le dépôt de pilotage sur GitHub. Avec un jeton d'écriture, elle y écrit aussi :
// réponses aux questions, idées, états des tâches, fiches de tâche, fusions acceptées par Lucas.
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
  var vue = 'tableau';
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
  // Lancer sur le PC (décision 2A du 15 décembre 2026) : la tâche dont la demande à copier est ouverte.
  // Rien ne s'écrit sur GitHub : Lucas colle la demande dans une session de l'application de bureau.
  var pcOuvert = null;

  // Fiches de tâche : pilotage/fiches/<nom>.md, et ses pièces jointes dans pilotage/fiches/<nom>/.
  // Décisions de Lucas du 15 décembre 2026 : écrites sur la branche principale, 5 Mo au plus par pièce jointe,
  // les photos réduites à 2 576 px (la plus grande taille que Claude voit) et converties en JPEG.
  var DOSSIER_FICHES = 'pilotage/fiches';
  var TAILLE_MAX = 5 * 1024 * 1024;
  var COTE_MAX = 2576;
  var IMAGES_LUES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];   // les formats d'image que Claude lit
  var ficheOuverte = null;         // nom de la tâche dont la fiche est affichée
  var brouillonsFiches = {};       // nom de tâche -> { texte, nom, produit } en cours de saisie
  var retraitOuvert = null;        // chemin de la pièce jointe dont on confirme le retrait
  var progression = '';            // « Envoi 2 sur 3… » pendant l'envoi des pièces jointes
  // Une empreinte (sha) désigne toujours le même contenu : ce qui est lu une fois est gardé.
  var arbres = {};                 // empreinte du dossier des fiches -> sa liste de fichiers
  var textesFiches = {};           // empreinte d'une fiche -> son texte
  var apercus = {};                // empreinte d'une image -> promesse de son adresse locale (blob:)

  // Modules et dispositions (partie 5 du cahier des charges). Décisions de Lucas du 15 décembre 2026 :
  // dispositions gardées dans ce navigateur (1A), modules en grille qui se suivent (2A), rubriques gardées en pages (3A),
  // un module détaché ouvre la même page dans sa propre fenêtre (4A), thème et luminosité par module (5A),
  // une disposition « Téléphone » et une barre d'onglets en bas sur petit écran (6B).
  var CLE_DISPO = 'atelier.dispositions';
  var CLE_FENETRES = 'atelier.fenetres';   // module détaché -> dernier signe de vie de sa fenêtre
  var CLE_RAMENER = 'atelier.ramener';     // la fenêtre principale demande à une fenêtre détachée de se fermer
  var BATTEMENT = 4000, VIVANTE = 12000;
  var dispositions = lireDispositions();
  var edition = false;                     // le mode « Modifier la disposition »
  var brouillonNom = null;                 // nom de la disposition en cours de saisie
  var suppressionOuverte = false;          // confirmation de la suppression d'une disposition
  var retablirOuvert = false;              // confirmation du retour aux dispositions par défaut
  var typeAjoute = '';                     // module choisi dans « Ajouter un module »
  var glisser = null;                      // le module en train d'être glissé
  var menuOuvert = false;                  // « Plus » sur le téléphone
  var etroit = window.matchMedia ? window.matchMedia('(max-width: 720px)') : null;
  var fenetre = lireFenetre();             // { disposition, type } dans une fenêtre détachée, sinon null
  var ramene = false;                      // la fenêtre détachée a été ramenée dans la fenêtre principale
  var vivantesAffichees = '';

  var RUBRIQUES = [
    ['taches', 'Tâches'], ['decider', 'À décider'], ['idees', 'Idées'],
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

  // Le thème et la luminosité d'un module : les siens s'il en a choisi, sinon ceux de la page.
  function themeDe(m) {
    if (!m || m.theme === 'page') return { theme: themeActif(), lum: themeActif() === 'sombre' ? reglages.lumSombre : reglages.lumClair, propre: false };
    var lum = m.lum !== null && m.lum !== undefined ? m.lum : (m.theme === 'sombre' ? reglages.lumSombre : reglages.lumClair);
    return { theme: m.theme, lum: lum, propre: true };
  }

  // Les surfaces sont calculées à partir d'un seul niveau de luminosité, réglable (voir P.surfaces).
  // Dans une fenêtre détachée, la page prend le thème du module qu'elle montre.
  function appliquerTheme() {
    var racine = document.documentElement;
    var m = fenetre ? moduleDe(dispositionParId(fenetre.disposition), fenetre.type) : null;
    var t = themeDe(m);
    racine.setAttribute('data-theme', t.theme);
    var s = P.surfaces(t.theme, t.lum);
    Object.keys(s).forEach(function (k) { racine.style.setProperty(k, s[k]); });
  }

  // ---------- Dispositions, gardées dans ce navigateur seulement ----------

  function lireDispositions() {
    var texte = null;
    try { texte = localStorage.getItem(CLE_DISPO); } catch (e) { texte = null; }
    return P.lireDispositions(texte);
  }
  function enregistrerDispositions() {
    try { localStorage.setItem(CLE_DISPO, JSON.stringify(dispositions)); return true; } catch (e) { return false; }
  }
  function dispositionParId(id) { return dispositions.liste.filter(function (d) { return d.id === id; })[0] || null; }
  function cleTaille() { return etroit && etroit.matches ? 'etroit' : 'large'; }
  function dispositionActive() { return dispositionParId(dispositions.active[cleTaille()]) || dispositions.liste[0]; }
  function moduleDe(d, type) { return d ? d.modules.filter(function (m) { return m.type === type; })[0] || null : null; }
  function nomModule(type) { var c = P.moduleConnu(type); return c ? c.nom : type; }

  // Change la disposition active, l'enregistre et redessine en faisant glisser les modules vers leur place.
  function modifierDisposition(changer) {
    changer(dispositionActive());
    if (!enregistrerDispositions()) retour('disposition', 'Ce navigateur refuse de garder les dispositions : elles seront perdues à la fermeture de la page.', 'erreur');
    afficherAnime();
  }

  function choisirDisposition(id) {
    dispositions.active[cleTaille()] = id;
    enregistrerDispositions();
    edition = false; brouillonNom = null; suppressionOuverte = false; menuOuvert = false;
    aller('tableau');
  }

  // ---------- Fenêtres détachées ----------
  // Chaque fenêtre détachée donne signe de vie toutes les 4 secondes dans la mémoire du navigateur.
  // La fenêtre principale montre « Dans une autre fenêtre » tant que ce signe a moins de 12 secondes.

  function lireFenetre() {
    var q = new URLSearchParams(window.location.search);
    var d = q.get('disposition'), t = q.get('module');
    return d && t && P.moduleConnu(t) ? { disposition: d, type: t } : null;
  }
  function cleFenetre(idDispo, type) { return idDispo + '/' + type; }
  function lireJson(cle) {
    try { var v = JSON.parse(localStorage.getItem(cle) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; }
  }
  function ecrireJson(cle, v) { try { localStorage.setItem(cle, JSON.stringify(v)); } catch (e) { /* mémoire refusée : la fenêtre marche quand même */ } }
  function fenetresVivantes() {
    var v = lireJson(CLE_FENETRES), r = {};
    Object.keys(v).forEach(function (k) { if (Date.now() - Number(v[k]) < VIVANTE) r[k] = true; });
    return r;
  }
  function signeDeVie(cle, vivant) {
    var v = lireJson(CLE_FENETRES);
    Object.keys(v).forEach(function (k) { if (Date.now() - Number(v[k]) >= VIVANTE) delete v[k]; });
    if (vivant) v[cle] = Date.now(); else delete v[cle];
    ecrireJson(CLE_FENETRES, v);
  }

  function detacher(d, type) {
    var cle = cleFenetre(d.id, type);
    var adresse = window.location.pathname + '?disposition=' + encodeURIComponent(d.id) + '&module=' + encodeURIComponent(type);
    var w = window.open(adresse, 'atelier-' + d.id + '-' + type, 'popup=yes,width=600,height=820');
    if (!w) { retour('disposition', 'Le navigateur a bloqué la nouvelle fenêtre. Autorise les fenêtres surgissantes (« pop-up ») pour ce site, puis recommence.', 'erreur'); afficher(); return; }
    signeDeVie(cle, true);
    afficher();
  }

  function ramener(d, type) {
    var cle = cleFenetre(d.id, type);
    signeDeVie(cle, false);
    ecrireJson(CLE_RAMENER, { cle: cle, a: Date.now() });
    afficher();
  }

  // Redessine si une fenêtre détachée s'est ouverte ou fermée depuis le dernier affichage.
  function surveillerFenetres() {
    if (fenetre) return;
    var v = Object.keys(fenetresVivantes()).sort().join('|');
    if (v === vivantesAffichees) return;
    if (saisieEnCours()) affichageEnAttente = true; else afficher();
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

  // ---------- La fiche d'une tâche ----------

  function ficheDe(tache) { return donnees ? donnees.fiches.filter(function (f) { return f.tache === tache; })[0] : null; }
  function dejaLancee(t) { return !!lancementsDemandes[t.tache] || donnees.lancements.some(function (l) { return l.tache === t.tache; }); }

  function brouillonFiche(t) {
    if (!brouillonsFiches[t.tache]) {
      var f = ficheDe(t.tache), ligne = { tache: t.tache, produit: t.produit || '' };
      try { ligne = P.lireLigneTache(donnees.tachesMd, t.tache); } catch (e) { /* tâche en double : le formulaire le dira */ }
      brouillonsFiches[t.tache] = { texte: f ? f.texte : '', nom: ligne.tache, produit: ligne.produit, ligne: ligne };
    }
    return brouillonsFiches[t.tache];
  }

  // Écrit plusieurs fichiers en un seul enregistrement sur la branche principale, par les appels « Git » de GitHub :
  // un arbre (la liste des fichiers changés), un enregistrement, puis la branche avancée sur cet enregistrement.
  // GitHub refuse d'avancer la branche si elle a bougé entre-temps : on recommence alors une fois, en relisant tout.
  // preparer(lire) reçoit une fonction qui lit un fichier à cette version, et rend la liste { chemin, contenu }.
  function enregistrerPlusieurs(preparer, message) {
    function essai(n) {
      var base, fichiers;
      return ecrire('GET', racineApi() + '/git/ref/heads/' + BRANCHE_PRINCIPALE).then(function (r) {
        base = r.object.sha;
        return ecrire('GET', racineApi() + '/git/commits/' + base);
      }).then(function (c) {
        var lire = function (chemin) {
          return ecrire('GET', cheminFichier(chemin) + '?ref=' + base, null, true).then(function (f) { return f ? P.depuisBase64(f.content) : null; });
        };
        return Promise.resolve(preparer(lire)).then(function (liste) {
          fichiers = liste;
          return ecrire('POST', racineApi() + '/git/trees', { base_tree: c.tree.sha,
            tree: liste.map(function (f) { return { path: f.chemin, mode: '100644', type: 'blob', content: f.contenu }; }) });
        });
      }).then(function (arbre) {
        return ecrire('POST', racineApi() + '/git/commits', { message: message, tree: arbre.sha, parents: [base] });
      }).then(function (enregistrement) {
        return ecrire('PATCH', racineApi() + '/git/refs/heads/' + BRANCHE_PRINCIPALE, { sha: enregistrement.sha, force: false }).catch(function (e) {
          if (e.status === 422 || e.status === 409) e.code = 'bouge';
          throw e;
        });
      }).then(function () { return fichiers; }, function (e) {
        if (n === 0 && e.code === 'bouge') return essai(1);
        if (e.code === 'bouge') e.message = 'La branche principale a bougé pendant l\'enregistrement : rien n\'a été écrit. Réessaie.';
        throw e;
      });
    }
    return essai(0);
  }

  // Crée la fiche si elle n'existe pas encore, pour qu'une session la trouve avant ses pièces jointes.
  // Rend la fiche (celle déjà là, ou la nouvelle).
  function assurerFiche(t, texte) {
    var f = ficheDe(t.tache);
    var nom = f ? f.nom : P.nomFiche(t.tache, donnees.nomsFiches);
    var chemin = DOSSIER_FICHES + '/' + nom + '.md';
    var dossierPieces = DOSSIER_FICHES + '/' + nom;
    if (f && texte === null) return Promise.resolve(f);
    return modifierFichier(chemin, BRANCHE_PRINCIPALE, function (md) {
      if (!f && md !== null) throw erreurCode('Une fiche « ' + chemin + ' » est apparue sur GitHub entre-temps.', 'change');
      if (f && (md === null || P.lireFiche(md).tache !== t.tache)) throw erreurCode('La fiche a changé sur GitHub.', 'change');
      return P.ecrireFiche(md, { tache: t.tache, texte: texte === null ? '' : texte, dossier: dossierPieces });
    }, (f ? 'Fiche de la tâche « ' : 'Nouvelle fiche pour la tâche « ') + t.tache + ' » (depuis l\'application)', f ? f.sha : null).then(function (r) {
      var lu = P.lireFiche(r.contenu);
      var nouvelle = { nom: nom, chemin: chemin, dossier: dossierPieces, sha: r.sha, tache: lu.tache, texte: lu.texte, pieces: f ? f.pieces : [] };
      donnees.fiches = donnees.fiches.filter(function (x) { return x !== f; }).concat([nouvelle]);
      if (donnees.nomsFiches.indexOf(nom) < 0) donnees.nomsFiches.push(nom);
      textesFiches[r.sha] = Promise.resolve(r.contenu);
      return nouvelle;
    });
  }

  function apresLancementFiche(t) {
    return dejaLancee(t) ? ' Une session déjà lancée a lu la fiche à son démarrage : dis-lui ce qui a changé, dans sa conversation.' : '';
  }

  function enregistrerTexteFiche(t) {
    var cle = 'fiche-texte';
    var b = brouillonFiche(t);
    envois[cle] = true; delete retours[cle]; afficher();
    assurerFiche(t, b.texte).then(function (f) {
      b.texte = f.texte;
      retour(cle, 'Fiche enregistrée dans ' + f.chemin + ', sur la branche principale.' + apresLancementFiche(t), 'ok');
    }).catch(function (e) {
      retour(cle, e.code === 'change'
        ? 'La fiche a changé sur GitHub depuis que tu l\'as ouverte : rien n\'a été écrit. Ton texte est gardé ; « Reprendre la version de GitHub » le remplace par celle-ci.'
        : (e.message || 'L\'écriture a échoué.') + ' Ton texte est gardé.', 'erreur');
    }).then(function () {
      delete envois[cle];
      afficher();
      charger(true);
    });
  }

  function lireOctets(blob) {
    if (blob.arrayBuffer) return blob.arrayBuffer().then(function (a) { return new Uint8Array(a); });
    return new Promise(function (ok, ko) {
      var l = new FileReader();
      l.onload = function () { ok(new Uint8Array(l.result)); };
      l.onerror = function () { ko(l.error); };
      l.readAsArrayBuffer(blob);
    });
  }

  function ouvrirImage(blob) {
    return new Promise(function (ok, ko) {
      var adresse = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(adresse); ok(img); };
      img.onerror = function () { URL.revokeObjectURL(adresse); ko(new Error('illisible')); };
      img.src = adresse;
    });
  }

  function dessiner(img, largeur, hauteur, fondBlanc) {
    var c = document.createElement('canvas');
    c.width = largeur; c.height = hauteur;
    var ctx = c.getContext('2d');
    if (fondBlanc) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, largeur, hauteur); }
    ctx.drawImage(img, 0, 0, largeur, hauteur);
    return c;
  }

  function versBlob(canvas, type) {
    return new Promise(function (ok, ko) {
      canvas.toBlob(function (b) { if (b) ok(b); else ko(new Error('conversion impossible')); }, type, 0.85);
    });
  }

  // Prépare une pièce jointe : ses octets, son nom, et ce qui lui a été fait.
  // Une photo trop grande, ou dans un format que Claude ne lit pas (comme le HEIC d'un iPhone), est réduite à 2 576 px
  // et convertie en JPEG. Une capture d'écran en PNG reste en PNG. La conversion retire aussi la position GPS de la photo.
  function preparerPiece(fichier) {
    var type = String(fichier.type || '').toLowerCase();
    var tel = function (note) { return lireOctets(fichier).then(function (o) { return { octets: o, nom: fichier.name, note: note || '' }; }); };
    if (!/^image\//.test(type) || type === 'image/gif' || type === 'image/svg+xml') {
      if (fichier.size > TAILLE_MAX) return Promise.resolve({ trop: fichier.size, nom: fichier.name });
      return tel();
    }
    return ouvrirImage(fichier).then(function (img) {
      var l = img.naturalWidth, hh = img.naturalHeight, grand = Math.max(l, hh);
      if (grand <= COTE_MAX && IMAGES_LUES.indexOf(type) >= 0 && fichier.size <= TAILLE_MAX) return tel();
      var k = Math.min(1, COTE_MAX / grand);
      var nl = Math.max(1, Math.round(l * k)), nh = Math.max(1, Math.round(hh * k));
      var png = type === 'image/png';
      var base = String(fichier.name || 'photo').replace(/\.[A-Za-z0-9]{1,8}$/, '');
      return versBlob(dessiner(img, nl, nh, !png), png ? 'image/png' : 'image/jpeg').then(function (b) {
        // Un PNG encore trop lourd (une photo enregistrée en PNG) passe en JPEG.
        if (png && b.size > TAILLE_MAX) { png = false; return versBlob(dessiner(img, nl, nh, true), 'image/jpeg'); }
        return b;
      }).then(function (b) {
        if (b.size > TAILLE_MAX) return { trop: b.size, nom: fichier.name };
        return lireOctets(b).then(function (o) {
          return { octets: o, nom: base + (png ? '.png' : '.jpg'), note: (k < 1 ? 'réduite à ' + nl + ' × ' + nh + ' px' : 'convertie') + (png ? '' : ', en JPEG') };
        });
      });
    }, function () {
      // Ce navigateur ne sait pas ouvrir ce format : la pièce part telle quelle, si elle n'est pas trop lourde.
      if (fichier.size > TAILLE_MAX) return { trop: fichier.size, nom: fichier.name };
      return tel('envoyée telle quelle : ce navigateur ne sait pas ouvrir ce format');
    });
  }

  function messageTrop(nom, taille) {
    return '« ' + nom + ' » pèse ' + P.tailleLisible(taille) + ' : la limite est de ' + P.tailleLisible(TAILLE_MAX) + ' par pièce jointe. ' +
      'Garde-le sur ton ordinateur et écris dans le texte de la fiche où il se trouve : une session ouverte sur le PC pourra le lire.';
  }

  // Ajoute des pièces jointes, une par une : chacune est un enregistrement sur la branche principale.
  function ajouterPieces(t, liste) {
    var cle = 'fiche-pieces';
    var fichiers = Array.prototype.slice.call(liste || []);
    if (!fichiers.length || envois[cle]) return;
    var faites = [], refus = [];
    envois[cle] = true; delete retours[cle]; progression = 'Préparation…'; afficher();
    var suite = assurerFiche(t, null);
    fichiers.forEach(function (fichier, n) {
      suite = suite.then(function (f) {
        progression = 'Envoi ' + (n + 1) + ' sur ' + fichiers.length + ' : ' + fichier.name + '…';
        afficher();
        return preparerPiece(fichier).then(function (p) {
          if (p.trop) { refus.push(messageTrop(p.nom, p.trop)); return; }
          var nom = P.nomPiece(p.nom, f.pieces.map(function (x) { return x.nom; }));
          var chemin = f.dossier + '/' + nom;
          return ecrire('PUT', cheminFichier(chemin), {
            message: 'Pièce jointe « ' + nom + ' » pour la tâche « ' + t.tache + ' » (depuis l\'application)',
            content: P.octetsVersBase64(p.octets), branch: BRANCHE_PRINCIPALE
          }).then(function (r) {
            f.pieces.push({ nom: nom, chemin: chemin, sha: r && r.content ? r.content.sha : '', taille: p.octets.length });
            faites.push(nom + (p.note ? ' (' + p.note + ')' : ''));
          });
        }).catch(function (e) {
          refus.push('« ' + fichier.name + ' » : ' + (e.status === 422 ? 'un fichier de ce nom est apparu sur GitHub entre-temps. Réessaie.' : (e.message || 'l\'envoi a échoué.')));
        }).then(function () { return f; });
      });
    });
    suite.catch(function (e) {
      refus.push(e.code === 'change' ? 'La fiche a changé sur GitHub entre-temps : rien n\'a été envoyé. Réessaie après la relecture.' : (e.message || 'La fiche n\'a pas pu être créée.'));
    }).then(function () {
      var texte = (faites.length ? 'Ajoutée' + (faites.length > 1 ? 's' : '') + ' sur la branche principale : ' + faites.join(', ') + '.' + apresLancementFiche(t) : '') +
        (refus.length ? (faites.length ? ' ' : '') + refus.join(' ') : '');
      retour(cle, texte, refus.length ? 'erreur' : 'ok');
      delete envois[cle]; progression = '';
      afficher();
      charger(true);
    });
  }

  // Retire une pièce jointe : le fichier est supprimé de la branche principale. Git garde l'ancienne version dans l'historique.
  function retirerPiece(t, piece) {
    var cle = 'fiche-pieces';
    envois[cle] = true; delete retours[cle]; afficher();
    ecrire('DELETE', cheminFichier(piece.chemin), {
      message: 'Pièce jointe « ' + piece.nom + ' » retirée de la tâche « ' + t.tache + ' » (depuis l\'application)', sha: piece.sha, branch: BRANCHE_PRINCIPALE
    }).then(function () {
      var f = ficheDe(t.tache);
      if (f) f.pieces = f.pieces.filter(function (x) { return x.chemin !== piece.chemin; });
      retour(cle, '« ' + piece.nom + ' » est retirée. L\'historique du dépôt garde son ancienne version.' + apresLancementFiche(t), 'ok');
    }).catch(function (e) {
      var texte = e.message || 'Le retrait a échoué.';
      if (e.status === 409 || e.status === 422) texte = '« ' + piece.nom + ' » a changé sur GitHub entre-temps : rien n\'a été retiré. La fiche va être relue.';
      else if (e.status === 404) texte = '« ' + piece.nom + ' » n\'est plus sur GitHub : elle a déjà été retirée.';
      retour(cle, texte, 'erreur');
    }).then(function () {
      delete envois[cle]; retraitOuvert = null;
      afficher();
      charger(true);
    });
  }

  // Change le nom et le « Produit » d'une tâche. Le nom ne change que si la tâche n'a jamais été lancée :
  // pilotage/lancements.md la désigne par son nom, et le renommer couperait ce lien.
  // Si la tâche a une fiche, sa ligne « Tâche » suit, dans le même enregistrement.
  function enregistrerTache(t) {
    var cle = 'fiche-tache';
    var b = brouillonFiche(t);
    var nouveau = { tache: b.nom.trim(), produit: b.produit.trim() };
    var renomme = nouveau.tache !== b.ligne.tache;
    if (!renomme && nouveau.produit === b.ligne.produit) { retour(cle, 'Rien n\'a changé.', 'erreur'); afficher(); return; }
    if (renomme && dejaLancee(t)) { retour(cle, 'Cette tâche a déjà été lancée : son nom ne change plus. Le produit, oui.', 'erreur'); afficher(); return; }
    var nomFinal = P.texteSimple(nouveau.tache);
    var f = renomme ? ficheDe(t.tache) : null;
    var message = 'Tâche « ' + t.tache + ' » ' + (renomme ? 'renommée « ' + nomFinal + ' »' : ': produit changé') + ' (depuis l\'application)';
    var transformer = function (md) {
      if (md === null) throw erreurCode('Le fichier pilotage/taches.md est introuvable.', 'absent');
      return P.modifierLigneTache(md, t.tache, b.ligne, nouveau);
    };
    envois[cle] = true; delete retours[cle]; afficher();
    var ecriture = f
      ? enregistrerPlusieurs(function (lire) {
        return Promise.all([lire('pilotage/taches.md'), lire(f.chemin)]).then(function (c) {
          if (c[1] === null || P.lireFiche(c[1]).tache !== t.tache) throw erreurCode('La fiche a changé sur GitHub.', 'change');
          return [{ chemin: 'pilotage/taches.md', contenu: transformer(c[0]) },
            { chemin: f.chemin, contenu: P.ecrireFiche(c[1], { tache: nomFinal, texte: null, dossier: f.dossier }) }];
        });
      }, message).then(function (liste) { return { contenu: liste[0].contenu }; })
      : modifierFichier('pilotage/taches.md', BRANCHE_PRINCIPALE, transformer, message);
    ecriture.then(function (r) {
      donnees.taches = P.lireTaches(r.contenu);
      donnees.tachesMd = r.contenu;
      if (f) f.tache = nomFinal;
      delete brouillonsFiches[t.tache];
      if (renomme) {
        brouillonsFiches[nomFinal] = { texte: b.texte, nom: nouveau.tache, produit: nouveau.produit, ligne: nouveau };
        ficheOuverte = nomFinal;
      } else {
        b.ligne = nouveau;
        brouillonsFiches[t.tache] = b;
      }
      retour(cle, renomme ? 'La tâche s\'appelle maintenant « ' + nomFinal + ' »' + (f ? ', et sa fiche a suivi.' : '.') : 'Le produit est enregistré.', 'ok');
    }).catch(function (e) {
      retour(cle, e.code === 'change' ? 'La tâche ou sa fiche a changé sur GitHub depuis l\'affichage : rien n\'a été écrit. Elle va être relue.' : (e.message || 'L\'écriture a échoué.'), 'erreur');
      if (e.code === 'change') delete brouillonsFiches[t.tache];
    }).then(function () {
      delete envois[cle];
      afficher();
      charger(true);
    });
  }

  // Lit le dossier des fiches en un appel : la liste de tous ses fichiers, avec leur empreinte et leur taille.
  function chargerFiches(listePilotage) {
    var dossierFiches = (listePilotage || []).filter(function (f) { return f.type === 'dir' && f.name === 'fiches'; })[0];
    if (!dossierFiches) return Promise.resolve({ fiches: [], noms: [] });
    if (!arbres[dossierFiches.sha]) {
      arbres[dossierFiches.sha] = appel(racineApi() + '/git/trees/' + dossierFiches.sha + '?recursive=1', false).then(function (r) {
        return r && r.tree ? r.tree : [];
      }, function (e) { delete arbres[dossierFiches.sha]; throw e; });
    }
    return arbres[dossierFiches.sha].then(function (entrees) {
      var fiches = [], pieces = {}, noms = [];
      entrees.forEach(function (e) {
        var morceaux = e.path.split('/');
        if (morceaux.length === 1 && e.type === 'tree') noms.push(e.path);
        else if (morceaux.length === 1 && e.type === 'blob' && /\.md$/.test(e.path)) {
          var nom = e.path.slice(0, -3);
          noms.push(nom);
          fiches.push({ nom: nom, chemin: DOSSIER_FICHES + '/' + e.path, dossier: DOSSIER_FICHES + '/' + nom, sha: e.sha });
        } else if (morceaux.length === 2 && e.type === 'blob') {
          (pieces[morceaux[0]] = pieces[morceaux[0]] || []).push({ nom: morceaux[1], chemin: DOSSIER_FICHES + '/' + e.path, sha: e.sha, taille: e.size || 0 });
        }
      });
      return Promise.all(fiches.map(function (f) {
        if (!textesFiches[f.sha]) {
          textesFiches[f.sha] = fichier(f.chemin, BRANCHE_PRINCIPALE).then(null, function (e) { delete textesFiches[f.sha]; throw e; });
        }
        return textesFiches[f.sha].then(function (md) {
          var lu = P.lireFiche(md || '');
          f.tache = lu.tache; f.texte = lu.texte;
          f.pieces = (pieces[f.nom] || []).sort(function (x, y) { return x.nom < y.nom ? -1 : 1; });
        });
      })).then(function () {
        return { fiches: fiches.filter(function (f) { return f.tache; }), noms: noms.filter(function (n, i) { return noms.indexOf(n) === i; }) };
      });
    });
  }

  // L'aperçu d'une image du dépôt privé : lu avec le jeton, puis montré par une adresse locale au navigateur.
  function apercu(piece) {
    var img = h('img', { classe: 'apercu', alt: '' });
    if (!apercus[piece.sha]) {
      apercus[piece.sha] = fetch('https://api.github.com' + cheminContenu(piece.chemin, BRANCHE_PRINCIPALE), {
        headers: { 'Accept': 'application/vnd.github.raw+json', 'Authorization': 'Bearer ' + jetonLecture(), 'X-GitHub-Api-Version': '2022-11-28' }
      }).then(function (r) { return r.ok ? r.blob() : null; }).then(function (b) { return b ? URL.createObjectURL(b) : ''; }, function () { delete apercus[piece.sha]; return ''; });
    }
    apercus[piece.sha].then(function (adresse) { if (adresse) img.src = adresse; else img.classList.add('absent'); });
    return img;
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

    var d = { taches: [], tachesMd: '', decisions: [], idees: [], sessions: [], fusions: [], passations: [], lecons: [], profils: [], lancements: [], fiches: [], nomsFiches: [], derniere: null, a: Date.now() };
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
          var etat = P.lireEtat(r[2], b);
          if (etat) d.sessions.push(etat); // un fichier d'état illisible est ignoré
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
      fichier('pilotage/lancements.md', BRANCHE_PRINCIPALE),
      dossier('pilotage', BRANCHE_PRINCIPALE)
    ]).then(function (r) {
      if (r[0] === null) throw new Error('Dépôt introuvable. Vérifie son nom et les droits du jeton dans les réglages.');
      var branches = r[0].map(function (b) { return b.name; });
      d.empreinte = empreinteDe(r[0], r[2]);
      d.tachesMd = r[1] || '';
      d.taches = P.lireTaches(d.tachesMd);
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
      // La branche principale d'abord, puis les autres. Les fiches ne sont lues que sur la branche principale.
      return Promise.all([
        parBranche(BRANCHE_PRINCIPALE).then(function () {
          return Promise.all(branches.filter(function (b) { return b !== BRANCHE_PRINCIPALE; }).map(parBranche));
        }),
        chargerFiches(r[7]).then(function (f) { d.fiches = f.fiches; d.nomsFiches = f.noms; })
      ]);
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
    if (glisser) return true;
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
      // L'adresse vient du fichier d'état. Sur le PC, elle n'existe que si la session est reliée par Remote Control.
      s.adresse ? h('a', { classe: 'lien-bouton', href: s.adresse, target: '_blank', rel: 'noopener',
        title: s.lieu === 'pc' ? 'La session du PC, reliée par Remote Control' : 'La session dans le nuage',
        clic: function (ev) { ev.preventDefault(); ouvrirDansClaude(s.adresse); } }, 'Ouvrir dans Claude') : null,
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
            peutEcrire() ? choixEtat(t) : null, blocFiche(t), blocLancement(t));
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
    if (t.etat !== 'fait') parties.push(blocPC(t));
    return parties.length ? h('div', { classe: 'bloc-lancement' }, parties) : null;
  }

  // « Lancer sur le PC… » : montre la demande à coller dans l'application de bureau, et la copie.
  // Aucune page ne peut démarrer une session sur le PC : ni l'application de bureau ni Remote Control n'offrent d'adresse pour cela.
  // Rien n'est écrit, donc le bouton est là aussi sans jeton d'écriture.
  function blocPC(t) {
    if (pcOuvert !== t.tache) {
      return h('button', { classe: 'bouton petit', type: 'button', clic: function () { pcOuvert = t.tache; delete retours.pc; afficher(); } }, 'Lancer sur le PC…');
    }
    var texte = P.demandePC(t.tache);
    var zone = h('textarea', { id: 'demande-pc', classe: 'demande-pc', readonly: true, rows: 9, 'aria-label': 'Demande à coller dans la session du PC' });
    zone.value = texte;
    return h('div', { classe: 'confirmation lancement pc' },
      h('label', { for: 'demande-pc' }, 'La demande pour une session sur le PC'),
      h('ol', { classe: 'etapes' },
        h('li', {}, 'Sur le PC : application de bureau, onglet Code, dossier du dépôt, case « Worktree » cochée.'),
        h('li', {}, 'Depuis le téléphone : claude.ai/code, si le PC est allumé et l\'accepte (Remote Control).')),
      zone,
      h('p', { classe: 'discret' }, 'Rien n\'est écrit sur GitHub. La session apparaîtra dans « Sessions » après son premier tour.'),
      blocRetour('pc'),
      h('div', { classe: 'rangee' },
        h('button', { classe: 'bouton plein petit', type: 'button', clic: function () { copierDemande(zone); } }, 'Copier la demande'),
        lienExterne('https://claude.ai/code', 'claude.ai/code', 'bouton petit'),
        h('button', { classe: 'bouton petit', type: 'button', clic: function () { pcOuvert = null; delete retours.pc; afficher(); } }, 'Fermer')));
  }

  // Copie la demande. Si le navigateur refuse, le texte reste sélectionné pour une copie à la main.
  function copierDemande(zone) {
    var texte = zone.value;
    // L'affichage redessine la page : on sélectionne le nouveau champ, pas l'ancien.
    var refus = function () {
      retour('pc', 'Le navigateur a refusé la copie. Le texte est sélectionné : copie-le à la main.', 'erreur');
      afficher();
      var z = document.getElementById('demande-pc');
      if (z) { z.focus(); z.select(); }
    };
    if (!navigator.clipboard || !navigator.clipboard.writeText) { refus(); return; }
    navigator.clipboard.writeText(texte).then(function () {
      retour('pc', 'Demande copiée. Colle-la dans une nouvelle session de l\'application de bureau.', 'ok');
      afficher();
    }, refus);
  }

  // Sous chaque tâche : la pastille de sa fiche, et « Préciser… » qui l'ouvre.
  function blocFiche(t) {
    var f = ficheDe(t.tache);
    if (!f && !peutEcrire()) return null;
    var n = f ? f.pieces.length : 0;
    return h('div', { classe: 'bloc-fiche' },
      f ? h('span', { classe: 'pastille bleu' }, 'Fiche' + (n ? ' · ' + n + (n > 1 ? ' pièces' : ' pièce') : '')) : null,
      h('button', { classe: 'bouton petit', type: 'button', clic: function () { ouvrirFiche(t); } }, peutEcrire() ? 'Préciser…' : 'Voir la fiche'));
  }

  function ouvrirFiche(t) {
    ficheOuverte = t.tache; retraitOuvert = null;
    aller('taches');
  }

  function fermerFiche() { ficheOuverte = null; retraitOuvert = null; aller('taches'); }

  // La fiche d'une tâche : le texte pour la session, les pièces jointes, et la ligne de la tâche.
  function vueFiche(t) {
    var f = ficheDe(t.tache);
    var ecrit = peutEcrire();
    return [
      h('div', {}, h('button', { classe: 'lien-bouton', type: 'button', clic: fermerFiche }, 'Retour à la liste des tâches')),
      entete(t.tache, 'Fiche de la tâche · ' + (f ? f.chemin + ', sur la branche principale' : 'pas encore écrite')),
      h('p', { classe: 'discret' }, 'Une session lancée pour cette tâche lit la fiche et toutes ses pièces jointes à son démarrage, dans le nuage comme sur le PC.' +
        (dejaLancee(t) ? ' Une session déjà lancée ne voit pas un changement fait après : dis-le-lui dans sa conversation.' : '')),
      ecrit ? carteTexteFiche(t, f) : carte('Ce que la session doit savoir', '', f && f.texte ? h('p', { classe: 'libre' }, f.texte) : null, 'Aucun texte.'),
      cartePieces(t, f),
      ecrit ? carteLigneTache(t) : null
    ];
  }

  function carteTexteFiche(t, f) {
    var cle = 'fiche-texte';
    var b = brouillonFiche(t);
    var envoi = !!envois[cle];
    var change = (f ? f.texte : '') !== b.texte;
    return h('section', { classe: 'carte' },
      h('h2', {}, 'Ce que la session doit savoir'),
      h('div', { classe: 'champ' },
        h('label', { for: 'fiche-texte' }, 'Tes précisions : le but, ce qui compte, ce qu\'il faut éviter, où trouver le reste'),
        h('textarea', { id: 'fiche-texte', rows: '8', disabled: envoi, 'sur:input': function (ev) { b.texte = ev.target.value; } }, b.texte)),
      blocRetour(cle),
      h('div', { classe: 'rangee' },
        h('button', { classe: 'bouton plein', type: 'button', disabled: envoi, clic: function () { enregistrerTexteFiche(t); } }, envoi ? 'Envoi…' : 'Enregistrer le texte'),
        change && f ? h('button', { classe: 'bouton', type: 'button', disabled: envoi, clic: function () { b.texte = f.texte; delete retours[cle]; afficher(); } }, 'Reprendre la version de GitHub') : null),
      h('p', { classe: 'discret' }, 'S\'écrit directement sur la branche principale. Un fichier trop lourd pour le dépôt peut rester sur ton ordinateur : écris ici où il se trouve, une session ouverte sur le PC pourra le lire.'));
  }

  function estImage(nom) { return /\.(png|jpe?g|gif|webp)$/i.test(nom); }

  function cartePieces(t, f) {
    var cle = 'fiche-pieces';
    var envoi = !!envois[cle];
    var ecrit = peutEcrire();
    var pieces = f ? f.pieces : [];
    var lien = function (p) { return 'https://github.com/' + reglages.proprietaire + '/' + reglages.depot + '/blob/' + BRANCHE_PRINCIPALE + '/' + p.chemin.split('/').map(encodeURIComponent).join('/'); };
    var lignes = pieces.map(function (p) {
      var confirme = retraitOuvert === p.chemin;
      return h('div', { classe: 'ligne piece' + (confirme ? ' alerte' : '') },
        estImage(p.nom) ? apercu(p) : h('span', { classe: 'apercu fichier', 'aria-hidden': 'true' }, (p.nom.split('.').pop() || '').slice(0, 4).toUpperCase()),
        h('div', { classe: 'corps' }, h('div', { classe: 'nom' }, p.nom), h('div', { classe: 'detail' }, P.tailleLisible(p.taille))),
        lienExterne(lien(p), 'Ouvrir sur GitHub'),
        ecrit && !confirme ? h('button', { classe: 'bouton petit', type: 'button', disabled: envoi, clic: function () { retraitOuvert = p.chemin; delete retours[cle]; afficher(); } }, 'Retirer…') : null,
        confirme ? h('div', { classe: 'rangee confirmer-retrait' },
          h('span', {}, 'Retirer « ' + p.nom + ' » de la fiche ?'),
          h('button', { classe: 'bouton plein petit', type: 'button', disabled: envoi, clic: function () { retirerPiece(t, p); } }, envoi ? 'Retrait…' : 'Oui, retirer'),
          h('button', { classe: 'bouton petit', type: 'button', disabled: envoi, clic: function () { retraitOuvert = null; afficher(); } }, 'Annuler')) : null);
    });
    var choisir = function (id, texte, attributs) {
      var a = { id: id, type: 'file', classe: 'cache', disabled: envoi, 'sur:change': function (ev) { var l = ev.target.files; ajouterPieces(t, l); ev.target.value = ''; } };
      Object.keys(attributs).forEach(function (k) { a[k] = attributs[k]; });
      return h('label', { classe: 'bouton' + (envoi ? ' inactif' : ''), for: id }, texte, h('input', a));
    };
    var tactile = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    return h('section', { classe: 'carte' },
      h('h2', {}, 'Pièces jointes' + (pieces.length ? ' · ' + pieces.length : '')),
      progression && envoi ? h('div', { classe: 'detail', role: 'status' }, h('span', { classe: 'pastille ambre' }, progression)) : null,
      blocRetour(cle),
      lignes.length ? lignes : h('p', { classe: 'vide' }, 'Aucune pièce jointe.'),
      ecrit ? [
        h('div', { classe: 'rangee' },
          choisir('fiche-fichiers', 'Ajouter des fichiers', { multiple: true }),
          tactile ? choisir('fiche-photo', 'Prendre une photo', { accept: 'image/*', capture: 'environment' }) : null),
        h('p', { classe: 'discret' }, P.tailleLisible(TAILLE_MAX) + ' au plus par fichier. Les photos sont réduites à ' + COTE_MAX + ' px et converties en JPEG : Claude n\'y perd rien. ' +
          'La session lit les images, les PDF, le texte, et Word, Excel ou PowerPoint par une commande.')
      ] : null);
  }

  function carteLigneTache(t) {
    var cle = 'fiche-tache';
    var b = brouillonFiche(t);
    var envoi = !!envois[cle];
    var lancee = dejaLancee(t);
    return h('section', { classe: 'carte' },
      h('h2', {}, 'La tâche, dans pilotage/taches.md'),
      h('div', { classe: 'champ' },
        h('label', { for: 'fiche-nom' }, 'Nom de la tâche'),
        h('input', { id: 'fiche-nom', type: 'text', value: b.nom, disabled: envoi || lancee, autocomplete: 'off', 'sur:input': function (ev) { b.nom = ev.target.value; } }),
        h('p', { classe: 'discret' }, lancee ? 'Cette tâche a déjà été lancée : son nom ne change plus, pour garder le lien avec ses sessions dans pilotage/lancements.md.'
          : 'Tant que la tâche n\'a jamais été lancée, son nom peut changer. Sa fiche suit.')),
      h('div', { classe: 'champ' },
        h('label', { for: 'fiche-produit' }, 'Produit (ce que la tâche doit livrer)'),
        h('input', { id: 'fiche-produit', type: 'text', value: b.produit, disabled: envoi, autocomplete: 'off', 'sur:input': function (ev) { b.produit = ev.target.value; } })),
      blocRetour(cle),
      h('div', {}, h('button', { classe: 'bouton plein', type: 'button', disabled: envoi, clic: function () { enregistrerTache(t); } }, envoi ? 'Envoi…' : 'Enregistrer la tâche')));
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

  // ---------- Le contenu de chaque module, partagé avec les rubriques ----------

  function compteurs() {
    var attente = enAttente();
    var compteur = function (nom, valeur, alerte) {
      return h('div', { classe: 'compteur' + (alerte ? ' alerte' : '') }, h('div', { classe: 'nom' }, nom), h('div', { classe: 'valeur' }, String(valeur)));
    };
    return h('div', { classe: 'rangee' },
      compteur('Tâches en cours', donnees.taches.filter(function (t) { return t.etat === 'en_cours'; }).length),
      compteur('Attend ta réponse', attente.length, attente.length > 0),
      compteur('Sessions récentes', donnees.sessions.filter(recente).length),
      compteur('Fusions à relire', donnees.fusions.length, donnees.fusions.length > 0));
  }

  function vide(texte) { return h('p', { classe: 'vide' }, texte); }

  function contenuDecider() {
    var attente = enAttente(), n = enReflexion().length;
    if (!attente.length && !n) return vide('Aucune question en attente.');
    return attente.map(ligneDecision).concat(n ? [h('p', { classe: 'discret' },
      n + (n > 1 ? ' questions gardées' : ' question gardée') + ' en réflexion, dans « À décider ».')] : []);
  }

  function contenuDerniere() {
    return donnees.derniere ? [h('p', { classe: 'discret' }, donnees.passations[0].nom), texteMarkdown(donnees.derniere)] : vide('Aucune note de passation pour l\'instant.');
  }

  function lignesPassations() {
    if (!donnees.passations.length) return vide('Aucune note.');
    return donnees.passations.map(function (p) {
      return h('div', { classe: 'ligne' }, h('div', { classe: 'corps' }, h('div', { classe: 'nom' }, p.nom), h('div', { classe: 'detail' }, 'Branche ' + p.branche)), lienExterne(p.url, 'Ouvrir sur GitHub'));
    });
  }

  function lignesLecons() {
    if (!donnees.lecons.length) return vide('Aucune leçon pour l\'instant.');
    return donnees.lecons.map(function (l) {
      return h('div', { classe: 'ligne' }, h('div', { classe: 'corps' }, h('div', { classe: 'nom' }, l.nom)), lienExterne(l.url, 'Ouvrir sur GitHub'));
    });
  }

  function lignesIdees() {
    var liste = donnees.idees.slice().reverse();
    if (!liste.length) return vide('Aucune idée notée pour l\'instant.');
    return liste.map(function (i) {
      return h('div', { classe: 'ligne' }, h('div', { classe: 'corps' }, h('div', { classe: 'libre' }, i.texte), i.date ? h('div', { classe: 'detail' }, i.date) : null));
    });
  }

  // « Noter une idée » : un seul brouillon, partagé par le module et la rubrique Idées.
  function formulaireIdee() {
    var cle = 'idee';
    var envoi = !!envois[cle];
    if (!peutEcrire()) return h('p', {}, 'Pour noter une idée d\'ici, ajoute un jeton d\'écriture dans les réglages.');
    return [
      h('div', { classe: 'champ' },
        h('label', { for: 'idee' }, 'Ton idée'),
        h('textarea', { id: 'idee', rows: '3', disabled: envoi, 'sur:input': function (ev) { brouillonIdee = ev.target.value; } }, brouillonIdee)),
      blocRetour(cle),
      h('div', {}, h('button', { classe: 'bouton plein', type: 'button', disabled: envoi, clic: noterIdee }, envoi ? 'Envoi…' : 'Noter l\'idée'))
    ];
  }

  function contenuModule(type) {
    if (type === 'compteurs') return compteurs();
    if (type === 'decider') return contenuDecider();
    if (type === 'sessions') { var r = donnees.sessions.filter(recente); return r.length ? r.map(ligneSession) : vide('Aucune session depuis deux jours.'); }
    if (type === 'taches') return donnees.taches.length ? [blocRetour('taches'), blocRetour('lancement'), tableauTaches()] : vide('Le fichier pilotage/taches.md est vide ou introuvable.');
    if (type === 'fusions') return listeAvecRetour('fusions', donnees.fusions.map(ligneFusion), 'Aucune fusion ouverte.');
    if (type === 'passation') return contenuDerniere();
    if (type === 'noter') return formulaireIdee();
    if (type === 'idees') return lignesIdees();
    if (type === 'passations') return lignesPassations();
    if (type === 'lecons') return lignesLecons();
    return null;
  }

  // ---------- Le tableau : la disposition active, faite de modules ----------

  function styleModule(m) {
    var t = themeDe(m), morceaux = [];
    if (t.propre) {
      var s = P.surfaces(t.theme, t.lum);
      Object.keys(s).forEach(function (k) { morceaux.push(k + ': ' + s[k]); });
    }
    var g = glisse('m', m.type);
    if (g) morceaux.push(g);
    return morceaux.join('; ') || null;
  }

  function choixListe(id, libelle, valeurs, actuelle, changer) {
    return h('label', { classe: 'reglage', for: id }, h('span', {}, libelle),
      h('select', { id: id, 'sur:change': function (ev) { changer(ev.target.value); } },
        valeurs.map(function (v) { return h('option', { value: v[0], selected: v[0] === actuelle }, v[1]); })));
  }

  // Les réglages d'un module, en mode « Modifier la disposition ».
  function reglagesModule(d, m, i) {
    var nom = nomModule(m.type), n = d.modules.length;
    var t = themeDe(m);
    var deplacerVers = function (vers) { modifierDisposition(function (x) { x.modules = P.deplacer(x.modules, i, vers); }); };
    return h('div', { classe: 'module-reglages' },
      h('div', { classe: 'rangee serree' },
        h('button', { classe: 'bouton petit poignee', type: 'button', 'aria-label': 'Déplacer « ' + nom + ' » en le faisant glisser', title: 'Glisser pour déplacer',
          'sur:pointerdown': function (ev) { commencerGlisser(ev, i); } }, h('span', { 'aria-hidden': 'true', classe: 'points' }), 'Glisser'),
        h('button', { classe: 'bouton petit', type: 'button', disabled: i === 0, 'aria-label': 'Avancer « ' + nom + ' »', clic: function () { deplacerVers(i - 1); } }, 'Avancer'),
        h('button', { classe: 'bouton petit', type: 'button', disabled: i === n - 1, 'aria-label': 'Reculer « ' + nom + ' »', clic: function () { deplacerVers(i + 1); } }, 'Reculer'),
        h('button', { classe: 'bouton petit', type: 'button', 'aria-label': 'Retirer « ' + nom + ' »', clic: function () {
          modifierDisposition(function (x) { x.modules.splice(i, 1); });
        } }, 'Retirer')),
      h('div', { classe: 'rangee serree' },
        choixListe('largeur-' + m.type, 'Largeur', P.LARGEURS, m.largeur, function (v) { modifierDisposition(function () { m.largeur = v; }); }),
        choixListe('hauteur-' + m.type, 'Hauteur', P.HAUTEURS, m.hauteur, function (v) { modifierDisposition(function () { m.hauteur = v; }); }),
        choixListe('theme-' + m.type, 'Thème', P.THEMES_MODULE, m.theme, function (v) {
          modifierDisposition(function () {
            m.theme = v;
            m.lum = v === 'page' ? null : (v === 'sombre' ? reglages.lumSombre : reglages.lumClair);
          });
        })),
      t.propre ? h('label', { classe: 'reglage large', for: 'lum-' + m.type }, h('span', {}, 'Luminosité du module'),
        h('input', { id: 'lum-' + m.type, type: 'range', min: '0', max: '100', step: '1', value: String(t.lum),
          'sur:input': function (ev) {
            m.lum = Number(ev.target.value);
            var s = P.surfaces(m.theme, m.lum), el = ev.target.closest('.module');
            Object.keys(s).forEach(function (k) { el.style.setProperty(k, s[k]); });
          },
          'sur:change': function () { enregistrerDispositions(); } })) : null);
  }

  function blocModule(d, m, i, vivantes) {
    var c = P.moduleConnu(m.type);
    var t = themeDe(m);
    var detache = !fenetre && vivantes[cleFenetre(d.id, m.type)];
    var seul = !!fenetre;
    var actions = [];
    if (c.page) actions.push(h('button', { classe: 'lien-bouton', type: 'button', clic: function () { aller(c.page); } }, seul ? 'Ouvrir en grand ici' : 'Ouvrir en grand'));
    if (seul) actions.push(h('button', { classe: 'lien-bouton', type: 'button', clic: function () { window.close(); } }, 'Ramener dans la fenêtre principale'));
    else if (!detache && !(etroit && etroit.matches)) actions.push(h('button', { classe: 'lien-bouton', type: 'button', clic: function () { detacher(d, m.type); } }, 'Détacher'));
    var corps = detache
      ? h('div', { classe: 'detache-ici' }, h('p', {}, 'Ce module est ouvert dans une autre fenêtre.'),
          h('button', { classe: 'bouton', type: 'button', clic: function () { ramener(d, m.type); } }, 'Ramener ici'))
      : h('div', { classe: 'module-corps' }, contenuModule(m.type));
    return h('section', {
      classe: 'module carte' + (seul ? ' largeur-pleine hauteur-auto' : ' largeur-' + m.largeur + ' hauteur-' + m.hauteur) + (detache ? ' detache' : ''),
      'data-type': m.type, 'data-index': String(i), 'data-theme': t.propre ? t.theme : null, style: styleModule(m),
      'aria-label': c.nom
    },
      h('div', { classe: 'module-tete' }, h('h2', {}, c.nom), actions.length ? h('div', { classe: 'module-actions' }, actions) : null),
      edition && !seul ? reglagesModule(d, m, i) : null,
      corps);
  }

  // Le cadre de la disposition en mode modification : nom, ajout d'un module, nouvelle disposition, suppression.
  function carteDisposition(d) {
    var restants = P.MODULES.filter(function (c) { return !moduleDe(d, c.type); });
    if (!restants.some(function (c) { return c.type === typeAjoute; })) typeAjoute = restants.length ? restants[0].type : '';
    var nom = brouillonNom === null ? d.nom : brouillonNom;
    return h('section', { classe: 'carte reglages-disposition' },
      h('h2', {}, 'La disposition'),
      h('div', { classe: 'rangee' },
        h('div', { classe: 'champ etroit' },
          h('label', { for: 'nom-disposition' }, 'Son nom'),
          h('input', { id: 'nom-disposition', type: 'text', value: nom, maxlength: '60', autocomplete: 'off', 'sur:input': function (ev) { brouillonNom = ev.target.value; } })),
        h('div', { classe: 'bas' }, h('button', { classe: 'bouton', type: 'button', clic: function () {
          var n = (brouillonNom || '').replace(/\s+/g, ' ').trim();
          if (!n) { retour('disposition', 'Le nom ne peut pas être vide.', 'erreur'); afficher(); return; }
          brouillonNom = null;
          modifierDisposition(function (x) { x.nom = n.slice(0, 60); });
        } }, 'Renommer'))),
      restants.length ? h('div', { classe: 'rangee' },
        h('div', { classe: 'champ etroit' },
          h('label', { for: 'ajout-module' }, 'Ajouter un module'),
          h('select', { id: 'ajout-module', classe: 'choix-etat', 'sur:change': function (ev) { typeAjoute = ev.target.value; } },
            restants.map(function (c) { return h('option', { value: c.type, selected: c.type === typeAjoute }, c.nom); }))),
        h('div', { classe: 'bas' }, h('button', { classe: 'bouton plein', type: 'button', clic: function () {
          var type = typeAjoute;
          modifierDisposition(function (x) { x.modules.push(P.nouveauModule(type, type === 'compteurs' || type === 'taches' ? 'pleine' : 'moitie')); });
        } }, 'Ajouter'))) : h('p', { classe: 'discret' }, 'Tous les modules sont déjà dans cette disposition.'),
      h('div', { classe: 'rangee' },
        h('button', { classe: 'bouton', type: 'button', clic: function () {
          var copie = JSON.parse(JSON.stringify(d));
          copie.nom = ('Copie de ' + d.nom).slice(0, 60);
          copie.id = P.idDisposition(copie.nom, dispositions.liste.map(function (x) { return x.id; }));
          dispositions.liste.push(copie);
          enregistrerDispositions();
          brouillonNom = null;
          choisirDisposition(copie.id);
          edition = true; afficher();
        } }, 'Nouvelle disposition, copie de celle-ci'),
        dispositions.liste.length > 1 && !suppressionOuverte ? h('button', { classe: 'bouton', type: 'button', clic: function () { suppressionOuverte = true; afficher(); } }, 'Supprimer cette disposition…') : null),
      suppressionOuverte ? h('div', { classe: 'confirmation' },
        h('p', {}, 'Supprimer la disposition « ' + d.nom + ' » ? Ses modules et leurs réglages seront perdus. Les données du dépôt ne changent pas.'),
        h('div', { classe: 'rangee' },
          h('button', { classe: 'bouton plein', type: 'button', clic: function () {
            dispositions.liste = dispositions.liste.filter(function (x) { return x.id !== d.id; });
            dispositions = P.lireDispositions(JSON.stringify(dispositions));
            suppressionOuverte = false; edition = false;
            enregistrerDispositions(); aller('tableau');
          } }, 'Oui, supprimer « ' + d.nom + ' »'),
          h('button', { classe: 'bouton', type: 'button', clic: function () { suppressionOuverte = false; afficher(); } }, 'Annuler'))) : null,
      h('p', { classe: 'discret' }, 'Glisse un module par « Glisser », ou utilise « Avancer » et « Reculer ». Tout est gardé dans ce navigateur seulement : chaque appareil a ses propres dispositions.'));
  }

  function vueTableau() {
    if (fenetre) return vueFenetre();
    var d = dispositionActive();
    var vivantes = fenetresVivantes();
    vivantesAffichees = Object.keys(vivantes).sort().join('|');
    return [
      h('div', { classe: 'tete-tableau' },
        entete(d.nom, reglages.proprietaire + '/' + reglages.depot),
        h('button', { classe: 'bouton' + (edition ? ' plein' : ''), type: 'button', clic: function () {
          edition = !edition; brouillonNom = null; suppressionOuverte = false; afficher();
        } }, edition ? 'Terminer' : 'Modifier la disposition')),
      blocRetour('disposition'),
      edition ? carteDisposition(d) : null,
      d.modules.length ? h('div', { classe: 'grille-modules' + (edition ? ' en-edition' : '') }, d.modules.map(function (m, i) { return blocModule(d, m, i, vivantes); }))
        : vide('Cette disposition est vide. « Modifier la disposition », puis « Ajouter un module ».')
    ];
  }

  // Une fenêtre détachée : un seul module, qui suit ses réglages dans la disposition.
  function vueFenetre() {
    var d = dispositionParId(fenetre.disposition);
    var m = moduleDe(d, fenetre.type);
    if (ramene) return [h('p', { classe: 'succes' }, 'Ce module est revenu dans la fenêtre principale. Tu peux fermer cette fenêtre.')];
    if (!m) return [h('p', { classe: 'erreur' }, 'Ce module n\'est plus dans la disposition « ' + (d ? d.nom : fenetre.disposition) + ' ». Tu peux fermer cette fenêtre.')];
    return [blocModule(d, m, d.modules.indexOf(m), {})];
  }

  // ---------- Glisser un module avec la souris ou le doigt ----------
  // Le module est posé avant ou après celui qui est sous le pointeur, selon la moitié visée.

  function commencerGlisser(ev, de) {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    ev.preventDefault();
    var poignee = ev.currentTarget;
    var module = poignee.closest('.module');
    var grille = module.parentNode;
    var cible = null;
    glisser = { de: de, vers: de };
    module.classList.add('deplace');
    try { poignee.setPointerCapture(ev.pointerId); } catch (x) { /* sans capture, le glisser marche tant que le pointeur reste sur la page */ }
    var nettoyer = function () {
      if (cible) cible.classList.remove('cible-avant', 'cible-apres');
      cible = null;
    };
    var bouger = function (e) {
      var x = e.clientX, y = e.clientY, large = grille.getBoundingClientRect().width;
      if (y < 60) window.scrollBy(0, -16); else if (y > window.innerHeight - 60) window.scrollBy(0, 16);
      nettoyer();
      Array.prototype.forEach.call(grille.children, function (el) {
        var r = el.getBoundingClientRect();
        if (el === module || x < r.left || x > r.right || y < r.top || y > r.bottom) return;
        var i = Number(el.getAttribute('data-index'));
        var apres = r.width > large * 0.9 ? y > r.top + r.height / 2 : x > r.left + r.width / 2;
        var vers = i + (apres ? 1 : 0);
        if (vers > de) vers--;
        glisser.vers = vers;
        cible = el;
        el.classList.add(apres ? 'cible-apres' : 'cible-avant');
      });
    };
    var finir = function (garder) {
      poignee.removeEventListener('pointermove', bouger);
      poignee.removeEventListener('pointerup', lacher);
      poignee.removeEventListener('pointercancel', annuler);
      nettoyer();
      module.classList.remove('deplace');
      var g = glisser;
      glisser = null;
      if (garder && g.vers !== g.de) modifierDisposition(function (x) { x.modules = P.deplacer(x.modules, g.de, g.vers); });
      else if (affichageEnAttente) afficher();
    };
    var lacher = function () { finir(true); };
    var annuler = function () { finir(false); };
    poignee.addEventListener('pointermove', bouger);
    poignee.addEventListener('pointerup', lacher);
    poignee.addEventListener('pointercancel', annuler);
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
    return [
      entete('Idées', 'Notées dans pilotage/idees.md, sur la branche principale.'),
      h('section', { classe: 'carte' }, h('h2', {}, 'Noter une idée'), formulaireIdee()),
      h('section', { classe: 'carte' }, h('h2', {}, 'Les idées, la plus récente en haut'), lignesIdees())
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
            vue = 'tableau';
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
        h('p', { classe: 'discret' }, 'À gauche, plus doux et plus gris. À droite, plus lumineux. Les choix sont gardés dans ce navigateur. Un module peut avoir son propre thème : « Modifier la disposition », puis « Thème ».')),
      h('section', { classe: 'carte' },
        h('h2', {}, 'Dispositions'),
        h('p', {}, 'Ce navigateur garde ' + dispositions.liste.length + (dispositions.liste.length > 1 ? ' dispositions' : ' disposition') + ' : ' +
          dispositions.liste.map(function (d) { return d.nom; }).join(', ') + '. Elles ne sont pas partagées avec tes autres appareils.'),
        blocRetour('retablir'),
        retablirOuvert ? h('div', { classe: 'confirmation' },
          h('p', {}, 'Remettre les cinq dispositions d\'origine (Aujourd\'hui, Conception, Construction, Revue de la semaine, Téléphone) ? Tes dispositions et tes réglages de modules seront perdus dans ce navigateur.'),
          h('div', { classe: 'rangee' },
            h('button', { classe: 'bouton plein', type: 'button', clic: function () {
              dispositions = P.dispositionsParDefaut(); retablirOuvert = false;
              retour('retablir', enregistrerDispositions() ? 'Les dispositions d\'origine sont revenues.' : 'Ce navigateur refuse de garder les dispositions.', 'ok');
              afficher();
            } }, 'Oui, remettre les dispositions d\'origine'),
            h('button', { classe: 'bouton', type: 'button', clic: function () { retablirOuvert = false; afficher(); } }, 'Annuler')))
          : h('div', {}, h('button', { classe: 'bouton', type: 'button', clic: function () { retablirOuvert = true; delete retours.retablir; afficher(); } }, 'Remettre les dispositions d\'origine…'))),
      h('section', { classe: 'carte' },
        h('h2', {}, 'Ce que fait cette version'),
        h('ul', {},
          h('li', {}, 'Elle lit le dépôt sur GitHub. Avec un jeton d\'écriture, elle y écrit tes réponses, tes idées, les états des tâches, et les fusions que tu acceptes.'),
          h('li', {}, 'Une réponse s\'écrit sur la branche où se trouve la question. Une idée et un état de tâche s\'écrivent directement sur la branche principale.'),
          h('li', {}, 'Elle n\'écrase jamais un fichier changé entre-temps : GitHub refuse, et elle te le dit.'),
          h('li', {}, '« Lancer… » sur une tâche démarre le programme GitHub « Lancer une session » du dépôt de pilotage, qui crée la session sur ton abonnement Claude. « Ouvrir dans Claude » l\'ouvre ensuite dans sa propre fenêtre.'),
          h('li', {}, '« Préciser… » sur une tâche ouvre sa fiche : un texte et des pièces jointes pour la session, dans pilotage/fiches/, sur la branche principale. Le nom de la tâche et son produit s\'y changent aussi.'),
          h('li', {}, 'L\'accueil est fait de modules, rangés en dispositions. « Modifier la disposition » permet de les déplacer, de changer leur taille et leur thème, d\'en ajouter ou d\'en retirer. « Détacher » ouvre un module dans sa propre fenêtre, pour le second écran.'),
          h('li', {}, 'Les jetons restent dans ce navigateur et ne sont envoyés qu\'à api.github.com.'),
          h('li', {}, 'L\'état d\'une session arrive à chaque fin de tour, pas en direct.'),
          h('li', {}, 'Elle vérifie GitHub toutes les 20 secondes tant que la page est visible, et se met à jour seule quand quelque chose a bougé.'),
          h('li', {}, 'La branche principale fait foi : une branche n\'ajoute que les fichiers qui n\'y sont pas encore.')))
    ];
  }

  function contenuVue() {
    if (vue === 'reglages' || !jetonLecture()) return vueReglages(jetonLecture() ? '' : 'Colle un jeton pour commencer : un jeton d\'écriture, ou un jeton de lecture.');
    if (!donnees) return [entete('Atelier', enCours ? 'Chargement…' : 'Rien à afficher pour l\'instant.')];
    if (vue === 'taches' && ficheOuverte) {
      var tf = donnees.taches.filter(function (x) { return x.tache === ficheOuverte; })[0];
      if (tf) return vueFiche(tf);
      ficheOuverte = null;
    }
    if (vue === 'taches') return [entete('Tâches', 'Lu dans pilotage/taches.md, sur la branche principale.' + (peutEcrire() ? ' Un état choisi s\'y écrit aussitôt.' : '')), carteTaches('Par état')];
    if (vue === 'decider') return vueDecider();
    if (vue === 'idees') return vueIdees();
    if (vue === 'sessions') return [entete('Sessions', 'Une ligne par branche qui a un fichier d\'état.'), carte('Toutes les sessions', '', donnees.sessions.map(ligneSession), 'Aucune session.')];
    if (vue === 'fusions') return [entete('Fusions', 'Les demandes de fusion ouvertes. Toi seul les acceptes.'), carte('À relire', '', listeAvecRetour('fusions', donnees.fusions.map(ligneFusion), 'Aucune fusion ouverte.'))];
    if (vue === 'passations') return [entete('Passations', 'Une note par fin de session.'),
      h('section', { classe: 'carte' }, h('h2', {}, 'Dernière note'), contenuDerniere()),
      h('section', { classe: 'carte' }, h('h2', {}, 'Toutes les notes'), lignesPassations())];
    if (vue === 'lecons') return [entete('Leçons', 'Les pièges déjà rencontrés.'), h('section', { classe: 'carte' }, h('h2', {}, 'Toutes les leçons'), lignesLecons())];
    return vueTableau();
  }

  function aller(v) {
    if (v !== 'tableau') { edition = false; brouillonNom = null; suppressionOuverte = false; }
    if (v !== 'reglages') retablirOuvert = false;
    menuOuvert = false;
    if (v !== 'decider') decisionOuverte = null;
    if (v !== 'taches') { ficheOuverte = null; retraitOuvert = null; }
    retours = {}; fusionOuverte = null; lancementOuvert = null; pcOuvert = null;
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

  function compteMenu(r) {
    if (donnees && r === 'decider' && enAttente().length) return enAttente().length;
    if (donnees && r === 'fusions' && donnees.fusions.length) return donnees.fusions.length;
    return null;
  }

  function boutonMenu(texte, actif, clic, compte) {
    return h('button', { type: 'button', 'aria-current': actif ? 'page' : null, clic: clic },
      texte, compte ? h('span', { classe: 'pastille ambre' }, String(compte)) : null);
  }

  function afficherMenu() {
    var menu = document.getElementById('menu-liens');
    menu.textContent = '';
    var active = dispositionActive();
    ajouter(menu, [
      h('div', { classe: 'menu-titre', id: 'titre-dispositions' }, 'Dispositions'),
      h('div', { classe: 'menu-groupe', role: 'group', 'aria-labelledby': 'titre-dispositions' }, dispositions.liste.map(function (d) {
        return boutonMenu(d.nom, vue === 'tableau' && d.id === active.id, function () { choisirDisposition(d.id); });
      })),
      h('div', { classe: 'menu-titre', id: 'titre-rubriques' }, 'Rubriques'),
      h('div', { classe: 'menu-groupe', role: 'group', 'aria-labelledby': 'titre-rubriques' }, RUBRIQUES.map(function (r) {
        return boutonMenu(r[1], vue === r[0], function () { decisionOuverte = null; ficheOuverte = null; aller(r[0]); }, compteMenu(r[0]));
      }))
    ]);
    document.querySelector('.menu').classList.toggle('ouvert', menuOuvert);
    // Sur le téléphone : la barre d'onglets en bas, et « Plus » qui ouvre le menu complet.
    var onglets = document.getElementById('onglets');
    onglets.textContent = '';
    [['tableau', 'Accueil'], ['decider', 'À décider'], ['idees', 'Idées'], ['taches', 'Tâches']].forEach(function (o) {
      onglets.appendChild(boutonMenu(o[1], !menuOuvert && vue === o[0], function () { decisionOuverte = null; ficheOuverte = null; aller(o[0]); }, compteMenu(o[0])));
    });
    onglets.appendChild(h('button', { type: 'button', 'aria-expanded': menuOuvert ? 'true' : 'false', 'aria-controls': 'menu-liens', clic: function () {
      menuOuvert = !menuOuvert; afficherMenu();
      if (menuOuvert) { var b = document.querySelector('#menu-liens button'); if (b) b.focus(); window.scrollTo(0, 0); }
    } }, 'Plus'));
  }

  function afficher() {
    nomsUtilises = {};
    affichageEnAttente = false;
    dernierAffichage = Date.now();
    if (fenetre) {
      var dm = dispositionParId(fenetre.disposition);
      var titre = 'Atelier · ' + nomModule(fenetre.type) + (dm ? ' · ' + dm.nom : '');
      document.title = titre;
      document.querySelector('.marque').textContent = titre;
    } else afficherMenu();
    var c = document.getElementById('contenu');
    c.textContent = '';
    if (fenetre && vue !== 'tableau') c.appendChild(h('div', {}, h('button', { classe: 'lien-bouton', type: 'button', clic: function () { aller('tableau'); } }, 'Retour au module « ' + nomModule(fenetre.type) + ' »')));
    if (erreur) c.appendChild(h('div', { classe: 'erreur', role: 'alert' }, erreur));
    ajouter(c, contenuVue());
    horodater();
  }

  // Une autre fenêtre de l'application a changé les réglages ou les dispositions : on suit.
  window.addEventListener('storage', function (ev) {
    if (ev.key === CLE) { reglages = lireReglages(); appliquerTheme(); }
    else if (ev.key === CLE_DISPO) { dispositions = lireDispositions(); appliquerTheme(); }
    else if (ev.key === CLE_RAMENER && fenetre) {
      var r = lireJson(CLE_RAMENER);
      if (r.cle !== cleFenetre(fenetre.disposition, fenetre.type) || Date.now() - Number(r.a) > VIVANTE) return;
      ramene = true;
      clearInterval(battement);
      window.close();   // n'agit que sur une fenêtre ouverte par l'application ; sinon le message reste affiché
    } else if (ev.key === CLE_FENETRES) { surveillerFenetres(); return; }
    else return;
    if (saisieEnCours()) affichageEnAttente = true; else afficher();
  });

  if (etroit && etroit.addEventListener) etroit.addEventListener('change', function () { menuOuvert = false; afficher(); });

  var battement = null;
  if (fenetre) {
    document.body.classList.add('fenetre-module');
    signeDeVie(cleFenetre(fenetre.disposition, fenetre.type), true);
    battement = setInterval(function () { if (!ramene) signeDeVie(cleFenetre(fenetre.disposition, fenetre.type), true); }, BATTEMENT);
    window.addEventListener('pagehide', function () { signeDeVie(cleFenetre(fenetre.disposition, fenetre.type), false); });
  } else setInterval(surveillerFenetres, BATTEMENT);

  document.getElementById('actualiser').addEventListener('click', function () { charger(); });
  setInterval(veiller, VEILLE);
  document.addEventListener('visibilitychange', veiller);
  window.addEventListener('focus', veiller);

  appliquerTheme();
  afficher();
  charger();
})();

// Fonctions de lecture et d'écriture des fichiers du dépôt de pilotage.
// Aucune de ces fonctions ne touche à la page ni au réseau : elles se testent seules avec Node.
// Les fonctions d'écriture reçoivent le texte d'un fichier et rendent le nouveau texte :
// elles ne changent que ce qui doit changer et laissent le reste à l'identique.

(function (racine) {
  'use strict';

  // Transforme un nom de branche en nom de fichier d'état, comme le script etat.sh.
  function nomEtat(branche) {
    return branche.replace(/[^A-Za-z0-9._-]/g, '-');
  }

  // Lit un fichier d'état de pilotage/etat/, écrit par le script etat.sh à chaque fin de tour.
  // lieu : « nuage », ou « pc » pour une session de l'application de bureau (« local » dans les anciens fichiers).
  // L'adresse de la session n'est gardée que si elle a la forme https://claude.ai/code/<identifiant>.
  // Rend null si le fichier n'est pas un objet JSON.
  function lireEtat(texte, branche) {
    var e;
    try { e = JSON.parse(texte); } catch (x) { return null; }
    if (!e || typeof e !== 'object' || Array.isArray(e)) return null;
    var chaine = function (v) { return typeof v === 'string' ? v : ''; };
    var lieu = chaine(e.lieu) === 'nuage' ? 'nuage' : (e.lieu === 'pc' || e.lieu === 'local' ? 'pc' : '');
    var adresse = /^https:\/\/claude\.ai\/code\/[A-Za-z0-9_-]+$/.test(chaine(e.adresse)) ? e.adresse : '';
    return { branche: branche, evenement: chaine(e.evenement), lieu: lieu, date: chaine(e.date), session: chaine(e.session), adresse: adresse };
  }

  // Le texte à coller dans une nouvelle session de l'application de bureau, sur le PC (décision 2A du 15 décembre 2026).
  // Lucas le colle lui-même : c'est sa demande. Le nom de la tâche est sur la première ligne, tel qu'écrit dans le tableau.
  function demandePC(tache) {
    return [
      'Tâche : ' + tache,
      '',
      'Session ouverte sur le PC pour cette seule tâche de pilotage/taches.md. La ligne « Tâche » ci-dessus donne son nom exact.',
      '',
      '1. Récupère d\'abord la branche principale : git pull --ff-only origin main. La tâche ou sa fiche ont pu changer depuis le téléphone.',
      '2. Lis CLAUDE.md et suis ses règles, en particulier « Avant de travailler » et « Une session sur le PC ».',
      '3. Cherche la ligne de cette tâche dans pilotage/taches.md. Si elle n\'existe pas, si plusieurs lignes portent ce nom, ou si son état est « fait », arrête-toi et dis-le, sans rien modifier.',
      '4. Travaille sur ta branche, jamais sur main.',
      '5. Termine comme le dit CLAUDE.md : état de la tâche, passation, branche poussée, puis une demande de fusion vers main, sans la fusionner.'
    ].join('\n');
  }

  // Retire les marques simples du markdown pour un affichage en texte.
  function texteSimple(s) {
    return String(s || '').replace(/\*\*/g, '').replace(/`/g, '').trim();
  }

  // Lit le premier tableau d'un fichier markdown. Rend une ligne par objet,
  // avec pour clés les titres des colonnes, en minuscules et sans accent.
  function lireTableau(md) {
    var lignes = String(md || '').split(/\r?\n/).filter(function (l) { return /^\s*\|/.test(l); });
    if (lignes.length < 2) return [];
    var cellules = function (l) {
      return l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (c) { return c.trim(); });
    };
    var titres = cellules(lignes[0]).map(function (t) {
      return t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    });
    var rangs = [];
    for (var i = 1; i < lignes.length; i++) {
      var c = cellules(lignes[i]);
      if (c.every(function (x) { return /^:?-+:?$/.test(x) || x === ''; })) continue;
      var t = {};
      titres.forEach(function (titre, k) { t[titre] = texteSimple(c[k]); });
      rangs.push(t);
    }
    return rangs;
  }

  // Lit le tableau de pilotage/taches.md. Les colonnes sont repérées par leur titre.
  function lireTaches(md) {
    return lireTableau(md).filter(function (t) { return t.tache; }).map(function (t) {
      t.etat = (t.etat || 'a_faire').toLowerCase();
      return t;
    });
  }

  // Lit pilotage/profils.md : un profil par ligne (modèle et effort d'une tâche planifiée Claude).
  // Un profil est « prêt » quand l'identifiant de son déclencheur est écrit.
  function lireProfils(md) {
    return lireTableau(md).filter(function (p) { return /^[a-z0-9-]+$/.test(p.profil || ''); }).map(function (p) {
      return { profil: p.profil, modele: p.modele || '', effort: p.effort || '', usage: p.usage || '', pret: /^trig_[A-Za-z0-9]+$/.test(p.declencheur || '') };
    });
  }

  // Lit pilotage/lancements.md, écrit par le programme GitHub « Lancer une session ».
  // L'adresse de session n'est gardée que si elle mène à claude.ai.
  function lireLancements(md) {
    return lireTableau(md).filter(function (l) { return l.tache; }).map(function (l) {
      var adresse = /^https:\/\/claude\.ai\/[A-Za-z0-9_\/\-?=&.]+$/.test(l.session || '') ? l.session : '';
      return { date: l.date || '', tache: l.tache, profil: l.profil || '', resultat: l.resultat || '', reussi: l.resultat === 'lancee' && !!adresse, adresse: adresse, demande: l.demande || '' };
    });
  }

  // Le dernier lancement d'une tâche (le fichier est dans l'ordre : le plus récent en bas).
  // reussiSeulement : le dernier qui a réussi, pour garder « Ouvrir dans Claude » après un échec.
  function dernierLancement(lancements, tache, reussiSeulement) {
    for (var i = lancements.length - 1; i >= 0; i--) {
      if (lancements[i].tache === tache && (!reussiSeulement || lancements[i].reussi)) return lancements[i];
    }
    return null;
  }

  // Découpe un fichier markdown en sections de niveau 2.
  function sections(md) {
    var resultat = { titre: '', entete: [], parties: [] };
    var courante = null;
    String(md || '').split(/\r?\n/).forEach(function (ligne) {
      var m1 = /^#\s+(.*)$/.exec(ligne);
      var m2 = /^##\s+(.*)$/.exec(ligne);
      if (m1 && !resultat.titre) { resultat.titre = texteSimple(m1[1]); return; }
      if (m2) { courante = { titre: texteSimple(m2[1]), lignes: [] }; resultat.parties.push(courante); return; }
      if (courante) courante.lignes.push(ligne); else resultat.entete.push(ligne);
    });
    return resultat;
  }

  function puces(lignes) {
    return lignes.filter(function (l) { return /^\s*-\s+/.test(l); })
      .map(function (l) { return l.replace(/^\s*-\s+/, '').trim(); });
  }

  function paragraphe(lignes) {
    return lignes.filter(function (l) { return l.trim() && !/^\s*-\s+/.test(l); })
      .map(function (l) { return texteSimple(l); }).join(' ');
  }

  function sansAccent(s) {
    return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  // Garde un texte libre tel qu'écrit (plusieurs lignes, puces comprises).
  // Un « # » en début de ligne a été protégé à l'écriture par une barre oblique inverse : on la retire.
  function texteLibre(lignes) {
    var l = lignes.map(function (x) { return x.replace(/\s+$/, '').replace(/^(\s*)\\#/, '$1#'); });
    while (l.length && !l[0].trim()) l.shift();
    while (l.length && !l[l.length - 1].trim()) l.pop();
    return l.join('\n');
  }

  function estVide(s) {
    var t = sansAccent(s).trim();
    return !t || /^\(vide/.test(t);
  }

  // Lit une question de pilotage/decisions-en-attente/.
  function lireDecision(md, chemin, branche) {
    var s = sections(md);
    var d = {
      chemin: chemin, branche: branche, titre: s.titre || chemin,
      date: '', demandePar: '', tache: '', etat: 'en_attente',
      contexte: '', engage: [], options: [], recommandation: '', reponse: '', notes: ''
    };
    puces(s.entete).forEach(function (p) {
      var m = /^([^:]+):\s*(.*)$/.exec(p);
      if (!m) return;
      var cle = sansAccent(m[1]).trim();
      var valeur = texteSimple(m[2]);
      if (cle === 'date') d.date = valeur;
      else if (cle.indexOf('demande') === 0) d.demandePar = valeur;
      else if (cle.indexOf('tache') === 0) d.tache = valeur;
      else if (cle === 'etat') d.etat = valeur.toLowerCase();
    });
    s.parties.forEach(function (p) {
      var cle = sansAccent(p.titre);
      var opt = /^option\s+(\d+)\s*:?\s*(.*)$/.exec(cle);
      if (opt) {
        var titre = p.titre.replace(/^[^:]*:\s*/, '');
        var o = { numero: Number(opt[1]), titre: titre || ('Option ' + opt[1]), description: paragraphe(p.lignes), pour: [], contre: [], cout: '' };
        puces(p.lignes).forEach(function (l) {
          var m = /^([^:]+):\s*(.*)$/.exec(l);
          if (!m) return;
          var k = sansAccent(m[1]).trim();
          if (k === 'pour') o.pour.push(texteSimple(m[2]));
          else if (k === 'contre') o.contre.push(texteSimple(m[2]));
          else if (k === 'cout' || k === 'effort') o.cout = texteSimple(m[2]);
        });
        d.options.push(o);
      } else if (cle === 'contexte') d.contexte = paragraphe(p.lignes);
      else if (cle.indexOf('ce que la decision engage') === 0) d.engage = puces(p.lignes).map(texteSimple);
      else if (cle === 'recommandation') d.recommandation = paragraphe(p.lignes);
      else if (cle.indexOf('reponse') === 0) d.reponse = texteLibre(p.lignes);
      else if (cle.indexOf('notes') === 0) d.notes = texteLibre(p.lignes);
    });
    if (estVide(d.reponse)) d.reponse = '';
    if (estVide(d.notes)) d.notes = '';
    var m = /option\s+(\d+)/.exec(sansAccent(d.recommandation));
    d.recommandee = m ? Number(m[1]) : null;
    // En réflexion : Lucas a lu la question et la garde de côté, sans trancher.
    d.reflexion = /^(en_)?reflexion/.test(sansAccent(d.etat));
    d.repondue = !d.reflexion && (d.etat.indexOf('repondu') === 0 || !!d.reponse);
    return d;
  }

  // ---------- Écriture ----------

  function erreur(message, code) {
    var e = new Error(message);
    e.code = code;
    return e;
  }

  function finDeLigne(md) { return /\r\n/.test(md) ? '\r\n' : '\n'; }

  // Un « # » en début de ligne serait lu comme un titre de section : on le protège.
  function proteger(ligne) { return ligne.replace(/^(\s*)#/, '$1\\#'); }

  // Remplace le corps d'une section de niveau 2 dont le titre commence par « debut » (sans accent ni majuscule).
  // Si la section n'existe pas, elle est ajoutée à la fin avec le titre donné.
  function remplacerSection(lignes, debut, titre, corps) {
    var i, fin;
    for (i = 0; i < lignes.length; i++) {
      var m = /^##\s+(.*)$/.exec(lignes[i]);
      if (m && sansAccent(texteSimple(m[1])).indexOf(debut) === 0) break;
    }
    if (i === lignes.length) {
      while (lignes.length && !lignes[lignes.length - 1].trim()) lignes.pop();
      lignes.push('', '## ' + titre, '');
      Array.prototype.push.apply(lignes, corps);
      lignes.push('');
      return;
    }
    for (fin = i + 1; fin < lignes.length; fin++) if (/^#{1,2}\s/.test(lignes[fin])) break;
    var nouveau = [''].concat(corps, ['']);
    lignes.splice.apply(lignes, [i + 1, fin - i - 1].concat(nouveau));
  }

  // Écrit la réponse de Lucas dans le fichier d'une question.
  // r.etat : le nouvel état (repondue, en_reflexion).
  // r.reponse : le texte de la section « Réponse de Lucas », ou null pour ne pas y toucher.
  // r.notes : le texte de la section « Notes de Lucas » (vide : « (vide) »).
  function ecrireReponse(md, r) {
    var fin = finDeLigne(String(md || ''));
    var lignes = String(md || '').split(/\r?\n/);
    var finale = lignes.length > 1 && lignes[lignes.length - 1] === '';
    if (finale) lignes.pop();

    // 1. L'état, dans les puces de l'en-tête (avant la première section).
    var premier = lignes.length, derniere = -1, titre = -1, i;
    for (i = 0; i < lignes.length; i++) if (/^##\s/.test(lignes[i])) { premier = i; break; }
    var trouve = false;
    for (i = 0; i < premier; i++) {
      if (titre < 0 && /^#\s/.test(lignes[i])) titre = i;
      var m = /^(\s*-\s+)([^:]+)(:\s*)(.*)$/.exec(lignes[i]);
      if (!m) continue;
      derniere = i;
      if (sansAccent(m[2]).trim() === 'etat') { lignes[i] = m[1] + m[2] + m[3] + r.etat; trouve = true; break; }
    }
    if (!trouve) {
      var ou = derniere >= 0 ? derniere + 1 : (titre >= 0 ? titre + 1 : 0);
      var ajout = ['- État : ' + r.etat];
      if (derniere < 0) ajout = titre >= 0 ? ['', ajout[0]] : [ajout[0], ''];
      lignes.splice.apply(lignes, [ou, 0].concat(ajout));
    }

    // 2. Les deux sections de Lucas.
    if (r.reponse !== null && r.reponse !== undefined) remplacerSection(lignes, 'reponse', 'Réponse de Lucas', corpsLibre(r.reponse, '(vide tant que Lucas n\'a pas répondu)'));
    remplacerSection(lignes, 'notes', 'Notes de Lucas', corpsLibre(r.notes, '(vide)'));

    while (lignes.length && !lignes[lignes.length - 1].trim()) lignes.pop();
    return lignes.join(fin) + fin;
  }

  // Le corps d'une section écrite par Lucas : ses lignes, protégées, sans lignes vides autour.
  function corpsLibre(texte, vide) {
    var l = String(texte || '').split(/\r?\n/).map(function (x) { return proteger(x.replace(/\s+$/, '')); });
    while (l.length && !l[0].trim()) l.shift();
    while (l.length && !l[l.length - 1].trim()) l.pop();
    return l.length ? l : [vide];
  }

  function cellulesBrutes(ligne) {
    return ligne.trim().replace(/^\|/, '').replace(/\|$/, '').split('|');
  }

  // Trouve la ligne d'une tâche dans le tableau de pilotage/taches.md.
  // Rend les lignes du fichier, le numéro de la ligne de la tâche et le rang de chaque colonne.
  function trouverTache(md, nom, quoi) {
    var lignes = String(md || '').split(/\r?\n/);
    var tableau = [];
    lignes.forEach(function (l, i) { if (/^\s*\|/.test(l)) tableau.push(i); });
    if (tableau.length < 2) throw erreur('Le tableau des tâches est introuvable dans pilotage/taches.md.', 'introuvable');
    var titres = cellulesBrutes(lignes[tableau[0]]).map(function (t) { return sansAccent(t).trim(); });
    var col = { tache: titres.indexOf('tache'), etat: titres.indexOf('etat'), produit: titres.indexOf('produit') };
    if (col.tache < 0 || col.etat < 0) throw erreur('Le tableau des tâches n\'a pas de colonne « Tâche » ou « État ».', 'introuvable');
    var rangs = tableau.slice(1).filter(function (i) { return !/^\s*\|?[\s|:-]*$/.test(lignes[i]); });
    var trouvees = rangs.filter(function (i) { return texteSimple(cellulesBrutes(lignes[i])[col.tache]) === nom; });
    if (!trouvees.length) throw erreur('La tâche « ' + nom + ' » n\'est plus dans pilotage/taches.md.', 'introuvable');
    if (trouvees.length > 1) throw erreur('Plusieurs tâches s\'appellent « ' + nom + ' » : ' + quoi + ' directement dans le fichier.', 'ambigu');
    return { fin: finDeLigne(String(md || '')), lignes: lignes, i: trouvees[0], rangs: rangs, col: col };
  }

  // Remplace une cellule d'une ligne du tableau, en gardant le reste de la ligne tel quel.
  function remplacerCellule(ligne, colonne, valeur, nom) {
    var morceaux = ligne.split('|');
    var debut = /^\s*$/.test(morceaux[0]) ? 1 : 0;
    if (morceaux.length <= debut + colonne) throw erreur('La ligne de la tâche « ' + nom + ' » n\'a pas toutes ses cellules.', 'introuvable');
    morceaux[debut + colonne] = valeur ? ' ' + valeur + ' ' : ' ';
    return morceaux.join('|');
  }

  // Change l'état d'une tâche dans le tableau de pilotage/taches.md.
  // « ancien » est l'état que Lucas voyait : s'il a changé entre-temps, rien n'est écrit.
  function changerEtatTache(md, nom, ancien, nouveau) {
    var t = trouverTache(md, nom, 'change l\'état');
    var cellules = cellulesBrutes(t.lignes[t.i]);
    var courant = (texteSimple(cellules[t.col.etat]) || 'a_faire').toLowerCase();
    if (courant !== ancien) throw erreur('L\'état de la tâche « ' + nom + ' » a changé sur GitHub : il est maintenant « ' + courant + ' ».', 'change');
    t.lignes[t.i] = remplacerCellule(t.lignes[t.i], t.col.etat, nouveau, nom);
    return t.lignes.join(t.fin);
  }

  // Les cellules « Tâche » et « Produit » d'une tâche, telles qu'écrites (avec leurs `…`), pour les modifier.
  function lireLigneTache(md, nom) {
    var t = trouverTache(md, nom, 'modifie-la');
    var c = cellulesBrutes(t.lignes[t.i]);
    return { tache: (c[t.col.tache] || '').trim(), produit: t.col.produit >= 0 ? (c[t.col.produit] || '').trim() : '' };
  }

  // Change le nom et le « Produit » d'une tâche dans pilotage/taches.md.
  // « attendu » : les deux cellules que Lucas avait sous les yeux. Si l'une a changé entre-temps, rien n'est écrit.
  function modifierLigneTache(md, nom, attendu, nouveau) {
    var t = trouverTache(md, nom, 'modifie-la');
    var c = cellulesBrutes(t.lignes[t.i]);
    var tache = String(nouveau.tache || '').trim(), produit = String(nouveau.produit || '').trim();
    if (!texteSimple(tache)) throw erreur('Le nom de la tâche ne peut pas être vide.', 'vide');
    [tache, produit].forEach(function (v) {
      if (/[|\r\n]/.test(v)) throw erreur('Le nom et le produit ne peuvent contenir ni « | » ni retour à la ligne : ils casseraient le tableau.', 'invalide');
    });
    if ((c[t.col.tache] || '').trim() !== attendu.tache || (t.col.produit >= 0 ? (c[t.col.produit] || '').trim() : '') !== attendu.produit) {
      throw erreur('La ligne de la tâche « ' + nom + ' » a changé sur GitHub.', 'change');
    }
    if (texteSimple(tache) !== nom && t.rangs.some(function (i) { return i !== t.i && texteSimple(cellulesBrutes(t.lignes[i])[t.col.tache]) === texteSimple(tache); })) {
      throw erreur('Une autre tâche s\'appelle déjà « ' + texteSimple(tache) + ' ».', 'doublon');
    }
    if (t.col.produit < 0 && produit) throw erreur('Le tableau des tâches n\'a pas de colonne « Produit ».', 'introuvable');
    t.lignes[t.i] = remplacerCellule(t.lignes[t.i], t.col.tache, tache, nom);
    if (t.col.produit >= 0) t.lignes[t.i] = remplacerCellule(t.lignes[t.i], t.col.produit, produit, nom);
    return t.lignes.join(t.fin);
  }

  // ---------- Fiches de tâche (pilotage/fiches/) ----------

  // Une fiche par tâche : pilotage/fiches/<nom>.md, et ses pièces jointes dans le dossier pilotage/fiches/<nom>/.
  // Le lien entre la fiche et la tâche est la ligne « - Tâche : <nom exact> » de la fiche, pas le nom du fichier :
  // une tâche renommée garde son fichier, et deux tâches aux noms proches ne se mélangent pas.
  var LONGUEUR_NOM = 60;
  // Des noms que Windows refuse pour un fichier, quelle que soit l'extension.
  var RESERVES_WINDOWS = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/;

  // Un texte en nom de fichier : minuscules, sans accent ni espace, un tiret entre les mots, 60 caractères au plus.
  function nomDeFichier(texte) {
    var s = String(texte || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/ß/g, 'ss')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (s.length > LONGUEUR_NOM) {
      s = s.slice(0, LONGUEUR_NOM);
      var coupe = s.lastIndexOf('-');
      if (coupe > LONGUEUR_NOM / 2) s = s.slice(0, coupe);
      s = s.replace(/-+$/, '');
    }
    return s;
  }

  // Le premier nom libre : « base », sinon « base-2 », « base-3 »…
  function nomLibre(base, pris, extension) {
    var ext = extension || '', nom = base + ext, n = 2;
    while ((pris || []).indexOf(nom) >= 0) nom = base + '-' + (n++) + ext;
    return nom;
  }

  // Le nom (sans « .md ») d'une nouvelle fiche. « pris » : les noms des fiches et des dossiers déjà là.
  function nomFiche(tache, pris) {
    var base = nomDeFichier(texteSimple(tache)) || 'tache';
    if (RESERVES_WINDOWS.test(base)) base += '-tache';
    return nomLibre(base, pris);
  }

  // Le nom d'une pièce jointe dans le dossier de sa fiche, avec son extension en minuscules.
  function nomPiece(original, pris) {
    var m = /^(.*?)(?:\.([A-Za-z0-9]{1,8}))?$/.exec(String(original || '').trim());
    var base = nomDeFichier(m[1]) || 'piece';
    if (RESERVES_WINDOWS.test(base)) base += '-piece';
    return nomLibre(base, pris, m[2] ? '.' + m[2].toLowerCase() : '');
  }

  // Lit une fiche : le nom de sa tâche et le texte de Lucas.
  function lireFiche(md) {
    var s = sections(md);
    var f = { tache: '', texte: '' };
    puces(s.entete).forEach(function (p) {
      var m = /^([^:]+):\s*(.*)$/.exec(p);
      if (m && sansAccent(m[1]).trim() === 'tache' && !f.tache) f.tache = texteSimple(m[2]);
    });
    s.parties.forEach(function (p) { if (sansAccent(p.titre).indexOf('precisions') === 0) f.texte = texteLibre(p.lignes); });
    if (estVide(f.texte)) f.texte = '';
    return f;
  }

  // Écrit une fiche. md : la fiche actuelle, ou null pour la créer.
  // f.tache : le nom de la tâche (écrit dans le titre et la ligne « Tâche »).
  // f.texte : le texte de Lucas, ou null pour ne pas y toucher. f.dossier : le dossier des pièces jointes.
  function ecrireFiche(md, f) {
    var nouvelle = md === null || md === undefined || !String(md).trim();
    if (nouvelle) {
      md = ['# Fiche : ' + f.tache, '', '- Tâche : ' + f.tache, '',
        'Écrite par Lucas depuis l\'application de pilotage. Ses pièces jointes sont dans le dossier `' + f.dossier + '/`.', '',
        '## Précisions de Lucas', '', '(vide)', ''].join('\n');
    }
    var fin = finDeLigne(String(md));
    var lignes = String(md).split(/\r?\n/);
    var premier = lignes.length, i, trouve = false;
    for (i = 0; i < lignes.length; i++) if (/^##\s/.test(lignes[i])) { premier = i; break; }
    for (i = 0; i < premier; i++) {
      if (/^#\s/.test(lignes[i])) { lignes[i] = '# Fiche : ' + f.tache; continue; }
      var m = /^(\s*-\s+)([^:]+)(:\s*)(.*)$/.exec(lignes[i]);
      if (m && !trouve && sansAccent(m[2]).trim() === 'tache') { lignes[i] = m[1] + m[2] + m[3] + f.tache; trouve = true; }
    }
    if (!trouve) throw erreur('La fiche n\'a pas de ligne « Tâche ».', 'introuvable');
    if (f.texte !== null && f.texte !== undefined) remplacerSection(lignes, 'precisions', 'Précisions de Lucas', corpsLibre(f.texte, '(vide)'));
    while (lignes.length && !lignes[lignes.length - 1].trim()) lignes.pop();
    return lignes.join(fin) + fin;
  }

  // Une taille en octets, lisible en français.
  function tailleLisible(octets) {
    if (octets < 1024) return octets + ' o';
    if (octets < 1024 * 1024) return Math.max(1, Math.round(octets / 1024)) + ' ko';
    return (octets / 1024 / 1024).toFixed(1).replace('.', ',') + ' Mo';
  }

  // Lit pilotage/idees.md : une puce par idée, « - AAAA-MM-JJ : texte », suite éventuelle sur des lignes en retrait.
  function lireIdees(md) {
    var idees = [], courante = null;
    String(md || '').split(/\r?\n/).forEach(function (l) {
      var p = /^-\s+(.*)$/.exec(l);
      if (p) {
        var m = /^(\d{4}-\d{2}-\d{2})\s*:\s*([\s\S]*)$/.exec(p[1].trim());
        courante = { date: m ? m[1] : '', texte: m ? m[2] : p[1].trim() };
        idees.push(courante);
      } else if (courante && /^\s+\S/.test(l)) {
        courante.texte += '\n' + l.trim();
      } else if (!l.trim()) {
        // Une ligne vide ne coupe pas l'idée en cours, une ligne non vide sans retrait si.
      } else {
        courante = null;
      }
    });
    return idees;
  }

  var ENTETE_IDEES = ['# Idées', '', 'Les idées notées par Lucas, la plus récente en bas. L\'application de pilotage écrit dans ce fichier.', ''];

  // Ajoute une idée à la fin de pilotage/idees.md. Si le fichier n'existe pas (md vaut null), il est créé.
  function ajouterIdee(md, date, texte) {
    var l = String(texte || '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (!l.length) throw erreur('L\'idée est vide.', 'vide');
    var puce = ['- ' + date + ' : ' + l[0]].concat(l.slice(1).map(function (x) { return '  ' + x; }));
    var vide = md === null || md === undefined || !String(md).trim();
    var fin = vide ? '\n' : finDeLigne(String(md));
    var lignes = vide ? ENTETE_IDEES.slice() : String(md).split(/\r?\n/);
    while (lignes.length && !lignes[lignes.length - 1].trim()) lignes.pop();
    // Une ligne vide sépare la liste du texte qui précède, sauf si la liste a déjà commencé.
    var derniere = lignes[lignes.length - 1] || '';
    if (!/^(-\s|\s+\S)/.test(derniere)) lignes.push('');
    return lignes.concat(puce).join(fin) + fin;
  }

  // La date du jour de l'appareil, au format AAAA-MM-JJ.
  function dateDuJour(d) {
    var deux = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate());
  }

  // GitHub transporte le contenu des fichiers en base 64 (du texte codé en lettres et chiffres).
  // Ces deux fonctions passent d'un texte accentué à ce codage, et inversement.
  function versBase64(texte) {
    return octetsVersBase64(new TextEncoder().encode(String(texte)));
  }

  // Le même codage pour un fichier binaire (une image, un PDF), lu en octets.
  function octetsVersBase64(octets) {
    var s = '';
    for (var i = 0; i < octets.length; i += 8192) s += String.fromCharCode.apply(null, octets.subarray(i, i + 8192));
    return btoa(s);
  }

  function depuisBase64(b64) {
    var s = atob(String(b64 || '').replace(/\s/g, ''));
    var octets = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) octets[i] = s.charCodeAt(i);
    return new TextDecoder().decode(octets);
  }

  // Dit depuis combien de temps une date est passée, en français.
  function ilYA(iso, maintenant) {
    var t = Date.parse(iso);
    if (isNaN(t)) return '';
    var s = Math.max(0, Math.round(((maintenant || Date.now()) - t) / 1000));
    if (s < 90) return 'à l\'instant';
    var min = Math.round(s / 60);
    if (min < 60) return 'il y a ' + min + ' min';
    var h = Math.round(min / 60);
    if (h < 36) return 'il y a ' + h + ' h';
    return 'il y a ' + Math.round(h / 24) + ' j';
  }

  // ---------- Les modules et les dispositions (partie 5 du cahier des charges) ----------
  // Une disposition est une liste ordonnée de modules. Chaque module a une largeur, une hauteur et un thème.
  // Les dispositions sont gardées dans ce navigateur seulement (décision 1A de Lucas, le 15 décembre 2026).

  // Le catalogue : un type par module, avec la rubrique que « Ouvrir en grand » affiche.
  var MODULES = [
    { type: 'compteurs', nom: 'Compteurs', page: '' },
    { type: 'decider', nom: 'À décider', page: 'decider' },
    { type: 'sessions', nom: 'Sessions récentes', page: 'sessions' },
    { type: 'taches', nom: 'Tâches', page: 'taches' },
    { type: 'fusions', nom: 'Fusions à relire', page: 'fusions' },
    { type: 'passation', nom: 'Dernière passation', page: 'passations' },
    { type: 'noter', nom: 'Noter une idée', page: 'idees' },
    { type: 'idees', nom: 'Idées', page: 'idees' },
    { type: 'passations', nom: 'Passations', page: 'passations' },
    { type: 'lecons', nom: 'Leçons', page: 'lecons' }
  ];
  var LARGEURS = [['tiers', 'Un tiers'], ['moitie', 'La moitié'], ['deux-tiers', 'Deux tiers'], ['pleine', 'Toute la ligne']];
  var HAUTEURS = [['auto', 'Selon le contenu'], ['moyenne', 'Moyenne, avec défilement'], ['grande', 'Grande, avec défilement']];
  var THEMES_MODULE = [['page', 'Comme la page'], ['clair', 'Clair'], ['sombre', 'Sombre']];
  var LUM_DEFAUT = { clair: 50, sombre: 30 };

  function moduleConnu(type) { return MODULES.filter(function (m) { return m.type === type; })[0] || null; }
  function cles(liste) { return liste.map(function (x) { return x[0]; }); }

  function nouveauModule(type, largeur, hauteur) {
    return { type: type, largeur: largeur || 'moitie', hauteur: hauteur || 'auto', theme: 'page', lum: null };
  }

  function dispositionsParDefaut() {
    var m = nouveauModule;
    return {
      v: 1,
      active: { large: 'aujourdhui', etroit: 'telephone' },
      liste: [
        { id: 'aujourdhui', nom: 'Aujourd\'hui', modules: [m('compteurs', 'pleine'), m('decider', 'tiers'), m('sessions', 'deux-tiers'), m('taches', 'pleine'), m('fusions', 'moitie'), m('passation', 'moitie')] },
        { id: 'conception', nom: 'Conception', modules: [m('decider', 'deux-tiers'), m('noter', 'tiers'), m('idees', 'moitie'), m('passation', 'moitie'), m('lecons', 'pleine')] },
        { id: 'construction', nom: 'Construction', modules: [m('compteurs', 'pleine'), m('sessions', 'moitie'), m('fusions', 'moitie'), m('taches', 'pleine')] },
        { id: 'revue', nom: 'Revue de la semaine', modules: [m('passations', 'moitie'), m('lecons', 'moitie'), m('taches', 'pleine'), m('idees', 'moitie'), m('fusions', 'moitie')] },
        { id: 'telephone', nom: 'Téléphone', modules: [m('decider', 'pleine'), m('noter', 'pleine'), m('fusions', 'pleine'), m('sessions', 'pleine')] }
      ]
    };
  }

  // Lit les dispositions gardées. Tout ce qui est abîmé ou inconnu est écarté, et l'on retombe sur les dispositions par défaut
  // plutôt que de casser la page : la mémoire du navigateur peut avoir été modifiée à la main, ou par une ancienne version.
  function lireDispositions(texte) {
    var brut;
    try { brut = JSON.parse(texte || 'null'); } catch (e) { brut = null; }
    if (!brut || typeof brut !== 'object' || !Array.isArray(brut.liste)) return dispositionsParDefaut();
    var ids = {};
    var liste = brut.liste.map(function (d) {
      if (!d || typeof d !== 'object' || typeof d.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(d.id) || ids[d.id]) return null;
      var nom = typeof d.nom === 'string' ? d.nom.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
      if (!nom) return null;
      ids[d.id] = true;
      var vus = {};
      var modules = (Array.isArray(d.modules) ? d.modules : []).map(function (x) {
        if (!x || typeof x !== 'object' || !moduleConnu(x.type) || vus[x.type]) return null;
        vus[x.type] = true;
        var lum = Number(x.lum);
        var r = nouveauModule(x.type,
          cles(LARGEURS).indexOf(x.largeur) >= 0 ? x.largeur : 'moitie',
          cles(HAUTEURS).indexOf(x.hauteur) >= 0 ? x.hauteur : 'auto');
        r.theme = cles(THEMES_MODULE).indexOf(x.theme) >= 0 ? x.theme : 'page';
        r.lum = r.theme !== 'page' && x.lum !== null && x.lum !== undefined && isFinite(lum) && lum >= 0 && lum <= 100 ? lum : null;
        return r;
      }).filter(Boolean);
      return { id: d.id, nom: nom, modules: modules };
    }).filter(Boolean);
    if (!liste.length) return dispositionsParDefaut();
    var active = brut.active && typeof brut.active === 'object' ? brut.active : {};
    var choisir = function (id, prefere) {
      if (ids[id]) return id;
      return ids[prefere] ? prefere : liste[0].id;
    };
    return { v: 1, active: { large: choisir(active.large, 'aujourdhui'), etroit: choisir(active.etroit, 'telephone') }, liste: liste };
  }

  // Rend une nouvelle liste où l'élément « de » est passé à la place « vers ». La liste reçue ne change pas.
  function deplacer(liste, de, vers) {
    var r = liste.slice();
    if (de < 0 || de >= r.length) return r;
    vers = Math.max(0, Math.min(r.length - 1, vers));
    var x = r.splice(de, 1)[0];
    r.splice(vers, 0, x);
    return r;
  }

  // Un identifiant libre pour une nouvelle disposition, tiré de son nom.
  function idDisposition(nom, pris) {
    var base = nomDeFichier(nom).slice(0, 30).replace(/-+$/, '') || 'disposition';
    return nomLibre(base, pris);
  }

  // Les couleurs des surfaces d'un thème, à partir d'un seul niveau de luminosité (0 à 100).
  // L'écart entre le fond, les creux et les cartes reste constant : le contraste ne dépend pas du niveau.
  function surfaces(theme, niveau) {
    var gris = function (l, sat) { return 'hsl(222 ' + sat + '% ' + Math.max(0, Math.min(100, l)).toFixed(1) + '%)'; };
    var c;
    if (theme === 'sombre') {
      c = 6 + niveau * 0.16;
      return { '--carte': gris(c, 16), '--fond': gris(c - 5, 18), '--creux': gris(c - 5, 18), '--trait': gris(c + 9, 14), '--trait-fort': gris(c + 17, 12) };
    }
    c = 78 + niveau * 0.22;
    return { '--carte': gris(c, 18), '--fond': gris(c - 14, 16), '--creux': gris(c - 9, 16), '--trait': gris(c - 28, 12), '--trait-fort': gris(c - 40, 10) };
  }

  var api = {
    MODULES: MODULES, LARGEURS: LARGEURS, HAUTEURS: HAUTEURS, THEMES_MODULE: THEMES_MODULE, LUM_DEFAUT: LUM_DEFAUT,
    moduleConnu: moduleConnu, nouveauModule: nouveauModule, dispositionsParDefaut: dispositionsParDefaut, lireDispositions: lireDispositions,
    deplacer: deplacer, idDisposition: idDisposition, surfaces: surfaces,
    nomEtat: nomEtat, lireEtat: lireEtat, demandePC: demandePC, texteSimple: texteSimple, lireTableau: lireTableau, lireTaches: lireTaches, lireProfils: lireProfils,
    lireLancements: lireLancements, dernierLancement: dernierLancement, sections: sections, lireDecision: lireDecision, ilYA: ilYA,
    ecrireReponse: ecrireReponse, changerEtatTache: changerEtatTache, lireIdees: lireIdees, ajouterIdee: ajouterIdee,
    dateDuJour: dateDuJour, versBase64: versBase64, depuisBase64: depuisBase64, octetsVersBase64: octetsVersBase64,
    lireLigneTache: lireLigneTache, modifierLigneTache: modifierLigneTache,
    nomDeFichier: nomDeFichier, nomFiche: nomFiche, nomPiece: nomPiece, lireFiche: lireFiche, ecrireFiche: ecrireFiche, tailleLisible: tailleLisible
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.Pilotage = api;
})(typeof window !== 'undefined' ? window : this);

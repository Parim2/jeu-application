// Fonctions de lecture des fichiers du dépôt de pilotage.
// Aucune de ces fonctions ne touche à la page ni au réseau : elles se testent seules.

(function (racine) {
  'use strict';

  // Transforme un nom de branche en nom de fichier d'état, comme le script etat.sh.
  function nomEtat(branche) {
    return branche.replace(/[^A-Za-z0-9._-]/g, '-');
  }

  // Retire les marques simples du markdown pour un affichage en texte.
  function texteSimple(s) {
    return String(s || '').replace(/\*\*/g, '').replace(/`/g, '').trim();
  }

  // Lit le tableau de pilotage/taches.md. Les colonnes sont repérées par leur titre.
  function lireTaches(md) {
    var lignes = String(md || '').split(/\r?\n/).filter(function (l) { return /^\s*\|/.test(l); });
    if (lignes.length < 2) return [];
    var cellules = function (l) {
      return l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (c) { return c.trim(); });
    };
    var titres = cellules(lignes[0]).map(function (t) {
      return t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    });
    var taches = [];
    for (var i = 1; i < lignes.length; i++) {
      var c = cellules(lignes[i]);
      if (c.every(function (x) { return /^:?-+:?$/.test(x) || x === ''; })) continue;
      var t = {};
      titres.forEach(function (titre, k) { t[titre] = texteSimple(c[k]); });
      if (!t.tache) continue;
      t.etat = (t.etat || 'a_faire').toLowerCase();
      taches.push(t);
    }
    return taches;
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
      else if (cle.indexOf('reponse') === 0) d.reponse = paragraphe(p.lignes);
      else if (cle.indexOf('notes') === 0) d.notes = paragraphe(p.lignes);
    });
    if (estVide(d.reponse)) d.reponse = '';
    if (estVide(d.notes)) d.notes = '';
    var m = /option\s+(\d+)/.exec(sansAccent(d.recommandation));
    d.recommandee = m ? Number(m[1]) : null;
    d.repondue = d.etat.indexOf('repondu') === 0 || !!d.reponse;
    return d;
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

  var api = { nomEtat: nomEtat, texteSimple: texteSimple, lireTaches: lireTaches, sections: sections, lireDecision: lireDecision, ilYA: ilYA };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.Pilotage = api;
})(typeof window !== 'undefined' ? window : this);

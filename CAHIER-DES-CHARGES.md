# Cahier des charges de l'application

Écrit le 6 décembre 2026, à la fin de la conversation de mise en place. Il dit ce qui reste à construire, dans quel ordre, et ce qui est sûr ou non.

## La décision de Lucas

On construit tout d'abord, et on teste ensuite. Chaque partie doit être écrite pour marcher du premier coup : pas de version à moitié faite, et tout ce qui n'a pas pu être vérifié est dit clairement.

Le 10 décembre 2026 : tout repose sur les abonnements Claude de Lucas. Pas d'API Claude facturée à part, pas de Managed Agents (des agents hébergés par Anthropic et facturés à l'usage), pas de relais payant (un petit serveur intermédiaire loué pour faire passer les appels). Pour la partie 2, le bouton « Lancer » crée une session, et « Ouvrir dans Claude » l'ouvre dans sa propre fenêtre de navigateur, que Lucas range où il veut, par exemple sur le second écran. La conversation avec la session ne se fait pas dans un module de l'application.

## Le but

À terme, Lucas fait tout depuis l'application, ou le maximum faisable : voir, décider, noter, lancer le travail, accepter une fusion. Sur un écran, sur deux écrans, et en partie sur le téléphone. PC allumé ou non.

Ce qui restera hors de l'application :

- La conversation en direct avec une session, et ses demandes de permission. L'application ouvre la session dans Claude par un lien.
- Unreal, qui ne tourne que sur le PC.

## Ce qui existe

- La lecture du dépôt de pilotage : tâches, questions, sessions, fusions, passations, leçons.
- Un thème clair et un thème sombre, avec une luminosité réglable pour chacun.
- La mise à jour automatique : une vérification légère toutes les vingt secondes, une relecture seulement si quelque chose a bougé, et les éléments qui glissent vers leur place.
- La fiche d'une tâche, construite le 15 décembre 2026 : voir la partie 4. Pas encore essayée sur le vrai dépôt.
- Les modules et les dispositions, construits le 15 décembre 2026 : voir la partie 5. Pas encore essayés par Lucas.
- Les sessions du PC, vues dans « Sessions » et préparées par « Lancer sur le PC… », construites le 15 décembre 2026 : voir la partie 6. Pas encore essayées sur le PC.

Vérifié par Lucas dans son navigateur, sur le vrai dépôt.

### L'écriture dans le dépôt (partie 1, livrée le 6 décembre 2026)

- Répondre à une question : choisir une option, ou « aucune » avec une note, ou la garder en réflexion (état `en_reflexion`, note seule). La réponse s'écrit dans « Réponse de Lucas » et « Notes de Lucas », et l'état passe à `repondue`.
- Noter une idée, à la fin de `pilotage/idees.md`.
- Changer l'état d'une tâche dans `pilotage/taches.md` : seule sa cellule change.
- Accepter une fusion, après une confirmation qui montre la description de la demande. La branche est supprimée si la case reste cochée.
- Un second jeton, « Jeton d'écriture », limité au dépôt de pilotage, avec Contents et Pull requests en lecture et écriture. Il sait lire aussi : seul, il suffit. Le téléphone a le droit d'écrire.
- Rien n'est écrasé sans le savoir : l'application envoie l'empreinte de la version lue. Si le fichier a changé, GitHub refuse, l'application relit et le dit.

Décisions de Lucas :

- Une réponse s'écrit sur la branche où se trouve la question. Si la question est sur la branche principale, elle s'écrit là.
- Une idée et un état de tâche s'écrivent directement sur la branche principale. C'est une exception réservée à Lucas, écrite dans les règles du dépôt de pilotage.

Dans le dépôt de pilotage, préparé sur la branche `application-ecriture` : le script d'état récupère la branche avant d'envoyer, sinon une réponse écrite par l'application bloquerait les envois de la session. Les règles et la commande `/decision` disent quoi faire d'une réponse.

Vérifié dans Chromium face à un faux GitHub, sur ordinateur, sur un téléphone simulé et en thème sombre.

Vérifié par Lucas sur le vrai dépôt :

- Le 6 décembre : noter une idée, depuis l'ordinateur et depuis le téléphone.
- Le 10 décembre : changer l'état d'une tâche, depuis le téléphone. Seule la case d'état a changé dans `pilotage/taches.md`.
- Le 15 décembre : accepter une fusion depuis l'application (n° 7 du dépôt de pilotage).

Pas encore vérifié sur le vrai dépôt : répondre à une question (aucune n'attendait).

## Les règles à respecter

- Aucune installation et aucune étape de construction : des fichiers servis tels quels par GitHub Pages.
- Ce dépôt est public. Il ne contient jamais de donnée du projet, ni de jeton, ni d'adresse secrète.
- Tout texte venu du dépôt s'affiche comme du texte, jamais comme du code.
- Les jetons restent dans le navigateur de chaque appareil et ne partent que vers le service auquel ils servent.
- Aucun appel à Claude pour afficher ou surveiller : l'application ne doit rien coûter au repos.
- Accepter une fusion reste un geste de Lucas, confirmé à chaque fois.
- Les fichiers portent un numéro de version dans leur adresse (`?v=`), à augmenter à chaque livraison.
- Chaque livraison passe par une branche et une demande de fusion, avec ce qui a été vérifié et ce qui ne l'a pas été.

## Ce qui reste à construire

### 1. Écrire dans le dépôt

Livré : voir « Ce qui existe ». Restent deux essais sur le vrai dépôt : répondre à la première question posée par une session, et accepter la prochaine fusion depuis l'application.

### 2. Lancer une session par tâche

Construit le 10 décembre 2026. Essayé avec succès par Lucas le 15 décembre 2026, sur le vrai dépôt, avec le profil `sonnet-moyen` (voir plus bas).

Décisions de Lucas du 10 décembre 2026 :

- Passer par GitHub Actions (des programmes que GitHub exécute lui-même dans un dépôt), puisque la page ne peut pas appeler Claude directement (voir plus bas).
- L'application démarre le programme par un appel direct à GitHub. Le jeton d'écriture reçoit pour cela le droit Actions en écriture.
- L'adresse de chaque session lancée s'écrit dans un fichier du dépôt de pilotage, sur la branche principale.
- Huit profils : Sonnet, Opus, Haiku et Fable, chacun en effort moyen et en effort élevé. Un profil est une tâche planifiée Claude avec son jeton.

Comment ça marche :

1. Sur une tâche qui n'est pas faite, « Lancer… » propose les profils de `pilotage/profils.md`. Un profil sans identifiant de déclencheur est grisé.
2. « Lancer la session » démarre le programme `.github/workflows/lancer-session.yml` du dépôt de pilotage, avec le nom de la tâche, le profil et un repère.
3. Le programme vérifie la tâche et le profil, puis appelle le déclencheur du profil avec le jeton rangé dans le secret GitHub `CLAUDE_<PROFIL>`. Il n'essaie jamais deux fois : un second appel lancerait une seconde session.
4. Il ajoute une ligne à `pilotage/lancements.md` sur la branche principale : réussite avec l'adresse de la session, ou échec avec sa raison.
5. L'application voit le changement à sa vérification suivante. Sur la tâche apparaît « Ouvrir dans Claude », qui ouvre la session dans sa propre fenêtre. Après un échec, le lien de la dernière session réussie reste.

La consigne enregistrée dans chaque tâche planifiée est dans `pilotage/consigne-lancement.md` : elle dit quoi faire du nom de tâche reçu, qui arrive comme une donnée.

À faire par Lucas avant le premier essai, dans l'ordre :

1. Accepter les deux fusions : celle du dépôt de pilotage (branche `application-lancement`) et celle de ce dépôt. Le programme doit être sur la branche principale pour démarrer.
2. Vérifier que les crédits d'usage payants sont désactivés dans `claude.ai/settings/usage`, et regarder les minutes gratuites de GitHub Actions dans les réglages de facturation de GitHub.
3. Ajouter le droit Actions en lecture et écriture au jeton d'écriture (voir `README.md`).
4. Pour un premier profil seulement : créer la tâche planifiée, son déclencheur « API », copier son jeton dans le secret GitHub du dépôt de pilotage (Settings, Secrets and variables, Actions), et écrire l'identifiant `trig_…` dans `pilotage/profils.md`.
5. Lancer une tâche simple, puis ouvrir la session.

Vérifié le 10 décembre 2026 dans la documentation (`https://code.claude.com/docs/en/routines` et `https://platform.claude.com/docs/en/api/claude-code/routines-fire`) :

- Le déclencheur se crée seulement sur le web, dans `claude.ai/code/routines` : ouvrir la tâche planifiée, ajouter un déclencheur « API », copier l'adresse d'appel, générer le jeton. Le jeton ne s'affiche qu'une fois. « Regenerate » le remplace, « Delete token » supprime le déclencheur. C'est un réglage du compte de Lucas : il le fait lui-même.
- L'appel : `POST https://api.anthropic.com/v1/claude_code/routines/{identifiant trig_…}/fire`, avec les en-têtes `Authorization: Bearer <jeton>` et `anthropic-version`, et un corps facultatif `{"text": "…"}` (65 536 caractères au plus).
- Le coût : les sessions lancées consomment l'abonnement Claude, comme une session ouverte à la main. Pas de facturation à part. Au-delà de la limite de l'abonnement, les lancements sont refusés, sauf si les crédits d'usage payants sont activés dans `claude.ai/settings/usage`.
- Les limites : 30 lancements par heure pour une tâche planifiée, 100 appels par heure pour le compte. Au-delà, l'appel échoue (erreur 429). Aucune limite par jour n'est écrite.
- Le statut : aperçu de recherche, interface expérimentale qui peut changer.
- La réponse : `claude_code_session_id` et `claude_code_session_url`, l'adresse de la session à ouvrir. L'appel rend la main dès la session créée. Chaque appel crée une nouvelle session : un appel répété lance deux sessions.
- Le modèle et l'effort se choisissent dans la tâche planifiée, pas dans l'appel. Le corps ne connaît que `text`. Pour plusieurs choix, il faut une tâche planifiée par couple modèle et effort, chacune avec son jeton.
- Le texte envoyé arrive dans la session comme une donnée, pas comme une consigne. La consigne enregistrée doit dire quoi en faire.
- Le jeton ne sert qu'à lancer cette tâche planifiée : il ne lit rien et n'ouvre pas le compte. Mais qui l'obtient peut lancer jusqu'à 30 sessions par heure et user l'abonnement.

Vérifié le 10 décembre 2026 par un appel sans jeton, qui ne peut rien lancer : le serveur refuse la demande préalable du navigateur (`OPTIONS`, réponse 405) et ne renvoie aucune autorisation CORS (la règle qui permet à une page d'un site d'appeler un autre site). **Une page servie par GitHub Pages ne peut donc pas appeler ce déclencheur directement.** D'où le passage par GitHub Actions.

Vérifié face à des faux : l'application dans Chromium face à un faux GitHub (choix du profil, envoi, « Ouvrir dans Claude », refus, échec, téléphone), et le script du programme face à un faux serveur Claude et un faux dépôt Git (sept cas).

Vérifié par Lucas le 15 décembre 2026, sur le vrai dépôt, depuis son ordinateur :

- Le droit Actions en écriture du jeton d'écriture suffit pour démarrer le programme, et GitHub accepte cet appel depuis le navigateur.
- Le programme retrouve le secret par son nom calculé, appelle le déclencheur et écrit la ligne de `pilotage/lancements.md` avec l'adresse de la session.
- Une tâche planifiée peut n'avoir qu'un déclencheur « API », sans horaire : on choisit « API » à la place de « Planification ».
- Le jeton s'affiche juste après la création du déclencheur. L'identifiant `trig_…` se lit dans l'adresse d'appel de la tâche planifiée.
- « Ouvrir dans Claude » ouvre la session dans sa propre fenêtre. Le modèle et l'effort sont ceux du profil (Sonnet 5.5, moyen).
- La session a trouvé la tâche, écrit sa passation et poussé sa branche. Son fichier d'état est arrivé dans « Sessions ».

Ce que l'essai a appris :

- L'adresse renvoyée commence par `https://claude.ai/code/cse_…`, et non `session_…` comme dans la documentation. L'application l'accepte : elle ne contrôle que le début, `https://claude.ai/`.
- La session n'a pas ouvert de demande de fusion : elle a compris « fusion proposée » comme « laisser Lucas fusionner ». La consigne et les règles du dépôt de pilotage le disent désormais clairement. La consigne corrigée doit être recollée dans chaque tâche planifiée.

Pas vérifié :

- Les minutes de GitHub Actions disponibles sur le compte de Lucas. La règle générale a été vérifiée le 15 décembre 2026 : voir la partie 3.
- Que Haiku propose un réglage d'effort. Que Fable ne demande pas de crédits d'usage payants sur l'abonnement de Lucas.
- Un lancement avec les sept autres profils. Leurs tâches planifiées, secrets et déclencheurs sont en place depuis le 15 décembre 2026, et les huit profils s'affichent prêts dans l'application. Le premier lancement de chacun confirmera son jeton.

### 3. La reprise après une fusion

Construit le 15 décembre 2026. Un premier tour à vide a réussi sur le vrai dépôt. Aucune session n'a encore été lancée par la reprise.

Quand Lucas accepte une fusion, la suite du travail repart seule, si la passation de cette fusion le demande.

Décisions de Lucas du 15 décembre 2026 (option C, parmi trois) :

- Pas de tâche planifiée Claude à déclencheur GitHub. Un programme GitHub Actions, « Reprendre après une fusion », réutilise le lancement de la partie 2 : mêmes huit tâches planifiées, mêmes secrets, même consigne.
- Le profil de la suite est nommé dans la passation. Sans profil nommé, c'est `sonnet-moyen`.
- Toutes les fusions vers `main` sont examinées. Seules celles dont la passation nomme une suite valable lancent une session.
- Il n'y a pas de session de reprise : la suite est une session de lancement ordinaire, qui reçoit « Tâche », « Profil » et « Demande : reprise-<numéro de la demande> ».

Les options écartées :

- A. Une tâche planifiée Claude avec un déclencheur GitHub, qui fait elle-même la suite. Contre : un aperçu de recherche jamais essayé, l'application GitHub de Claude à installer, une session Claude à chaque fusion, un profil unique, et pas de « Ouvrir dans Claude ».
- B. La même tâche, en simple aiguilleur qui démarre « Lancer une session ». Contre : les mêmes inconnus, et rien ne prouve qu'une session du nuage peut démarrer un programme GitHub.

Comment ça marche :

1. Une session finit sa tâche. Dans sa passation, la section « Suite après la fusion de cette note » dit « Aucune suite automatique. », ou bien `Tâche : <nom exact>` et, si besoin, `Profil : <profil>`. Le format est dans le `CLAUDE.md` du dépôt de pilotage.
2. Lucas relit la suite dans la demande de fusion, la change s'il veut, puis accepte.
3. GitHub démarre `.github/workflows/reprendre-apres-fusion.yml` dans le dépôt de pilotage. Le script `reprendre_apres_fusion.py` demande à GitHub si la demande est bien fusionnée dans `main`, puis lit la passation qu'elle ajoute.
4. Rien ne part dans ces cas :
   - aucune suite nommée ;
   - aucune passation ajoutée, comme pour un simple réglage ;
   - une demande fermée sans fusion ;
   - une fusion déjà traitée, c'est-à-dire que son repère est déjà dans `pilotage/lancements.md`.
5. La suite est refusée, avec une ligne d'échec et sa raison dans `pilotage/lancements.md`, dans ces cas :
   - la tâche est introuvable, ou plusieurs tâches portent son nom ;
   - la tâche n'est pas à l'état `a_faire` ;
   - le profil est inconnu ;
   - une session a déjà été lancée pour cette tâche ;
   - la demande ajoute plusieurs passations ;
   - la suite nomme plusieurs tâches.
6. Sinon, le programme appelle `lancer_session.py`, comme le bouton « Lancer », et l'application montre « Ouvrir dans Claude » sur la tâche.

Comment la boucle est évitée :

- Chaque pas demande une fusion acceptée par Lucas. Aucune session ne fusionne.
- Seule compte la passation ajoutée par la fusion, jamais « la dernière passation ».
- Une fusion ne lance qu'une fois : le repère `reprise-<numéro>`.
- Une tâche déjà lancée, ou qui n'est plus `a_faire`, n'est pas relancée.
- Ce que le programme écrit avec son propre jeton (`GITHUB_TOKEN`) ne démarre aucun programme. La ligne de `lancements.md` ne relance donc rien.
- Pour tout arrêter : dans l'onglet Actions du dépôt de pilotage, « Reprendre après une fusion », puis « Disable workflow ».

Vérifié le 15 décembre 2026 dans la documentation de Claude (`https://code.claude.com/docs/en/routines`) :

- Le déclencheur GitHub d'une tâche planifiée propose `pull_request.closed`, avec un filtre « Is merged ». Il demande l'application GitHub de Claude installée sur le dépôt. Il est en aperçu de recherche.
- Ses plafonds d'événements par heure ne sont pas chiffrés. Au-delà, les événements sont perdus.
- Chaque exécution consomme l'abonnement, comme une session ouverte à la main.
- La session démarre sur le dernier enregistrement de la branche de la demande. La documentation ne dit pas si elle reçoit le numéro ou la branche de la demande.
- Les demandes de fusion d'une session portent le nom GitHub de Lucas. C'est confirmé sur les 12 demandes du dépôt de pilotage : un filtre sur l'auteur ne distingue rien.

Vérifié le 15 décembre 2026 dans la documentation de GitHub, lue dans sa source (le dépôt `github/docs`) parce que `docs.github.com` est refusé depuis la session :

- Démarrer un programme à une fusion se fait avec `pull_request` de type `closed`, puis en vérifiant que la demande est fusionnée. Le script le vérifie en demandant à GitHub, sans se fier aux données de l'événement.
- Les événements produits avec `GITHUB_TOKEN` ne démarrent aucun programme, sauf `workflow_dispatch` et `repository_dispatch`.
- Les minutes : un compte GitHub Free a 12 $ de calcul inclus par mois pour les dépôts privés, soit 2 000 minutes à 0,006 $. Sans moyen de paiement enregistré, l'usage est bloqué une fois le quota épuisé. Avec un moyen de paiement, les budgets du compte limitent la dépense. Un tour de reprise dure moins d'une minute.

Vérifié face à des faux : 21 essais du script, face à un faux GitHub, un faux serveur Claude et un faux dépôt Git (`python3 .github/scripts/test_reprendre_apres_fusion.py` dans le dépôt de pilotage). Ils couvrent la suite valable jusqu'à l'appel de Claude, chaque refus et chaque cas où rien ne part.

Vérifié sur le vrai dépôt le 15 décembre 2026, à la fusion de la demande n° 13 du dépôt de pilotage, qui ajoutait le programme :

- Le programme s'est déclenché sur la fusion même qui l'ajoutait.
- GitHub lui a transmis le numéro de la demande (13).
- Le programme a demandé à GitHub les fichiers de la demande et a trouvé sa passation.
- Il a dit « Rien à lancer : la passation ne nomme aucune suite ». Les deux étapes de lancement ont été sautées, et rien n'a été écrit dans `pilotage/lancements.md`.

Pas vérifié :

- Un vrai lancement par la reprise, ni un refus écrit dans `pilotage/lancements.md`.
- L'offre GitHub de Lucas, et si une carte est enregistrée.

### 4. Préciser une tâche avant de la lancer

Construit le 15 décembre 2026. Pas encore essayé sur le vrai dépôt.

Demandé par Lucas le 15 décembre 2026. Une tâche au nom trop vague, lancée telle quelle, ne transmet que ce nom à la session. Lucas veut l'aiguiller avant le lancement, avec du texte, des images et des fichiers.

L'appel qui crée la session n'accepte que du texte (le champ `text`, 65 536 caractères au plus) : une image ou un fichier doit être dans le dépôt de pilotage, que la session clone et lit.

Décision de Lucas du 15 décembre 2026 : **une fiche par tâche dans le dépôt de pilotage**. Écartés : un texte tapé au moment du lancement (sans image ni fichier, gardé nulle part), et les deux à la fois.

Décisions de Lucas du 15 décembre 2026, au début de la construction :

- 1A. La fiche s'écrit directement sur `main`, comme l'état d'une tâche. C'est une exception réservée à Lucas, écrite dans les règles du dépôt de pilotage. Écarté : une demande de fusion par fiche, que Lucas aurait dû accepter lui-même, et qu'une tâche lancée avant la fusion n'aurait pas vue.
- 2C. Le « Produit » d'une tâche se change toujours. Son nom ne change que si elle n'a jamais été lancée, pour garder le lien avec `pilotage/lancements.md`. La ligne « Tâche » de sa fiche suit, dans le même enregistrement. Écartés : rien changer (A), le produit seulement (B).
- 3A. 5 Mo au plus par pièce jointe. Les photos sont réduites à 2 576 px et converties en JPEG. Écartés : 25 Mo (B), 10 Mo sans réduction (C). Un fichier plus lourd reste sur l'ordinateur de Lucas : il écrit dans la fiche où il se trouve, et une session ouverte sur le PC le lit. C'est rare, d'après Lucas.
- 4A. Une pastille « Fiche · n pièces » sur la tâche. « Retirer » supprime le fichier sur `main`, après une confirmation. Git garde l'ancienne version dans l'historique. Écarté : retirer la seule mention, car la session lit tout le dossier.

Comment ça marche :

1. « Préciser… » sous une tâche ouvre sa fiche, avec trois parties : le texte pour la session, les pièces jointes et la ligne de la tâche. Sans jeton d'écriture, « Voir la fiche » la montre sans rien proposer d'écrire.
2. Le texte s'écrit dans `pilotage/fiches/<nom>.md`. Le nom vient de celui de la tâche : minuscules, sans accent, un tiret entre les mots, 60 caractères au plus. Si ce nom est déjà pris par une autre fiche, l'application prend `<nom>-2`.
3. La ligne `- Tâche : <nom de la tâche>` de la fiche fait le lien avec la tâche, et non le nom du fichier. Une tâche renommée garde donc son fichier.
4. Les pièces jointes vont dans `pilotage/fiches/<nom>/`, une par enregistrement. Leurs noms s'écrivent sans accent ni espace, et un nom déjà pris reçoit `-2`.
   - Sur ordinateur : « Ajouter des fichiers », plusieurs à la fois.
   - Sur téléphone, en plus : « Prendre une photo ».
   - Une image trop grande, ou dans un format que Claude ne lit pas (le HEIC d'un iPhone), est réduite à 2 576 px et convertie en JPEG. La conversion retire aussi la position GPS de la photo.
   - Une capture d'écran en PNG reste en PNG.
   - Un fichier que le navigateur ne sait pas ouvrir part tel quel.
   - Un fichier de plus de 5 Mo est refusé, avec l'explication.
5. Les images se montrent en aperçu, les autres fichiers ont un lien vers GitHub. « Retirer… » demande une confirmation.
6. Renommer une tâche qui a une fiche écrit les deux fichiers en un seul enregistrement, par les appels « Git » de GitHub (`git/trees`, `git/commits`, puis `git/refs` sans forcer). Si `main` a bougé entre-temps, GitHub refuse : l'application relit tout et recommence une fois.
7. Rien n'est écrasé sans le savoir, comme pour le reste de l'application : empreinte de la version lue pour la fiche et pour une pièce à retirer, et contrôle des cellules lues pour la ligne de la tâche.
8. Le `CLAUDE.md` du dépôt de pilotage dit, dans « Avant de travailler », de lire la fiche et toutes ses pièces jointes. Il dit aussi comment la trouver (`grep -lxF -- "- Tâche : <nom>" pilotage/fiches/*.md`) et comment lire chaque format. La consigne des tâches planifiées n'a pas changé : rien à recoller.
9. Une session lit la fiche quand elle démarre. Après un changement, l'application rappelle de prévenir une session déjà lancée dans sa conversation.

Pour la lecture, l'application fait un appel de plus à chaque relecture : la liste du dossier `pilotage`. Le contenu du dossier des fiches (`git/trees` avec `recursive=1`) et le texte de chaque fiche ne sont relus que s'ils ont changé.

Vérifié le 15 décembre 2026 dans la documentation de GitHub, lue dans sa source (dépôts `github/docs` et `github/rest-api-description`) :

- La taille d'un fichier : Git prévient au-delà de 50 Mio, et GitHub refuse un fichier de plus de 100 Mio. Par l'interface web, 25 Mio au plus. Un dépôt devrait rester sous 1 Go.
- L'appel qui écrit un fichier (`PUT /contents/…`) n'a aucune limite de taille écrite. Le contenu part en base 64, qui le grossit d'un tiers. Sa lecture marche jusqu'à 100 Mo, en mode « raw » au-delà de 1 Mo.
- Un appel qui dure plus de 10 secondes chez GitHub est coupé.
- On ne peut pas créer plus de 80 contenus par minute ni 500 par heure. GitHub conseille d'écrire les fichiers l'un après l'autre, d'où un envoi après l'autre.
- Le droit « Contents » du jeton d'écriture couvre tout ce que fait la fiche : écrire et supprimer un fichier, lire un arbre, créer un arbre et un enregistrement, avancer une branche. Rien à changer au jeton.
- L'API accepte les appels venus d'une page web de n'importe quelle adresse (CORS). Depuis la session, le relais réseau répond lui-même aux demandes préalables : ce point n'a pas pu être essayé ici.

Vérifié le 15 décembre 2026 dans la documentation de Claude (`code.claude.com/docs/en/tools-reference` et `platform.claude.com/docs/en/build-with-claude/vision`) :

- L'outil de lecture d'une session lit le texte, les images PNG, JPEG, GIF et WebP, et les PDF. Un PDF de plus de 10 pages se lit par tranches de 20 pages, avec le programme `pdftoppm`.
- Il refuse `.xlsx`, `.heic`, `.zip` et les autres fichiers binaires. La session passe alors par une commande.
- Une image plus grande que 2 576 px de côté est réduite par Claude (modèles 4.7 et suivants ; 1 568 px pour les autres). Il est inutile d'envoyer plus grand.
- Essai dans une session du nuage, avec des fichiers inventés : `pandoc`, `python-docx`, `openpyxl`, `python-pptx`, LibreOffice, `pdftoppm` et ImageMagick, qui sait lire le HEIC, sont installés. Un Word, un Excel et un PowerPoint ont été relus sans peine.

Vérifié face à des faux : 28 essais de `lib.js` et 28 essais de la page dans Chromium face à un faux GitHub. Les essais de la fiche couvrent :

- la pastille, et l'aperçu d'une image du dépôt privé ;
- une fiche créée sans prendre le nom d'une autre ;
- des fichiers envoyés octet pour octet, et un fichier trop lourd refusé ;
- une grande photo réduite à 2 576 px, et un HEIC envoyé tel quel ;
- un retrait confirmé ;
- un renommage en un seul enregistrement, avec la branche principale qui bouge pendant l'envoi ;
- un nom déjà pris, refusé ;
- une fiche changée entre-temps, pas écrasée ;
- la lecture seule ;
- le téléphone simulé (photo, fiche, retrait), et le thème sombre.

Deux contrôles cassés exprès ont bien été attrapés.

Pas vérifié :

- Sur le vrai dépôt : écrire une fiche, envoyer une photo depuis le téléphone, retirer une pièce, renommer une tâche, et une session qui lit la fiche.
- La taille réelle que GitHub accepte en un envoi depuis le navigateur, et sa durée sur le réseau du téléphone. Avec 5 Mo, l'envoi pèse moins de 7 Mo.
- Les appels « Git » (`git/trees`, `git/commits`, `git/refs`) depuis le navigateur. Ils sont dans la documentation, mais pas encore essayés sur le vrai dépôt : seule la suppression d'une branche l'a été.
- La conversion HEIC sur un vrai iPhone : Safari sait ouvrir ce format et devrait le convertir, Chromium ne le sait pas.
- La liste des outils installés dans les sessions lancées par les tâches planifiées, et sur le PC. La documentation ne la garantit pas.

### 5. Les modules et les dispositions

Construit le 15 décembre 2026. Pas encore essayé par Lucas dans son navigateur.

Ce que demandait le cahier :

- Chaque panneau est un module que Lucas place, agrandit ou retire.
- Des dispositions enregistrées, au moins trois : conception, construction, revue de la semaine.
- Un module peut se détacher dans sa propre fenêtre, pour le second écran.
- Le thème et la luminosité peuvent se choisir module par module.
- Sur le téléphone : la liste des questions, la lecture d'une question en entier avec toutes ses options, la réponse, et la note d'une idée.

Les maquettes : `https://claude.ai/artifact/TG4y2g9TQzePTE5dKb7qEP`. « Galerie » et « Registre », qui y figurent, ne sont pas construits : aucun fichier du dépôt de pilotage ne les alimente encore.

Décisions de Lucas du 15 décembre 2026 :

- 1A. Les dispositions sont gardées dans la mémoire du navigateur (`localStorage`, la petite réserve où l'application garde déjà les jetons et le thème). Chaque appareil a les siennes, et rien ne s'écrit dans le dépôt. Écartés : un fichier `pilotage/dispositions.json` sur `main` (B : un enregistrement à chaque déplacement), et A avec un copier-coller de la disposition (C, possible plus tard).
- 2A. Une grille où les modules se suivent dans un ordre, avec une largeur (un tiers, la moitié, deux tiers, toute la ligne) et une hauteur (selon le contenu, moyenne ou grande avec défilement). Écartés : un placement libre avec poignées (B), des colonnes (C).
- 3A. L'accueil devient le tableau de modules. Le menu gagne une section « Dispositions ». Les rubriques restent des pages entières, et chaque module a « Ouvrir en grand ». Écarté : tout en modules, sans rubriques (B).
- 4A. « Détacher » ouvre la même page dans sa propre fenêtre, avec ce seul module. Chaque fenêtre lit GitHub elle-même. Écartés : une seule fenêtre qui lit et transmet aux autres (B), la fenêtre « image dans l'image » de Chrome (C).
- 5A. Chaque module a son thème (comme la page, clair ou sombre) et sa luminosité, rangés dans la disposition. Écartés : un thème par disposition (B), une luminosité commune (C).
- 6B. Sur un écran de 720 px de large ou moins, la disposition « Téléphone » est choisie d'office, avec une barre d'onglets en bas. Écartés : la même chose sans barre (A), pas de disposition propre (C).

Comment ça marche :

1. Cinq dispositions d'origine :

   | Disposition | Modules |
   |---|---|
   | Aujourd'hui | l'ancienne page d'accueil |
   | Conception | À décider, Noter une idée, Idées, Dernière passation, Leçons |
   | Construction | Compteurs, Sessions récentes, Fusions à relire, Tâches |
   | Revue de la semaine | Passations, Leçons, Tâches, Idées, Fusions à relire |
   | Téléphone | À décider, Noter une idée, Fusions à relire, Sessions récentes |

2. Dix modules en tout : Compteurs, À décider, Sessions récentes, Tâches, Fusions à relire, Dernière passation, Noter une idée, Idées, Passations, Leçons. Un module ne figure qu'une fois par disposition. Les gestes d'écriture (répondre, accepter une fusion, lancer, préciser) marchent dans les modules comme dans les pages.
3. « Modifier la disposition » montre, sur chaque module, « Glisser », « Avancer », « Reculer », « Retirer », et les choix de largeur, de hauteur et de thème. Hors de ce mode, rien ne se déplace par erreur. Le même cadre permet de renommer la disposition, d'ajouter un module, de copier la disposition et de la supprimer après une confirmation. Les réglages permettent de remettre les dispositions d'origine, après une confirmation.
4. « Glisser » marche à la souris et au doigt (les événements « pointer » du navigateur, sans bibliothèque). Le module se pose avant ou après celui qui est visé, selon la moitié pointée, et une barre bleue montre la place. « Avancer » et « Reculer » font la même chose au clavier.
5. La disposition choisie est gardée pour chaque taille d'écran : sur un même appareil, le large et l'étroit ont chacun la leur.
6. Une mémoire abîmée ou venue d'une ancienne version est réparée à la lecture : ce qui est inconnu ou en double est écarté, et l'application retombe sur les dispositions d'origine plutôt que de casser la page.
7. « Détacher » ouvre `index.html?disposition=<identifiant>&module=<type>` dans une fenêtre surgissante (« pop-up »). Cette fenêtre :
   - montre ce seul module, en pleine largeur, avec le thème du module, choisi avant l'affichage pour éviter un éclair ;
   - fait sa propre vérification toutes les 20 secondes (deux appels à GitHub), comme la fenêtre principale. Trois fenêtres font environ 1 100 appels par heure, sous la limite de 5 000 du jeton ;
   - donne signe de vie toutes les 4 secondes dans la mémoire du navigateur. Tant que ce signe a moins de 12 secondes, la fenêtre principale montre « Ce module est ouvert dans une autre fenêtre », avec « Ramener ici » ;
   - se ferme quand on clique « Ramener ici ». Si le navigateur refuse de la fermer, elle le dit ;
   - suit les changements faits dans l'autre fenêtre (thème, luminosité, dispositions), par l'événement `storage` du navigateur.
8. La page ne peut pas choisir seule l'écran d'une fenêtre sans une permission spéciale du navigateur : Lucas la glisse une fois sur le second écran. Si le navigateur bloque les fenêtres surgissantes, l'application le dit en français.
9. Le thème d'un module se calcule comme celui de la page, à partir d'un seul niveau de luminosité (`P.surfaces` dans `lib.js`). Les couleurs de `style.css` s'appliquent désormais à n'importe quel élément qui porte `data-theme`, et plus seulement à la page entière.
10. Sur le téléphone :
    - la barre d'onglets en bas : Accueil, À décider (avec le nombre de questions en attente), Idées, Tâches, Plus ;
    - « Plus » ouvre le menu complet, dispositions et rubriques ;
    - « Détacher » n'y est pas proposé ;
    - une question s'ouvre en entier, avec toutes ses options et la réponse, comme avant.

Vérifié face à des faux, le 15 décembre 2026 :

- 34 essais de `lib.js` (6 nouveaux), dont la réparation d'une mémoire abîmée et l'écart de contraste constant d'un thème.
- 37 essais de la page dans Chromium face à un faux GitHub (9 nouveaux), qui couvrent :
  - les cinq dispositions et le choix gardé après un rechargement ;
  - ajouter, retirer, élargir, avancer et reculer un module, sans rien écrire sur GitHub ;
  - glisser à la souris ;
  - renommer, copier, supprimer et remettre les dispositions d'origine ;
  - une mémoire abîmée ;
  - un module sombre dans une page claire, et l'inverse ;
  - une fenêtre détachée qui lit GitHub, suit le thème choisi dans l'autre fenêtre, et se ferme par « Ramener ici » ou à la main ;
  - le téléphone simulé (barre d'onglets, « Plus », une idée notée depuis le module, le mode modification) ;
  - le thème sombre.
- Deux contrôles cassés exprès ont bien été attrapés : le thème d'un module ignoré, et une fenêtre détachée qui ne libère pas sa place.
- Les captures d'écran ont été relues : ordinateur, mode modification, fenêtre détachée, téléphone, thème sombre.

Pas vérifié :

- Dans le navigateur de Lucas (Opera GX) :
  - l'ouverture d'une fenêtre surgissante ;
  - sa place retenue sur le second écran ;
  - la fermeture par « Ramener ici » ;
  - le suivi entre les fenêtres.
- Le glisser au doigt sur un vrai téléphone. Seule la souris a été essayée ; au doigt, « Avancer » et « Reculer » ont été essayés sur un téléphone simulé.
- Safari sur iPhone.

### 6. Piloter les sessions du PC

Construit le 15 décembre 2026. Pas encore essayé sur le PC.

Le point de départ : les sessions du PC n'écrivaient pas de fichier d'état, et la commande `claude` n'est pas installée dans le terminal du PC. Lucas y travaille avec l'application de bureau Claude, onglet Code, dans un clone du dépôt de pilotage.

Vérifié le 15 décembre 2026 dans la documentation de Claude Code (`code.claude.com/docs/en/remote-control`, `desktop`, `desktop-scheduled-tasks`, `deep-links`, `hooks`, `env-vars`, `setup`, `routines`) :

- Rien ne permet à une page, ni à un programme, de démarrer une session sur le PC :
  - l'application de bureau n'a ni adresse ni lien pour cela (`claude-cli://` ouvre un terminal et demande la commande `claude`) ;
  - Remote Control n'a pas d'interface de programmation publique ;
  - une tâche planifiée du nuage tourne chez Anthropic, jamais sur le PC.
- Les tâches planifiées locales de l'application de bureau ne partent que selon un horaire ou par « Run now », dans l'application, et seulement si le PC est éveillé.
- Remote Control relie une session du PC à claude.ai et au téléphone. Il s'active dans l'application de bureau (Settings > Code, « Connect new sessions to Remote Control », ou `/remote-control` dans une session), sans la commande `claude`. Il faut un abonnement Claude, pas de clé d'API. Le PC doit rester allumé et la session ouverte. Les demandes de permission arrivent sur les appareils reliés.
- « Let your phone and claude.ai start sessions here » (Settings > Code, version 2.1.302 au moins) permet de démarrer une session sur le PC depuis le téléphone. La documentation ne le décrit que pour les Projets, en bêta publique.
- Les scripts automatiques du projet (« hooks ») tournent dans l'application de bureau. Sous Windows, ils passent par Git Bash s'il est installé, sinon par PowerShell. Le script d'état a déjà tourné sur le PC le 6 décembre 2026 : il y laissait un fichier, d'où sa coupure ce jour-là.
- `CLAUDE_CODE_REMOTE_SESSION_ID` donne l'identifiant d'une session du nuage. `CLAUDE_CODE_BRIDGE_SESSION_ID` donne celui de Remote Control, tant que la session y est reliée. La documentation dit que l'adresse d'une session reliée est `https://claude.ai/code/<identifiant>`, sans dire que c'est cet identifiant-là.

Décisions de Lucas du 15 décembre 2026 :

- 1C. Le script d'état écrit aussi sur le PC, avec le lieu `pc`, sur la branche de la session, jamais sur `main`. Il ajoute l'adresse de la session : dans le nuage, `https://claude.ai/code/<CLAUDE_CODE_REMOTE_SESSION_ID>` ; sur le PC, `https://claude.ai/code/<CLAUDE_CODE_BRIDGE_SESSION_ID>` si la session est reliée par Remote Control. L'application en fait « Ouvrir dans Claude » sur la session. Écartés : le script seul, sans adresse (A), et rien dans le dépôt, tout par la liste de claude.ai (B).
- 2A. « Lancer sur le PC… » prépare la demande et la copie dans le presse-papiers. Lucas la colle dans une nouvelle session de l'application de bureau, ou sur claude.ai/code depuis le téléphone. Rien ne s'écrit sur GitHub. Écartés :
  - une tâche planifiée locale qui passe toutes les heures (B) : chaque passage consomme l'abonnement, même quand rien n'attend ;
  - la commande `claude` en mode serveur (C) : une installation, un terminal à garder ouvert, et toujours pas de départ depuis l'application ;
  - un programme du PC qui surveille GitHub (D) : le plus lourd, avec un jeton à ranger sur le PC.
- 3A. Une session du PC travaille dans une copie de travail séparée (case « Worktree » de l'application de bureau), sur sa propre branche. Écarté : le clone lui-même (B), une seule session à la fois, et invisible si elle oublie sa branche.

Comment ça marche :

1. Sous chaque tâche qui n'est pas faite, « Lancer sur le PC… » montre la demande, en lecture seule, avec « Copier la demande », un lien vers claude.ai/code et « Fermer ». Le bouton est là aussi sans jeton d'écriture, puisque rien ne s'écrit.
2. La demande commence par `Tâche : <nom exact>`. Elle dit de récupérer `main` (`git pull --ff-only origin main`), de lire `CLAUDE.md`, de vérifier la ligne de la tâche, de travailler sur sa branche, et de finir par une demande de fusion. Elle est écrite par `P.demandePC` dans `lib.js`.
3. Si le navigateur refuse la copie, le texte est sélectionné, pour une copie à la main.
4. Le `CLAUDE.md` du dépôt de pilotage a une section « Une session sur le PC » : la copie de travail, `main` à récupérer, que faire si la case « Worktree » a été oubliée, et le lien à donner à Lucas pour la demande de fusion si `gh` manque sur le PC. `.claude/worktrees/` est ignoré par Git.
5. À chaque fin de tour, le script d'état pousse le fichier de la session sur sa branche. Il n'attend jamais de réponse au clavier : sans réseau, il enregistre sur place et pousse au tour suivant.
6. « Sessions » montre « Sur le PC » ou « Dans le nuage », et « Ouvrir dans Claude » quand le fichier porte une adresse de la forme `https://claude.ai/code/<identifiant>`. Une autre adresse est ignorée.

Vérifié face à des faux, le 15 décembre 2026 :

- 36 essais de `lib.js` (2 nouveaux) : la lecture d'un fichier d'état, dont les adresses douteuses, et la demande pour le PC.
- 41 essais de la page dans Chromium face à un faux GitHub (4 nouveaux) :
  - une session du PC qui attend, une du nuage, un ancien fichier `local` avec une adresse piégée ;
  - « Ouvrir dans Claude » sur une session ;
  - « Lancer sur le PC… » : le texte, la copie, un refus de copie, rien d'écrit sur GitHub, et la lecture seule ;
  - le téléphone simulé en clair et en sombre, l'ordinateur en sombre.
- 9 essais du script d'état face à un faux dépôt Git (`python3 .github/scripts/test_etat.py` dans le dépôt de pilotage) : nuage, PC relié ou non, `main`, identifiant piégé, copie de travail séparée, travail en cours laissé de côté, réponse de l'application gardée, réseau coupé.
- Contrôles cassés exprès, tous attrapés : une adresse douteuse acceptée, « Lancer sur le PC… » sur une tâche faite, l'ancien script muet sur le PC, et le filtre des identifiants retiré.
- Les captures d'écran ont été relues : ordinateur, téléphone en clair et en sombre, ordinateur en sombre.

À faire par Lucas, dans l'ordre :

1. Accepter les deux fusions, puis faire `git pull` dans le clone du PC, sur `main`.
2. Dans l'application de bureau : Settings > Code, activer « Connect new sessions to Remote Control ». Pour démarrer depuis le téléphone, activer aussi « Let your phone and claude.ai start sessions here » s'il est proposé, avec le dossier du dépôt.
3. Sur une tâche simple : « Lancer sur le PC… », « Copier la demande », nouvelle session dans l'application de bureau, case « Worktree » cochée, coller, envoyer.
4. Après le premier tour, regarder « Sessions » dans l'application : la ligne « Sur le PC », puis « Ouvrir dans Claude ».

Pas vérifié :

- Une vraie session du PC : le script d'état sous Windows dans une copie de travail séparée, l'envoi par Git depuis le script, et le temps qu'il ajoute à chaque tour.
- Que `CLAUDE_CODE_BRIDGE_SESSION_ID` arrive au script d'état, et que `https://claude.ai/code/<cet identifiant>` ouvre bien la session. C'est le premier point à regarder lors de l'essai.
- Que `CLAUDE_CODE_REMOTE_SESSION_ID` arrive au script d'état d'une session du nuage. La forme de l'adresse, elle, est celle du premier lancement réel du 15 décembre (`https://claude.ai/code/cse_…`), qui s'est ouvert.
- Le départ d'une session du PC depuis le téléphone : le réglage n'est documenté que pour les Projets.
- La copie dans le presse-papiers sur un vrai téléphone et dans Opera GX. Chromium l'accepte.

## Défauts connus

- Le script d'état crée un enregistrement par tour sur la branche de la session.
- L'identifiant de session du fichier d'état n'est pas celui de l'adresse de la session. Depuis le 15 décembre 2026, le fichier porte aussi l'adresse (champ `adresse`), pas encore vue dans une vraie session.
- Une branche fusionnée qui n'est pas supprimée reste affichée dans « Sessions ». Une fusion acceptée depuis l'application supprime la branche si la case reste cochée.
- Une question gardée en réflexion n'apparaît plus dans « Aujourd'hui », seulement dans « À décider ».
- Si l'application et une session modifient la même ligne d'un fichier en même temps, le script d'état annule la fusion et ne peut plus envoyer. La session doit réunir les deux versions à son tour suivant.
- Si un même fichier existe sur la branche principale et sur une branche, l'application montre celui de la branche principale.

### Résolus

- Sur l'ordinateur de Lucas, changer l'état d'une tâche échouait sans réponse de GitHub, alors que noter une idée passait, et que le même changement passait depuis le téléphone. La cause était le bloqueur de publicité d'Opera GX, qui coupait l'appel. Lucas l'a désactivé pour le site de l'application le 10 décembre 2026. L'application garde son explication en français du message d'échec (au lieu de « Failed to fetch ») : elle reste utile si un autre bloqueur coupe un appel.

## Comment vérifier sans navigateur

Les fonctions de `lib.js` se testent seules avec Node : `node tests/test-lib.js`. La page entière se teste dans Chromium piloté par Playwright, face à un faux GitHub : `node tests/test-page.js`. Les premières versions avaient été contrôlées dans un navigateur simulé (le paquet `jsdom`). Les essais n'utilisent que des données inventées.

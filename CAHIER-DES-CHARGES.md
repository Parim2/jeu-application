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

- Les minutes gratuites de GitHub Actions et ce qui se passe une fois épuisées (documentation de GitHub non joignable depuis la session).
- Que Haiku propose un réglage d'effort. Que Fable ne demande pas de crédits d'usage payants sur l'abonnement de Lucas.
- Un lancement avec les sept autres profils. Leurs tâches planifiées, secrets et déclencheurs sont en place depuis le 15 décembre 2026, et les huit profils s'affichent prêts dans l'application. Le premier lancement de chacun confirmera son jeton.

### 3. La reprise après une fusion

Quand Lucas accepte une fusion, la suite du travail repart seule.

- Moyen prévu : une tâche planifiée déclenchée par GitHub, sur l'événement « demande de fusion fermée » avec le filtre « fusionnée ». Elle lance une nouvelle session sur le dépôt de pilotage.
- Cette session lit la dernière passation. Elle ne continue que si la section « Suite après la fusion de cette note » nomme une tâche. Sinon elle s'arrête sans rien faire.
- C'est une nouvelle session, pas la même conversation.
- Ce déclencheur est en aperçu de recherche. Jamais essayé.

### 4. Les modules et les dispositions

- Chaque panneau est un module que Lucas place, agrandit ou retire.
- Des dispositions enregistrées, au moins trois : conception, construction, revue de la semaine.
- Un module peut se détacher dans sa propre fenêtre, pour le second écran.
- Le thème et la luminosité peuvent se choisir module par module.
- Sur le téléphone : la liste des questions, la lecture d'une question en entier avec toutes ses options, la réponse, et la note d'une idée.

Les maquettes : `https://claude.ai/artifact/TG4y2g9TQzePTE5dKb7qEP`.

### 5. Piloter les sessions du PC

Le plus lointain. Les sessions du PC n'écrivent pas de fichier d'état. Il faudra décider comment l'application les voit et les lance. La commande `claude` n'est pas installée dans le terminal du PC.

## Défauts connus

- Le script d'état crée un enregistrement par tour sur la branche de la session.
- L'identifiant de session du fichier d'état n'est pas celui de l'adresse de la session.
- Une branche fusionnée qui n'est pas supprimée reste affichée dans « Sessions ». Une fusion acceptée depuis l'application supprime la branche si la case reste cochée.
- Une question gardée en réflexion n'apparaît plus dans « Aujourd'hui », seulement dans « À décider ».
- Si l'application et une session modifient la même ligne d'un fichier en même temps, le script d'état annule la fusion et ne peut plus envoyer. La session doit réunir les deux versions à son tour suivant.
- Si un même fichier existe sur la branche principale et sur une branche, l'application montre celui de la branche principale.

### Résolus

- Sur l'ordinateur de Lucas, changer l'état d'une tâche échouait sans réponse de GitHub, alors que noter une idée passait, et que le même changement passait depuis le téléphone. La cause était le bloqueur de publicité d'Opera GX, qui coupait l'appel. Lucas l'a désactivé pour le site de l'application le 10 décembre 2026. L'application garde son explication en français du message d'échec (au lieu de « Failed to fetch ») : elle reste utile si un autre bloqueur coupe un appel.

## Comment vérifier sans navigateur

Les fonctions de `lib.js` se testent seules avec Node : `node tests/test-lib.js`. La page entière se teste dans Chromium piloté par Playwright, face à un faux GitHub : `node tests/test-page.js`. Les premières versions avaient été contrôlées dans un navigateur simulé (le paquet `jsdom`). Les essais n'utilisent que des données inventées.

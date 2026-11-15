# Audit de sécurité — 15 novembre 2026

Demande de Jean-Pierre : vérifier toute l'application contre les attaques, corriger, tester, et
rendre compte. Ce document liste chaque point contrôlé, ce qui a été trouvé et ce qui a été fait.

## Résumé

| Gravité | Trouvé | Corrigé |
| --- | --- | --- |
| Élevée | 1 (aucune limite de tentatives de connexion) | Oui |
| Moyenne | 4 (en-têtes de sécurité absents, pas de vérification d'origine sur l'API, liens de redirection trop larges, comparaison de clé non constante) | Oui |
| Fonctionnel | 1 (les notifications sur le téléphone ne partaient jamais) | Oui |
| Faible | 2 (vulnérabilités dans les outils de développement ; contrôle des mots de passe déjà fuités indisponible en offre gratuite) | Documenté |

Aucune clé secrète n'a fui dans l'historique Git : **aucune clé n'a besoin d'être révoquée**.

## Point par point

| Demande | Constat | Action |
| --- | --- | --- |
| Vraie authentification | Supabase Auth (téléphone + mot de passe), puis verrou de l'appli (clé d'accès WebAuthn ou mot de passe). Inscription libre fermée : seuls les responsables créent les comptes. | Connexion par lien magique (email) désactivée, inutile. |
| Cacher les clés d'API | Seule la clé publique (« publishable ») part vers le téléphone ; elle ne donne accès qu'à ce que les règles RLS autorisent. La clé secrète n'est utilisée que dans le code serveur (`server-only`). | Rien à corriger. |
| Sécuriser la base | Toutes les tables ont des règles RLS ; le visiteur non connecté n'a accès à aucune table ; toutes les fonctions privilégiées fixent leur `search_path`. | Deux fonctions techniques retirées au public (`rls_auto_enable`, `set_updated_at`). |
| Imposer le HTTPS | Vercel redirige déjà tout en HTTPS. | En-tête HSTS (2 ans) + `upgrade-insecure-requests`. |
| Hacher les mots de passe | Supabase les stocke hachés (bcrypt) ; jamais en clair chez nous. | Longueur minimale portée à 8 caractères côté Supabase aussi. |
| Valider côté serveur | Toutes les actions serveur valident avec zod ; la base a ses propres contraintes. | Validation ajoutée sur `/api/push`. |
| Failles XSS | React échappe tout ; seuls deux `dangerouslySetInnerHTML`, à contenu fixe (script de l'écran bleu, QR code généré). | Politique CSP stricte : pas de script, de cadre ni d'objet venant d'ailleurs. |
| Journaliser les activités suspectes | Il n'existait que le journal des données (`audit_log`). | Nouveau **Journal de sécurité** (Administration) : connexions réussies et échouées, numéros bloqués. Après 5 échecs, les administrateurs reçoivent une notification. Les numéros y sont masqués. |
| Verrouiller les routes admin | Le proxy renvoie vers la connexion ; chaque page vérifie le droit (`requirePermission`) ; la base refuse de toute façon. | Testé : `/administration/securite` sans connexion → connexion. |
| Requêtes paramétrées | Aucune requête SQL écrite à la main dans l'appli : tout passe par l'API Supabase ou par des fonctions SQL à paramètres. | Rien à corriger. |
| Variables d'environnement | `src/lib/env.ts` refuse de démarrer s'il manque une variable obligatoire. | Rien à corriger. |
| Limite de requêtes | **Aucune limite de tentatives de connexion** (attaque par devinette possible). | 5 échecs pour un numéro ou 30 pour une même adresse en 15 min → blocage 15 min. Aussi sur le déverrouillage et le changement de mot de passe. Supabase limite en plus ses propres points d'entrée. |
| Réglages CORS | L'appli n'ouvre aucune route à d'autres sites. L'API Supabase accepte toutes les origines (réglage non modifiable), mais sans session elle ne renvoie rien grâce aux règles RLS. | Rien à corriger. |
| En-têtes de sécurité | **Absents.** | CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy` ; en-tête `X-Powered-By` retiré. |
| Cookies de session | Cookies du verrou : `httpOnly`, `secure`, `SameSite=Lax`, signés. Cookies Supabase : standard, renouvellement des jetons avec rotation. | Rien à corriger. |
| Protection CSRF | Actions serveur : protégées par Next.js (vérification de l'origine). Routes `/api` : **pas de vérification**. | Toute requête `/api` qui modifie quelque chose et vient d'un autre site est refusée (403). |
| Expiration des liens de réinitialisation | Il n'y a pas de lien par email : les mots de passe sont réinitialisés par un responsable. Les liens « Mon domicile » expirent après 7 jours et ne servent qu'une fois. Les URL de retour autorisées étaient trop larges (localhost, toutes les préversions). | URL de retour limitées aux deux applications. |
| Type et taille des fichiers | Tous les espaces de stockage sont privés avec taille et type limités (justificatifs 5 Mo, photos 2 Mo, affiches 3 Mo, prédications audio 50 Mo). | Rien à corriger. |
| Prix et paiements | Pas de paiement en ligne. Montants vérifiés côté serveur et par la base (positifs, entiers) ; une opération validée ne s'efface jamais ; quatre yeux pour valider. | Rien à corriger. |
| Mode debug en production | Next.js en mode production ; pas de cartes du code source (`source maps`) publiées. | Désactivation explicite des source maps et de l'en-tête `X-Powered-By`. |
| Dépendances vulnérables | 0 vulnérabilité dans l'application livrée. 8 « modérées » dans un outil de développement (minimatch via ESLint), jamais envoyé sur le téléphone. | `npm audit fix` appliqué. Le reste demande une mise à jour cassante d'ESLint : à faire plus tard, sans risque en attendant. |
| Paquets inutilisés | Aucun (analyse `depcheck`). | Rien à corriger. |
| Fichiers exposés | Testé : `/.env`, `/.git/config`, `/package.json`, `/supabase/…`, `/src/…`, `/.next/…` → jamais servis. | Rien à corriger. |
| Secrets dans l'historique Git | Tout l'historique analysé : seule une valeur d'exemple et l'adresse publique du projet. La clé secrète Supabase réelle n'y figure pas. | Aucune clé à révoquer. |
| Clés compromises | Aucune. | Aucune rotation nécessaire. |
| Clé serveur des notifications | Comparaison de la clé avec `===` (mesurable par le temps de réponse). **Et** la route `/api/push` était bloquée par le verrou de l'appli : **aucune notification n'arrivait sur les téléphones**. | Comparaison à temps constant ; route ouverte au seul serveur muni de la clé. |

## Tests des protections (15/11/2026)

- En-têtes présents sur toutes les pages ; aucune erreur CSP en parcourant l'appli (pasteur : accueil, groupes, prédications, événements, administration, Mon espace, dîmes).
- Connexion : essais 1 à 5 → « Numéro ou mot de passe incorrect » ; essai 6 → « Trop de tentatives… réessayez dans 15 minutes ». Les administrateurs ont reçu l'alerte. Traces de test supprimées.
- POST vers `/api` depuis un autre site → 403 « Origine refusée ».
- `/api/push` et `/api/cron/alertes` sans clé ou avec une fausse clé → 401.
- Règles RLS (`tests/rls/security.test.ts`) : un simple fidèle ne lit pas le journal, ne peut pas y écrire ni appeler le compteur ; l'administrateur le lit mais ne peut pas l'effacer.
- 91 tests unitaires et 33 tests RLS réussis.

## Ce qui reste (non bloquant)

1. **Mots de passe déjà fuités** : Supabase peut refuser les mots de passe connus des pirates (base « Have I Been Pwned »), mais seulement en offre payante (Pro). À activer si l'église passe à l'offre Pro.
2. **ESLint** : mettre à jour l'outil de développement pour faire disparaître les 8 alertes modérées.
3. **CSP** : `unsafe-inline` reste nécessaire pour les scripts de Next.js ; passer à un « nonce » plus tard rendrait chaque page dynamique (plus lent en 3G). Choix assumé.

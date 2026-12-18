# Facturio API (Projet 2 — Mois 1+2)

API REST v1 de gestion de clients et de factures : **NestJS 12**, **Drizzle ORM** (migrations SQL versionnées), **PostgreSQL 16**, tests **Vitest** (unitaires + intégration sur base jetable), collection **Bruno** commitée.

## Démarrage

Prérequis : Node ≥ 20.11 et Docker.

```bash
docker compose up -d --wait        # PostgreSQL sur le port 5433
cp .env.example .env               # Windows (cmd) : copy .env.example .env
npm ci
npm run db:migrate                 # applique les migrations Drizzle
npm run dev                        # build + démarre sur http://localhost:3000/v1
```

Vérifier : `curl http://localhost:3000/v1/health` → `{"status":"ok"}`

> Le port 5433 (et non 5432) évite tout conflit avec la base du Projet 1.

## Endpoints

| Méthode | Route | Succès | Erreurs possibles |
|---|---|---|---|
| GET | `/v1/health` | 200 | 503 |
| POST | `/v1/clients` | 201 | 400, 409 (email déjà pris) |
| GET | `/v1/clients?limit&offset&q` | 200 | 400 |
| GET | `/v1/clients/:id` | 200 | 400, 404 |
| PATCH | `/v1/clients/:id` | 200 | 400, 404, 409 |
| DELETE | `/v1/clients/:id` | 204 | 400, 404, 409 (a des factures) |
| GET | `/v1/clients/:id/invoices` | 200 | 400, 404 |
| GET | `/v1/clients/:id/summary` | 200 | 400, 404 |
| POST | `/v1/invoices` | 201 | 400 (dont client inexistant), 409 (numéro pris) |
| GET | `/v1/invoices?clientId&status&from&to&limit&offset` | 200 | 400 |
| GET | `/v1/invoices/summary` | 200 | — |
| GET | `/v1/invoices/:id` (inclut le client) | 200 | 400, 404 |
| PATCH | `/v1/invoices/:id` | 200 | 400, 404, 409 |
| DELETE | `/v1/invoices/:id` | 204 | 400, 404 |

**Règles métier**
- Montants en **centimes entiers** (`amountCents`), de 1 à 10¹². Jamais de flottants.
- `issuedOn` : vraie date `YYYY-MM-DD` (`2026-02-31` est refusée).
- `status` : `draft | sent | paid | void`. `currency` : code ISO en majuscules (défaut `EUR`).
- Une facture ne change jamais de client (`clientId` refusé en PATCH).
- **Summary** : agrégats **par devise** (on n'additionne jamais EUR et USD). `outstandingCents` = factures `sent`, `totalCents` = draft + sent + paid (les `void` sont exclues du total).

## Format des erreurs

Toutes les erreurs ont la même forme :

```json
{ "statusCode": 400, "code": "VALIDATION_ERROR", "message": "Validation failed",
  "details": [{ "field": "amountCents", "errors": ["amountCents must not be less than 1"] }] }
```

Codes : `VALIDATION_ERROR`, `INVALID_REFERENCE` (FK), `CONFLICT`, `NOT_FOUND`, `MALFORMED_JSON`, `PAYLOAD_TOO_LARGE`, `INTERNAL_ERROR`.

**Aucune fuite en 500** : toute erreur inattendue (dont les erreurs SQL de Drizzle, qui embarquent la requête et ses paramètres) devient `{"statusCode":500,"code":"INTERNAL_ERROR","message":"Internal server error"}`. Le détail est journalisé côté serveur uniquement. Les erreurs d'intégrité Postgres sont traduites : `23505` → 409, `23503` → 400 (écriture) ou 409 (suppression), `23502`/`23514` → 400.

## Drizzle : generate / migrate / push / check

Le schéma est la source de vérité : `src/db/schema.ts`. Configuration : `drizzle.config.ts`.

| Commande | Rôle | Quand l'utiliser |
|---|---|---|
| `npm run db:generate` | Compare le schéma au dernier snapshot et **écrit** un fichier SQL dans `drizzle/` | Après toute modification de `schema.ts` |
| `npm run db:check` | Vérifie la **cohérence de l'historique** de migrations (snapshots, collisions) | Avant chaque commit / en CI. Pas besoin de base |
| `npm run db:migrate` | **Applique** les migrations en attente (suivi dans `drizzle.__drizzle_migrations`) | Dev, CI, production |
| `npm run db:push` | Synchronise le schéma **directement**, sans fichier de migration | Prototypage jetable **uniquement**. Jamais en production |

Workflow normal :

```bash
# 1. modifier src/db/schema.ts
npm run db:generate -- --name ajout_colonne_x   # 2. produit drizzle/000N_ajout_colonne_x.sql
# 3. RELIRE le SQL généré, puis :
npm run db:check
npm run db:migrate
git add drizzle src && git commit
```

Règles : on ne modifie jamais une migration déjà appliquée (on en crée une nouvelle) ; `push` ne laisse aucune trace versionnée, donc il n'a pas sa place en production.

## Tests

```bash
npm test          # 109 tests : 39 unitaires + 70 d'intégration
npm run typecheck # tsc --noEmit en strict
```

Chaque fichier de test d'intégration **crée sa propre base PostgreSQL jetable** (`facturio_api_test_<hex>`), y applique les **vraies migrations Drizzle**, démarre l'application avec la **configuration de production** (`configureApp`), puis supprime la base (`DROP DATABASE … WITH (FORCE)`). Les fichiers tournent en parallèle sans se marcher dessus. Durée totale : ~10 s.

Prérequis : la base Docker démarrée (l'utilisateur du conteneur est superuser, donc `CREATEDB` OK). Les tests lisent `.env`, sinon `.env.example`.

Le test « 500 sans fuite » provoque une **vraie** erreur Postgres (table renommée à chaud) et vérifie que la réponse ne contient ni SQL, ni nom de table, ni paramètre, tout en vérifiant que le détail est bien journalisé côté serveur.

## Collection Bruno

Dossier `bruno/` (41 fichiers, versionnés). Ouvrir dans [Bruno](https://www.usebruno.com) : *Open Collection* → `bruno/`, environnement `local`, puis *Run*.

En ligne de commande (l'API doit tourner) :

```bash
cd bruno && npx @usebruno/cli run --env local -r
```

Le scénario s'enchaîne seul (variables `clientId`, `invoiceId`… capturées d'une requête à l'autre, suffixe unique par exécution) : santé → clients → factures → summaries → **13 cas d'échec attendus** (400/404/409) → nettoyage (204 puis 404). Il couvre 200, 201, 204, 400, 404 et 409 : 32 requêtes, 58 assertions.

## Sécurité

```bash
npm run secrets   # gitleaks
npm run scan      # trivy fs : échoue s'il trouve une vulnérabilité CRITICAL
npm audit         # complément
```

Trivy et gitleaks sont des outils externes à installer ([Trivy](https://trivy.dev), [Gitleaks](https://github.com/gitleaks/gitleaks)). `.env` est ignoré par git ; `.env.example` ne contient que des valeurs de développement local.

## Choix de conception

- **Les contraintes vivent aussi en base** (UNIQUE, CHECK, FK `RESTRICT`) : un test écrit en SQL brut prouve qu'un montant négatif est refusé même en contournant l'API.
- **Validation stricte** : `whitelist` + `forbidNonWhitelisted` (propriété inconnue → 400), entiers stricts, ids bornés à `int4`, recherche `q` échappée (`%` et `_` sont littéraux).
- **Requêtes paramétrées partout** (Drizzle) : un payload d'injection est stocké tel quel ou rejeté par la validation, jamais interprété.
- **Un seul filtre d'exceptions** (`src/common/error-body.ts`, fonction pure testée sans HTTP) pour des erreurs homogènes.
- **ESM natif** : NestJS 12 est publié en ESM, d'où les imports en `.js` et `"type": "module"`.
- **SWC pour Vitest** : esbuild n'émet pas les métadonnées de décorateurs dont l'injection de dépendances NestJS a besoin.

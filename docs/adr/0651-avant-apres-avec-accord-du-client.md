# 0651. L'avant et l'après d'un chantier, avec l'accord du client

Date : 2026-12-31 · Statut : acceptée · Fonctionnalité : F-490

## Contexte

L'artisan prend des photos du chantier du début à la fin, et sa fiche publique ne montre que celles qu'il dépose lui-même. Un avant et un après disent mieux son travail qu'une galerie, mais ils montrent l'intérieur de chez son client.

## Décision

- **Rien n'est visible sans l'accord du client.** Travaux finis, l'artisan (patron) choisit deux photos du chantier, un titre et quelques mots ; son client voit exactement ce qui paraîtra et répond d'un toucher dans la page de son chantier. Son oui est daté, écrit dans la conversation et journalisé.
- **Chacun peut retirer, à tout moment.** Les copies publiques sont effacées du stockage. Un refus ou un retrait du client ne se redemande pas.
- **Client du carnet** (sans espace MENAO) : l'artisan certifie qu'il a son accord ; la ligne garde cette déclaration.
- **La fiche ne dit ni nom ni adresse**, seulement la ville. Le message par défaut le précise.
- **Les photos restent privées** dans `chantier-photos`. `process-upload` en copie deux dans `portfolio`, sous un nom neuf, après contrôle de l'accord par la base (`showcase_to_publish`). Copie interrompue : la demande reste « accordée » et se relance.
- **Fiche publique** : la page est gardée en cache une heure ; l'avant et l'après sont donc lus à l'ouverture par `artisan_showcases`, pour qu'un retrait se voie tout de suite.
- **Compte du client effacé** : les photos montrées partent avec lui (`account-erase`).
- **Manon** prépare la demande (`montrer_avant_apres`) avec la première et la dernière photo ; l'artisan confirme, et le client décide.

## Conséquences

- Le métier est dans `packages/core/src/showcase.ts` et les RPC ; les écrans ne décident de rien.
- Table `chantier_showcases`, lue par le patron, le client du chantier et l'équipe MENAO.
- Le bucket `portfolio` accepte 10 Mo, comme les photos de chantier.
- `TODO(legal)` : faire relire la formule d'accord du client par l'avocate.

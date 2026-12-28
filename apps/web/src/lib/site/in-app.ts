/**
 * Page du site ouverte depuis l'application du téléphone (F-442) : conditions, confidentialité,
 * garanties, métiers… L'application ajoute `?appli=1` à l'adresse (`siteLinks`, apps/mobile). Le menu,
 * le pied de page et les liens vers l'Espace Pro sont alors masqués (`globals.css`), le temps de cet
 * onglet : l'application ne mène jamais à l'achat d'un abonnement (CLAUDE.md règle 10, règles de
 * l'App Store et de Google Play).
 *
 * Script posé dans la page plutôt que lecture côté serveur : les pages restent statiques et en cache
 * (spec §4.4), et rien ne clignote, il passe avant le premier affichage.
 */
export const IN_APP_SCRIPT = `(function(){
var K="menao-appli",on=/[?&]appli=1(&|$)/.test(location.search);
try{if(on)sessionStorage.setItem(K,"1");else on=sessionStorage.getItem(K)==="1"}catch(e){}
if(on)document.documentElement.setAttribute("data-in-app","");
})();`;

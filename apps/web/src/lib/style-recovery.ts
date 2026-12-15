/**
 * Styles disparus après une mise en ligne (ADR 0486).
 *
 * Chaque déploiement Cloudflare remplace les fichiers de /_next/static par de nouveaux noms ; un
 * onglet resté ouvert (Safari sur iPhone, page réaffichée depuis sa mémoire) réclame alors
 * d'anciennes feuilles de style, introuvables : page sans mise en forme. Ce script recharge la
 * page une seule fois pour récupérer la version en ligne ; jamais plus d'une fois par minute,
 * pour ne pas boucler si la panne venait d'ailleurs.
 */
export const STYLE_RECOVERY_SCRIPT = `(function(){
var K="menao-styles-reload";
function ours(l){return !!l&&l.tagName==="LINK"&&l.rel==="stylesheet"&&/\\/_next\\/static\\//.test(l.href||"")}
function reload(){try{var t=Date.now(),p=Number(sessionStorage.getItem(K))||0;if(t-p<60000)return;sessionStorage.setItem(K,String(t));location.reload()}catch(e){}}
addEventListener("error",function(e){if(ours(e.target))reload()},true);
addEventListener("load",function(){var ls=document.querySelectorAll('link[rel="stylesheet"]');for(var i=0;i<ls.length;i++){if(ours(ls[i])&&!ls[i].sheet){reload();return}}});
})();`;

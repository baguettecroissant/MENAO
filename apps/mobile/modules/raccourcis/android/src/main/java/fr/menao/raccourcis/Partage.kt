package fr.menao.raccourcis

import android.content.Context

/** Ce que l'application laisse à sa tuile : le prénom de l'assistante, rien d'autre. */
internal object Partage {
  private const val FICHIER = "fr.menao.raccourcis"
  private const val NOM = "nom"

  private fun memoire(context: Context) =
    context.getSharedPreferences(FICHIER, Context.MODE_PRIVATE)

  fun garder(context: Context, nom: String?) =
    memoire(context).edit().putString(NOM, nom).apply()

  fun titre(context: Context): String =
    memoire(context).getString(NOM, null)?.let { "Parler à $it" }
      ?: context.getString(R.string.raccourcis_parler)
}

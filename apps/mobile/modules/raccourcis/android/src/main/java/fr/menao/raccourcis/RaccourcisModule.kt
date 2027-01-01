package fr.menao.raccourcis

import android.app.StatusBarManager
import android.content.ComponentName
import android.content.Context
import android.graphics.drawable.Icon
import android.os.Build
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Relie l'application à sa tuile (F-510, ADR 0669). */
class RaccourcisModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("Raccourcis")
    Events("ouvrir")

    // Le portrait et le compte servent au widget de l'iPhone ; une tuile n'a qu'un titre.
    Function("partager") { nom: String?, _: String?, _: Int -> Partage.garder(context, nom) }

    // La tuile ouvre un lien : aucune demande à relire.
    Function("demande") { false }

    // Android 13 et suivants : l'application propose elle-même de poser sa tuile.
    Constant("tuile") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU }

    // « posee », « deja » ou « non ».
    AsyncFunction("ajouterTuile") { promise: Promise ->
      val barre = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        context.getSystemService(StatusBarManager::class.java)
      } else {
        null
      }
      if (barre == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
        promise.resolve("non")
        return@AsyncFunction
      }
      barre.requestAddTileService(
        ComponentName(context, ParlerTuile::class.java),
        Partage.titre(context),
        Icon.createWithResource(context, R.drawable.raccourcis_voix),
        context.mainExecutor
      ) { reponse ->
        promise.resolve(
          when (reponse) {
            StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED -> "posee"
            StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED -> "deja"
            else -> "non"
          }
        )
      }
    }
  }
}

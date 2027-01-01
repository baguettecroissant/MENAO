package fr.menao.raccourcis

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/**
 * « Parler à Manon » dans le volet du haut (F-510, ADR 0669) : ouvre MENAO, qui écoute aussitôt.
 * Téléphone verrouillé : Android demande d'abord le code.
 */
class ParlerTuile : TileService() {
  override fun onStartListening() {
    super.onStartListening()
    val tuile = qsTile ?: return
    tuile.label = Partage.titre(this)
    // Ni allumée ni éteinte : un bouton.
    tuile.state = Tile.STATE_INACTIVE
    tuile.updateTile()
  }

  override fun onClick() {
    super.onClick()
    if (isLocked) unlockAndRun { ouvrir() } else ouvrir()
  }

  @SuppressLint("StartActivityAndCollapseDeprecated")
  @Suppress("DEPRECATION")
  private fun ouvrir() {
    val intention = Intent(Intent.ACTION_VIEW, Uri.parse(LIEN))
      .setPackage(packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startActivityAndCollapse(
        PendingIntent.getActivity(
          this, 0, intention, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
      )
    } else {
      startActivityAndCollapse(intention)
    }
  }

  private companion object {
    const val LIEN = "menao://pro-assistante?parler=1"
  }
}

import AppIntents
import Foundation

/// « Parler à mon assistante » : bouton de l'écran verrouillé, du centre de contrôle et bouton
/// Action, Siri et Raccourcis. Ouvre MENAO, qui écoute aussitôt. Compilé dans l'application et dans
/// ses widgets : le bouton le décrit, l'application l'exécute.
struct ParlerIntent: AppIntent {
  static let title: LocalizedStringResource = "Parler à mon assistante"
  static let description = IntentDescription("Ouvre MENAO et vous écoute aussitôt.")
  static let openAppWhenRun = true

  @MainActor
  func perform() async throws -> some IntentResult {
    // Gardé pour un départ à froid : l'application le relit dès qu'elle est prête.
    Partage.memoire?.set(Date().timeIntervalSince1970, forKey: "ouvrir")
    NotificationCenter.default.post(name: Notification.Name("fr.menao.raccourcis.ouvrir"), object: nil)
    return .result()
  }
}

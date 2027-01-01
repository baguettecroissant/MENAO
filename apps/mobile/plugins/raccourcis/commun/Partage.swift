import Foundation

/// Ce que l'application laisse à ses raccourcis (F-510, ADR 0669) : le prénom et le portrait de
/// l'assistante, et combien de choses sont prêtes. Rien d'un client, rien d'un chantier.
enum Partage {
  static let groupe = "group.fr.menao.mobile"
  static let lien = URL(string: "menao://pro-assistante?parler=1")!
  /// Au-delà, l'application n'a pas été ouverte depuis trop longtemps : le compte ne se montre plus.
  static let fraicheur: TimeInterval = 12 * 3600

  static var memoire: UserDefaults? { UserDefaults(suiteName: groupe) }
  static var nom: String? { memoire?.string(forKey: "nom") }
  static var portrait: String { memoire?.string(forKey: "portrait") ?? "manon" }
  static var titre: String { nom.map { "Parler à \($0)" } ?? "Parler à mon assistante" }

  /// Choses prêtes, et jusqu'à quand le dire.
  static var pretes: (nombre: Int, fin: Date)? {
    guard let nombre = memoire?.integer(forKey: "pretes"), nombre > 0,
      let le = memoire?.double(forKey: "pretesLe")
    else { return nil }
    let fin = Date(timeIntervalSince1970: le).addingTimeInterval(fraicheur)
    return fin > .now ? (nombre, fin) : nil
  }
}

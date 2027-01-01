import AppIntents

/// Ce qu'on peut dire à Siri, sans rien régler. Apple demande le nom de l'application dans chaque
/// phrase.
struct RaccourcisSiri: AppShortcutsProvider {
  static let shortcutTileColor: ShortcutTileColor = .blue

  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: ParlerIntent(),
      phrases: [
        "Demande à \(.applicationName)",
        "Demander à \(.applicationName)",
        "Parle à \(.applicationName)",
        "Parler à \(.applicationName)",
        "Appelle \(.applicationName)",
        "Parler à mon assistante \(.applicationName)",
        "Parler à mon assistant \(.applicationName)",
        "Parler à Manon avec \(.applicationName)",
      ],
      shortTitle: "Parler à mon assistante",
      systemImageName: "waveform"
    )
  }
}

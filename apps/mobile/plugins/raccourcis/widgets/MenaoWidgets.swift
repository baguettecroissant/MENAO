import AppIntents
import SwiftUI
import WidgetKit

@main
struct MenaoWidgets: WidgetBundle {
  var body: some Widget {
    WidgetParler()
    if #available(iOS 18.0, *) {
      BoutonParler()
    }
  }
}

// MARK: - Son visage, sur l'écran verrouillé et l'écran d'accueil

struct Instant: TimelineEntry {
  let date: Date
  let titre: String
  let portrait: String
  let pretes: Int

  static func maintenant(_ date: Date = .now, pretes: Int = Partage.pretes?.nombre ?? 0) -> Instant {
    Instant(date: date, titre: Partage.titre, portrait: Partage.portrait, pretes: pretes)
  }

  var detail: String {
    switch pretes {
    case 0: "Touchez et parlez"
    case 1: "1 chose est prête"
    default: "\(pretes) choses sont prêtes"
    }
  }
}

struct Instants: TimelineProvider {
  func placeholder(in context: Context) -> Instant { .maintenant(pretes: 0) }

  func getSnapshot(in context: Context, completion: @escaping (Instant) -> Void) {
    completion(.maintenant())
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<Instant>) -> Void) {
    // Le compte s'efface de lui-même : l'application le remet à jour à chaque ouverture.
    let fin = Partage.pretes.map { [Instant.maintenant($0.fin, pretes: 0)] } ?? []
    completion(Timeline(entries: [.maintenant()] + fin, policy: .never))
  }
}

struct WidgetParler: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "fr.menao.parler.widget", provider: Instants()) { instant in
      VueParler(instant: instant).widgetURL(Partage.lien)
    }
    .configurationDisplayName("Parler à mon assistante")
    .description("Touchez son visage : MENAO s'ouvre et vous écoute aussitôt.")
    .supportedFamilies([.accessoryRectangular, .accessoryCircular, .accessoryInline, .systemSmall])
  }
}

struct VueParler: View {
  @Environment(\.widgetFamily) private var famille
  let instant: Instant

  var body: some View {
    switch famille {
    case .accessoryCircular:
      Visage(nom: instant.portrait)
        .accessibilityLabel(instant.titre)
        .containerBackground(.clear, for: .widget)
    case .accessoryInline:
      Label(instant.titre, systemImage: "waveform")
        .containerBackground(.clear, for: .widget)
    case .accessoryRectangular:
      HStack(spacing: 7) {
        Visage(nom: instant.portrait).frame(width: 38, height: 38)
        VStack(alignment: .leading, spacing: 1) {
          Text(instant.titre).font(.system(size: 15, weight: .semibold))
          Text(instant.detail).font(.system(size: 12))
        }
        .lineLimit(1)
        .minimumScaleFactor(0.75)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .accessibilityElement(children: .combine)
      .containerBackground(.clear, for: .widget)
    default:
      VStack(alignment: .leading, spacing: 0) {
        HStack(alignment: .top) {
          Visage(nom: instant.portrait).frame(width: 58, height: 58)
          Spacer(minLength: 0)
          Image(systemName: "waveform")
            .font(.system(size: 16, weight: .semibold))
            .foregroundStyle(.white)
            .frame(width: 34, height: 34)
            .background(.white.opacity(0.18), in: Circle())
            .accessibilityHidden(true)
        }
        Spacer(minLength: 8)
        Text(instant.titre)
          .font(.system(size: 16, weight: .bold))
          .foregroundStyle(.white)
          .lineLimit(2)
          .minimumScaleFactor(0.85)
        Text(instant.detail)
          .font(.system(size: 13))
          .foregroundStyle(Color(red: 0.875, green: 0.902, blue: 1))
          .lineLimit(1)
          .minimumScaleFactor(0.85)
          .padding(.top, 2)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      .accessibilityElement(children: .combine)
      .containerBackground(for: .widget) {
        // Le bleu de l'écran d'appel.
        LinearGradient(
          colors: [
            Color(red: 0.231, green: 0.353, blue: 0.878), Color(red: 0.106, green: 0.184, blue: 0.576),
          ],
          startPoint: .top, endPoint: .bottom)
      }
    }
  }
}

struct Visage: View {
  let nom: String

  var body: some View {
    image.scaledToFit().clipShape(Circle())
  }

  @ViewBuilder private var image: some View {
    // Écran d'accueil teinté : elle garde ses couleurs.
    if #available(iOS 18.0, *) {
      Image(nom).resizable().widgetAccentedRenderingMode(.fullColor)
    } else {
      Image(nom).resizable()
    }
  }
}

// MARK: - Bouton à la place de la lampe, du centre de contrôle et bouton Action

@available(iOS 18.0, *)
struct BoutonParler: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "fr.menao.parler.bouton", provider: Titre()) { titre in
      ControlWidgetButton(action: ParlerIntent()) {
        // Apple n'y accepte qu'un dessin d'une seule couleur, jamais une photo.
        Label(titre, systemImage: "waveform")
      }
    }
    .displayName("Parler à mon assistante")
    .description("Ouvre MENAO et vous écoute aussitôt.")
  }

  struct Titre: ControlValueProvider {
    let previewValue = "Parler à mon assistante"
    func currentValue() async throws -> String { Partage.titre }
  }
}

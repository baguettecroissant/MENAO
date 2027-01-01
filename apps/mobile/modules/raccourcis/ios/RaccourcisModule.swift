import ExpoModulesCore
import WidgetKit

/// Relie l'application à ses raccourcis (F-510, ADR 0669) : ce qu'ils montrent, et la demande
/// d'ouverture laissée par le bouton ou par Siri (`ParlerIntent`).
public class RaccourcisModule: Module {
  private static let groupe = "group.fr.menao.mobile"
  private static let ouvrir = Notification.Name("fr.menao.raccourcis.ouvrir")
  /// Un départ à froid peut prendre du temps ; une demande plus vieille ne compte plus.
  private static let attente: TimeInterval = 60
  private var ecoute: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("Raccourcis")
    Events("ouvrir")

    OnCreate {
      self.ecoute = NotificationCenter.default.addObserver(
        forName: Self.ouvrir, object: nil, queue: .main
      ) { [weak self] _ in
        self?.sendEvent("ouvrir")
      }
    }
    OnDestroy {
      if let ecoute = self.ecoute { NotificationCenter.default.removeObserver(ecoute) }
    }

    // Sans prénom : compte déconnecté, ou sans assistante.
    Function("partager") { (nom: String?, portrait: String?, pretes: Int) in
      guard let memoire = UserDefaults(suiteName: Self.groupe) else { return }
      memoire.set(nom, forKey: "nom")
      memoire.set(portrait, forKey: "portrait")
      memoire.set(pretes, forKey: "pretes")
      memoire.set(Date().timeIntervalSince1970, forKey: "pretesLe")
      WidgetCenter.shared.reloadAllTimelines()
      if #available(iOS 18.0, *) { ControlCenter.shared.reloadAllControls() }
    }

    // Vrai une seule fois par demande.
    Function("demande") { () -> Bool in
      guard let memoire = UserDefaults(suiteName: Self.groupe) else { return false }
      let le = memoire.double(forKey: "ouvrir")
      guard le > 0 else { return false }
      memoire.removeObject(forKey: "ouvrir")
      return Date().timeIntervalSince1970 - le < Self.attente
    }

    // Sur iPhone, seul son propriétaire pose un widget ou un bouton.
    Constant("tuile") { false }
    AsyncFunction("ajouterTuile") { () -> String in "non" }
  }
}

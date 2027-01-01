/* global __dirname */
const fs = require("fs");
const path = require("path");
const { IOSConfig, withDangerousMod, withXcodeProject } = require("expo/config-plugins");

/**
 * Manon sans ouvrir MENAO (F-510, ADR 0669), côté iPhone : un widget, un bouton pour l'écran
 * verrouillé, le centre de contrôle et le bouton Action, et des phrases pour Siri. Apple les veut
 * dans une seconde cible du projet Xcode, que ce module ajoute au moment du build. Côté Android, la
 * tuile est dans `modules/raccourcis`.
 */
const CIBLE = "MenaoWidgets";
const SOURCES = path.join(__dirname, "raccourcis");
const WIDGETS = ["MenaoWidgets.swift", "Partage.swift", "ParlerIntent.swift"];
const APPLI = ["Partage.swift", "ParlerIntent.swift", "RaccourcisSiri.swift"];
const IMAGES = "Assets.xcassets";

const droits = (groupe) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>com.apple.security.application-groups</key>
  <array>
    <string>${groupe}</string>
  </array>
</dict>
</plist>
`;

/** Où se trouve un fichier Swift : commun aux deux cibles, ou propre à l'une. */
function source(nom) {
  const dossier = ["commun", "widgets", "appli"].find((d) =>
    fs.existsSync(path.join(SOURCES, d, nom)),
  );
  if (!dossier) throw new Error(`Raccourcis : ${nom} introuvable.`);
  return path.join(SOURCES, dossier, nom);
}

function copier(config, groupe) {
  return withDangerousMod(config, [
    "ios",
    (mod) => {
      const { platformProjectRoot: ios, projectName } = mod.modRequest;
      const cible = path.join(ios, CIBLE);
      fs.mkdirSync(cible, { recursive: true });
      for (const nom of WIDGETS) fs.copyFileSync(source(nom), path.join(cible, nom));
      fs.copyFileSync(path.join(SOURCES, "widgets/Info.plist"), path.join(cible, "Info.plist"));
      fs.cpSync(path.join(SOURCES, "widgets", IMAGES), path.join(cible, IMAGES), {
        recursive: true,
      });
      fs.writeFileSync(path.join(cible, `${CIBLE}.entitlements`), droits(groupe));
      for (const nom of APPLI) fs.copyFileSync(source(nom), path.join(ios, projectName, nom));
      return mod;
    },
  ]);
}

function ajouterCible(config) {
  return withXcodeProject(config, (mod) => {
    const projet = mod.modResults;
    const { projectName } = mod.modRequest;
    // Textes de l'application en français : sans cela, Siri et les menus d'iOS restent en anglais.
    const reglages = projet.getFirstProject().firstProject;
    reglages.developmentRegion = "fr";
    reglages.knownRegions = [...new Set([...(reglages.knownRegions ?? []), "fr", "Base"])];

    for (const nom of APPLI) {
      const filepath = `${projectName}/${nom}`;
      if (projet.hasFile(filepath)) continue;
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
        filepath,
        groupName: projectName,
        project: projet,
      });
    }
    if (projet.pbxTargetByName(CIBLE)) return mod;

    // Sans ces sections, `xcode` n'écrit pas que l'application dépend du widget.
    projet.hash.project.objects.PBXTargetDependency ??= {};
    projet.hash.project.objects.PBXContainerItemProxy ??= {};
    const identifiant = `${mod.ios.bundleIdentifier}.widgets`;
    const groupe = projet.addPbxGroup(
      [...WIDGETS, IMAGES, "Info.plist", `${CIBLE}.entitlements`],
      CIBLE,
      CIBLE,
    );
    projet.addToPbxGroup(groupe.uuid, reglages.mainGroup);
    const cible = projet.addTarget(CIBLE, "app_extension", CIBLE, identifiant);
    projet.addBuildPhase(WIDGETS, "PBXSourcesBuildPhase", "Sources", cible.uuid);
    projet.addBuildPhase([], "PBXFrameworksBuildPhase", "Frameworks", cible.uuid);
    projet.addBuildPhase([IMAGES], "PBXResourcesBuildPhase", "Resources", cible.uuid);

    const configurations = projet.pbxXCBuildConfigurationSection();
    const liste = projet.pbxXCConfigurationList()[cible.pbxNativeTarget.buildConfigurationList];
    for (const { value } of liste.buildConfigurations) {
      Object.assign(configurations[value].buildSettings, {
        APPLICATION_EXTENSION_API_ONLY: "YES",
        CODE_SIGN_ENTITLEMENTS: `${CIBLE}/${CIBLE}.entitlements`,
        CODE_SIGN_STYLE: "Automatic",
        CURRENT_PROJECT_VERSION: `"${mod.ios?.buildNumber ?? "1"}"`,
        GENERATE_INFOPLIST_FILE: "NO",
        INFOPLIST_FILE: `${CIBLE}/Info.plist`,
        IPHONEOS_DEPLOYMENT_TARGET: "17.0",
        MARKETING_VERSION: `"${mod.version}"`,
        PRODUCT_BUNDLE_IDENTIFIER: `"${identifiant}"`,
        SWIFT_EMIT_LOC_STRINGS: "YES",
        SWIFT_VERSION: "5.0",
        TARGETED_DEVICE_FAMILY: `"1"`,
        ...(mod.ios?.appleTeamId ? { DEVELOPMENT_TEAM: mod.ios.appleTeamId } : {}),
      });
    }
    return mod;
  });
}

/** EAS signe aussi la seconde cible : il doit la connaître avant de préparer les certificats. */
function signature(config, groupe) {
  const extensions = [
    {
      targetName: CIBLE,
      bundleIdentifier: `${config.ios.bundleIdentifier}.widgets`,
      entitlements: { "com.apple.security.application-groups": [groupe] },
    },
  ];
  const eas = config.extra?.eas ?? {};
  return {
    ...config,
    extra: {
      ...config.extra,
      eas: {
        ...eas,
        build: {
          ...eas.build,
          experimental: {
            ...eas.build?.experimental,
            ios: { ...eas.build?.experimental?.ios, appExtensions: extensions },
          },
        },
      },
    },
  };
}

module.exports = function withRaccourcis(config, { groupe }) {
  return ajouterCible(copier(signature(config, groupe), groupe));
};

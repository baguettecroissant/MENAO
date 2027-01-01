import {
  AGENDA_EDITOR_TEXTS,
  AGENDA_REMOVE_TEXTS,
  REFERRAL_TEXTS,
  REVIEW_COMMENT_LIMITS,
  aLieu,
  deLieu,
  deMot,
  queMot,
  type DraftSource,
} from "@menao/core";
import { withFrenchSpacing } from "./spacing";

/** Courrier d'inscription ou de connexion classé en indésirable (retour terrain du 24/11/2026). */
const SPAM_HINT =
  "Pas reçu ? Regardez dans vos courriers indésirables : l'e-mail vient de notifications@menao.fr.";

/** Textes de l'application native, en français et centralisés (comme ceux du site). */
const texts = {
  brand: "MENAO",
  /** Moments de réussite (ADR 0197) : rares, donc marquants. */
  moments: {
    quoteSent: { title: "Devis envoyé", text: "Votre client est prévenu." },
    appointment: { title: "Rendez-vous fixé", text: "Il est dans votre agenda." },
    // Accepter en un toucher (ADR 0222).
    slotsProposed: { title: "Créneaux envoyés", text: "Votre client va choisir son rendez-vous." },
    quoteSigned: {
      title: "Devis signé",
      text: "Merci ! Le devis signé est dans vos documents.",
    },
    depositPaid: {
      title: "Acompte payé",
      text: "Merci ! La facture d'acompte est dans vos documents.",
    },
  },
  /** Bouton des messages d'action annulable (ADR 0195). */
  toastUndo: "Annuler",
  nav: {
    back: "Retour",
    currentStep: "étape en cours",
    doneStep: "étape terminée",
    /** Barre d'étapes des parcours du client (refonte « Nette », lot 11). */
    stepOf: (step: number, total: number, name: string) => `Étape ${step} sur ${total} · ${name}`,
    loading: "Chargement",
    refreshing: "Actualisation",
  },
  errors: {
    generic: "Une erreur est survenue. Réessayez dans quelques instants.",
    invalidCredentials: "Adresse e-mail ou mot de passe incorrect.",
    emailNotConfirmed: "Confirmez d'abord votre adresse e-mail grâce au lien reçu par e-mail.",
    weakPassword: "Ce mot de passe est trop faible. Choisissez-en un plus long ou moins courant.",
    rateLimited: "Trop de tentatives. Patientez quelques minutes avant de réessayer.",
    accessBlocked:
      "Votre accès à MENAO est bloqué. Le motif vous a été envoyé par e-mail ; pour toute question, écrivez à contact@menao.fr.",
    config: "L'application n'est pas configurée : adresse du serveur manquante.",
  },
  auth: {
    // Mêmes mots que le site (F-444).
    signInTitle: "Bon retour parmi nous",
    signInText: "Connectez-vous pour suivre vos demandes et vos chantiers.",
    emailPlaceholder: "vous@exemple.fr",
    email: "Adresse e-mail",
    password: "Mot de passe",
    signIn: "Me connecter",
    forgotPassword: "Mot de passe oublié ?",
    noAccount: "Pas encore de compte ?",
    createAccount: "Créer un compte",
    signUpContext: "Pour envoyer votre demande aux artisans",
    signUpTitle: "Créez votre espace client",
    signUpIntro: "Une minute suffit. C'est gratuit.",
    proQuestion: "Vous êtes artisan ?",
    proHere: "Vous êtes artisan ? Connectez-vous ici aussi.",
    proSignUpLink: "Créer mon profil professionnel",
    firstName: "Prénom",
    lastName: "Nom",
    phone: "Téléphone (facultatif)",
    passwordHint: (min: number) => `${min} caractères au moins.`,
    acceptTerms:
      "J'accepte les conditions générales d'utilisation et la politique de confidentialité",
    readTerms: "Lire les conditions d'utilisation",
    readPrivacy: "Lire la politique de confidentialité",
    marketing: "Je souhaite recevoir les actualités de MENAO (facultatif)",
    signUp: "Créer mon compte",
    haveAccount: "Déjà un compte ?",
    checkEmailTitle: "Vérifiez vos e-mails",
    checkEmailText: (email: string) =>
      `Nous avons envoyé un lien de confirmation à ${email}. Ouvrez-le pour activer votre compte, puis connectez-vous. ${SPAM_HINT}`,
    backToSignIn: "Revenir à la connexion",
    continueBrowsing: "Continuer la visite",
    resetTitle: "Mot de passe oublié",
    resetText:
      "Saisissez votre adresse e-mail : nous vous enverrons un lien pour choisir un nouveau mot de passe.",
    resetSubmit: "Recevoir le lien",
    resetSent: "Si un compte existe pour cette adresse, un e-mail vient de vous être envoyé.",
    // Connexion en deux temps et inscription allégée (F-244, lot 100), comme le site (F-228).
    continue: "Continuer",
    editEmail: "Modifier",
    passwordTitle: "Votre mot de passe",
    passwordText: "Ou recevez un code par e-mail, sans mot de passe.",
    or: "ou",
    sendCode: "Recevoir un code par e-mail",
    keychainHint: "iOS propose le mot de passe enregistré dans le trousseau.",
    showPassword: "Afficher le mot de passe",
    hidePassword: "Masquer le mot de passe",
    codeTitle: "Votre code de connexion",
    codeText: (email: string) =>
      `Si un compte existe pour ${email}, un code à 6 chiffres vient d'y être envoyé. ${SPAM_HINT}`,
    codeLabel: "Code reçu par e-mail",
    codeSubmit: "Me connecter",
    codeResend: "Renvoyer le code",
    codeResent: "Un nouveau code vient d'être envoyé.",
    codeInvalid: "Ce code n'est pas valable ou a expiré. Vérifiez-le, ou demandez-en un nouveau.",
    codeUsePassword: "Utiliser mon mot de passe",
    strength: ["Trop court", "Moyen", "Bon", "Solide", "Très solide"],
    strengthLabel: (level: string) => `Solidité du mot de passe : ${level}`,
  },
  /** Connexion avec Google ou Apple, pour les clients (ADR 0108) : mêmes textes que le site. */
  oauth: {
    google: "Continuer avec Google",
    apple: "Continuer avec Apple",
    orEmail: "ou avec votre adresse e-mail",
    error:
      "La connexion avec Google ou Apple n'a pas abouti. Réessayez, ou utilisez votre adresse e-mail.",
  },
  completeSignup: {
    title: "Finaliser mon compte",
    intro: (provider: string, email: string | null) =>
      `Vous êtes connecté avec ${provider}${email ? ` (${email})` : ""}. Vérifiez vos informations et acceptez les conditions d'utilisation pour accéder à votre espace.`,
    submit: "Accéder à mon espace",
    notYou: "Ce n'est pas vous ? Se déconnecter",
  },
  /** Inscription artisan dans l'application (ADR 0113) : mêmes textes que le site (ADR 0110). */
  proSignup: {
    title: "Créer mon profil professionnel",
    progressLabel: "Créer mon profil",
    progress: (step: number, total: number) => `Étape ${step} sur ${total}`,
    continue: "Continuer",
    intro: {
      eyebrow: "Espace pro",
      title: "Recevez des demandes de chantier près de chez vous",
      lead: "Aucune commission sur vos chantiers. Rien à payer avant que votre entreprise soit vérifiée.",
      phases: [
        {
          title: "Créez votre profil",
          text: "2 minutes : vos métiers, votre entreprise, votre zone",
        },
        {
          title: "Faites vérifier votre entreprise",
          text: "Vos documents, en photo depuis votre téléphone",
        },
        { title: "Recevez vos premières demandes", text: "Dès que votre entreprise est vérifiée" },
      ],
      trust:
        "Les clients ne voient que des artisans vérifiés : assurés, déclarés et à jour de leurs documents.",
      start: "Commencer",
      resume: "Reprendre mon inscription",
    },
    trades: {
      title: "Quels sont vos métiers ?",
      lead: "Choisissez-en un ou plusieurs. Vous préciserez vos spécialités plus tard.",
      search: "Rechercher un métier",
      none: (query: string) => `Aucun métier ne correspond à « ${query} ».`,
      continue: (count: number) => `Continuer · ${count} métier${count > 1 ? "s" : ""}`,
    },
    // Taille de chantiers (F-473), juste après les métiers.
    size: {
      title: "Quelle taille de chantiers ?",
      lead: "Nous ne vous proposons que les demandes dans cette fourchette. Vous pourrez la changer quand vous voulez.",
    },
    company: {
      title: "Trouvons votre entreprise",
      lead: "Tapez son nom ou son SIRET : nous remplissons le reste grâce à l'Annuaire des entreprises de l'État.",
      search: "Nom de l'entreprise ou SIRET",
      searchHint: "3 caractères minimum.",
      searching: "Recherche en cours…",
      slow: "L'annuaire de l'État est lent en ce moment, la recherche continue…",
      retry: "Réessayer",
      noResult:
        "Aucune entreprise trouvée. Vérifiez l'orthographe, ou tapez votre numéro SIRET (14 chiffres).",
      unavailable:
        "La recherche de l'État ne répond pas pour le moment. Réessayez, ou saisissez votre SIRET.",
      closed: "Fermée",
      notListed: "Mon entreprise n'apparaît pas",
      manualLabel: "Numéro SIRET",
      manualHint: "14 chiffres, sur votre Kbis ou votre avis de situation INSEE.",
      manualSubmit: "Utiliser ce SIRET",
      backToSearch: "Revenir à la recherche",
      manualName: "Entreprise à vérifier auprès de l'INSEE",
      active: "Active",
      createdIn: (year: string) => `Créée en ${year}`,
      siret: "SIRET",
      seat: "Siège",
      activity: "Activité",
      manager: "Dirigeant",
      change: "Changer d'entreprise",
      wrongCompany: "Ce n'est pas la bonne entreprise ?",
      isManager: (name: string) => `Êtes-vous ${name} ?`,
      isManagerGeneric: "Êtes-vous le dirigeant de l'entreprise ?",
      yesMe: "Oui, c'est moi",
      yes: "Oui",
      no: "Non",
      notManagerNote:
        "Pas de souci : vous continuez l'inscription, et le dirigeant signera l'engagement à la fin.",
      vatQuestion: "Votre entreprise facture-t-elle la TVA ?",
      vatHint: "Répondez « Non » si vous êtes en franchise de TVA (micro-entreprise, par exemple).",
      // Entreprise déjà inscrite (ADR 0175), comme sur le site.
      taken: {
        title: "Cette entreprise a déjà un compte MENAO",
        text: "Si c'est la vôtre, connectez-vous avec l'adresse e-mail utilisée lors de l'inscription. Sinon, écrivez-nous : nous vérifierons avec vous.",
        signIn: "Me connecter",
        contact: "Nous écrire",
        error:
          "Cette entreprise a déjà un compte MENAO : connectez-vous avec l'adresse e-mail utilisée lors de l'inscription, ou écrivez-nous.",
      },
    },
    zone: {
      title: "Où intervenez-vous ?",
      lead: "Vous recevrez les demandes des clients situés dans cette zone.",
      from: (place: string) => `Depuis ${place}`,
      fromHint: "L'adresse de votre siège",
      change: "Modifier",
      address: "Adresse de départ",
      addressHint: "Votre atelier, ou l'adresse d'où vous partez.",
      noBase: "Indiquez l'adresse d'où vous partez.",
      radius: "Jusqu'à quelle distance ?",
      km: (km: number) => `${km} km`,
      summary: (km: number, place: string) => `Jusqu'à ${km} km autour ${deLieu(place)}.`,
      communesLater: "Vous préférez une liste de communes ? Vous pourrez la choisir plus tard.",
      mode: "Comment définir votre zone ?",
      modeRayon: "Un rayon",
      modeDepartements: "Des départements",
      modeRegions: "Des régions",
      modeFrance: "Toute la France",
      departementSearch: "Ajouter un département",
      departementSearchHint: "Tapez un nom ou un numéro, par exemple 06.",
      regionSearch: "Ajouter une région",
      regionSearchHint: "Tapez le nom d'une région, puis choisissez-la dans la liste.",
      remove: (nom: string) => `Retirer ${nom}`,
      franceNote: "Vous recevrez les demandes de toute la France.",
      wideNote:
        "Sur une région ou toute la France, vous passez après les artisans proches du chantier.",
    },
    account: {
      title: "Créez votre compte",
      lead: "C'est la dernière étape pour créer votre profil.",
      email: "E-mail professionnel",
      phone: "Téléphone portable",
      phoneHint: "Pour que MENAO et vos clients puissent vous joindre.",
      acceptTerms:
        "J'accepte les conditions générales d'utilisation des professionnels et la politique de confidentialité",
      submit: "Créer mon compte",
      oauthTitle: "Finalisez votre compte",
      oauthLead: "Vous êtes connecté. Complétez vos informations pour créer votre profil.",
      oauthSubmit: "Créer mon profil",
      // Code d'un parrain, d'un partenaire ou d'un conseiller MENAO (commercial, ADR 0205).
      referralToggle: "J'ai un code (parrain ou conseiller MENAO)",
      referralLabel: "Code de parrainage ou de votre conseiller (facultatif)",
      referralHint:
        "Le code de votre conseiller MENAO, ou celui d'un artisan MENAO qui vous a recommandé : avec ce dernier, un cadeau de bienvenue vous attend à la validation de votre dossier.",
      notYou: "Ce n'est pas vous ? Se déconnecter",
      clientAccount:
        "Ce compte est déjà un compte client MENAO. Pour votre activité, créez un compte pro avec une autre adresse e-mail.",
    },
    code: {
      title: "Vérifiez votre e-mail",
      lead: (email: string) => `Entrez le code à 6 chiffres envoyé à ${email}.`,
      label: "Code reçu par e-mail",
      submit: "Valider",
      resend: "Renvoyer le code",
      resent: "Nous venons de vous envoyer un nouveau code.",
      changeEmail: "Modifier l'adresse",
      invalid: "Ce code est incorrect ou a expiré. Vérifiez-le, ou demandez un nouveau code.",
      spam: SPAM_HINT,
    },
    welcome: {
      title: "Votre profil est créé",
      lead: "Voici l'aperçu de votre fiche. Les clients la verront dès que votre entreprise sera vérifiée.",
      toVerify: "Vérification à faire",
      zone: (place: string, km: number) => `${km} km autour ${deLieu(place)}`,
      nextTitle: "Dernière étape : faites vérifier votre entreprise",
      duration: "Environ 10 minutes, en photo depuis votre téléphone",
      cta: "Commencer",
      blocks: {
        charterTitle: "La charte qualité MENAO",
        charterText: "À lire et à signer",
        documentsTitle: (n: number) => (n === 1 ? "Votre document" : `Vos ${n} documents`),
        documentNames: {
          kbis: "Kbis",
          decennale: "décennale",
          rc_pro: "RC Pro",
          identite: "pièce d'identité",
          urssaf: "attestation URSSAF ou MSA",
        },
        kbisDone: "Kbis : déjà vérifié au registre, rien à déposer",
        profilTitle: "Votre fiche",
        profilText: "Votre photo. La présentation est déjà écrite.",
        minutes: (n: number) => `≈ ${n} min`,
      },
      skipHint:
        "Un document vous manque ? Passez-le : vous le déposerez plus tard, nous gardons tout.",
      later: "Pas le temps maintenant ? Nous vous enverrons un rappel par e-mail.",
      companyFallback: "Votre entreprise",
      sirene: {
        siret_missing:
          "Ce SIRET est déjà utilisé sur MENAO : indiquez le vôtre dans votre dossier.",
        unavailable:
          "La vérification de votre SIRET auprès de l'INSEE n'a pas pu se faire : nous la relancerons.",
        inactive:
          "D'après l'INSEE, votre entreprise n'est pas en activité : vérifiez votre SIRET dans votre dossier.",
      },
    },
  },
  /** Parcours guidé du dossier (ADR 0374), comme sur le site (ADR 0373). */
  /** « Votre inscription » (F-444) : la liste des étapes, mêmes textes que le site (ADR 0376). */
  proInscription: {
    home: "Mon inscription",
    title: "Votre inscription",
    counter: (done: number, total: number) =>
      `${done} étape${done > 1 ? "s" : ""} faite${done > 1 ? "s" : ""} sur ${total}`,
    left: (minutes: number) => `encore ${minutes} min environ`,
    current: (minutes: number) => `Prochaine étape · ≈ ${minutes} min`,
    minutes: (minutes: number) => `≈ ${minutes} min`,
    continue: "Continuer",
    modify: "Modifier",
    reread: "Relire",
    company: "Votre entreprise",
    kbisRegistry: "Kbis vérifié au registre",
    steps: {
      entreprise: {
        title: "Votre entreprise",
        todo: "À vérifier auprès de l'INSEE avec votre SIRET",
        done: "Vérifiée auprès de l'INSEE",
      },
      metiers: {
        title: "Vos métiers",
        todo: "Ceux des demandes que vous voulez recevoir",
        done: "Choisis",
      },
      zone: {
        title: "Votre zone d'intervention",
        todo: "Là où vous vous déplacez",
        done: "Choisie",
      },
      charte: {
        title: "Charte qualité MENAO",
        todo: "À lire et à signer en ligne",
        done: "Signée",
      },
      kbis: {
        title: "Kbis ou extrait INSEE/RNE",
        todo: "De moins de 3 mois",
        done: "Déposé",
      },
      identite: {
        title: "Pièce d'identité du dirigeant",
        todo: "Carte d'identité ou passeport, en photo",
        done: "Déposée",
      },
      profil: {
        title: "Votre fiche",
        todo: "La présentation est déjà écrite : relisez-la",
        done: "Présentation enregistrée",
      },
      attestations: {
        title: "Vos attestations",
        todo: "Décennale, RC Pro, URSSAF ou MSA : déposez celles que vous avez",
        done: "Déposées",
      },
      paiements: {
        title: "Recevoir vos paiements",
        todo: "Votre compte Stripe, à votre nom",
        done: "Compte transmis à Stripe",
      },
    },
    count: (done: number, total: number) => `${done} sur ${total}`,
    sent: "Dossier transmis à l'équipe MENAO : la vérification a commencé.",
    online: "Votre fiche en ligne",
    onlineHint: "Dès que tout est validé par l'équipe MENAO.",
    barDone: "Tout est fait de votre côté : l'équipe MENAO vérifie votre dossier.",
    continueWith: (name: string) => `Continuer : ${name}`,
    /** Noms des étapes dans une phrase. */
    names: {
      entreprise: "votre entreprise",
      metiers: "vos métiers",
      zone: "votre zone",
      charte: "la charte",
      kbis: "votre Kbis",
      identite: "votre pièce d'identité",
      profil: "votre fiche",
      attestations: "vos attestations",
      paiements: "vos paiements",
    },
    resendTitle: "Votre dossier est prêt à repartir",
    resend: "Renvoyer mon dossier",
    nextHint: "Tout est enregistré : vous pouvez vous arrêter et reprendre quand vous voulez.",
    validation:
      "Votre fiche n'est visible des clients qu'après la validation de votre dossier par l'équipe MENAO. Vous recevez un e-mail dès qu'il est validé.",
  },
  proGuide: {
    progressLabel: "Avancement du dossier",
    step: (index: number, total: number, name: string) => `Étape ${index} sur ${total} · ${name}`,
    left: (minutes: number) => `encore ${minutes} min`,
    skip: "Passer pour l'instant",
    skipNote: "Vous le déposerez plus tard, MENAO vous le rappelle par e-mail.",
    continue: "Continuer",
    continueWith: (name: string) => `Continuer : ${name}`,
    depositAndContinue: "Déposer et continuer",
    saveAndContinue: "Enregistrer et continuer",
    next: (name: string) => `Suite : ${name}`,
    nextDossier: "Suite : envoi de votre dossier",
    names: {
      entreprise: "Entreprise",
      metiers: "Métiers",
      zone: "Zone",
      tarifs: "Tarifs",
      charte: "Charte",
      kbis: "Kbis",
      identite: "Pièce d'identité",
      profil: "Votre fiche",
      formule: "Formule",
      attestations: "Attestations",
      paiements: "Paiements",
    },
    readyTitle: "Tout est prêt",
    readyLead: "Relisez si vous le souhaitez, puis envoyez votre dossier à l'équipe MENAO.",
    /** « Dossier envoyé » : rien sur la formule dans l'application (règle 10). */
    sent: {
      title: "Dossier envoyé",
      lead: "L'équipe MENAO vérifie votre entreprise. Vous recevez un e-mail dès que c'est fait.",
      nextTitle: "Pendant ce temps, préparez la suite",
      payTitle: "Recevoir vos paiements",
      payText:
        "Vos clients vous paient directement sur votre compte bancaire. MENAO ne touche jamais l'argent de vos chantiers.",
      payCta: "Activer mes paiements",
      done: "Fait",
      toDo: "≈ 5 min",
      back: "Revenir à mon dossier",
      later: "Plus tard",
    },
  },
  /** « Besoin d'aide ? » de l'inscription (F-338, ADR 0521) : mêmes textes que le site. */
  proSignupHelp: {
    button: "Besoin d'aide ?",
    planned: "Appel prévu",
    retry: "Choisir une heure",
    call: "Appel",
    visio: "Visio",
    short: (what: string, day: string, time: string) =>
      day === "aujourd'hui" ? `${what} à ${time}` : `${what} ${day}`,
    title: "Besoin d'aide ?",
    lead: "Une personne de l'équipe fait cette étape avec vous.",
    leadGeneral: "Une personne de l'équipe fait votre inscription avec vous.",
    leadClosed: (day: string) => `L'équipe a fini sa journée. Elle vous appelle ${day}.`,
    leadMissed: "Nous avons essayé de vous appeler. Choisissez une autre heure.",
    close: "Fermer",
    channel: "Comment ?",
    channels: { telephone: "Par téléphone", visio: "En visio" },
    when: "Quand ?",
    asap: "Dès que possible",
    asapToday: (until: string) => `Aujourd'hui, avant ${until}`,
    nextTomorrow: { morning: "Demain matin", afternoon: "Demain après-midi" },
    nextFrom: (day: string, from: string) => `${day}, à partir de ${from}`,
    pickTime: "Choisir une heure",
    day: "Quel jour ?",
    time: "À quelle heure ?",
    phone: "À quel numéro ?",
    visioHint: "Vous recevez le lien par e-mail. Il s'ouvre dans votre navigateur.",
    noVisioSlot: "Aucune visio n'est libre ces prochains jours. Choisissez le téléphone.",
    submit: "Appelez-moi",
    submitDay: (day: string) => `Appelez-moi ${day}`,
    submitVisio: "Réserver ma visio",
    cancelRequest: "Annuler ma demande",
    missingTime: "Choisissez une heure.",
    done: {
      call: "C'est noté, on vous appelle",
      visio: "C'est noté, votre visio est réservée",
      before: (until: string) => `Aujourd'hui avant ${until}`,
      from: (day: string, from: string) => `${day} à partir de ${from}`,
      at: (day: string, time: string) => `${day} à ${time}`,
      phone: (phone: string) => `, au ${phone}`,
      soon: "Dès que possible",
      rest: "Vous pouvez continuer en attendant : tout est enregistré.",
      visioRest: "Le lien est dans votre boîte mail et sur cette page.",
      continue: "Continuer mon inscription",
      change: "Changer l'heure ou annuler",
    },
    join: "Rejoindre la visio",
    unavailable: "L'aide ne répond pas pour le moment.",
    failed: "Votre demande n'est pas partie. Réessayez.",
    guest: {
      lead: "Une personne de l'équipe vous appelle et fait votre inscription avec vous.",
      firstName: "Prénom",
      phone: "Téléphone",
      email: "E-mail",
      // TODO(legal) : même texte que le site, à faire valider.
      consent:
        "J'accepte d'être rappelé par l'équipe MENAO au sujet de mon inscription. Mes coordonnées servent uniquement à ce rappel.",
      privacy: "Vos données",
      sent: "Vous pouvez continuer votre inscription en attendant.",
    },
  },
  /** « Faire vérifier mon entreprise » dans l'application (ADR 0113) : mêmes textes que le site. */
  proDossier: {
    // Demande de la zone (ADR 0182), comme sur le site.
    zoneDemand: {
      title: "Des particuliers cherchent déjà",
      body: (n: number, days: number) =>
        `${n} recherche${n > 1 ? "s" : ""} dans vos métiers et votre zone ces ${days} derniers jours.`,
      next: "Terminez votre dossier pour recevoir les prochaines demandes.",
      trade: (label: string, n: number) => `${label} : ${n}`,
    },
    title: "Faire vérifier mon entreprise",
    lead: "Ajoutez chaque élément, dans l'ordre que vous voulez. Tout est enregistré au fur et à mesure.",
    progressLabel: "Éléments terminés",
    progress: (done: number, total: number) => `${done} sur ${total}`,
    left: (n: number) =>
      n === 1 ? "Encore 1 élément avant l'envoi." : `Encore ${n} éléments avant l'envoi.`,
    ready: "Tout est prêt : envoyez votre dossier à l'équipe MENAO.",
    submit: "Envoyer mon dossier en vérification",
    submitError: "Votre dossier est incomplet. Vérifiez chaque élément puis réessayez.",
    sent: "Votre dossier est en cours de vérification. Nous vous prévenons par e-mail dès qu'il est validé.",
    refused: (motif: string | null) =>
      motif
        ? `Votre dossier n'a pas été validé. Motif : ${motif}`
        : "Votre dossier n'a pas été validé. Corrigez-le et renvoyez-le.",
    complement: (motif: string) => `L'équipe MENAO demande un complément : ${motif}`,
    // Groupes du dossier (refonte « Nette », lot 9), comme sur le site.
    groups: {
      company: "Votre entreprise",
      documents: "Vos documents",
      profile: "Votre fiche",
      parallel: "À faire en attendant",
    },
    profileParts: { entreprise: "Entreprise", metiers: "Métiers", zone: "Zone" },
    profileTitle: "Votre entreprise, vos métiers, votre zone",
    profileTodo: "À compléter",
    charterTitle: "Charte qualité MENAO",
    charterHint: (rules: number) =>
      `${rules} règles à cocher et votre engagement à certifier, puis une signature`,
    profilTitle: "Votre présentation",
    profilHint: "Ce que les clients liront sur votre fiche",
    // Paiements ouverts dès le début du dossier (ADR 0353).
    paiementsTitle: "Recevoir les paiements de vos clients",
    paiementsHintNow: "Vous pouvez le faire dès maintenant : Stripe vérifie pendant ce temps",
    documents: {
      kbis: "Kbis ou extrait INSEE/RNE de moins de 3 mois",
      decennale: "Attestation d'assurance décennale",
      rc_pro: "Attestation de responsabilité civile professionnelle",
      identite: "Pièce d'identité du dirigeant",
      urssaf: "Attestation de vigilance URSSAF ou MSA",
    },
    documentHints: {
      kbis: "De moins de 3 mois",
      decennale: "En cours de validité",
      rc_pro: "En cours de validité",
      identite: "Carte d'identité ou passeport",
      urssaf: "De moins de 6 mois",
    },
    // Kbis remplacé par la vérification au registre (ADR 0217), comme sur le site.
    registryHint: "Vérifié automatiquement au registre des entreprises",
    registryFailedHint: "Vérification automatique impossible : déposez-le",
    registryPendingHint: "MENAO vérifie votre entreprise au registre : rien à faire pour l'instant",
    states: {
      checking: "En cours",
      openNow: "Ouvert",
      optional: "Facultatif",
      added: "Ajouté",
      add: "Ajouter",
      missing: "À ajouter",
      en_attente: "Déposé",
      valide: "Vérifié",
      refuse: "Refusé",
      a_refaire: "À refaire",
      todo: "À faire",
      done: "Fait",
      signed: "Signée",
      exempt: "Non soumis",
    },
    exemptHint: "Vous avez déclaré vos métiers non soumis : l'équipe MENAO le vérifie.",
    refusedBecause: (motif: string) => `Motif du refus : ${motif}`,
    /** Bloc « Pour vous démarquer » de « Mon inscription » (lot 81, ADR 0391), comme sur le site. */
    /** Compte d'essai (lot 82, ADR 0392), comme sur le site. */
    essai: {
      badge: "ESSAI",
      title: "Compte d'essai",
      text: "Données fictives, jamais visible des clients. Le dossier est validé automatiquement à l'envoi.",
      fillAll: "Tout remplir avec des données d'essai",
      validated: {
        title: "Dossier d'essai validé",
        text: "Compte d'essai : votre dossier est validé tout de suite, sans passer par l'équipe. Vous pouvez parcourir votre espace artisan comme un artisan validé.",
        fictiveTitle: "Ce qui reste fictif",
        fictive: [
          "Votre fiche n'est pas montrée aux clients.",
          "Les paiements passent par Stripe en mode test.",
          "Le compte se supprime depuis le back-office.",
        ],
        cta: "Découvrir mon espace",
      },
    },
    standOut: {
      title: "Pour vous démarquer",
      lead: "Facultatif : rien de tout cela ne retarde votre dossier. Mais c'est ce qui fait choisir votre fiche plutôt qu'une autre.",
      optional: "Facultatif",
      score: "Votre Score MENAO",
      toWinBefore: "jusqu'à",
      toWinAfter: "à gagner ici",
      allWon: "Tous les points de ce bloc sont gagnés",
      scoreHint:
        "Le Score MENAO est affiché sur votre fiche et compte dans le classement des artisans proposés aux clients.",
      points: (n: number) => `+${n} point${n > 1 ? "s" : ""}`,
      upTo: (n: number) => `jusqu'à +${n} point${n > 1 ? "s" : ""}`,
      gained: (n: number) => `+${n} point${n > 1 ? "s" : ""} gagné${n > 1 ? "s" : ""}`,
      modify: "Modifier",
      items: {
        image: {
          title: "Votre image",
          text: "Votre logo ou une photo : sur votre fiche, vos devis et vos cartes de visite.",
          action: "Ajouter",
          done: "Ajoutée",
        },
        savoir_faire: {
          title: "Diplôme, expérience, spécialités",
          text: "CAP, BP… vos années de métier, et ce que vous faites le mieux.",
          action: "Compléter",
          done: "Complété",
        },
        certifications: {
          title: "Certifications",
          text: "Qualibat, Qualifelec, QualiPAC… vérifiées par l'équipe. Le RGE est détecté tout seul avec votre SIRET.",
          action: "Ajouter",
          done: "Ajoutée",
        },
        realisations: {
          title: "Photos de vos chantiers",
          text: "3 photos de réalisations, prises avec votre téléphone.",
          action: "Ajouter",
          done: "Ajouté",
        },
      },
      photosDone: (n: number) => `Ajouté · ${n} photo${n > 1 ? "s" : ""}`,
      certsDone: (n: number) => (n === 0 ? "RGE détecté" : `${n} ajoutée${n > 1 ? "s" : ""}`),
      budgetTitle: "Taille de chantiers",
      budgetAll: "Réglage facultatif · toutes les tailles pour l'instant",
      budgetSet: (label: string) => `Réglage facultatif · ${label.toLowerCase()}`,
      preview: "Ce que verront les clients",
      previewHint: "Les pointillés se remplissent à mesure que vous complétez.",
      previewImage: "Votre image",
      previewPhoto: (n: number) => `Réalisation ${n}`,
      slots: {
        diploma: "+ diplôme",
        certification: "+ certification",
        specialites: "+ spécialités",
        photo: "+ photo",
      },
      specialites: (n: number) => `${n} spécialité${n > 1 ? "s" : ""}`,
    },
    privacy: "Vos documents restent privés : seule l'équipe MENAO les consulte.",
    // Rappel explicite de la validation par l'équipe (retour terrain du 24/11/2026).
    after:
      "Votre fiche n'est visible des clients qu'après la validation de votre dossier par l'équipe MENAO. Vous recevez un e-mail dès qu'il est validé.",
  },
  /** Entreprise et logo (ADR 0125), comme l'étape « Entreprise » du site. */
  proCompany: {
    // Ouvert depuis « Mon entreprise » (lot 105) : le titre reprend la ligne qui y mène.
    title: "Entreprise et SIRET",
    lead: "Vos informations d'entreprise, vos métiers et votre zone d'intervention.",
    siret: "Numéro SIRET",
    siretHint: "14 chiffres, sur votre Kbis ou votre avis de situation INSEE.",
    siretSave: "Enregistrer le SIRET",
    siretLocked: "Le SIRET ne peut plus être modifié après l'envoi en vérification.",
    siretTaken: "Ce SIRET est déjà utilisé par un autre compte artisan.",
    verify: "Vérifier mon SIRET auprès de l'INSEE",
    reverify: "Vérifier à nouveau",
    notVerified: "Votre SIRET n'a pas encore été vérifié.",
    verifiedOn: (date: string) => `Vérifié auprès de l'INSEE le ${date}.`,
    status: {
      ok: "Entreprise trouvée et active.",
      inactive: "Cette entreprise est fermée selon l'INSEE. Vérifiez votre numéro SIRET.",
      not_found: "Aucun établissement ne correspond à ce SIRET. Vérifiez votre saisie.",
      siret_missing: "Saisissez d'abord un numéro SIRET valide.",
      rate_limited: "Trop de vérifications en peu de temps. Réessayez dans une heure.",
      unavailable: "Le service de l'INSEE ne répond pas. Réessayez dans quelques minutes.",
      forbidden: "Cette vérification est réservée aux comptes professionnels.",
    },
    raisonSociale: "Raison sociale",
    partialDiffusion:
      "Vos informations ne sont pas diffusées publiquement par l'INSEE : saisissez votre raison sociale telle qu'elle figure sur votre Kbis.",
    address: "Adresse",
    apeWarning:
      "Ce code d'activité ne relève pas du bâtiment : l'équipe MENAO vérifiera votre activité lors de la validation.",
    nomCommercial: "Nom commercial (optionnel)",
    nomCommercialHint:
      "Le nom sous lequel vos clients vous connaissent, s'il diffère de la raison sociale.",
    tva: "Êtes-vous assujetti à la TVA ?",
    tvaYes: "Oui",
    tvaNo: "Non (franchise en base)",
    tvaNumber: (number: string) => `Numéro de TVA intracommunautaire : ${number}`,
    save: "Enregistrer",
    saved: "Modifications enregistrées.",
    verifyFirst: "Vérifiez d'abord votre SIRET pour modifier ces informations.",
    logoTitle: "Logo sur vos documents (facultatif)",
    logoIntro:
      "Il apparaît en haut de vos devis, factures et procès-verbaux de réception. Les documents déjà envoyés gardent le logo qu'ils avaient.",
    logoSend: "Ajouter mon logo",
    logoChange: "Remplacer mon logo",
    logoRemove: "Retirer le logo",
    logoDone: "Logo enregistré.",
    logoRemoved: "Logo retiré.",
    logoAlt: "Votre logo actuel",
    trades: "Métiers et certifications",
    tradesHint: "Ce que vous faites, et vos qualifications.",
    zone: "Zone d'intervention",
    zoneHint: "Où vous recevez les demandes des particuliers.",
    loadError: "Les informations de votre entreprise n'ont pas pu être chargées. Réessayez.",
    // Lot 118 (F-311, ADR 0502) : accès à « Ma TVA ».
    vat: "Ma TVA",
    vatHint: "Régime, exigibilité et mentions de vos factures.",
  },
  /**
   * « Ma TVA » (lot 118, F-311, ADR 0502), comme le bloc « Ma TVA et mes factures » du site :
   * régime, option sur les débits, immatriculation et capital social, demandés une seule fois.
   */
  proVat: {
    title: "Ma TVA",
    lead: "Ce qui s'imprime sur vos devis et vos factures.",
    regime: "Régime de TVA",
    regimes: {
      franchise: { label: "Franchise en base", detail: "Pas de TVA sur vos factures" },
      reel_simplifie: { label: "Réel simplifié", detail: "Le plus courant pour un artisan" },
      reel_normal: { label: "Réel normal", detail: "Déclaration de TVA chaque mois" },
    },
    due: "Quand la TVA est due",
    debits: "Option TVA sur les débits",
    debitsHint: "Seulement si vous l'avez choisie aux impôts",
    mentions: "Mentions sur vos factures",
    immatriculation: "Immatriculation",
    immatriculationHint: "Répertoire des métiers ou RCS",
    immatriculationPlaceholder: "RM de Nice 912 345 678",
    capital: "Capital social (€)",
    capitalNone: "Sans objet pour une EI",
    individualHelp:
      "« EI » est ajouté à votre nom d'office, comme le demande la loi pour un entrepreneur individuel.",
    note: "Demandé une seule fois. Votre comptable peut vous le confirmer.",
    save: "Enregistrer ma TVA",
    saved: "TVA enregistrée.",
    loadError: "Vos réglages de TVA n'ont pas pu être chargés. Réessayez.",
    // Bandeau de l'onglet Argent tant que le régime n'est pas confirmé (jamais bloquant).
    banner: {
      title: "Confirmez votre TVA",
      text: "Une question, une seule fois. Elle prépare vos factures à la facture électronique.",
      action: "Confirmer",
    },
  },
  /** Métiers, spécialités, certifications et RGE (ADR 0125), comme l'étape « Métiers » du site. */
  proTrades: {
    title: "Métiers et certifications",
    legend: "Vos métiers",
    hint: "Cochez vos métiers puis, si vous le souhaitez, vos spécialités.",
    specialties: (trade: string) => `Spécialités : ${trade}`,
    experience: "Années d'expérience",
    diploma: "Votre diplôme du métier (le plus élevé)",
    diplomaNone: "Aucun",
    diplomaHint: "Facultatif : il compte dans votre Score MENAO et s'affiche sur votre fiche.",
    // Taille de chantiers (F-334, ADR 0517) : remplace le budget minimum (ADR 0164).
    jobRange: {
      title: "Taille de chantiers",
      hint: "Les demandes en dehors de cette fourchette ne vous sont pas proposées.",
      from: "De",
      to: "à",
      unlimited: "sans limite",
      min: "Montant minimum des chantiers",
      max: "Montant maximum des chantiers",
      infinity: "∞",
      thousands: (n: number) => `${n}\u00a0k`,
      /** Fourchette en une ligne : « De 1 000 € à sans limite ». */
      label: (min: string, max: string) => `De ${min} à ${max}`,
      // Phrase d'effet : [début, partie en gras, fin].
      small: {
        depannages: [
          "Vous ne recevrez plus les ",
          "petits dépannages",
          " (robinet, serrure, prise…).",
        ],
        petits: [
          "Vous ne recevrez plus les ",
          "dépannages ni les petits travaux",
          " (une pièce à repeindre, une prise à ajouter…).",
        ],
        renovations: ["Vous ne recevrez que des ", "rénovations et gros chantiers", "."],
        gros: ["Vous ne recevrez que des ", "gros chantiers", " (extension, construction…)."],
      },
      big: {
        petits: (max: string) =>
          `Pas de chantiers au-delà de ${max} : dépannages et petits travaux seulement.`,
        renovations: (max: string) =>
          `Pas de chantiers au-delà de ${max} : rénovations complètes et gros œuvre écartés.`,
        gros: (max: string) =>
          `Pas de chantiers au-delà de ${max} : seuls les très gros chantiers (construction, extension) sont écartés.`,
      },
      all: "Vous recevez toutes les demandes, du petit dépannage au gros chantier.",
      share: (tenths: number) =>
        tenths === 0
          ? "Moins d'une demande sur 10 de votre zone."
          : `Environ ${tenths} demande${tenths > 1 ? "s" : ""} sur 10 de votre zone.`,
    },
    // Métier principal et intitulés au féminin (F-270, ADR 0466).
    mainTrade: "Métier principal",
    mainTradeHint: "Affiché en tête de votre fiche et sur votre carte de visite.",
    feminine: "Afficher mes métiers au féminin",
    feminineHint: (example: string) =>
      `Sur votre fiche, votre carte de visite et les résultats de recherche («\u00a0${example}\u00a0»).`,
    save: "Enregistrer mes métiers",
    saved: "Métiers enregistrés.",
    certifications: "Certifications et qualifications",
    certificationsHint:
      "Qualibat, Qualifelec, QualiPAC… L'équipe MENAO les vérifie avant de les afficher sur votre fiche.",
    noCertification: "Aucune certification ajoutée.",
    certValidUntil: (date: string) => `valable jusqu'au ${date}`,
    certType: "Type",
    certNumber: "Numéro",
    certEnd: "Date de fin de validité",
    certAdd: "Ajouter la certification",
    certDelete: (label: string) => `Supprimer la certification ${label}`,
    certTypes: {
      rge: "RGE",
      qualifelec: "Qualifelec",
      qualibat: "Qualibat",
      qualipac: "QualiPAC",
      qualipv: "QualiPV",
      qualisol: "Qualisol",
      qualibois: "Qualibois",
      autre: "Autre",
    },
    rgeTitle: "RGE : vérifié automatiquement avec votre SIRET",
    rgeFound: "Domaines RGE trouvés dans l'annuaire officiel, affichés sur votre fiche :",
    rgeNone:
      "Aucune qualification RGE en cours pour votre SIRET dans l'annuaire officiel. Si vous venez de l'obtenir, elle apparaîtra dès sa publication.",
    rgeCheckedOn: (date: string) => `Annuaire consulté le ${date}.`,
    rgeRefresh: "Actualiser",
    rgeStatus: {
      ok: "Annuaire RGE consulté : votre fiche est à jour.",
      rate_limited: "Trop de demandes : réessayez dans une heure.",
      siret_missing: "Renseignez d'abord votre SIRET dans « Mon entreprise ».",
      unavailable: "L'annuaire RGE ne répond pas pour l'instant. Réessayez plus tard.",
    },
    loadError: "Vos métiers n'ont pas pu être chargés. Réessayez.",
  },
  /** Zone d'intervention (ADR 0125), comme l'étape « Zone » du site. */
  /** Aperçu de la zone d'intervention sur le Plan IGN (ADR 0126, 0127). */
  // Carte de France de la zone (ADR 0358), comme sur le site.
  franceMap: {
    label: {
      departements: "Carte des départements",
      regions: "Carte des régions",
      france: "Carte de France",
    },
    hint: {
      departements: "Touchez un département pour l'ajouter ou le retirer · © IGN",
      regions: "Touchez une région pour l'ajouter ou la retirer · © IGN",
    },
    caption: "© IGN",
    selected: "choisi",
  },
  zoneMap: {
    // Source du Plan IGN, exigée par la Licence Ouverte.
    credit: "© IGN",
  },
  proZone: {
    title: "Zone d'intervention",
    lead: "Vous recevrez les demandes des clients situés dans cette zone.",
    mode: "Comment définir votre zone ?",
    modeRadius: "Un rayon",
    modeCommunes: "Des communes",
    modeDepartements: "Des départements",
    modeRegions: "Des régions",
    modeFrance: "Toute la France",
    departementSearch: "Ajouter un département",
    departementSearchHint: "Tapez un nom ou un numéro, par exemple 06.",
    regionSearch: "Ajouter une région",
    regionSearchHint: "Tapez le nom d'une région, puis choisissez-la dans la liste.",
    territoryRemove: (nom: string) => `Retirer ${nom}`,
    territoryRequired: "Choisissez au moins un territoire.",
    franceNote: "Vous recevrez les demandes de toute la France.",
    wideNote:
      "Sur une région ou toute la France, vous passez après les artisans proches du chantier.",
    current: (place: string) => `Adresse de départ : ${place}`,
    address: "Nouvelle adresse de départ",
    addressHint: "Votre atelier, ou l'adresse d'où vous partez.",
    addressRequired: "Choisissez une adresse dans la liste.",
    change: "Changer d'adresse",
    radius: "Jusqu'à quelle distance ?",
    km: (km: number) => `${km} km`,
    communes: "Ajouter une commune",
    communesHint: "Tapez le nom d'une commune, puis choisissez-la dans la liste.",
    communesEmpty: "Aucune commune pour le moment.",
    communeRemove: (nom: string) => `Retirer ${nom}`,
    save: "Enregistrer ma zone",
    saved: "Zone enregistrée.",
    loadError: "Votre zone n'a pas pu être chargée. Réessayez.",
  },
  /** Ouverture progressive (F-188, ADR 0387), comme sur le site. */
  launch: {
    // Date lue dans la base (lot 117, ADR 0501) : « 1er avril 2027 ».
    requestsTitle: (date: string) => `Les demandes de devis ouvrent le ${date}.`,
    requestsText: "MENAO vérifie en ce moment ses premiers artisans dans les Alpes-Maritimes.",
    requestsArtisan: "Vous êtes artisan ? Rejoindre MENAO",
    paymentsTitle: "Ouvre au lancement de MENAO",
    paymentsText:
      "Votre compte de paiement s'ouvrira au lancement. Rien à faire pour l'instant : nous vous préviendrons par e-mail.",
    paymentsClosed: "Le paiement en ligne ouvrira au lancement de MENAO.",
    soon: "Au lancement",
    // Avant l'ouverture (F-244, lot 100) : pastille de l'accueil et projet gardé.
    opening: (date: string) => `Ouverture des demandes le ${date}`,
    keptTitle: "Votre projet est gardé",
    keptPhotos: (n: number) => (n <= 1 ? "1 photo" : `${n} photos`),
    keptUrgent: "Urgent",
    alertTitle: "Être prévenu à l'ouverture",
    alertPush: "Notification sur ce téléphone",
    alertPushDenied:
      "Les notifications sont désactivées pour MENAO dans les réglages du téléphone : indiquez plutôt votre adresse e-mail.",
    alertEmail: "E-mail (facultatif)",
    alertConsent: "J'accepte de recevoir un e-mail de MENAO à l'ouverture, puis plus rien.",
    alertSubmit: "Me prévenir à l'ouverture",
    alertFailed: "L'inscription n'a pas abouti. Vérifiez votre connexion et réessayez.",
    artisanQuestion: "Vous êtes artisan ?",
    artisanLink: "Rejoindre MENAO",
    doneTitle: "C'est noté !",
    doneText:
      "Vous serez prévenu dès l'ouverture. Votre projet sera prêt : il ne restera qu'à l'envoyer.",
    doneVerify: "Comment on vérifie un artisan",
    doneTrades: "Voir les métiers",
    doneAccount: "Créer mon compte",
    doneHome: "Revenir à l'accueil",
  },
  /** Compte de paiement Stripe (ADR 0124), comme l'étape « Paiements » du site. */
  proPayments: {
    title: "Paiements",
    // Pendant l'inscription : les mots du site (F-444).
    signupTitle: "Recevoir les paiements de vos clients",
    signupLead:
      "Un compte Stripe à votre nom. Vous pouvez le préparer dès maintenant, sans attendre l'envoi de votre dossier.",
    // « Stripe, c'est quoi ? » (F-185, ADR 0384, maquette du lot 80), comme sur le site.
    explainer: {
      cardTitle: "Stripe, c'est quoi ?",
      cardText:
        "Le service qui encaisse les paiements de vos clients, comme le terminal de carte d'un magasin. L'argent arrive chez vous ; MENAO n'y touche jamais.",
      open: "Comprendre en 1 minute",
      link: "Stripe, c'est quoi ?",
      infoLabel: "En savoir plus",
      title: "Stripe en 1 minute",
      lead: "Les réponses aux questions que se posent tous les artisans.",
      items: [
        {
          id: "qui",
          icon: "bank",
          q: "Qui est Stripe ?",
          a: "Une entreprise de paiement en ligne, agréée et contrôlée en Europe par la Banque centrale d'Irlande. Des millions d'entreprises dans le monde encaissent leurs clients avec elle.",
        },
        {
          id: "usage",
          icon: "card",
          q: "À quoi ça vous sert ?",
          a: "Vos clients paient l'acompte et le solde par carte, en ligne. Stripe reçoit l'argent et le vire sur votre compte bancaire, comme le terminal de carte d'un magasin.",
        },
        {
          id: "argent",
          icon: "shield",
          q: "MENAO touche-t-il à votre argent ?",
          a: "Jamais. Il va de votre client à votre compte Stripe, puis à votre banque. MENAO ne prend aucune commission sur vos chantiers.",
        },
        {
          id: "identite",
          icon: "id",
          q: "Pourquoi votre pièce d'identité ?",
          a: "La loi oblige tout service de paiement à vérifier qui reçoit l'argent, contre la fraude. Votre banque fait la même chose à l'ouverture d'un compte.",
        },
        {
          id: "sms",
          icon: "phone",
          q: "Pourquoi un code par SMS ?",
          a: "Il protège votre compte, comme votre banque en ligne : personne d'autre que vous ne peut changer le compte où arrive votre argent.",
        },
        {
          id: "frais",
          icon: "euro",
          q: "Combien ça coûte ?",
          a: "Des frais de Stripe sur chaque paiement reçu, déduits automatiquement, au tarif public de Stripe. Pas d'abonnement Stripe, rien à payer si vous n'encaissez rien.",
        },
        {
          id: "delai",
          icon: "clock",
          q: "Quand l'argent arrive-t-il ?",
          a: "Stripe le vire automatiquement sur votre compte bancaire, environ 3 jours ouvrés après chaque paiement (le tout premier virement prend 7 à 14 jours). Vous suivez tout dans votre espace Stripe.",
        },
      ],
      pricing: "Voir les tarifs de Stripe",
      done: "J'ai compris, je continue",
      close: "Fermer",
    },
    intro:
      "Vos clients vous paient directement sur votre compte, via Stripe (prestataire de paiement agréé). MENAO ne touche jamais l'argent de vos chantiers et ne prélève aucune commission.",
    fees: "Les frais de paiement Stripe sont déduits de chaque encaissement ; vous gérez vos paiements, remboursements et virements depuis votre propre tableau de bord Stripe.",
    notValidated:
      "La configuration des paiements n'est pas disponible pour ce dossier. Une question ? Écrivez à l'équipe MENAO depuis l'aide.",
    start: "Configurer mes paiements avec Stripe",
    resume: "Reprendre la configuration Stripe",
    complete: "Compléter mes informations sur Stripe",
    // Compléments saisis dans MENAO, transmis directement à Stripe (ADR 0215), comme sur le site.
    // Avant Stripe (F-181, ADR 0378) : ce que MENAO transmet, et ce que Stripe va demander.
    ahead: {
      sentTitle: "Transmis pour vous",
      company: { title: "Votre entreprise", hint: "Nom, SIREN et adresse du siège" },
      identity: { title: "Votre identité", hint: "Nom et prénom du dirigeant" },
      piece: {
        title: "Votre pièce d'identité",
        hint: "Celle que vous avez déposée dans votre dossier",
      },
      askedTitle: "Ce que Stripe va vous demander",
      asked: [
        {
          title: "Protéger votre compte par SMS",
          hint: "Un code reçu sur votre téléphone, puis un code de secours à noter. Comptez une minute.",
        },
        {
          title: "Confirmer vos informations",
          hint: "Elles sont déjà remplies : vérifiez et continuez.",
        },
        { title: "Accepter les conditions de Stripe", hint: "La dernière étape, en un toucher." },
      ],
    },
    prepare: {
      title: "Préparez votre compte de paiement",
      intro:
        "Ces informations partent directement chez Stripe, sans être enregistrées par MENAO : vous n'aurez plus à les saisir.",
      birthDate: "Votre date de naissance",
      birthDateRead: "Lue sur votre pièce d'identité. Vérifiez-la, corrigez-la si besoin.",
      birthDatePlaceholder: "JJ/MM/AAAA",
      homeAddress: "Votre adresse personnelle",
      sameAddress: "Même adresse que l'entreprise",
      line1: "Adresse",
      postalCode: "Code postal",
      city: "Ville",
      iban: "IBAN du compte qui recevra vos paiements",
      ibanHint: "Le compte bancaire professionnel, au nom de l'entreprise.",
      soleOwner: "Je suis le seul associé de l'entreprise",
      soleOwnerHint:
        "Sinon, Stripe vous demandera les associés qui détiennent plus de 25 % du capital.",
      website: "Site web, page Facebook ou Instagram (facultatif)",
      websiteHint:
        "Stripe la demande pour vérifier votre activité. Indiquez l'adresse complète de votre page, par exemple facebook.com/votre-entreprise.",
      submit: "Continuer",
      skip: "Tout remplir chez Stripe",
    },
    // Formulaire Stripe affiché dans l'application (ADR 0215).
    embedded: {
      title: "Compte de paiement",
      website:
        "Pas de site web ? Stripe accepte l'adresse complète de votre page Facebook ou Instagram.",
    },
    active:
      "Votre compte de paiement est actif : vous pouvez recevoir les paiements de vos clients.",
    payoutsPending:
      "Les virements vers votre compte bancaire seront activés dès que Stripe aura terminé ses vérifications.",
    dashboard: "Ouvrir mon tableau de bord Stripe",
    linkExpired: "Le lien Stripe a expiré : reprenez la configuration.",
    dueTitle: "Stripe attend encore quelques informations pour activer vos paiements :",
    duePayoutsTitle: "Pour activer les virements vers votre banque, Stripe attend encore :",
    deadline: (date: string) => `À fournir avant le ${date}.`,
    verifying:
      "Stripe vérifie les informations transmises. Rien à faire de votre côté pour l'instant : revenez un peu plus tard pour voir où en est votre compte.",
    verifyingItems: "En cours de vérification :",
    check: "Actualiser l'état de mon compte",
    refused:
      "Stripe a refusé l'ouverture de ce compte de paiement. Contactez l'équipe MENAO pour trouver une solution.",
    // Aperçu du compte Stripe, en lecture seule (ADR 0152), comme sur le site.
    overview: {
      title: "Votre argent",
      available: "Disponible",
      availableHint: "Prêt à être viré sur votre compte bancaire",
      pending: "En cours",
      pendingHint: "Paiements reçus, bientôt disponibles",
      nextPayout: "Prochain virement",
      nextPayoutOn: (date: string) => `Arrive le ${date}`,
      noPayout: "Aucun virement prévu",
      fees: "Frais Stripe ce mois-ci",
      collectedMonth: "Encaissé via MENAO ce mois-ci",
      collectedYear: (amount: string) => `${amount} depuis le 1er janvier`,
      bank: (name: string | null, last4: string) =>
        `Virements vers ${name ?? "votre compte bancaire"} •••• ${last4}`,
      schedule: {
        daily: "Virement automatique chaque jour ouvré",
        weekly: (day: string) => `Virement automatique chaque semaine, le ${day}`,
        monthly: (day: number) => `Virement automatique chaque mois, le ${day === 1 ? "1er" : day}`,
        manual: "Virements manuels, depuis votre tableau de bord Stripe",
      },
      delay: (days: number) =>
        `Un paiement devient disponible ${days} jour${days > 1 ? "s" : ""} après son encaissement.`,
      weekdays: {
        monday: "lundi",
        tuesday: "mardi",
        wednesday: "mercredi",
        thursday: "jeudi",
        friday: "vendredi",
        saturday: "samedi",
        sunday: "dimanche",
      } as Record<string, string>,
      recent: "Derniers virements",
      status: {
        pending: "Prévu",
        in_transit: "En route",
        paid: "Versé",
        failed: "Échoué",
        canceled: "Annulé",
      },
      readOnly:
        "Chiffres lus chez Stripe. Virements, remboursements et coordonnées bancaires se gèrent dans votre tableau de bord Stripe.",
      unavailable:
        "Les chiffres de Stripe sont momentanément indisponibles. Vous les retrouvez dans votre tableau de bord Stripe.",
    },
    groups: {
      banque: "Coordonnées bancaires (IBAN) pour recevoir vos paiements",
      identite: "Pièce d'identité du représentant légal",
      representant: "Informations sur le représentant légal (nom, date de naissance, coordonnées)",
      adresse: "Adresse de l'entreprise ou du représentant",
      entreprise: "Informations sur l'entreprise (raison sociale, SIREN, téléphone)",
      justificatif_entreprise:
        "Justificatif d'entreprise (par exemple un extrait Kbis ou un avis de situation INSEE)",
      personnes: "Dirigeants et bénéficiaires effectifs",
      activite: "Description de votre activité",
      conditions: "Acceptation des conditions d'utilisation de Stripe",
      autre: "Autres informations demandées par Stripe",
    },
    errors: {
      not_validated: "Envoyez d'abord votre dossier à l'équipe MENAO.",
      no_account: "Aucun compte de paiement pour le moment.",
      rate_limited: "Trop de tentatives. Réessayez dans quelques minutes.",
      unavailable: "Stripe est momentanément indisponible. Réessayez dans quelques minutes.",
      forbidden: "Cette action est réservée aux comptes professionnels.",
    } as Record<string, string>,
    loadError: "L'état de votre compte de paiement n'a pas pu être chargé. Réessayez.",
  },
  /** « Mes documents » (ADR 0123), comme la page des documents du site. */
  /**
   * Aide de l'inscription (lot 60, ADR 0348), comme sur le site (ADR 0347) ; le contenu des étapes
   * vient de @menao/core.
   */
  proHelp: {
    where: "Où trouver ce document ?",
    close: "Fermer",
    later: "Plus tard",
    laterHint: "Continuez votre dossier : MENAO vous rappelle les pièces qui manquent.",
    askInsurer: "Demander mon attestation à mon assureur",
    insurer: {
      title: "Votre assureur vous l'envoie",
      lead: "MENAO a préparé le message avec votre entreprise et vos métiers. Ajoutez l'adresse de votre assureur, relisez, envoyez.",
      to: "À",
      toPlaceholder: "E-mail de votre assureur ou courtier",
      subject: "Objet",
      message: "Message",
      withRcPro: "Demander aussi la RC Pro",
      withRcProHint: "Souvent chez le même assureur.",
      // Conseiller en copie (F-463, ADR 0626).
      advisor: (name: string) => `Mettre ${name} en copie`,
      advisorHint: (email: string) =>
        `Votre conseiller reçoit aussi la réponse et vous aide à finir. ${email}`,
      privacy:
        "Le message part de votre messagerie, à votre nom : MENAO ne l'envoie pas à votre place.",
      send: "Envoyer avec ma messagerie",
      share: "Copier ou partager le message",
      noMail: "Aucune messagerie trouvée sur ce téléphone : copiez ou partagez le message.",
      after:
        "Quand vous la recevez, revenez la déposer : MENAO vous rappelle les pièces qui manquent.",
      error: "Le message n'a pas pu être préparé. Réessayez.",
    },
    stripe: {
      title: "Gardez sous la main",
      intro: "Le formulaire Stripe prend environ 3 minutes.",
    },
    video: {
      label: (seconds: number) => `VIDÉO · ${seconds} S`,
      hint: "Les vrais écrans, avec des sous-titres",
    },
  },
  proDocuments: {
    title: "Mes documents",
    // Pendant l'inscription : les mots du site (F-444).
    signupLead:
      "Déposez les justificatifs ci-dessous. Ils restent privés : seule l'équipe MENAO peut les consulter pour vérifier votre entreprise.",
    validUntil: (date: string) => `Valable jusqu'au ${date}`,
    expiresIn: (n: number) =>
      n <= 0 ? "Expire aujourd'hui" : n === 1 ? "Expire demain" : `Expire dans ${n} jours`,
    expired: "Expiré : déposez un nouveau document",
    pending: "Nouveau document envoyé, en cours de vérification",
    refused: (motif: string | null) => (motif ? `Refusé : ${motif}` : "Refusé"),
    kbisDone: "Le Kbis n'est plus demandé une fois le dossier validé.",
    registryVerified: "Vérifié automatiquement au registre des entreprises : rien à déposer",
    states: {
      valide: "Vérifié",
      bientot: "À renouveler",
      urgent: "Urgent",
      expire: "Expiré",
      en_attente: "Envoyé",
      refuse: "Refusé",
      missing: "À ajouter",
      exempt: "Non soumis",
    },
    error: "Vos documents n'ont pas pu être chargés. Réessayez.",
  },
  /** Un document du dossier, en photo (ADR 0113) : mêmes champs et contrôles que le site. */
  proDocument: {
    photoHintOther: "Une photo nette, à plat et bien éclairée, ou le document en PDF.",
    photoHint:
      "Une photo nette, à plat et bien éclairée, ou le fichier PDF reçu de votre assureur.",
    take: "Prendre en photo",
    choose: "Choisir dans mes photos",
    chooseFile: "Choisir un fichier (PDF)",
    fileReady: (name: string) => `Fichier prêt à envoyer : ${name}`,
    kbisDone: "Le Kbis n'est plus demandé une fois le dossier validé : rien à envoyer.",
    // Entreprise vérifiée au registre, à la place du Kbis déposé (ADR 0217), comme sur le site.
    registryVerified: (date: string) =>
      `Entreprise vérifiée automatiquement au registre des entreprises le ${date} : rien à envoyer.`,
    registryReasons: {
      introuvable:
        "Votre entreprise n'a pas été trouvée dans l'annuaire public des entreprises : envoyez votre Kbis ou un extrait RNE.",
      inactive:
        "L'annuaire public des entreprises indique une entreprise fermée : envoyez un Kbis ou un extrait RNE récent.",
      masque:
        "Les dirigeants de votre entreprise ne sont pas publiés dans l'annuaire public : envoyez votre Kbis ou un extrait RNE.",
      dirigeant_absent:
        "Votre nom n'apparaît pas parmi les dirigeants publiés de l'entreprise : envoyez votre Kbis ou un extrait RNE.",
    } as Record<string, string>,
    registryRecheck: "Revérifier au registre",
    radiated: "Votre compte est radié : les documents ne peuvent plus être changés.",
    replace: "Reprendre la photo",
    added: "Photo prête à envoyer",
    dateEmission: "Date de l'extrait",
    dateEmissionUrssaf: "Date d'émission",
    securityCode: "Code de sécurité",
    securityCodeHint:
      "Le code inscrit sur l'attestation : l'équipe MENAO le vérifie sur le site de l'URSSAF ou de la MSA.",
    dateFin: "Valable jusqu'au",
    dateFinIdentite: "Date d'expiration (facultatif)",
    // Pièce d'identité selon son type, recto et verso (F-181, ADR 0378), comme sur le site.
    identity: {
      question: "Quelle pièce présentez-vous ?",
      pieces: {
        carte_identite: "Carte d'identité",
        passeport: "Passeport",
        titre_sejour: "Titre de séjour",
      },
      sides: {
        recto: {
          title: "Recto",
          hint: "Le côté avec votre photo",
          deposited: "Recto déposé",
          readOn: "Lu sur le recto",
        },
        verso: {
          title: "Verso",
          hint: "L'autre côté de la carte",
          deposited: "Verso déposé",
          readOn: "Lu sur le verso",
        },
        page: {
          title: "Page d'identité",
          hint: "La double page avec votre photo",
          deposited: "Page d'identité déposée",
          readOn: "Lu sur la page",
        },
      },
      photo: "Photo",
      library: "Mes photos",
      file: "Fichier",
      photoLabel: (side: string) => `${side} : prendre en photo`,
      fileLabel: (side: string) => `${side} : choisir un fichier`,
      change: "Changer",
      changeLabel: (side: string) => `Changer : ${side}`,
      readAll: "Lu automatiquement : vérifiez",
      birthDate: "Date de naissance",
      expiry: "Fin de validité",
      versoLeft: "Il reste le verso : la date de validité s'y trouve souvent.",
      photoHint: "Photo nette, à plat et bien éclairée. Photo ou PDF, 10 Mo maximum.",
      // TODO(legal) : information sur la transmission de la pièce à Stripe et possibilité de la
      // refuser, à faire valider par l'avocat (comme sur le site).
      share: {
        title: "Vous n'aurez pas à la refaire",
        text: "MENAO transmettra cette pièce à Stripe pour ouvrir votre compte de paiement.",
        decline: "Ne pas la transmettre",
        declinedTitle: "Pièce non transmise à Stripe",
        declinedText: "Stripe vous la redemandera à l'étape des paiements.",
        accept: "La transmettre",
      },
      sideRequired: "Déposez tous les côtés demandés pour cette pièce.",
    },
    datePlaceholder: "JJ/MM/AAAA",
    dateInvalid: "Date invalide (JJ/MM/AAAA).",
    assureur: "Assureur",
    numero: "Numéro de contrat",
    couverture: "Couverture géographique",
    couverturePlaceholder: "France métropolitaine",
    coverageLegend: "Votre attestation couvre-t-elle ces métiers ?",
    coverageHint: "Un métier non couvert passe en vérification manuelle par l'équipe MENAO.",
    exemptTitle: "Métiers non soumis à la décennale ?",
    exemptText:
      "Pour les rares métiers sans travaux sur le bâti (nettoyage, petit dépannage sans travaux…), la décennale n'est pas obligatoire. L'équipe MENAO vérifie votre déclaration.",
    exemptDeclare: "Mes métiers ne sont pas soumis à la décennale",
    exemptDeclared:
      "Vous avez déclaré vos métiers non soumis à la décennale : l'équipe MENAO vérifiera votre déclaration avec votre dossier.",
    exemptCancel: "Annuler : je dépose mon attestation décennale",
    send: "Déposer le document",
    sent: "Document envoyé : l'équipe MENAO le vérifie.",
    photoRequired: "Ajoutez une photo ou un fichier PDF du document.",
    locked:
      "Votre dossier est en cours de vérification : les documents ne peuvent plus être changés.",
    current: (state: string) => `État : ${state}`,
    /** Lecture automatique du document (ADR 0176), comme sur le site. */
    reading: {
      read: "Lu",
      fields: {
        dateEmission: "Date d'émission",
        dateFin: "Date de fin de validité",
        assureur: "Assureur",
        numero: "Numéro",
        couverture: "Couverture",
      } as Record<string, string>,
      done: "Document lu automatiquement : vérifiez les informations ci-dessous avant de l'envoyer.",
      empty:
        "Nous n'avons pas trouvé ces informations sur le document : complétez les champs ci-dessous.",
      failed: "Le document n'a pas pu être lu automatiquement : complétez les champs ci-dessous.",
      otherDocument: (expected: string) =>
        `Ce document ne semble pas être le bon (attendu : ${expected}). Vérifiez le fichier avant de l'envoyer.`,
      warnings: {
        illisible:
          "Le document est difficile à lire : reprenez la photo à plat, bien éclairée et sans reflet. Un document illisible est refusé.",
        siren_different:
          "Le numéro SIREN inscrit sur ce document n'est pas celui de votre entreprise. Vérifiez que le document est bien à son nom.",
      },
    },
  },
  /** Photo et présentation de la fiche de l'artisan (ADR 0113), comme sur le site. */
  proPublicProfile: {
    title: "Ma fiche",
    // Une seule image, logo ou photo, facultative (ADR 0355), comme sur le site.
    image: {
      title: "Votre image",
      optional: "Facultatif",
      lead: "Une seule image suffit. Choisissez ce que vous voulez montrer.",
      choice: "Ce que vous voulez montrer",
      logo: "Mon logo",
      photo: "Une photo",
      trade: "Mon métier",
      tradePick: "Choisissez une image",
      tradeAlt: (n: number) => `Image ${n}`,
      tradeHint: "Sur votre fiche, marquée « Image d'illustration ».",
      tradeMark: "Image d'illustration",
      tradeDone: "Image enregistrée.",
      logoHint:
        "Montré en entier sur votre fiche, et en haut de vos devis, factures et cartes de visite.",
      photoHint: "Votre visage, votre équipe ou votre camion, en rond sur votre fiche.",
      addLogo: "Ajouter mon logo",
      changeLogo: "Changer mon logo",
      logoDone: "Logo enregistré.",
      none: "Vous ne voulez rien montrer ? Votre fiche affiche vos initiales, et votre dossier part quand même.",
    },
    photoTitle: "Photo de profil",
    addPhoto: "Ajouter une photo",
    changePhoto: "Changer la photo",
    photoDone: "Photo enregistrée.",
    presentation: "Présentation",
    presentationHint: (min: number, length: number) =>
      length < min
        ? `${length} / ${min} caractères : votre expérience, vos spécialités, votre façon de travailler.`
        : `${length} caractères : votre expérience, vos spécialités, votre façon de travailler.`,
    presentationDraft: "Proposer un texte",
    presentationPrefilled:
      "Nous avons écrit ce texte avec les informations de votre entreprise. Relisez-le, modifiez-le si besoin, puis enregistrez.",
    save: "Enregistrer la présentation",
    saved: "Présentation enregistrée.",
    // Photos de réalisations (ADR 0124), comme sur le site.
    portfolioTitle: "Photos de réalisations",
    portfolioHint: (max: number) =>
      `Jusqu'à ${max} photos de chantiers terminés (sans personne ni adresse visible).`,
    portfolioEmpty: "Aucune photo pour le moment.",
    portfolioAdd: "Ajouter des photos",
    portfolioFull: (max: number) => `${max} photos au plus : retirez-en une pour en ajouter.`,
    portfolioSending: (done: number, total: number) => `Envoi de la photo ${done} sur ${total}…`,
    portfolioDone: (n: number) => (n > 1 ? `${n} photos ajoutées.` : "Photo ajoutée."),
    portfolioPhoto: (n: number) => `Réalisation ${n}`,
    portfolioDelete: (n: number) => `Retirer la réalisation ${n}`,
    portfolioDeleteError: "La photo n'a pas pu être retirée. Réessayez.",
    // Fiche dans Google (ADR 0144, 0171), comme sur le site, sans lien vers la fiche (règle 10).
    google: "Afficher ma fiche dans Google",
    googleHint:
      "Recommandé : les particuliers qui cherchent un artisan près de chez eux vous trouvent plus facilement. Votre fiche ne montre jamais votre téléphone, votre e-mail ni votre adresse.",
    googleOff:
      "Votre fiche reste accessible par son adresse, mais Google ne la propose plus. Le retrait peut prendre quelques semaines.",
    googleSaved: "Choix enregistré.",
  },
  // Barres d'onglets des maquettes (ADR 0084) : client « Accueil · Chantiers · (Recherche) ·
  // Documents · Messages », artisan « Accueil · Demandes · (+) · Chantiers · Argent » (ADR 0188).
  tabs: {
    home: "Accueil",
    requests: "Demandes",
    requestsBadge: (n: number) => (n === 1 ? "1 demande à traiter" : `${n} demandes à traiter`),
    chantiers: "Chantiers",
    documents: "Documents",
    quotes: "Devis",
    messages: "Messages",
    search: "Nouvelle recherche",
    quickActions: "Actions rapides",
    // Onglet « Argent » de l'artisan (ADR 0188) : devis, factures et dépenses.
    money: "Argent",
    invoices: "Factures",
    expenses: "Dépenses",
    // Bibliothèque d'ouvrages et marge (F-141, ADR 0293) : « Mes ouvrages », comme sur le site.
    library: "Mes ouvrages",
  },
  // Suivi de l'argent (F-87, ADR 0237), comme sur le site.
  moneyOverview: {
    kinds: {
      acompte: "Acompte",
      demarrage: "Démarrage",
      solde: "Solde",
      libre: "Facture libre",
      situation: "Situation",
      acompte_avenant: "Acompte avenant",
      retenue: "Retenue de garantie",
    } as Record<string, string>,
    situationNumber: (n: number) => `Situation n° ${n}`,
    // Lot 112 F2 : acompte d'un avenant signé, trop-perçu à rembourser.
    amendmentDeposit: (n: number | null) => (n ? `Acompte avenant n° ${n}` : "Acompte avenant"),
    refundsTitle: "À rembourser",
    // Virements annoncés par le client depuis le lien ou son espace (lot 113, ADR 0491).
    transfersTitle: "Virements annoncés",
    transferItem: (client: string, item: string) => `${client} · ${item}`,
    transferAnnounced: (when: string) => `Virement annoncé ${when} · à vérifier`,
    transferReceived: "Je l'ai reçu",
    transferNotYet: "Pas encore",
    transferDoneReceived: "Règlement noté.",
    transferDoneNotYet: "C'est noté : le paiement reste à encaisser.",
    transfersNote:
      "Un virement annoncé n'est jamais compté comme payé : c'est l'artisan qui confirme.",
    // Retenues de garantie (lot 114, ADR 0492) : à part, jamais un impayé.
    retentionsTitle: "Retenues de garantie",
    retentionsTotal: (amount: string, n: number) =>
      `${amount} retenus sur ${n} ${n > 1 ? "chantiers" : "chantier"}`,
    retentionItem: (client: string, chantier: string) =>
      client && chantier ? `${client} · ${chantier}` : client || chantier,
    retentionSoon: (date: string, days: number) =>
      `Libérable le ${date}, ${days === 1 ? "demain" : `dans ${days} jours`}`,
    retentionOn: (date: string) => `Libérable le ${date}`,
    retentionToday: "Libérable aujourd'hui",
    retentionSince: (date: string) => `Libérable depuis le ${date}`,
    retentionClaimed: (date: string) => `Réclamée le ${date} · lien de paiement envoyé`,
    retentionPaying: "Paiement en cours",
    retentionReserve: (date: string) => `Réserve signalée par le client le ${date}`,
    retentionNoReception: "Libérable un an après la réception",
    retentionClaim: "Réclamer",
    retentionClaimDone: "Retenue réclamée : le client reçoit le lien pour payer.",
    retentionSeeReserve: "Voir la réserve",
    retentionReceptionButton: "Date de réception",
    retentionReceptionTitle: "Date de réception des travaux",
    retentionReceptionHint:
      "Sans procès-verbal signé dans MENAO, la retenue se libère un an après cette date.",
    retentionReceptionSave: "Enregistrer la date",
    retentionReceptionDone: "Date de réception enregistrée.",
    retentionReserveBy: (client: string) => `${client || "Le client"} signale une réserve`,
    retentionReserveQuote: (text: string, date: string) => `« ${text} » · ${date}`,
    retentionLift: "Réserve levée",
    retentionLifted: "Réserve levée : le client est prévenu, la retenue redevient réclamable.",
    retentionReply: "Répondre",
    close: "Fermer",
    refundMeta: (numero: string, avenant: number | null) =>
      avenant ? `Avoir ${numero} · avenant n° ${avenant}` : `Avoir ${numero}`,
    dueOn: (date: string) => `À régler avant le ${date}`,
    dueSince: (days: number) =>
      days === 0 ? "Dû aujourd'hui" : days === 1 ? "Dû depuis 1 jour" : `Dû depuis ${days} jours`,
    failed: "Dernier paiement échoué",
    checkTitle: "À vérifier",
    withoutInvoice: (kind: string) => `${kind} reçu sans facture`,
    withoutInvoiceHint:
      "La facture n'a pas pu être émise : écrivez à l'équipe MENAO depuis « Aide et support ».",
    reminded: "Relance envoyée au client.",
    lastReminder: (date: string, n: number) =>
      n > 1 ? `${n} relances · la dernière le ${date}` : `Relancé le ${date}`,
    autoTitle: "Relances automatiques",
    autoLabel: "Activer les relances automatiques",
    autoOn: "Relances automatiques activées.",
    autoOff: "Relances automatiques désactivées.",
    // Refonte « Nette », lot 37 (maquettes « SuiviMobile »).
    remindShort: "Relancer",
    nextAuto: (date: string) => `Premier rappel automatique le ${date}`,
  },
  // Textes repris du site (accueil, « Comment ça marche », garanties) : aucun chiffre inventé.
  home: {
    // Accueil clair avec photo (lot 65, ADR 0359) : une promesse en titre, la saisie d'abord.
    title: "Un artisan vérifié,\nprès de chez vous",
    subtitle: "Décrivez vos travaux : les artisans disponibles vous répondent sous 72\u00a0h.",
    photoBadge: "Chaque artisan est vérifié par MENAO",
    photoAlt: "Un artisan accueilli chez une cliente",
    searchPlaceholder: "Décrivez votre projet, avec vos mots…",
    tools: { photo: "Photo", dictate: "Dicter", urgent: "Urgent", go: "Décrire mon projet" },
    examples: ["Fuite sous l'évier", "Refaire ma salle de bain", "Tableau électrique"],
    examplesLabel: "Exemples de projets",
    verifyTitle: "Comment on vérifie un artisan",
    verify: [
      { title: "Son entreprise", text: "Contrôlée au registre des entreprises" },
      {
        title: "Son assurance décennale",
        text: "Attestation en cours de validité, métiers couverts",
      },
      { title: "Ses cotisations", text: "Attestation URSSAF à jour" },
    ],
    tradesTitle: "Par métier",
    allTrades: "Tous les métiers",
    stepLabel: (n: number) => `ÉTAPE ${n}`,
    illustratedSteps: [
      { title: "Décrivez votre projet", text: "Texte, photo ou dictée" },
      { title: "Choisissez vos artisans", text: "Fiches, avis et disponibilités" },
      { title: "Devis, signature, suivi", text: "Tout se passe dans l'application" },
    ],
    artisan: { title: "Vous êtes artisan ?", text: "Recevez des demandes près de chez vous" },
    stepsTitle: "Comment ça marche",
    // Accueil du client connect\u00e9 (ADR 0082) : tableau de bord.
    dashboard: {
      hello: (firstName: string | null) => (firstName ? `Bonjour ${firstName} !` : "Bonjour !"),
      summary: {
        actions: (n: number) =>
          n <= 1 ? "Une action vous attend." : `${n} actions vous attendent.`,
        a_jour: "Rien \u00e0 faire de votre c\u00f4t\u00e9 : vos chantiers suivent leur cours.",
        demandes: (n: number) =>
          n <= 1
            ? "Votre demande attend la r\u00e9ponse de l'artisan."
            : `Vos ${n} demandes attendent la r\u00e9ponse des artisans.`,
      },
      counts: {
        requests: (n: number) => (n <= 1 ? `${n} demande en attente` : `${n} demandes en attente`),
      },
      // Refonte « Nette », lot 6 : trois chiffres serrés, cartes « À faire » et chantiers.
      figures: {
        label: "Vos chantiers en bref",
        active: "en cours",
        todo: "à faire",
        next: "prochain RDV",
        none: "aucun",
        nextSpoken: (what: string, day: string, time: string, artisan: string) =>
          `${what} le ${day} à ${time} avec ${artisan}`,
      },
      todoTitle: "À faire maintenant",
      todoCount: (n: number) => (n <= 1 ? "1 action" : `${n} actions`),
      todoEmpty: "Tout est à jour",
      progress: (step: string, n: number, total: number) => `${step} · ${n}/${total}`,
      progressLabel: (step: string, n: number, total: number) =>
        `Avancement : ${step}, étape ${n} sur ${total}`,
      cardDate: {
        rendez_vous: (day: string) => `RDV ${day}`,
        demarrage: (day: string) => `Démarrage ${day}`,
        started: (day: string) => `Démarré ${day}`,
      },
      todo: {
        signer_devis: "Signer le devis",
        devis_expire: "Demander une nouvelle version du devis",
        signer_avenant: "Signer l'avenant",
        payer_acompte: "Payer l'acompte",
        payer_demarrage: "Payer au démarrage",
        valider_reception: "R\u00e9ceptionner les travaux",
        confirmer_levee: "Confirmer la lev\u00e9e des r\u00e9serves",
        payer_solde: "Payer le solde",
        donner_avis: (artisan: string) => `Noter ${artisan}`,
      },
      detail: (title: string, artisan: string) => `${title} \u00b7 ${artisan}`,
      appointmentsTitle: "Prochains rendez-vous",
      appointmentKinds: {
        visite: "Rendez-vous avec l'artisan",
        demarrage: "D\u00e9marrage des travaux",
      },
      when: (day: string, time: string) => `${day} \u00e0 ${time}`,
      chantiersTitle: "Mes chantiers en cours",
      allChantiers: "Tous mes chantiers",
      draftTitle: "Recherche non envoy\u00e9e",
      newProjectTitle: "Un nouveau projet ?",
      newProjectText:
        "Choisissez un m\u00e9tier ou d\u00e9crivez vos travaux : MENAO vous pr\u00e9sente des artisans v\u00e9rifi\u00e9s.",
      error:
        "Impossible d'afficher votre tableau de bord pour le moment. Tirez vers le bas pour r\u00e9essayer.",
    },
  },
  /**
   * Espace du particulier « vivant » (F-237, lot 96, ADR 0435) : accueil avec bandeau ou avec
   * cartes de chantier, « Mes artisans » et « Mon logement ».
   */
  clientSpace: {
    ideasTitle: (month: string) => `Idées pour ${month}`,
    ideaLabel: (title: string, domain: string) => `${title}, ${domain}`,
    figures: {
      label: "Vos chantiers en bref",
      active: "En cours",
      todo: "À faire",
      paid: "Payé",
    },
    // Carte jaune de la chose à faire, en tête de l'accueil.
    todo: {
      signer_devis: (artisan: string) => `Devis ${deMot(artisan)} à signer`,
      devis_expire: (artisan: string) => `Devis ${deMot(artisan)} expiré : à redemander`,
      signer_avenant: (artisan: string) => `Avenant ${deMot(artisan)} à signer`,
      payer_acompte: (artisan: string) => `Acompte à régler à ${artisan}`,
      payer_demarrage: (artisan: string) => `Démarrage à régler à ${artisan}`,
      valider_reception: () => "Travaux terminés : à réceptionner",
      confirmer_levee: () => "Réserves levées : à confirmer",
      payer_solde: (artisan: string) => `Solde à régler à ${artisan}`,
      donner_avis: (artisan: string) => `Notez ${artisan}`,
    },
    ttc: (amount: string) => `${amount} TTC`,
    moreTodos: (n: number) =>
      n === 1 ? "Voir 1 autre chose à faire" : `Voir ${n} autres choses à faire`,
    // Carte d'un chantier : jauge en quatre étapes, artisan, prochain passage.
    gauge: {
      devis: "Devis",
      signe: "Signé",
      travaux: "Travaux",
      reception: "Réception",
    },
    gaugeLabel: (step: string, n: number) => `Avancement : ${step}, étape ${n} sur 4`,
    gaugeDone: "Avancement : chantier terminé",
    verified: "Artisan vérifié",
    write: (artisan: string) => `Écrire à ${artisan}`,
    next: {
      rendez_vous: "Rendez-vous",
      demarrage: "Démarrage",
      travaux: "Travaux",
    },
    when: (day: string, time: string) => `${day} · ${time}`,
    error: "Impossible d'afficher votre accueil pour le moment. Tirez vers le bas pour réessayer.",
    logementCard: (done: number, total: number) => `Mon logement · ${done} sur ${total}`,
    logementCardLabel: (done: number, total: number) =>
      `Mon logement, ${done} rubriques sur ${total} renseignées`,
    // « Mes artisans » (ouvert depuis « Mon compte »).
    artisans: {
      title: "Mes artisans",
      lead: "Les artisans avec qui vous avez travaillé : redemandez-leur un devis ou écrivez-leur.",
      line: (title: string, state: string) => `${title} · ${state}`,
      rated: (stars: number) => `Votre note : ${stars} / 5`,
      rehire: "Redemander un devis",
      chantier: "Chantier",
      verified: "Vérifié",
      emptyTitle: "Vos artisans apparaîtront ici",
      emptyText:
        "Dès qu'un artisan travaille pour vous, retrouvez-le ici pour lui redemander un devis ou lui écrire.",
      emptyAction: "Décrire mes travaux",
      error: "Impossible d'afficher vos artisans pour le moment. Tirez vers le bas pour réessayer.",
    },
    // « Mon logement » : saisi une fois, repris dans chaque demande.
    logement: {
      title: "Mon logement",
      lead: "Ces informations sont reprises dans chaque demande. Vous n'avez plus à les répéter, et les artisans chiffrent plus juste.",
      complete: "Complet",
      progress: (done: number, total: number) => `${done} sur ${total} renseignés`,
      // Travaux réalisés et garanties en cours (F-269, ADR 0465), comme sur le site.
      works: {
        title: "Travaux réalisés",
        receivedOn: (date: string) => `Réceptionné le ${date}`,
        by: (name: string) => `par ${name}`,
        warrantyUntil: (label: string, date: string) => `${label} jusqu'au ${date}`,
        noWarranty: "Garanties légales terminées",
        open: "Voir le dossier",
      },
      empty: "À compléter",
      rows: {
        usage: "Nom et usage",
        adresse: "Adresse",
        type: "Type",
        surface: "Surface",
        annee: "Construit en",
        chauffage: "Chauffage",
        statut: "Statut",
      },
      edit: (row: string) => `Modifier : ${row}`,
      fields: {
        adresse: "Adresse",
        codePostal: "Code postal",
        ville: "Ville",
        type: "Type de logement",
        etage: "Étage",
        etageHint: "0 pour le rez-de-chaussée",
        ascenseur: "Ascenseur",
        surface: "Surface (m²)",
        pieces: "Nombre de pièces",
        annee: "Année de construction",
        anneeHint: "Une estimation suffit (par exemple 1985).",
        chauffage: "Chauffage",
        statut: "Vous êtes",
      },
      types: { appartement: "Appartement", maison: "Maison" },
      chauffages: {
        gaz_individuel: "Chaudière gaz individuelle",
        gaz_collectif: "Chauffage collectif au gaz",
        electrique: "Électrique",
        pompe_a_chaleur: "Pompe à chaleur",
        fioul: "Fioul",
        bois_granules: "Bois ou granulés",
        reseau_chaleur: "Réseau de chaleur",
        autre: "Autre",
      } as Record<string, string>,
      statuts: {
        proprietaire_occupant: "Propriétaire occupant",
        proprietaire_bailleur: "Propriétaire bailleur",
        locataire: "Locataire",
      } as Record<string, string>,
      floor: (n: number) => (n === 0 ? "rez-de-chaussée" : n === 1 ? "1er étage" : `${n}e étage`),
      withLift: "avec ascenseur",
      surface: (m2: number) => `${m2} m²`,
      rooms: (n: number) => (n === 1 ? "1 pièce" : `${n} pièces`),
      save: "Enregistrer",
      saved: "Mon logement est à jour.",
      error: "L'enregistrement n'a pas abouti. Réessayez.",
      unavailable: "Impossible d'afficher votre logement pour le moment.",
      accountRow: "Mon logement",
      accountValue: (done: number, total: number) => `${done} sur ${total}`,
    },
    // « Mes logements » (F-477), comme sur le site.
    homes: {
      title: "Mes logements",
      add: "Ajouter",
      addAnother: "Ajouter un autre logement",
      search: "Nom, client ou adresse",
      searchLabel: "Rechercher un logement",
      filtersLabel: "Filtrer les logements",
      none: "Aucun logement ne correspond.",
      noAddress: "Adresse à compléter",
      question: "À quoi correspond ce logement ?",
      usage: "Usage",
      name: "Nom du logement",
      optional: "(facultatif)",
      clientName: "Nom du client ou du projet",
      examples: {
        secondaire: "Maison de vacances",
        location: "Studio du port",
        client: "Rénovation de la villa",
        autre: "Local commercial",
      } as Record<string, string>,
      next: "Continuer",
      delete: "Supprimer",
      cancel: "Annuler",
      deleteTitle: (name: string) => `Supprimer « ${name} » ?`,
      deleteText: "Les devis et chantiers restent dans votre espace.",
      jobs: "Devis et chantiers",
      noJob: "Aucun chantier ici pour l'instant.",
      start: "Démarrer un chantier ici",
      which: "Pour quel logement ?",
      elsewhere: "Un autre endroit",
      close: "Fermer",
    },
  },
  // Recherche (F-05 à F-07) : textes repris de la recherche du site.
  /** Raccourcis métiers des maquettes (domaine), comme sur le site. */
  tradeDomains: {
    electricien: { label: "Électricité" },
    plombier: { label: "Plomberie, chauffage" },
    climaticien: { label: "Climatisation" },
    macon: { label: "Maçonnerie" },
    peintre: { label: "Peinture" },
    plaquiste: { label: "Plâtrerie, staff" },
    carreleur: { label: "Carrelage" },
    menuisier: { label: "Menuiserie, fermetures" },
    couvreur: { label: "Toiture, charpente" },
    etancheur: { label: "Étanchéité" },
    facadier: { label: "Façade" },
    serrurier: { label: "Serrurerie" },
    terrassier: { label: "Terrassement" },
    paysagiste: { label: "Jardin, paysage" },
  } as Record<string, { label: string }>,
  search: {
    /** Maquette « Recherche » et site : titre, accroche, aide progressive, avantages. */
    titleStart: "Trouvez l'artisan du BTP dont",
    titleAccent: "vous avez besoin",
    tagline: "Recherche rapide et intelligente",
    rehire: (name: string) =>
      `Nouvelle demande pour ${name} : décrivez vos travaux, elle lui sera envoyée directement.`,
    label: "Décrivez votre projet",
    placeholder:
      "Décrivez en détail votre besoin (ex : « Je cherche un plombier pour la rénovation complète de ma salle de bain de 8 m² à Nice »)",
    // Photo → description (ADR 0180), comme sur le site.
    photoDescription: {
      reading: "Lecture de votre photo…",
      filled: "Description rédigée d'après votre photo : vérifiez-la et complétez-la.",
      failed: "Cette photo n'a pas pu être décrite : décrivez votre besoin avec vos mots.",
      fromPhoto: "D'après votre photo :",
      add: "Ajouter",
    },
    // Compréhension en direct (ADR 0179), comme sur le site.
    understanding: { title: "Compris :" },
    // Propositions instantanées (ADR 0178), comme sur le site.
    proposals: { label: "Demandes proposées" },
    // Suggestions pendant la saisie (ADR 0177), comme sur le site.
    suggestions: {
      accept: "Compléter",
      acceptAria: (suite: string) => `Compléter avec : ${suite}`,
      ideas: "Précisez :",
      ideasAria: "Idées pour préciser votre demande",
      addIdea: (label: string) => `Ajouter : ${label}`,
    },
    attach: "Joindre des photos",
    helpEmpty: "Décrivez vos travaux avec vos mots, ou dictez-les.",
    helpShort:
      "Afin d'obtenir de meilleurs résultats, donnez un maximum de détails sur votre besoin ou votre projet.",
    helpEnough: "Avec ces informations, nous avons de quoi trouver votre artisan idéal !",
    moreTrades: "Afficher plus de métiers",
    lessTrades: "Afficher moins de métiers",
    features: [
      {
        title: "Accompagnement par IA",
        body: "Trouvez les meilleurs artisans pour votre projet grâce à une recherche intelligente.",
      },
      {
        title: "Réponse sous 72\u00a0h",
        body: "Les artisans que vous choisissez ont 72 heures pour accepter votre demande.",
      },
      {
        title: "Artisans vérifiés",
        body: "Entreprise, identité et assurances contrôlées par MENAO avant toute mise en relation.",
      },
      {
        title: "100\u00a0% gratuit",
        body: "Trouvez votre artisan et suivez vos demandes en toute sérénité. MENAO est gratuit pour vous.",
      },
    ],
    privacy:
      "Votre description est analysée par une intelligence artificielle pour pré-remplir votre recherche. Ne saisissez ni nom, ni téléphone, ni e-mail : ils sont de toute façon retirés avant l'analyse.",
    tradeLabel: "Vous savez déjà quel artisan il vous faut ?",
    submit: "Trouver mon artisan du BTP idéal",
    // Demande directe (ADR 0198, P2-57) : l'artisan est déjà choisi.
    submitDirect: (name: string) => `Continuer ma demande pour ${name}`,
    analyzing: "Analyse de votre projet en cours",
    uploadingPhotos: "Envoi de vos photos…",
    // Urgence (F-128, F-130, ADR 0279) : bouton de la saisie, repérage dans la description.
    urgency: {
      button: "Urgent",
      buttonHint: "Signale la demande comme urgente aux artisans",
      detectedTitle: (reason: string) => `Urgence détectée : ${reason}`,
      detectedBody:
        "Votre demande sera signalée comme urgente aux artisans, et ceux qui sont disponibles tout de suite vous seront présentés d'abord.",
      notUrgent: "Ce n'est pas urgent",
      reasons: {
        fuite: "fuite en cours",
        chauffage: "panne de chauffage ou d'eau chaude",
        electricite: "panne ou danger électrique",
        serrure: "porte ou serrure bloquée",
        vitre: "vitre brisée",
        canalisation: "canalisation bouchée",
        toiture: "toiture endommagée",
        exprimee: "intervention demandée au plus vite",
      },
      // TODO(legal) : numéros d'urgence et formulation à faire relire avant l'ouverture au public.
      danger:
        "Danger immédiat ? Appelez le 18 ou le 112. Odeur de gaz : 0\u00a0800\u00a047\u00a033\u00a033 (appel gratuit).",
      searching: "Demande urgente : nous cherchons d'abord les artisans disponibles tout de suite.",
    },
    analysis: {
      steps: [
        "Lecture de votre description",
        "Identification du métier et des travaux",
        "Repérage du lieu et des pièces",
        "Préparation de vos critères",
      ],
      photosStep: "Envoi de vos photos",
      // Refonte de l'écran (F-128, F-130) : ce qui est déjà compris de la demande.
      yourText: "Votre description",
      understoodTitle: "Ce que nous avons compris",
      understood: { trade: "Métier", place: "Lieu", timing: "Délai" },
      pending: "Travaux…",
      factsTitle: "Le saviez-vous ?",
      facts: [
        "Chaque artisan MENAO est vérifié : SIRET, assurance décennale, responsabilité civile professionnelle et pièce d'identité.",
        "Vous payez l'artisan directement, par paiement sécurisé : MENAO ne prend aucune commission sur vos travaux.",
        "Devis, signature, paiement et suivi du chantier : tout se passe au même endroit.",
        "Votre demande part à 3 artisans au plus, qui ont 72\u00a0heures pour vous répondre.",
      ],
    },
    errors: {
      rate_limited:
        "Vous avez lancé beaucoup d'analyses en peu de temps. Réessayez dans une heure.",
      invalid: "Décrivez votre projet en 5\u00a0000 caractères au plus.",
      unavailable: "L'analyse est momentanément indisponible. Réessayez dans quelques instants.",
      session:
        "Impossible de démarrer votre recherche. Vérifiez votre connexion et réessayez dans quelques instants.",
      photos:
        "Certaines photos n'ont pas pu être ajoutées. Vous pourrez les ajouter à l'étape suivante.",
    },
    /** Dictée (F-05), comme sur le site : capture du micro, transcription par l'IA. */
    dictation: {
      start: "Dicter mon projet",
      stop: "Arrêter la dictée",
      listening: (seconds: number) => `Écoute… ${seconds}\u00a0s`,
      transcribing: "Transcription en cours…",
      denied:
        "Le micro n'est pas autorisé. Autorisez-le dans les réglages du téléphone pour dicter votre projet.",
      failed: "La transcription a échoué. Réessayez ou saisissez votre projet au clavier.",
      rate_limited: "Trop de dictées en peu de temps. Réessayez dans une heure.",
      limit: "Dictée limitée à 2 minutes.",
      quiet: "On ne vous entend pas…",
      silent: "Aucun son capté : vérifiez que le micro n'est pas coupé, puis réessayez.",
    },
    photos: {
      add: "Ajouter des photos",
      hint: "10 photos au plus, pour aider l'analyse et les artisans.",
      count: (n: number) => (n <= 1 ? `${n} photo jointe` : `${n} photos jointes`),
      remove: (index: number) => `Retirer la photo ${index}`,
      alt: (index: number) => `Photo ${index} de votre projet`,
    },
    /** Statuts de process-upload (photos du projet), comme sur le site. */
    upload: {
      unreadable: "Une photo n'a pas pu être lue. Essayez-en une autre.",
      invalid: "Photo invalide.",
      invalid_type: "Format non pris en charge (JPEG ou PNG).",
      too_large: "Photo trop lourde (10 Mo maximum).",
      not_found: "Photo introuvable, réessayez.",
      locked: "Ce projet n'est plus modifiable.",
      limit: "Vous avez atteint la limite de 10 photos.",
      forbidden: "Action non autorisée.",
      rate_limited: "Trop d'envois en peu de temps. Réessayez plus tard.",
      unavailable: "Service momentanément indisponible. Réessayez plus tard.",
    },
  },
  review: {
    title: "Vérifiez vos critères",
    intro:
      "Assurez-vous que ces informations correspondent à votre besoin et complétez-les si nécessaire.",
    noAnalysis:
      "Nous n'avons pas pu analyser votre description automatiquement. Complétez les rubriques ci-dessous.",
    lowConfidence:
      "Vérifiez bien ces critères : votre description laissait plusieurs interprétations possibles.",
    // Refonte de l'écran (F-130, ADR 0279) : l'urgence en tête, puis deux groupes.
    groups: {
      essential: {
        title: "L'essentiel",
        description: "Ces trois informations suffisent pour lancer la recherche.",
      },
      site: {
        title: "Votre chantier",
        description: "Plus vous en dites, plus les réponses des artisans seront précises.",
      },
    },
    urgency: {
      title: "Demande urgente",
      fromText: (excerpt: string) => `D'après votre description (« ${excerpt} »).`,
      fromAnalysis: "D'après votre description.",
      manual: "Vous l'avez signalée comme urgente.",
      body: "Les artisans la verront comme urgente, et ceux qui sont disponibles tout de suite vous seront présentés d'abord.",
      notUrgent: "Ce n'est pas urgent",
    },
    yourText: "Votre description",
    more: "Lire la suite",
    less: "Réduire",
    /** Cartes à résumé et crayon (maquette « Vérifiez vos critères », comme sur le site). */
    editLabel: (section: string) => `Modifier : ${section}`,
    cancel: "Annuler",
    save: "Enregistrer",
    notSet: "Non renseigné",
    editing: "Enregistrez ou annulez la modification en cours pour lancer la recherche.",
    trade: "Artisan recherché",
    tradeHelp: "Quel type d'artisan conviendrait le mieux à votre besoin ?",
    // Chantier à plusieurs métiers (ADR 0167), comme sur le site.
    lots: {
      title: "Autres métiers du chantier",
      suggested:
        "Votre chantier fait souvent aussi appel à ces métiers. Touchez ceux dont vous avez besoin : vous pourrez contacter des artisans pour chacun.",
      none: "Votre chantier demande plusieurs métiers ? Ajoutez-les : vous pourrez contacter des artisans pour chacun.",
      add: "Ajouter un métier",
      hide: "Masquer les autres métiers",
      limit: "4 autres métiers au plus.",
      independent: "Chaque artisan intervient pour son métier et établit son propre devis.",
    },
    works: "Travaux attendus",
    worksNeedTrade: "Choisissez d'abord le métier recherché.",
    site: "Informations sur le chantier",
    siteHelp:
      "Assurez-vous des informations du chantier afin de trouver l'artisan qu'il vous faut.",
    lieu: "Où seront réalisés les travaux ?",
    rooms: "Pièce des travaux",
    surface: "Surface estimée des travaux",
    // Budget approximatif (ADR 0163), facultatif.
    budget: "Budget approximatif (facultatif)",
    address: "Adresse",
    addressHelp: "Préciser votre adresse permet de trouver un artisan proche de chez vous.",
    city: "Votre ville",
    cityPlaceholder: "Commencez à saisir une ville",
    street: "Adresse exacte (facultatif)",
    streetHint:
      "Elle affine la recherche et ne sera communiquée qu'aux artisans qui acceptent votre demande.",
    streetPlaceholder: "Ex : 1 rue de France",
    change: "Modifier",
    date: "Quand ?",
    dateHelp:
      "Quand souhaitez-vous commencer ? Une demande urgente est montrée comme telle aux artisans.",
    // Les quatre choix du délai (F-130), « Urgent » d'abord, comme sur le site.
    dateModes: {
      urgent: "Urgent",
      des_que_possible: "Dès que possible",
      date: "À partir d'une date",
      inconnue: "Je ne sais pas encore",
    },
    dateDetails: {
      urgent: "Fuite, panne, mise en sécurité",
      des_que_possible: "Sans urgence",
      date: "Vous choisissez le jour",
      inconnue: "À voir avec l'artisan",
    },
    pickDate: "Choisir la date",
    startsOn: (date: string) => `Début le ${date}`,
    noMatch: "Aucun résultat.",
    photos: {
      title: "Photos supplémentaires",
      description: "Ajouter des photos permet une analyse plus précise de votre besoin.",
      add: "Ajouter une photo",
      addHelp: "Vous pouvez ajouter jusqu'à 10 photos.",
      none: "Aucune photo.",
      alt: (index: number) => `Photo ${index} du chantier`,
      delete: (index: number) => `Supprimer la photo ${index}`,
      limit: "Vous avez atteint la limite de 10 photos.",
      // Description encore vague (ADR 0163) : un conseil, jamais une obligation.
      advice:
        "Votre demande est encore peu détaillée : ajoutez quelques photos, les artisans comprendront mieux vos travaux et vous répondront plus vite.",
    },
    submit: "Trouver l'artisan idéal",
    submitHint: "Renseignez au moins le métier et la ville pour lancer la recherche.",
    notFound: "Ce projet est introuvable.",
  },
  results: {
    title: "Sélectionnez votre artisan idéal",
    found: (n: number) =>
      n === 1
        ? "Nous avons trouvé 1 artisan vérifié qui correspond à votre projet."
        : `Nous avons trouvé ${n} artisans vérifiés qui correspondent à votre projet.`,
    noneTitle: "Aucun artisan disponible pour l'instant",
    none: "Aucun artisan vérifié ne couvre encore votre secteur pour ce métier.",
    // Demande directe (ADR 0198), comme sur le site : l'artisan choisi reçoit seul la demande.
    direct: {
      title: (name: string) => `Votre demande pour ${name}`,
      lead: (name: string) =>
        `Votre demande ne sera envoyée qu'à ${name}. En cas d'empêchement, nous vous proposerons d'autres artisans vérifiés.`,
      sentLead: (name: string) =>
        `Si ${name} ne peut pas intervenir, nous vous proposerons d'autres artisans vérifiés.`,
      submit: (name: string) => `Envoyer ma demande à ${name}`,
    },
    knownUnavailable: (name: string) =>
      `${name} n'est pas disponible pour cette demande (métier, zone d'intervention ou congés) : voici d'autres artisans vérifiés.`,
    // Chantier à plusieurs métiers (ADR 0167), comme sur le site.
    lots: {
      title: "Les autres métiers de votre chantier",
      found: (n: number) =>
        n === 0
          ? "Aucun artisan disponible pour l'instant"
          : n === 1
            ? "1 artisan vérifié trouvé"
            : `${n} artisans vérifiés trouvés`,
      see: "Voir les artisans",
      lotOf: (trade: string) => `${trade} : un des métiers de votre chantier`,
      back: "Retour au chantier",
      workOrder: (trades: string) => `Ordre habituel des travaux : ${trades}.`,
      sent: "Demande envoyée",
      // Date propre au métier (ADR 0169), comme sur le site.
      start: {
        label: (when: string) => `Début souhaité : ${when}`,
        same: "comme le reste du chantier",
        edit: "Modifier",
        legend: (trade: string) => `Date de début souhaitée : ${trade}`,
        asap: "dès que possible",
        unknown: "date inconnue",
        options: {
          chantier: "Comme le reste du chantier",
          des_que_possible: "Dès que possible",
          date: "Préciser une date de début",
          inconnue: "Date de début inconnue",
        },
        pick: "Date de début",
        save: "Enregistrer",
        cancel: "Annuler",
      },
    },
    // Partenaire recommandé par un artisan du chantier (ADR 0174), comme sur le site.
    recommended: {
      title: "Recommandés par vos artisans",
      lead: "Un artisan que vous avez contacté vous recommande un de ses partenaires MENAO. Il ne voit rien de votre demande tant que vous ne le contactez pas, et chacun établit son propre devis.",
      by: (name: string) => `Recommandé par ${name}, son partenaire`,
      someone: "un de vos artisans",
    },
    // Zone élargie (ADR 0165), comme sur le site.
    wider: {
      emptyTitle: "Aucun artisan dans votre secteur pour l'instant",
      emptyLead:
        "Ces artisans vérifiés interviennent habituellement un peu plus loin : ils peuvent accepter votre demande ou la décliner.",
      lead: "Les artisans de votre secteur ont déjà reçu votre demande. D'autres artisans vérifiés interviennent un peu plus loin : ils peuvent accepter votre demande ou la décliner.",
      badge: "Un peu hors de sa zone",
    },
    project: "Votre projet",
    projectSummary: (trade: string, city: string) => `${trade} ${aLieu(city)}`,
    edit: "Modifier",
    experience: (years: number) =>
      years <= 1 ? `${years} an d'expérience` : `${years} ans d'expérience`,
    zoneRadius: (km: number, city: string | null) =>
      city ? `${km} km autour ${deLieu(city)}` : `Rayon ${deMot(km)} km`,
    zoneCommunes: (communes: string[]) =>
      communes.length > 3
        ? `${communes.slice(0, 3).join(", ")} et ${communes.length - 3} autre${communes.length > 4 ? "s" : ""}`
        : communes.join(", "),
    distance: (km: string) => `à ${km} km`,
    verified: "Assuré et vérifié",
    score: (n: number) => `Score MENAO ${n}/100`,
    availableNow: "Dispo immédiate",
    availableFrom: (date: string) => `Disponible à partir du ${date}`,
    more: (n: number) => `+${n}`,
    error: "Impossible d'afficher les artisans pour le moment. Réessayez dans quelques instants.",
    // Carte d'un artisan du carrousel (maquette « Résultat de recherche - in app »).
    since: (trade: string, years: number | null) =>
      years === null ? trade : `${trade} depuis ${years} an${years > 1 ? "s" : ""}`,
    // Dernière carte du carrousel : mêmes textes que le site (aucune promesse de délai de mise en relation).
    help: {
      title: "Vous ne trouvez pas votre artisan idéal ?",
      text: "Envoyez votre dossier à l'équipe MENAO : nous vous répondons sous 7 jours.",
      cta: "Envoyer mon dossier à MENAO",
    },
  },
  /** « Résumé de mon besoin » en haut des résultats et de l'envoi (maquettes). */
  needSummary: {
    title: "Résumé de mon besoin",
    edit: "Modifier mon besoin",
    asap: "Dès que possible",
    urgent: "Urgent",
    unknownDate: "Date à définir",
    photos: (n: number) => (n <= 1 ? `${n} photo` : `${n} photos`),
  },
  /** « Envoyer mon dossier à MENAO » (F-09, F-56) : mêmes textes que le site. */
  dossier: {
    title: "Vous ne trouvez pas votre artisan idéal ?",
    intro: "Envoyez votre dossier à l'équipe MENAO : nous vous répondons sous 7 jours.",
    message: "Votre message (facultatif)",
    email: "Votre adresse e-mail",
    emailHint: "Pour que l'équipe MENAO puisse vous répondre.",
    emailInvalid:
      "Indiquez une adresse e-mail valide pour que l'équipe MENAO puisse vous répondre.",
    submit: "Envoyer mon dossier à MENAO",
    sent: "Votre dossier est transmis à l'équipe MENAO. Nous vous répondons sous 7 jours.",
    back: "Revenir aux artisans",
  },
  selection: {
    select: "Sélectionner",
    selected: "Sélectionné",
    alreadySent: "Demande envoyée",
    hint: "Sélectionnez jusqu'à 3 artisans : ils recevront votre demande en même temps.",
    submit: (n: number) => (n <= 1 ? "Envoyer ma demande" : `Envoyer ma demande aux ${n} artisans`),
    limit: "Vous pouvez contacter 3 artisans au plus pour ce projet.",
    // Chantier à plusieurs métiers (ADR 0170), comme sur le site.
    hintLots:
      "Sélectionnez jusqu'à 3 artisans par métier : ils recevront tous votre demande en un seul envoi.",
    limitLots: "Vous pouvez contacter 3 artisans au plus par métier.",
    noSlot: "Vous avez déjà contacté 3 artisans pour ce projet.",
    sentBanner: (names: string) => `Votre demande est déjà envoyée à ${names}.`,
    viewProfile: "Voir le profil",
    // Barre collée en bas du choix des artisans (refonte « Nette », lot 12).
    count: (n: number, max: number) =>
      n <= 1 ? `${n} sélectionné sur ${max}` : `${n} sélectionnés sur ${max}`,
  },
  profile: {
    request: "Envoyer une demande",
    company: "Entreprise",
    experience: "Expérience",
    experienceValue: (years: number) => (years <= 1 ? `${years} an` : `${years} ans`),
    zone: "Zone d'intervention",
    unavailable: "Indisponible pour le moment",
    insurance: "Assurance décennale",
    insuranceValue: "Vérifiée par MENAO",
    insuranceRcPro: "Assurance",
    insuranceRcProValue: "RC Pro vérifiée par MENAO",
    // Badge du temps de réponse moyen (ADR 0160), absent au-delà de 2 h.
    fastResponse: "Répond en moyenne en moins de 2\u00a0h",
    // Choix d'un artisan depuis sa fiche (lot 48, ADR 0317), comme sur le site.
    projectTitle: "Votre projet",
    select: "Sélectionner cet artisan",
    selectHint: "Jusqu'à 3 artisans par demande.",
    requestOnly: "Lui envoyer une demande à lui seul",
    // Réseau du parrainage (ADR 0161).
    recommendedBy: (name: string) => `Recommandé par ${name}`,
    partners: "Artisans partenaires",
    partnersHint: (name: string) =>
      `Des artisans recommandés par ${name}, souvent d'autres métiers.`,
    verified: "Avis vérifié",
    seeMore: "Voir plus",
    seeLess: "Voir moins",
    about: (name: string) => `À propos ${deMot(name)}`,
    expertise: "Expertises",
    guarantees: "Garanties & Assurances",
    verifiedBadge: "Assuré et vérifié",
    verifiedTitle: "Assuré et vérifié par MENAO",
    verifiedDetail: (exempt: boolean) =>
      exempt
        ? "Responsabilité civile professionnelle, entreprise en activité (INSEE) et attestation URSSAF à jour, vérifiées par l'équipe MENAO."
        : "Décennale, responsabilité civile professionnelle, entreprise en activité (INSEE) et attestation URSSAF à jour, vérifiées par l'équipe MENAO.",
    decennaleTitle: "Assurance décennale vérifiée",
    decennaleUntil: (date: string, insurer: string | null) =>
      `Valable jusqu'au ${date}${insurer ? ` · ${insurer}` : ""}`,
    decennaleExemptTitle: "Activité non soumise à la décennale",
    decennaleExemptDetail: "Déclaration vérifiée par l'équipe MENAO",
    rcProTitle: "Responsabilité civile professionnelle vérifiée",
    certificationTitle: (label: string) => `Certifié ${label}`,
    certificationDetail: (numero: string, date: string) =>
      `N° ${numero} · valable jusqu'au ${date}`,
    rgeTitle: "Reconnu Garant de l'Environnement (RGE)",
    rgeDetail: "Vérifié dans l'annuaire officiel des entreprises RGE",
    score: "Score MENAO",
    scoreOutOf: "/ 100",
    scoreParts: {
      verifie: "Assuré et vérifié",
      experience: "Expérience",
      diplomes: "Diplômes et qualifications",
      profil: "Profil complet",
      reactivite: "Réactivité",
      avis: "Avis des clients",
    },
    scorePoints: (points: string, max: number) => `${points} / ${max}`,
    scoreTotal: (score: number) => `Score MENAO : ${score} sur 100`,
    clientReviews: "Avis des clients",
    scoreEmpty:
      "Pas encore d'avis MENAO : cet artisan vient de rejoindre la plateforme. Ses clients pourront le noter après la réception de leur chantier.",
    google: (rating: string, count: number) => `Note Google : ${rating}/5 (${count} avis)`,
    googleLink: "Voir la fiche Google",
    diplomaTitle: (label: string) => `Diplôme : ${label}`,
    diplomaDetail: "Déclaré par l'artisan",
    scoreRows: {
      quality: "Qualité des prestations",
      delays: "Respect des délais",
      communication: "Communication",
      value_for_money: "Rapport qualité/prix",
    },
    scoreCleanliness: "Propreté du chantier",
    scoreGlobal: "Note globale",
    scoreBasis: (n: number) =>
      n <= 1 ? "Calculé sur 1 avis vérifié" : `Calculé sur ${n} avis vérifiés`,
    recent: "Chantiers récents",
    reviews: "Derniers avis clients",
    reviewsRule:
      "Seuls les clients ayant réalisé un chantier via MENAO peuvent noter un artisan, une fois les travaux réceptionnés.",
    showAllReviews: (n: number) => `Afficher les ${n} avis`,
    receivedOn: (date: string) => `Chantier réceptionné le ${date}`,
    replyFrom: (name: string) => `Réponse ${deMot(name)}`,
    notFound: "Cet artisan n'est plus disponible.",
    percent: (value: number) => `${value}\u00a0%`,
    stars: (score: number, stars: number) => `Note : ${score}\u00a0% (${stars} sur 5)`,
  },
  request: {
    title: (names: string) => `Envoyez votre demande à ${names}`,
    intro: "Ajoutez un message personnalisé si vous le souhaitez, puis vérifiez vos coordonnées.",
    accountTitle: "Dernière étape avant d'envoyer votre demande",
    accountIntro:
      "Créez votre espace MENAO pour envoyer votre demande. Vous pourrez ensuite suivre l'intégralité de vos travaux depuis votre tableau de bord : réponses des artisans, devis, planning et échanges.",
    personalTitle: "Informations personnelles",
    personalIntro:
      "MENAO a besoin d'en savoir un peu plus sur vous avant de vous mettre en relation avec un artisan.",
    phoneHint: "Recommandé pour que l'artisan puisse vous rappeler rapidement.",
    lastName: "Nom",
    lastNameHint: "Il figure sur les devis des artisans.",
    spaceTitle: "Créer mon espace client MENAO",
    spaceIntro:
      "Votre espace client MENAO vous permettra de rechercher des artisans, d'échanger avec eux, de suivre vos chantiers et de recevoir vos devis.",
    signUpSubmit: "Créer mon espace et continuer",
    haveAccountTitle: "Vous avez déjà un espace MENAO ?",
    haveAccountText: "Connectez-vous et accédez à vos demandes et à vos chantiers.",
    haveAccountButton: "Me connecter à mon espace",
    signInTitle: "Me connecter à mon espace",
    signInSubmit: "Me connecter et continuer",
    noAccountTitle: "Pas encore d'espace MENAO ?",
    backToSignUp: "Créer un espace client",
    free: "La création de votre espace MENAO et la mise en relation avec un artisan sont 100\u00a0% gratuites.",
    checkEmail: `Nous venons de vous envoyer un e-mail de confirmation. Ouvrez le lien qu'il contient, puis connectez-vous ici pour envoyer votre demande. ${SPAM_HINT}`,
    selected: "Artisans sélectionnés",
    selectedOne: "Artisan sélectionné",
    changeSelection: "Modifier la sélection",
    messageCount: (n: number) => `${n.toLocaleString("fr-FR")} / 10 000`,
    messageCardTitle: "Ajouter un message personnalisé",
    messageLabel: "Votre message (facultatif)",
    messageHint: (names: string) =>
      `Il peut aider ${names} à préparer votre rendez-vous et le devis.`,
    contactTitle: "Vos coordonnées",
    contactIntro: "Elles ne sont transmises qu'aux artisans qui acceptent votre demande.",
    email: "E-mail",
    phone: "Téléphone",
    callbackTitle: "Quand souhaitez-vous être recontacté ?",
    callbackAsap: "Dès que possible",
    callbackRange: "Indiquer une plage horaire",
    from: "À partir de",
    to: "Jusqu'à",
    timePlaceholder: "09:00",
    submit: (n: number) => (n <= 1 ? "Envoyer ma demande" : `Envoyer ma demande aux ${n} artisans`),
    deadline: (many: boolean) =>
      many ? "Chaque artisan a 72 heures pour vous répondre." : "Réponse attendue sous 72 heures.",
    transferError:
      "Nous n'avons pas pu rattacher votre projet à votre compte. Recommencez votre recherche depuis l'accueil.",
    notParticulier: "Connectez-vous avec un compte particulier pour envoyer une demande.",
    nothingToSend: "Ces artisans ont déjà reçu votre demande, ou ne sont plus disponibles.",
    // Numéro confirmé par un code SMS avant le premier envoi (lot 117, F-309, ADR 0501).
    phoneCheck: {
      title: "Confirmez votre numéro",
      lead: (phone: string) => `Nous avons envoyé un code par SMS au ${phone}.`,
      code: "Code reçu",
      codeInvalid: "Saisissez les 6 chiffres du code reçu.",
      submit: "Confirmer et envoyer",
      resend: "Renvoyer le code",
      resent: "Nouveau code envoyé.",
      wrong: "Code incorrect.",
      expired: "Code expiré : demandez-en un nouveau.",
    },
  },
  sent: {
    title: (names: string) => `Votre demande est envoyée à ${names}\u00a0!`,
    text: (names: string, many: boolean) =>
      many
        ? `${names} ont bien reçu votre demande. Chaque artisan a 72 heures pour l'accepter.`
        : `${names} a bien reçu votre demande et a 72 heures pour l'accepter.`,
    reminder: "Rappel",
    callbackAsap: "Vous avez demandé un rappel dès que possible.",
    callbackRange: (from: string, to: string) =>
      `Vous avez indiqué être joignable par téléphone entre ${from} et ${to}.`,
    next: (many: boolean) =>
      many
        ? "Vous recevrez les coordonnées de chaque artisan dès son acceptation."
        : "Vous recevrez ses coordonnées dès son acceptation.",
    follow: "Suivre ma demande",
    home: "Revenir à l'accueil",
    // Chantier à plusieurs métiers (ADR 0168) : les métiers qui restent à contacter.
    otherLots: {
      title: "Les autres métiers de votre chantier",
      lead: "Choisissez maintenant les artisans des autres métiers :",
      choose: (trade: string) => `Choisir un artisan : ${trade}`,
    },
    workOrder: (trades: string) => `Ordre habituel des travaux : ${trades}.`,
    // Étapes de la confirmation (refonte « Nette », lot 12), d'après « Comment ça marche ».
    steps: {
      label: "Suite de votre demande",
      sent: "Envoyée",
      replies: "Réponses",
      visit: "Rendez-vous et devis",
      visitText: "L'artisan vient voir votre chantier, puis vous envoie son devis.",
    },
  },
  // Suivi des demandes et des chantiers (F-11, F-12) : textes repris de l'espace client du site.
  myChantiers: {
    // Accepter en un toucher (ADR 0222) : créneaux proposés par les artisans.
    slots: {
      title: "Rendez-vous à choisir",
      from: (artisan: string) => `${artisan} vous propose de venir voir votre projet :`,
      hint: "Touchez le créneau qui vous convient : le rendez-vous est fixé aussitôt.",
    },
    // Chantier à plusieurs métiers (ADR 0168).
    lotOf: (chantier: string) => `Un des métiers de votre chantier : ${chantier}`,
    title: "Mes chantiers",
    subtitle: "Suivez vos chantiers MENAO, en toute simplicité",
    start: "Démarrer un chantier",
    countActive: (n: number) => (n <= 1 ? `${n} chantier en cours` : `${n} chantiers en cours`),
    countToSign: (n: number) => `${n} devis à signer`,
    tabs: { inProgress: "En cours", finished: "Terminés" },
    inProgress: "Mes chantiers en cours",
    pending: "Mes demandes en attente",
    finished: "Mes chantiers terminés",
    noActive: "Aucun chantier en cours pour le moment.",
    noFinished: "Aucun chantier terminé pour le moment.",
    empty: "Vous n'avez pas encore envoyé de demande.",
    emptyHint:
      "Décrivez votre projet : nous vous proposons des artisans vérifiés près de chez vous.",
    drafts: {
      title: "Recherches non envoyées",
      intro:
        "Vous avez commencé ces recherches sans envoyer de demande : reprenez-les quand vous voulez.",
      started: (date: string) => `Commencée le ${date}`,
      untitled: "Recherche sans titre",
      resume: "Reprendre",
      // Suppression confirmée, comme sur le site (F-491).
      delete: "Supprimer",
      deleteLabel: (title: string) => `Supprimer la recherche « ${title} »`,
      deleteTitle: "Supprimer cette recherche ?",
      deleteText: (title: string) =>
        `« ${title} » et ses photos seront effacées. Ce choix est définitif.`,
      deleting: "Suppression…",
      deleteCancel: "Garder ma recherche",
      deleted: "Recherche supprimée.",
      deleteFailed: "La recherche n'a pas pu être supprimée. Réessayez dans un instant.",
      deleteSent:
        "Une demande est déjà partie pour un métier de ce chantier : il ne peut plus être supprimé.",
      more: (n: number) => (n === 1 ? "Voir 1 autre recherche" : `Voir ${n} autres recherches`),
    },
    error: "Impossible d'afficher vos chantiers pour le moment. Tirez vers le bas pour réessayer.",
  },
  myRequests: {
    status: {
      envoyee: "En attente de réponse",
      acceptee: "Acceptée",
      refusee: "Refusée",
      expiree: "Sans réponse",
      annulee: "Annulée",
      a_verifier: "En cours de vérification",
    },
    verificationHint:
      "L'équipe MENAO vérifie votre demande avant de la transmettre à l'artisan : vous serez prévenu de sa réponse.",
    // Plus d'un jour : en jours arrondis ; sinon en heures, puis en minutes.
    timeLeft: (h: number, m: number) => {
      if (h >= 24) {
        const days = Math.round((h + m / 60) / 24);
        return `Réponse attendue d'ici ${days} jour${days > 1 ? "s" : ""}`;
      }
      if (h >= 1) return `Réponse attendue d'ici ${h} h`;
      return `Réponse attendue d'ici ${Math.max(m, 1)} min`;
    },
    slotsWaiting: (artisan: string) =>
      `${artisan} vous propose des créneaux : choisissez-en un dans «\u00a0Rendez-vous à choisir\u00a0».`,
    yourArtisans: "Vos artisans",
    chooseAnother: "Choisir un autre artisan",
    cancelledByArtisan: "L'artisan a annulé le rendez-vous.",
    cancelledByYou: "Vous avez annulé cette demande.",
    seeChantier: "Voir le chantier",
  },
  clientCancel: {
    bar: "Annulation",
    reasonsLegend: "Pourquoi annulez-vous ?",
    reasons: {
      plus_besoin: "Je n'ai plus besoin de ces travaux",
      autre_artisan: "J'ai choisi un autre artisan",
      delai: "Le délai ne me convient pas",
      budget: "Le budget ne me convient pas",
      autre: "Autre raison",
    },
    comment: "Un mot pour l'artisan ? (facultatif)",
    open: "Annuler ma demande",
    title: "Annuler votre demande ?",
    intro: (artisan: string) =>
      `${artisan} recevra un message et n'aura plus à vous répondre. Vous pourrez solliciter un autre artisan.`,
    submit: "Annuler ma demande",
    done: "Votre demande est annulée.",
    chantier: {
      open: "Annuler le chantier",
      title: "Annuler ce chantier ?",
      intro: (artisan: string) =>
        `Le rendez-vous avec ${artisan} sera annulé et nous l'en prévenons. Cette annulation est définitive.`,
      submit: "Annuler le chantier",
    },
  },
  // L'avant et l'après d'un chantier, avec l'accord du client (F-490, ADR 0651).
  showcase: {
    before: "Avant",
    after: "Après",
    beforeAlt: (title: string) => `Avant les travaux : ${title}`,
    afterAlt: (title: string) => `Après les travaux : ${title}`,
    slider: (title: string) => `Comparer l'avant et l'après : ${title}`,
    sliderValue: (cut: number) => `${cut} % de la photo d'avant`,
    fold: "Avant et après",
    yourClient: "votre client",
    states: {
      aucune: () => "À montrer sur votre fiche",
      demandee: (who: string) => `Vous attendez la réponse de ${who}`,
      accordee: () => "Accord donné, à mettre sur votre fiche",
      publiee: () => "Visible sur votre fiche",
      refusee: () => "Votre client préfère ne pas les montrer",
      retiree: () => "Retirées de votre fiche",
    } satisfies Record<string, (who: string) => string>,
    explains: {
      demandee: (who: string) =>
        `Dès que ${who} dit oui, les photos paraissent sur votre fiche. Rien n'est visible avant.`,
      accordee: () => "Il ne reste qu'à les mettre sur votre fiche.",
      publiee: () => "Tout le monde les voit, avec la ville et sans le nom de votre client.",
      refusee: () => "Sa réponse est enregistrée, vous n'avez rien à faire.",
      retiree: () => "Ces photos ne sont plus visibles.",
    } satisfies Record<string, (who: string) => string>,
    intro: (who: string) =>
      `Choisissez vos deux photos. MENAO demande son accord à ${who}, puis les met sur votre fiche.`,
    introDeclared: "Choisissez vos deux photos et montrez votre travail sur votre fiche.",
    choose: "Choisir les photos",
    formTitle: "Montrer ce chantier",
    noBefore: "Sans avant",
    photo: (n: number, day: string) => `Photo ${n}, ${day}`,
    titleLabel: "Titre",
    bodyLabel: "Ce que vous avez fait",
    bodyHint: "Exemple : baignoire remplacée par une douche de plain-pied, en quatre jours.",
    messageLabel: (client: string | null) =>
      client ? `Votre message à ${client}` : "Votre message à votre client",
    declare: "Mon client est d'accord pour que ces photos soient visibles sur ma fiche.",
    ask: "Demander son accord",
    publish: "Mettre sur ma fiche",
    asked: "Demande envoyée",
    published: "C'est sur votre fiche",
    cancelAsk: "Annuler la demande",
    withdraw: "Retirer de ma fiche",
    dictation: {
      start: "Dicter ce que vous avez fait",
      denied: "Le micro n'est pas autorisé. Autorisez-le dans les réglages du téléphone.",
      failed: "La transcription a échoué. Réessayez ou écrivez-le.",
    },
    errors: {
      photo: "Choisissez une photo d'après, différente de celle d'avant.",
      titre: "Donnez un titre à ce chantier.",
      texte: "Le texte est trop long.",
      accord: "Il vous faut l'accord de votre client.",
      message: "Écrivez un mot à votre client.",
    },
    client: {
      title: (artisan: string) => `${artisan} aimerait montrer vos travaux`,
      intro:
        "Les photos paraîtraient sur sa fiche MENAO, telles que vous les voyez ici. Seule votre ville est écrite, jamais votre nom ni votre adresse.",
      yes: "Je suis d'accord",
      no: "Non merci",
      visibleTitle: (artisan: string) => `Vos travaux sur la fiche ${deMot(artisan)}`,
      visible:
        "Votre nom et votre adresse n'y sont pas. Vous pouvez les retirer quand vous voulez.",
      thanks: "Merci, c'est noté",
      withdraw: "Retirer ces photos",
      hiddenTitle: "C'est noté",
      hidden: (artisan: string) => `Ces photos ne sont pas sur la fiche ${deMot(artisan)}.`,
    },
    publicTitle: "Avant et après",
    publicRule: "Photos montrées avec l'accord du client.",
    showAll: (n: number) => `Voir les ${n} chantiers`,
  },
  // Manon répond au client sur ses travaux (F-488, ADR 0649).
  chantierQuestion: {
    title: "Une question sur vos travaux ?",
    intro: (name: string, assistant: string, company: string) =>
      `${name}, ${assistant} ${deMot(company)}, vous répond tout de suite`,
    automatic: "Réponse automatique, d'après votre devis et le suivi du chantier",
    suggestions: {
      debut: "Quand commencent les travaux ?",
      fin: "Quand les travaux seront-ils finis ?",
      compris: "Qu'est-ce que le devis comprend ?",
      reste: "Combien me reste-t-il à payer ?",
      suite: "Quelle est la prochaine étape ?",
      nouvelles: "Où en sont les travaux ?",
    },
    label: "Votre question",
    placeholder: "Votre question",
    send: "Envoyer ma question",
    working: "Un instant…",
    unknown: (artisan: string) => `Je préfère laisser ${artisan} vous répondre.`,
    forward: (artisan: string) => `Envoyer la question à ${artisan}`,
    forwarded: (artisan: string) => `Question envoyée à ${artisan}`,
    conversation: "Voir la conversation",
    limit: (artisan: string) =>
      `Vous avez posé beaucoup de questions aujourd'hui. Écrivez directement à ${artisan}.`,
    failed: "La réponse n'est pas arrivée. Réessayez.",
    // Fiche du chantier, côté artisan.
    fold: "Questions de votre client",
    count: (n: number) => (n > 1 ? `${n} questions` : "1 question"),
    waiting: (n: number) => (n > 1 ? `${n} pour vous` : "1 pour vous"),
    foldNote: (name: string) => `${name} a répondu à votre place, avec ce que le client voit déjà.`,
    foldUnknown: "Sans réponse",
    foldForwarded: "Transmise dans votre conversation",
  },
  chantier: {
    // Photos prises par l'artisan pendant la visite (F-270, ADR 0466).
    visitPhotos: "Photos de la visite",
    visitPhotosBy: (name: string) => `Prises par ${name} pendant la visite.`,
    steps: {
      signature: "Signature",
      paiement: "Paiement",
      planification: "Planification",
      travaux: "Travaux",
      reception: "Réception",
    },
    stepsLabel: "Avancement du chantier",
    yourArtisan: "Votre artisan",
    yourClient: "Votre client",
    verified: "Artisan vérifié par MENAO",
    call: "Appeler",
    startPlanned: (date: string) => `Démarrage prévu le ${date}`,
    inProgress: "Chantier en cours",
    clientStatus: {
      demande_envoyee: "Demande envoyée",
      rdv_planifie: "Rendez-vous planifié",
      devis_envoye: "Devis à signer",
      devis_en_revision: "Nouvelle version du devis en préparation",
      devis_refuse: "Devis refusé",
      devis_signe: "Acompte à payer",
      acompte_paye: "Date de démarrage à confirmer",
      planifie: "Chantier planifié",
      en_cours: "Chantier en cours",
      travaux_termines: "Travaux terminés",
      reserves_a_lever: "Réserves à lever",
      receptionne: "Chantier réceptionné",
      cloture: "Chantier terminé",
      en_litige: "Litige en cours",
      annule: "Chantier annulé",
    },
    finishedOn: (date: string) => `Travaux terminés le ${date}`,
    receivedOn: (date: string) => `Réceptionné le ${date}`,
    closedOn: (date: string) => `Terminé le ${date}`,
    cancelledOn: (date: string) => `Annulé le ${date}`,
    quoteRefused: "Devis refusé",
    journal: {
      title: "Suivi du chantier",
      clientWaiting: (artisan: string) =>
        `Le suivi de chantier débutera dès ${queMot(artisan)} commencera les travaux.`,
      clientEmpty: (artisan: string) =>
        `Les photos et messages du chantier laissés par ${artisan} seront affichés ici.`,
      artisanLocked:
        "Vous pourrez ajouter des photos et des messages sur ce chantier une fois celui-ci en cours.",
      photosTitle: "Photos du chantier",
      // Moment d'une entrée du fil, hors aujourd'hui (F-268) : « Hier à 14:05 ».
      dayAt: (day: string, time: string) => `${day} à ${time}`,
    },
    next: {
      title: "Prochaine intervention",
      appointmentOn: (day: string, time: string) => `Rendez-vous le ${day} à ${time}`,
      startOn: (day: string, time: string) => `Démarrage le ${day} à ${time}`,
      // Prochain jour de travaux posé par l'artisan (F-268).
      workOn: (day: string, time: string) => `Travaux le ${day} à ${time}`,
      // « Ajouter à mon calendrier » (maquette) : mêmes choix que le site.
      addToCalendar: "Ajouter à mon calendrier",
      google: "Ajouter à Google Agenda",
      outlook: "Ajouter à Outlook",
      phone: "Calendrier du téléphone (fichier .ics)",
      close: "Fermer",
      failed: "Le fichier n'a pas pu être préparé. Réessayez dans un instant.",
      // Événement ajouté à l'agenda : mêmes textes que le site.
      summary: (title: string) => `Rendez-vous MENAO : ${title}`,
      startSummary: (title: string) => `Démarrage des travaux : ${title}`,
      description: (artisan: string | null, client: string | null = null) =>
        [artisan && `Artisan : ${artisan}`, client && `Client : ${client}`, "Suivi sur MENAO"]
          .filter(Boolean)
          .join("\n"),
    },
    dossier: {
      documents: "Documents liés",
      quote: "Devis",
      signedQuote: "Devis signé",
      invoice: {
        acompte: "Facture d'acompte",
        demarrage: "Facture d'acompte (démarrage)",
        solde: "Facture de solde",
        libre: "Facture",
        situation: "Facture de situation",
        avoir: "Avoir",
        acompte_avenant: "Facture d'acompte (avenant)",
      },
      // Lot 112 F2 : « Facture d'acompte · avenant n° 2 », « Avoir · avenant n° 3 ».
      invoiceOfAmendment: (title: string, n: number) => `${title} · avenant n° ${n}`,
      meta: (numero: string, date: string) => `${numero} · ${date}`,
      noDocuments: "Les documents du chantier (devis, factures) apparaîtront ici.",
      total: "Total du chantier",
      noSchedule: "L'échéancier de paiement apparaîtra avec le devis signé.",
    },
    action: {
      signTitle: "Votre devis est prêt",
      signText: "Consultez le devis et signez-le pour lancer votre chantier.",
      sign: "Voir et signer le devis",
      expiredTitle: "Votre devis a expiré",
      expiredText: "Demandez une nouvelle version à l'artisan : vous pourrez ensuite la signer.",
      expired: "Voir le devis expiré",
      payTitle: "Vous avez un paiement à effectuer",
      payText: "Effectuez le paiement pour démarrer le chantier",
      payBalanceText: "Réglez le solde pour clôturer votre chantier",
      payStartText: "Les travaux ont commencé : réglez la part prévue au démarrage",
      pay: "Payer maintenant",
      dueNow: "À payer maintenant",
    },
    reception: {
      title: "Les travaux sont terminés",
      text: (artisan: string) =>
        `${artisan} a terminé les travaux. Vérifiez-les, puis validez la réception ou ajoutez des réserves.`,
      validate: "Valider la réception du chantier",
      addReserves: "Ajouter des réserves sur ce chantier",
      processing:
        "Signature reçue : son enregistrement est en cours. Elle apparaîtra ici dans quelques instants.",
      yourReserves: "Vos réserves",
      reservesNext: "Le paiement du solde vous sera demandé une fois les réserves levées.",
      received: (date: string) =>
        `Réception validée le ${date}. Prochaine étape : le paiement du solde.`,
      pvDocument: "PV de réception",
      liftSignaled: (artisan: string, date: string) =>
        `${artisan} a signalé la levée des réserves le ${date} : vérifiez les reprises, puis confirmez.`,
      // Photos de la réception (F-268).
      reservePhotos: "Photos des réserves",
      liftPhotos: "Photos des reprises",
      confirmLift: "Confirmer la levée des réserves",
      perfectTitle: "Le chantier est-il parfait ?",
      perfectText: (balance: string) =>
        `En confirmant la levée des réserves, vous validez la fin définitive de vos travaux. Le solde ${deMot(balance)} vous sera ensuite demandé.`,
      cancel: "Retour",
      balanceProcessing:
        "Paiement reçu : sa confirmation est en cours. Il apparaîtra ici dans quelques instants.",
      closed: (date: string) => `Vous avez finalisé le paiement de ce chantier le ${date}`,
    },
    report: "Signaler un problème lié au chantier",
    reviewInvite: {
      title: (artisan: string) => `Noter ${artisan} pour son chantier`,
      text: (artisan: string) =>
        `Vous avez fait confiance à ${artisan} pour votre chantier. D'autres personnes pourraient faire appel à ses services : prenez un court instant pour noter son intervention et aider la communauté MENAO à choisir les meilleurs artisans.`,
      cta: (artisan: string) => `Noter ${artisan}`,
    },
    rehire: (name: string) => `Redemander un devis à ${name}`,
    notFound: "Ce chantier est introuvable.",
    // Fiche du chantier côté particulier, refonte « Nette » (lot 6).
    fiche: {
      title: "Chantier",
      started: (date: string) => `Démarré le ${date}`,
      insuredVerified: "Assuré et vérifié",
      verified: "Vérifié par MENAO",
      artisanLabel: (name: string, trade: string | null) =>
        trade ? `Votre artisan : ${name}, ${trade}` : `Votre artisan : ${name}`,
      callArtisan: (name: string) => `Appeler ${name}`,
      messageArtisan: (name: string) => `Écrire à ${name}`,
      works: {
        title: (artisan: string) => `${artisan} vous préviendra à la fin des travaux`,
        text: "Vous réceptionnerez alors le chantier, puis paierez le solde.",
      },
      money: {
        title: "Argent du chantier",
        signedQuote: "Devis signé",
        depositPaid: "Acompte payé",
        alreadyPaid: "Déjà payé",
        atStart: "Au démarrage des travaux",
        balanceAfter: "Solde, après la réception",
        balance: "Solde",
        remaining: "Reste à payer",
      },
      // Retenue de garantie (lot 114, F-308) : textes repris du site (linkPayment).
      retention: {
        payTitle: "Retenue de garantie libérée",
        payHint: "Un an après la réception, sans réserve en cours",
        dueNow: "À payer maintenant",
        pay: "Payer la retenue de garantie",
        unavailable: "Le paiement n'a pas pu s'ouvrir. Réessayez dans quelques instants.",
        inProgress: "Votre paiement de la retenue de garantie est en cours de confirmation.",
        processing:
          "Paiement reçu : sa confirmation est en cours. Il apparaîtra ici dans quelques instants.",
        reserveTitle: "Une réserve n'est pas levée ?",
        reserveText: (company: string) =>
          `Dites-le à ${company} avant de payer : la retenue reste bloquée le temps de régler le problème.`,
        reserveOpen: "Signaler une réserve",
        reserveLabel: "Votre réserve",
        reserveSend: "Envoyer",
        reserveCancel: "Annuler",
        reserveSent: (date: string) => `Réserve signalée le ${date}.`,
      },
    },
  },
  /** Avis du client (F-28) : mêmes textes que le site. */
  clientReview: {
    title: (artisan: string) => `Comment s'est passée votre expérience avec ${artisan} ?`,
    intro:
      "Partagez votre expérience pour aider la communauté MENAO à faire le bon choix pour leurs chantiers.",
    steps: { avis: "Votre avis" },
    criteria: {
      quality: "Qualité des prestations",
      delays: "Respect des délais",
      communication: "Communication",
      cleanliness: "Propreté du chantier",
    },
    unset: "--\u00a0%",
    percent: (value: number) => `${value}\u00a0%`,
    dragToRate: "Faites glisser pour noter",
    bands: {
      quality: ["Inacceptable", "Décevant", "Correct", "Très soigné", "Irréprochable"],
      delays: ["Inacceptable", "Retard important", "Quelques retards", "Léger retard", "À l'heure"],
      communication: [
        "Inacceptable",
        "Peu réactif",
        "Échanges corrects",
        "Très réactif",
        "Irréprochable",
      ],
      cleanliness: ["Inacceptable", "Peu soigné", "Correct", "Propre", "Impeccable"],
    },
    valueTitle: "Rapport qualité/prix",
    values: {
      excellent: "Excellent rapport qualité/prix",
      convenable: "Prix convenable",
      trop_cher: "Trop cher pour la qualité fournie",
    },
    commentTitle: "Votre avis fait la qualité MENAO",
    commentHelp:
      "Votre retour est essentiel pour nous aider à proposer les meilleurs artisans à la communauté.",
    commentLabel: "Votre commentaire",
    commentPlaceholder: (artisan: string) =>
      `Qu'avez-vous particulièrement apprécié ? Le soin ${deMot(artisan)}, ses conseils techniques, sa ponctualité ? Dites-nous tout…`,
    // Minimum atteint (point 107) : le compteur ne parle plus du minimum.
    commentCount: (n: number) =>
      n < REVIEW_COMMENT_LIMITS.min
        ? `${n}/${REVIEW_COMMENT_LIMITS.min} caractères minimum`
        : `${n.toLocaleString("fr-FR")} caractères`,
    submit: "Publier mon avis",
    visibility: (artisan: string) =>
      `Votre avis sera visible par la communauté MENAO et aidera ${artisan} à améliorer ses services.`,
    thanksTitle: "Merci d'avoir fait confiance à MENAO",
    thanksText:
      "MENAO vous remercie : votre retour aide la communauté à maintenir le meilleur niveau de qualité.",
    back: "Retour au chantier",
    seeProfile: (artisan: string) => `Voir la fiche ${deMot(artisan)}`,
  },
  /** Garanties légales après la réception (ADR 0041) : mêmes textes que le site. */
  warranties: {
    title: "Vos garanties après la réception",
    intro: (date: string) =>
      `Selon la nature des travaux, la loi prévoit ces garanties à compter de la réception du ${date} :`,
    kinds: {
      parfaitAchevement: {
        label: "Garantie de parfait achèvement",
        what: "L'artisan répare les défauts signalés dans l'année qui suit la réception, y compris les réserves du procès-verbal.",
      },
      bonFonctionnement: {
        label: "Garantie de bon fonctionnement",
        what: "Équipements installés qui peuvent être retirés sans abîmer l'ouvrage (robinetterie, radiateurs, volets…).",
      },
      decennale: {
        label: "Garantie décennale",
        what: "Dommages qui compromettent la solidité de l'ouvrage ou le rendent impropre à son usage.",
      },
    },
    until: (date: string) => `jusqu'au ${date}`,
    ended: (date: string) => `terminée le ${date}`,
    insurer: (insurer: string, policy: string | null) =>
      `Assurance décennale de l'artisan : ${insurer}${policy ? `, contrat n° ${policy}` : ""}.`,
    // Attestation vérifiée de l'artisan, par URL signée (F-269).
    attestation: "Voir l'attestation",
    attestationFailed: "L'attestation ne s'ouvre pas pour le moment. Réessayez dans un instant.",
    advice:
      "En cas de problème, prévenez d'abord l'artisan par la messagerie, puis signalez-le à l'équipe MENAO depuis cette page.",
  },
  /** Signalement d'un problème (F-42) et son suivi : mêmes textes que le site. */
  dispute: {
    reportTitle: "Signaler un problème",
    bar: "Signalement",
    chantierLabel: "Chantier",
    intro:
      "Décrivez le problème rencontré sur ce chantier. L'équipe MENAO l'examine et vous répond dans votre espace.",
    suspends:
      "Le chantier passera en litige : ses étapes (paiements, démarrage, réception) sont suspendues jusqu'à la décision de l'équipe MENAO, qui peut faire reprendre le chantier ou l'annuler.",
    noSuspension:
      "Le chantier n'étant plus en cours, votre signalement est transmis à l'équipe MENAO.",
    categoryLegend: "Nature du problème",
    categories: {
      retard: "Retard",
      malfacon: "Malfaçon",
      comportement: "Comportement",
      paiement: "Paiement",
      autre: "Autre",
    },
    descriptionLabel: "Description du problème",
    descriptionHint: "20 caractères au moins.",
    submit: "Envoyer le signalement",
    ticketTitle: "Votre signalement",
    ticketMeta: (category: string, date: string) => `${category} · signalé le ${date}`,
    chantierLink: (title: string) => `Chantier : ${title}`,
    statuses: { ouvert: "Envoyé à l'équipe", en_cours: "En cours de traitement", resolu: "Clos" },
    description: "Votre description",
    thread: "Échanges avec l'équipe MENAO",
    you: "Vous",
    support: "Équipe MENAO",
    noMessages: "L'équipe MENAO vous répondra ici.",
    photo: "Photo du signalement : l'ouvrir",
    messageLabel: "Votre message à l'équipe MENAO",
    messageSubmit: "Envoyer",
    addPhoto: "Ajouter une photo",
    photoAdded: "Photo ajoutée au signalement.",
    photoErrors: {
      too_large: "Photo trop lourde : 10 Mo au plus.",
      invalid_type: "Format non pris en charge : photo JPEG ou PNG.",
      locked: "Ce signalement est clos.",
      limit: "20 photos au plus par signalement.",
      failed: "La photo n'a pas pu être ajoutée. Réessayez.",
    },
    closed: "Ce signalement est clos.",
    ongoing:
      "Litige en cours : l'équipe MENAO examine la situation. Les étapes du chantier sont suspendues.",
    follow: "Suivre mon signalement",
    pending: "Votre signalement est en cours de traitement par l'équipe MENAO.",
    notFound: "Ce signalement est introuvable.",
  },
  /** Réception des travaux (F-25, F-26) : réserves, PV signé chez DocuSeal. */
  reception: {
    title: "Réception des travaux",
    stepsLabel: "Étapes de la réception",
    steps: {
      reserves: "Ajout des réserves",
      pv: "Signature du PV",
      solde: "Paiement du solde",
    },
    conformTitle: "Tout est conforme ?",
    conformText: (artisan: string) =>
      `En validant la réception, vous confirmez que les travaux ${deMot(artisan)} sont terminés et ne présentent aucune malfaçon visible.`,
    important: "Information importante :",
    conformNext: (balance: string) =>
      `vous allez signer le procès-verbal de réception. Le solde ${deMot(balance)} vous sera demandé ensuite.`,
    reservesTitle: "Ajouter des réserves",
    reservesQuestion: "Un détail vous semble incomplet ou une finition nécessite une retouche ?",
    reservesHelp: (artisan: string) =>
      `Décrivez ici les points ${queMot(artisan)} doit corriger pour finaliser votre projet. Ces réserves seront inscrites sur votre PV de réception et ${artisan} en sera immédiatement informé.`,
    reservesLabel: "Vos réserves",
    // Photos des réserves (F-268) : jointes au chantier, visibles de l'artisan.
    reservePhotos: "Ajouter des photos des réserves",
    reservePhotosHint: "Facultatif : 10 photos à la fois au plus, visibles de l'artisan.",
    reservePhotosAdded: (n: number) =>
      n <= 1 ? "Photo des réserves ajoutée." : `${n} photos des réserves ajoutées.`,
    reservesPlaceholder:
      "Ex. : peinture à retoucher sur la plinthe, prise de courant mal fixée, nettoyage de fin de chantier à compléter…",
    continue: "Continuer",
    editReserves: "Modifier mes réserves",
    noReserves: "Finalement, pas de réserves",
    pvTitle: "Signature du PV de réception",
    pvIntro:
      "Relisez attentivement le procès-verbal de réception pour vous assurer que tout est conforme, puis cochez les cases : vous signerez chez notre prestataire de signature électronique, DocuSeal.",
    pvLabel: "Aperçu du procès-verbal de réception",
    numberPending: "Numéro attribué à la signature",
    consents: {
      document: "J'ai lu et j'accepte le procès-verbal de réception.",
      cgu_prestataire:
        "J'accepte les conditions d'utilisation de DocuSeal, prestataire de signature électronique.",
      cgu_menao:
        "J'accepte les conditions générales d'utilisation et la politique de confidentialité de MENAO.",
      echeancier: (balance: string) =>
        `Je prends note que le solde restant à payer s'élève à ${balance}, selon l'échéancier du devis signé.`,
    },
    otp: "Un code à usage unique vous sera demandé pour confirmer votre identité.",
    submit: "Signer le PV de réception",
    unavailable:
      "La signature électronique est momentanément indisponible. Réessayez dans un instant.",
    balanceNext: "Le paiement du solde vous sera proposé après la signature.",
  },
  /** Paiement du solde (F-32), directement à l'entreprise de l'artisan. */
  balance: {
    title: "Paiement du solde",
    intro:
      "Réglez le solde de votre chantier. Le paiement est fait directement à l'entreprise de l'artisan, par Stripe.",
    paid: "Montant déjà payé",
    today: "Montant à payer aujourd'hui",
    total: "Total du chantier",
    chantierTitle: "Votre chantier",
    beneficiary: (name: string) => `Bénéficiaire : ${name}`,
    direct: "Le solde est versé directement à l'entreprise, dès la réception de votre paiement.",
    submit: (amount: string) => `Payer ${amount}`,
    unavailable: "Le paiement est momentanément indisponible. Réessayez dans un instant.",
    inProgress: "Votre paiement du solde est en cours de confirmation.",
    // Retenue de garantie (lot 114) : gardée par le client, payée un an après la réception.
    retention: "Retenue de garantie · un an après la réception",
  },
  /** Paiement au démarrage des travaux (F-146, maquette lot 40) : mêmes textes que le site. */
  // Paiement en plusieurs fois avec Alma (F-447), mêmes textes que le site.
  installments: {
    pay: "Payer en 2, 3 ou 4\u00a0fois",
    payHint: "Avec Alma : vous voyez les échéances avant de valider.",
    creditNotice: "Attention ! Un crédit coûte de l'argent et doit être remboursé.",
  },
  startPayment: {
    title: "Paiement au démarrage",
    chip: "Travaux commencés",
    started: (date: string | null, percent: number) =>
      `${date ? `Les travaux ont commencé le ${date}.` : "Les travaux ont commencé."} Votre artisan a prévu ${percent}\u00a0% au démarrage.`,
    steps: {
      signature: "Signature",
      demarrage: "Démarrage des travaux",
      reception: "Réception",
    },
    depositPaid: (amount: string) => `Acompte payé · ${amount}`,
    depositDue: (amount: string) => `Acompte · ${amount}`,
    noDeposit: "Sans acompte",
    startNow: (amount: string) => `À payer aujourd'hui · ${amount}`,
    balance: (amount: string) => `Solde · ${amount}`,
    beneficiary: (name: string) => `Bénéficiaire : ${name}`,
    secure:
      "Paiement sécurisé par Stripe, versé directement à l'entreprise. MENAO ne prend aucune commission.",
    submit: (amount: string) => `Payer ${amount}`,
    unavailable: "Le paiement est momentanément indisponible. Réessayez dans un instant.",
    inProgress: "Votre paiement au démarrage est en cours de confirmation.",
    action: (percent: number) =>
      `Votre artisan a prévu ${percent}\u00a0% au démarrage des travaux.`,
  },
  /** Devis reçu (F-21), signature (F-13) et acompte (F-31) : mêmes textes que le site. */
  quote: {
    totalTtc: "Total TTC",
    // Attestation décennale dès le devis (F-270, ADR 0466). TODO(legal): intitulé à valider.
    decennaleAttestation: "Voir l'attestation d'assurance décennale",
    title: (artisan: string) => `Devis ${deMot(artisan)}`,
    titleFallback: "Votre devis",
    statuses: {
      brouillon: "Brouillon",
      envoye: "À consulter",
      signe: "Signé",
      refuse: "Refusé",
      revision_demandee: "Modification demandée",
      renouvellement_devis: "Nouvelle version du devis",
      remplace: "Remplacé",
    },
    validUntil: (date: string) => `Valable jusqu'au ${date}`,
    // Devis expiré (F-491), comme sur le site : une nouvelle version se demande.
    expired: {
      chip: "Expiré",
      notice: (date: string) =>
        `Ce devis était valable jusqu'au ${date}. Demandez une nouvelle version à l'artisan pour pouvoir signer.`,
      request: "Demander une nouvelle version",
      intro: "L'artisan recevra votre message et vous enverra un devis à jour.",
      label: "Votre message",
      message:
        "Bonjour, ce devis n'est plus valable. Pouvez-vous m'en envoyer une nouvelle version ? Merci.",
    },
    document: "Contenu du devis",
    pdf: "Télécharger le PDF",
    signedPdf: "Télécharger le devis signé",
    revisionNotice:
      "Vous avez demandé une modification. L'artisan va vous envoyer une nouvelle version :",
    refusedNotice: "Vous avez refusé ce devis.",
    replacedNotice: "Ce devis a été remplacé par une nouvelle version.",
    seeNewVersion: "Voir la nouvelle version",
    requestChange: "Demander une modification",
    // F-265 (P2-26) : une question sur le devis, dans la conversation avec l'artisan.
    ask: (artisan: string) => `Poser une question à ${artisan}`,
    refuse: "Refuser le devis",
    sign: "Signer le devis",
    signedNotice: (date: string) => `Vous avez signé ce devis le ${date}.`,
    depositAdviceLabel: "Conseil MENAO :",
    depositAdvice: (percent: number) =>
      `L'acompte demandé est ${deMot(percent)} %. Nous vous conseillons de ne pas verser plus de 30 % du montant avant le début des travaux. N'hésitez pas à en parler avec l'artisan.`,
    payDeposit: (amount: string) => `Payer l'acompte (${amount})`,
    depositPaid: (amount: string, date: string) => `Acompte ${deMot(amount)} payé le ${date}.`,
    depositInvoice: (numero: string) => `Télécharger la facture d'acompte ${numero}`,
    depositInProgress:
      "Votre paiement de l'acompte est en cours de confirmation par Stripe (virement ou prélèvement en attente).",
    signatureReturned:
      "Merci\u00a0! Votre signature est en cours d'enregistrement : elle apparaîtra ici dans quelques instants.",
    paymentReturned:
      "Merci\u00a0! Votre paiement est en cours de confirmation : il apparaîtra ici dans quelques instants.",
    steps: {
      label: "Étapes de la signature",
      sign: "Signature du devis",
      deposit: "Paiement de l'acompte",
    },
    signature: {
      title: "Signature du devis",
      intro:
        "Vérifiez le devis et cochez les cases ci-dessous : vous signerez ensuite chez notre prestataire de signature électronique, DocuSeal.",
      summary: (numero: string, amount: string) => `Devis n° ${numero} · ${amount} TTC`,
      // Carte du total (refonte « Nette », lot 11).
      number: (numero: string) => `Devis n° ${numero}`,
      ttc: (artisan: string) => `TTC · ${artisan}`,
      reread: "Relire le devis (PDF)",
      provider: "Signature chez DocuSeal, notre prestataire",
      consents: {
        document: "J'ai lu et j'accepte le devis.",
        cgu_prestataire:
          "J'accepte les conditions d'utilisation de DocuSeal, prestataire de signature électronique.",
        cgu_menao:
          "J'accepte les conditions générales d'utilisation et la politique de confidentialité de MENAO.",
        echeancier: (schedule: string) => `J'accepte l'échéancier : ${schedule}.`,
      },
      // Échéancier accepté, tranche par tranche (F-146), comme sur le site.
      scheduleParts: {
        signature: (amount: string) => `acompte ${deMot(amount)} à la signature`,
        demarrage: (amount: string) => `${amount} au démarrage des travaux`,
        reception: (amount: string) => `solde ${deMot(amount)} à la réception des travaux`,
        retenue: (amount: string) =>
          `retenue de garantie ${deMot(amount)} un an après la réception`,
        noDeposit: "sans acompte",
      },
      links: {
        provider: "Conditions DocuSeal",
        terms: "CGU",
        privacy: "Confidentialité",
      },
      otp: "Un code à usage unique vous sera demandé pour confirmer votre identité.",
      submit: "Signer le devis",
      unavailable:
        "La signature électronique est momentanément indisponible. Réessayez dans un instant.",
      depositNext: "Le paiement de l'acompte vous sera proposé après la signature.",
    },
    // Devis sans acompte (F-146, maquette lot 40).
    noDeposit: {
      chip: "Sans acompte",
      title: "Rien à payer à la signature",
      text: (amount: string) => `Vous payez tout à la réception des travaux : ${amount}.`,
      next: "Après la signature, votre artisan fixe tout de suite la date des travaux.",
    },
    deposit: {
      title: "Paiement de l'acompte",
      intro:
        "L'acompte est versé directement à l'artisan, sur son compte Stripe. MENAO ne perçoit aucune commission.",
      start: (date: string) => `Démarrage prévu le ${date}`,
      startFor: (date: string, duration: string) => `${date}, pour ${duration}`,
      today: "À payer aujourd'hui",
      // Tranches suivantes de l'échéancier (F-262).
      later: {
        demarrage: "Au démarrage des travaux",
        reception: "À la réception des travaux",
      } as Record<string, string>,
      beneficiary: (name: string) => `Bénéficiaire : ${name}`,
      // Carte de paiement et échéancier (refonte « Nette », lot 11).
      beneficiaryLabel: "Bénéficiaire",
      startLabel: "Démarrage prévu",
      scheduleTitle: "Votre échéancier",
      depositLine: (percent: number) => `Acompte · ${percent} %`,
      startLine: (percent: number) => `Démarrage · ${percent} %`,
      balanceLine: (percent: number) => `Solde · ${percent} %`,
      methods: "Carte bancaire, Apple Pay ou Google Pay, selon les moyens acceptés par l'artisan.",
      secure: "Paiement sécurisé par Stripe",
      submit: (amount: string) => `Payer ${amount}`,
      unavailable: "Le paiement est momentanément indisponible. Réessayez dans un instant.",
    },
    revision: {
      title: "Demander une modification",
      intro:
        "Expliquez à l'artisan ce que vous souhaitez changer : il vous enverra une nouvelle version du devis.",
      label: "Modification souhaitée",
      submit: "Envoyer la demande",
    },
    refusal: {
      title: "Refuser le devis",
      intro: "L'artisan sera prévenu. Ce choix est définitif.",
      reason: "Raison du refus",
      reasons: {
        trop_cher: "Le prix est trop élevé",
        autre_artisan: "J'ai choisi un autre artisan",
        projet_reporte: "Je reporte mon projet",
        autre: "Autre raison",
      },
      comment: "Message pour l'artisan (facultatif)",
      submit: "Refuser le devis",
    },
    notFound: "Ce devis est introuvable.",
  },
  /** Messagerie par chantier (F-40) : mêmes textes que le site. */
  messages: {
    title: "Messages",
    subtitle: "Vos échanges avec vos artisans, chantier par chantier.",
    empty:
      "Aucun message pour le moment. Écrivez à votre artisan depuis la page de votre chantier (bouton « Message »).",
    emptyPro:
      "Aucun message pour le moment. Écrivez à votre client depuis la fiche du chantier (bouton « Écrire au client »).",
    error: "Vos messages n'ont pas pu être chargés. Tirez vers le bas pour réessayer.",
    unread: (n: number) => (n <= 1 ? "1 message non lu" : `${n} messages non lus`),
    // Recherche et filtres de la liste (refonte « Nette », lot 4).
    searchPlaceholder: "Rechercher un client, un chantier…",
    searchPlaceholderClient: "Rechercher un artisan, un chantier…",
    filtersLabel: "Filtrer les conversations",
    filterAll: "Tous",
    filterUnread: "Non lus",
    noMatch: "Aucune conversation ne correspond.",
    noUnread: "Aucun message non lu.",
    call: (name: string) => `Appeler ${name}`,
    writeTo: (name: string) => `Écrire à ${name}…`,
    you: "Vous : ",
    photo: "Photo",
    file: "Document PDF",
    hiddenPreview: "Message masqué",
    closedTag: "Conversation fermée",
    seeChantier: "Voir le chantier",
    // Devis dans le fil, comme sur le site (lot 96, F-263).
    quoteTitle: (numero: string) => `Devis ${numero.replace(/^DEVIS-/, "")}`,
    quoteDetail: (amount: string, date: string | null) =>
      date ? `${amount} TTC · à signer avant le ${date}` : `${amount} TTC`,
    quoteSigned: (amount: string) => `${amount} TTC · signé`,
    quoteOpen: "Lire et signer",
    quoteSee: "Voir le devis",
    conversation: (name: string) => `Conversation avec ${name}`,
    noMessages: (name: string) =>
      `Aucun message pour l'instant : écrivez à ${name} pour préparer votre chantier.`,
    read: "Lu",
    hidden: "Message masqué par l'équipe MENAO.",
    openPhoto: "Photo envoyée : l'ouvrir",
    openFile: "Document PDF : l'ouvrir",
    composerLabel: "Votre message",
    composerPlaceholder: "Écrivez votre message…",
    /** Carte « Messagerie avec … » du suivi côté artisan (maquette « Vue d'un chantier »). */
    card: {
      title: (name: string) => `Messagerie avec ${name}`,
      last: (ago: string) => `Dernier message ${ago}`,
      none: "Aucun message pour l'instant",
      unread: (n: number) => (n <= 1 ? "1 non lu" : `${n} non lus`),
      open: (name: string) => `Ouvrir la conversation avec ${name}`,
      placeholder: "Envoyer un message…",
      sent: "Message envoyé.",
    },
    send: "Envoyer",
    closed: "Conversation fermée : le chantier a été annulé ou le devis refusé.",
    // Bloquer une personne (F-344, ADR 0527), comme sur le site.
    block: {
      menu: "Options de la conversation",
      action: (name: string) => `Bloquer ${name}`,
      title: (name: string) => `Bloquer ${name} ?`,
      effects: {
        client: [
          "Vous ne pourrez plus vous écrire, dans aucune de vos conversations.",
          "Cet artisan ne vous sera plus proposé et ne recevra plus vos demandes.",
          "Le chantier continue : devis, paiements, rendez-vous et documents restent accessibles.",
          "Les appels téléphoniques ne sont pas bloqués.",
        ],
        artisan: [
          "Votre entreprise et ce client ne pourront plus s'écrire, dans aucune conversation.",
          "Ce client ne pourra plus vous envoyer de demande.",
          "Le chantier continue : devis, paiements, rendez-vous et documents restent accessibles.",
          "Les appels téléphoniques ne sont pas bloqués.",
        ],
      },
      confirm: "Bloquer",
      cancel: "Annuler",
      undo: "Débloquer",
      mine: (name: string) => `Vous avez bloqué ${name}.`,
      company: (name: string) => `Votre entreprise a bloqué ${name}.`,
      theirs: "Vous ne pouvez plus écrire dans cette conversation.",
      tag: "Bloqué",
    },
    report: "Signaler ce message",
    reportLabel: "Motif du signalement",
    reportHint:
      "Propos injurieux, demande de paiement hors MENAO, spam… L'équipe MENAO examinera le message.",
    reportSubmit: "Envoyer le signalement",
    reportCancel: "Annuler",
    reportSent: "Signalement envoyé à l'équipe MENAO. Merci.",
    attach: "Joindre des photos",
    // Pièce jointe en attente dans le champ, partie avec le texte (F-268, P2-10).
    attached: "Photo jointe, envoyée avec votre message",
    attachedMany: (n: number) => `${n} photos jointes, envoyées avec votre message`,
    removePhoto: (n: number) => `Retirer la photo ${n}`,
    attachedPdf: (name: string) => `${name}, envoyé avec votre message`,
    removeAttachment: "Retirer la pièce jointe",
    uploading: "Envoi de la pièce jointe…",
    // Plusieurs photos à la fois (F-491).
    uploadingMany: (done: number, total: number) => `Envoi : ${done} sur ${total}…`,
    attachLeft: (n: number) =>
      n <= 1
        ? "Une photo n'est pas partie : touchez « Envoyer » pour réessayer."
        : `${n} photos ne sont pas parties : touchez « Envoyer » pour réessayer.`,
    photosLeft: (n: number) =>
      n <= 1 ? "Une photo n'a pas pu être envoyée." : `${n} photos n'ont pas pu être envoyées.`,
    attachRefused: (n: number) =>
      n <= 1 ? "Une photo n'a pas pu être lue." : `${n} photos n'ont pas pu être lues.`,
    attachRetry: (n: number) => `Réessayer (${n})`,
    // Message affiché tout de suite, avant la réponse du serveur (ADR 0195).
    sending: "Envoi…",
    // Historique par pages et nouveaux messages (F-330).
    older: "Voir les messages précédents",
    olderLoading: "Chargement…",
    olderFailed: "Les messages précédents n'ont pas pu être chargés. Réessayez.",
    newBelow: "Nouveau message",
    // Message trouvé par la recherche (F-491).
    seeking: "Recherche du message…",
    seekMissing: "Ce message n'a pas été retrouvé. Remontez le fil pour le lire.",
    attachErrors: {
      too_large: "Fichier trop lourd : 10 Mo au plus.",
      invalid_type: "Format non pris en charge : photo JPEG ou PNG.",
      locked: "Cette conversation est fermée.",
      limit: "Nombre maximal de pièces jointes atteint pour ce chantier.",
      rate_limited: "Trop d'envois : réessayez dans un moment.",
      failed: "La pièce jointe n'a pas pu être envoyée. Réessayez.",
    },
    button: "Message",
    notFound: "Cette conversation est introuvable.",
    // Messagerie riche (F-331, ADR 0514), comme sur le site.
    voicePreview: "Message vocal",
    slotsPreview: "Créneaux de visite proposés",
    photosPreview: "Demande de photos",
    voice: {
      record: "Enregistrer un message vocal",
      recording: "Enregistrement…",
      stop: "Arrêter et envoyer",
      cancel: "Annuler l'enregistrement",
      play: "Écouter le message vocal",
      pause: "Mettre en pause",
      sending: "Envoi du vocal…",
      max: "2 min au plus",
      denied: "Le micro n'est pas autorisé. Autorisez-le dans les Réglages pour envoyer un vocal.",
      failed: "Le vocal n'a pas pu être envoyé. Réessayez.",
    },
    note: {
      label: (author: string | null) => (author ? `Note interne · ${author}` : "Note interne"),
      teamOnly: "Vue par l'équipe seulement",
      mode: "Note interne : vue par votre équipe seulement.",
      placeholder: "Note pour votre équipe…",
      leave: "Revenir au message",
      send: "Enregistrer la note",
    },
    actions: {
      open: "Actions",
      title: "Ajouter au fil",
      close: "Fermer",
      slots: "Rendez-vous",
      photos: "Demander des photos",
      quote: "Voir le devis",
      attach: "Photo ou fichier",
      address: "Adresse",
      note: "Note interne",
      addressText: (address: string) => `Adresse du chantier : ${address}`,
    },
    slots: {
      title: "Proposer des créneaux",
      hint: "Tirés de votre agenda. Touchez pour en retirer ou en ajouter (3 au plus).",
      loading: "Recherche de créneaux libres…",
      none: "Aucun créneau libre trouvé dans votre agenda.",
      send: (n: number) => (n <= 1 ? "Envoyer 1 créneau" : `Envoyer ${n} créneaux`),
      cardTitle: "Visite proposée",
      cardHintClient: "Choisissez le créneau qui vous arrange",
      cardHintArtisan: "En attente du choix du client",
      chosen: (slot: string) => `Visite fixée : ${slot}`,
      replaced: "Remplacée par une proposition plus récente",
      expired: "Ces créneaux sont passés",
      choose: (slot: string) => `Choisir ${slot}`,
      noneFits: "Aucun ne me va",
      noneFitsText: "Aucun de ces créneaux ne me convient, pouvez-vous m'en proposer d'autres ?",
    },
    photos: {
      title: "Demander des photos",
      label: "Ce que vous voulez voir",
      default: "Pouvez-vous m'envoyer 2 ou 3 photos, dont une de loin ?",
      send: "Envoyer la demande",
      cardTitle: "Photos demandées",
      reply: "Envoyer des photos",
    },
    templates: {
      open: "Réponses toutes faites",
      title: "Réponses toutes faites",
      manage: "Gérer",
      edit: (title: string) => `Retoucher « ${title} » avant d'envoyer`,
      hint: "Le prénom du client et la date de la visite se remplissent tout seuls.",
      manageTitle: "Gérer les réponses",
      manageHint:
        "Communes à toute l'entreprise. Écrivez {prénom} ou {date de visite} pour les remplir à l'envoi.",
      itemTitle: "Titre",
      itemBody: "Texte",
      add: "Nouvelle réponse",
      remove: (title: string) => `Supprimer « ${title} »`,
      save: "Enregistrer",
    },
    searchResults: "Dans les messages",
    searching: "Recherche dans les messages…",
    noMessageMatch: "Aucun message ne contient ces mots.",
    searchFailed: "La recherche n'a pas abouti. Vérifiez votre connexion, puis réessayez.",
    searchRetry: "Réessayer",
    searchCapped: (n: number) =>
      `Seuls les ${n} messages les plus récents sont montrés : précisez votre recherche.`,
  },
  /** Centre de notifications (F-41) : mêmes textes que les e-mails et que le site. */
  notificationCenter: {
    title: "Notifications",
    subtitle: "Les dernières nouvelles de vos demandes et de vos chantiers.",
    empty: "Aucune notification pour le moment.",
    error: "Vos notifications n'ont pas pu être chargées. Tirez vers le bas pour réessayer.",
    bell: (n: number) =>
      n === 0 ? "Notifications" : `Notifications : ${n} non lue${n > 1 ? "s" : ""}`,
    unread: "Non lue",
    /** Groupes de la liste (refonte « Nette », lot 13). */
    today: "Aujourd'hui",
    yesterday: "Hier",
    week: "Cette semaine",
    earlier: "Plus tôt",
    /** Liste par pages, comme le site (ADR 0441). */
    more: "Afficher les notifications plus anciennes",
    loadingMore: "Chargement…",
    moreError: "Impossible de charger la suite. Réessayez.",
    allShown: "Vous avez tout vu.",
    // Comme le site (F-270, ADR 0466) : lecture choisie, regroupement, actualités dans les e-mails.
    count: (n: number) => `${n} notifications`,
    markAllRead: "Tout marquer comme lu",
    expand: "Afficher le détail",
    collapse: "Masquer le détail",
    prefsTitle: "Mes e-mails",
    prefsIntro:
      "Devis, paiements, réception, litiges et avis reçus sont toujours envoyés. Le reste peut être désactivé ; tout reste visible ici.",
    activite: "Activité du chantier : nouvelles photos et nouveaux messages",
    rappels:
      "Rappels : rendez-vous de la veille, acompte à régler, avis à laisser, levée des réserves à confirmer, planning à mettre à jour",
    news: "Actualités et conseils de MENAO",
    save: "Enregistrer",
    saved: "Préférences enregistrées.",
    /** Récapitulatifs de l'artisan (F-234, ADR 0432) : patron et chefs d'équipe. */
    recapTitle: "Récapitulatifs",
    recapIntro:
      "Chaque soir, ce qui vous attend le lendemain. Le dimanche, votre semaine. Par notification et par e-mail.",
    recapSoir: "Chaque soir : ma journée du lendemain",
    recapSemaine: "Le dimanche : ma semaine",
    recapHeure: "Heure d'envoi",
    recapHour: (hour: number) => `${hour} h`,
    recapSave: "Enregistrer",
    recapSaved: "Récapitulatifs enregistrés.",
  },
  /** Tableau de bord de l'artisan (F-16) : mêmes textes que l'espace pro du site. */
  /** Exemples de l'espace pro (ADR 0184), comme sur le site : données fictives, lecture seule. */
  proExamples: {
    badge: "Exemple",
    banner: {
      title: "Données d'exemple",
      text: "Les demandes, chantiers et clients de cet espace sont fictifs : rien n'est envoyé et les boutons sont désactivés.",
      quit: "Quitter",
      more: "En savoir plus",
    },
    locked: "Exemple : les boutons sont désactivés.",
    inSpace: {
      text: "Voici des exemples pour découvrir votre espace. Ils disparaissent dès votre première demande.",
      hide: "Masquer les exemples",
      hideError: "Les exemples n'ont pas pu être masqués. Réessayez.",
    },
    dashboardCard: {
      title: "Découvrez votre espace avec des exemples",
      text: "Des demandes, un rendez-vous, un devis et un chantier en cours, pour voir comment tout fonctionne.",
      open: "Voir les exemples",
    },
    dossierCard: {
      title: "Découvrez votre futur espace",
      text: "Parcourez votre espace avec des demandes et des chantiers d'exemple, en attendant de recevoir les vôtres.",
      open: "Découvrir mon espace",
    },
  },
  proDashboard: {
    /** Accueil d'un ouvrier (ADR 0241) : ses rendez-vous et ses chantiers, sans montants. */
    worker: {
      chantiers: "Mes chantiers",
      open: "Voir mes chantiers",
      empty:
        "Aucun chantier ne vous est attribué pour l'instant. Votre patron ou votre chef d'équipe vous l'attribue depuis la fiche du chantier.",
    },
    title: "Tableau de bord",
    /** Activité de l'artisan (ADR 0185), comme sur le site. */
    activity: {
      revenue: {
        title: "Chiffre d'affaires",
        previousYear: "Année précédente",
        nextYear: "Année suivante",
        year: (year: number) => `Encaissé en ${year}`,
        collected: (year: number, amount: string) => `Encaissé en ${year} : ${amount}`,
        upcoming: "À venir",
        upcomingHint: "Reste à payer sur vos devis signés",
        toCollect: "À recevoir",
        toCollectHint: "Soldes des chantiers réceptionnés",
        bar: (month: string, amount: string) => `${month} : ${amount}`,
        empty: (year: number) => `Aucun paiement reçu en ${year}.`,
        note: "Acomptes et soldes payés par vos clients, versés directement sur votre compte.",
      },
      quotes: {
        title: "Devis en attente",
        summary: (count: number, total: string) =>
          count === 1 ? `1 devis · ${total}` : `${count} devis · ${total}`,
        sentOn: (day: string) => `Envoyé le ${day}`,
        empty: "Aucun devis en attente de réponse.",
        signRate: "Taux de signature (6 mois)",
        average: "Devis signé moyen",
        all: "Voir tous mes devis",
      },
      inProgress: {
        title: "Chantiers en cours",
        paid: (paid: string, total: string) => `${paid} payés sur ${total}`,
        empty: "Aucun chantier en cours.",
      },
      receivables: {
        title: "Soldes à recevoir",
        hint: "Chantiers réceptionnés dont le solde n'est pas encore payé.",
        empty: "Aucun solde en attente.",
      },
    },
    /** Artisan sans photo de profil : invitation à en ajouter une (aucun chiffre avancé). */
    photo: {
      title: "Une photo rassure vos futurs clients",
      text: "Ajoutez votre photo de profil : vos clients sauront qui viendra chez eux.",
      sending: "Envoi de la photo…",
      choose: "Votre photo de profil",
    },
    greeting: (firstName: string | null) => (firstName ? `Bonjour ${firstName}` : "Bonjour"),
    money: "Argent",
    // Accueil « À faire maintenant » (ADR 0130).
    todoTitle: "À faire maintenant",
    allDone: "Tout est à jour",
    allDoneHint: "Aucune action en attente. Les nouvelles demandes apparaîtront ici.",
    todo: {
      demande: "Nouvelle demande",
      visite: (time: string) => `Visite à ${time}`,
      demarrage: (time: string) => `Démarrage à ${time}`,
      devis: "Devis à envoyer",
      documents: "À renouveler",
      urssaf: "Attestation URSSAF ou MSA",
      urssafHint: "Désormais demandée à tous les artisans MENAO.",
      paiements: "Activez vos paiements",
      paiementsHint: "Pour recevoir l'argent de vos chantiers.",
      avis: (n: number) => (n === 1 ? "1 avis à répondre" : `${n} avis à répondre`),
      avisHint: "Une réponse rassure vos futurs clients.",
      cadeau: "Votre cadeau de bienvenue",
      cadeauHint: "Offert grâce à votre parrain : t-shirt ou casquette MENAO.",
    },
    agenda: "Agenda",
    account: "Mon compte",
    error: "Votre tableau de bord n'a pas pu être chargé. Tirez vers le bas pour réessayer.",
    suspended: "Votre compte est suspendu. Contactez l'équipe MENAO.",
    urssafMissing:
      "Ajoutez votre attestation de vigilance URSSAF (ou MSA au régime agricole) : elle est désormais demandée à tous les artisans MENAO.",
    urssafAdd: "Ajouter mon attestation URSSAF ou MSA",
    // Documents à renouveler (F-51), comme le tableau de bord du site (ADR 0123).
    toRenew: (documents: string) => `Pensez à renouveler : ${documents}.`,
    renew: "Renouveler",
    radiated: (motif: string | null) =>
      `Votre compte a été radié du réseau MENAO${motif ? ` : ${motif}` : ""}. Votre profil n'apparaît plus. Vous gardez l'accès à vos chantiers en cours et à vos factures.`,
    awaitingQuote: "En attente de devis",
    clients: (n: number) => (n <= 1 ? `${n} client` : `${n} clients`),
    revenue: "Encaissé ce mois",
    trend: {
      hausse: (percent: number, month: string) =>
        `+${percent}\u00a0% par rapport à la même période en ${month}`,
      baisse: (percent: number, month: string) =>
        `−${percent}\u00a0% par rapport à la même période en ${month}`,
      stable: (month: string) => `Stable par rapport à la même période en ${month}`,
      nouveau: (amount: string, month: string) =>
        `+${amount} par rapport à la même période en ${month}`,
    },
    responseTime: "Temps de réponse",
    responseDetail: (n: number) =>
      n === 1 ? "Sur 1 demande, 6 derniers mois" : `Moyenne sur ${n} demandes, 6 derniers mois`,
    noResponse: "Pas encore de réponse sur 6 mois",
    latestRequests: "Dernières demandes de devis",
    noRequests: "Aucune nouvelle demande pour le moment.",
    allRequests: "Toutes mes demandes",
    seeAll: "Tout voir",
    shortcuts: "Raccourcis",
    // Visibilité (ADR 0124) : sans parler d'abonnement ni de prix (règles d'Apple, règle 10).
    visible: "Votre profil est visible des particuliers : vous recevez leurs demandes.",
    hiddenTitle: "Votre profil n'est pas encore visible des particuliers",
    hiddenPayments: "Activez vos paiements pour recevoir l'argent de vos chantiers.",
    hiddenSignup:
      "Votre inscription n'est pas encore finalisée : l'équipe MENAO vous a envoyé la marche à suivre par e-mail.",
    activatePayments: "Activer mes paiements",
    toAnswer: (n: number) => `${n} à répondre`,
  },
  /** Demandes reçues par l'artisan (F-16, F-17) : mêmes textes que l'espace pro du site. */
  proRequests: {
    // Titre court : il tient sur une ligne à côté des bulles de l'en-tête.
    title: "Demandes",
    // Onglet « Demandes » (ADR 0130), refonte « Nette » (lot 3) : chiffres puis deux groupes.
    openTitle: "À traiter",
    // En tête et en bas de Chantiers (F-456).
    newTitle: "Nouvelles demandes",
    allTitle: "Toutes les demandes",
    doneTitle: "Déjà traitées",
    doneSearch: "Rechercher dans ces demandes",
    doneNoMatch: "Aucune demande ne correspond.",
    toAnswer: "pour répondre",
    swipeHint: "Glissez une demande vers la gauche pour proposer un rendez-vous.",
    from: (name: string, date: string) => `${name} · reçue le ${date}`,
    empty:
      "Vous n'avez pas encore reçu de demande. Elles apparaîtront ici dès qu'un particulier vous contactera.",
    error: "Vos demandes n'ont pas pu être chargées. Tirez vers le bas pour réessayer.",
    startWish: (date: string) => `Début souhaité le ${date}`,
    startAsap: "Début dès que possible",
    startUnknown: "Date de début inconnue",
    received: (date: string) => `Reçue le ${date}`,
    urgent: "Urgent",
    timeLeft: (h: number, m: number) => `${h} h ${String(m).padStart(2, "0")} pour répondre`,
    status: {
      envoyee: "À traiter",
      acceptee: "Acceptée",
      refusee: "Refusée",
      expiree: "Expirée",
      annulee: "Annulée",
      a_verifier: "En vérification",
    },
    client: "Client",
    contactAfter:
      "Ses coordonnées et l'adresse exacte s'affichent dès que vous fixez le rendez-vous.",
    // Numéro confirmé par un code SMS (lot 117, ADR 0501).
    phoneVerified: "Numéro vérifié",
    callbackAsap: "À contacter dès que possible",
    callbackRange: (from: string, to: string) => `À contacter de préférence entre ${from} et ${to}`,
    address: "Adresse",
    openMap: "Ouvrir la carte",
    // Zone élargie (ADR 0165).
    outsideZone:
      "Un peu hors de votre zone habituelle : le client n'avait plus d'artisan disponible plus près. Vous pouvez décliner sans pénalité (motif « Hors zone »).",
    description: "Description du chantier",
    // Demande reformulée par l'IA et budget approximatif (ADR 0163).
    briefNote:
      "Résumé rédigé par l'IA de MENAO à partir de la demande du client : vérifiez les détails avec lui.",
    budget: (label: string) => `Budget : ${label}`,
    // Chantier à plusieurs métiers (ADR 0167).
    otherTrades: (labels: string) =>
      `Ce chantier prévoit aussi : ${labels}. Chaque artisan établit son propre devis.`,
    message: "Message personnalisé",
    date: "Date de début souhaitée",
    dateAsap: "Dès que possible",
    dateUnknown: "Date inconnue",
    photo: (i: number) => `Photo ${i} du chantier : l'ouvrir`,
    fixAppointment: "Fixer un rendez-vous",
    refuse: "Refuser la demande",
    refusalLegend: "Pour quelle raison souhaitez-vous refuser cette demande ?",
    // Écran « Nette » du refus (lot 10) : la question en grand titre.
    refuseQuestion: "Pourquoi refuser ?",
    refusalDetail: "Précisez la raison",
    confirmRefuse: "Refuser la demande",
    // Taille de chantiers (F-334) : motifs sans pénalité, rappel de la fourchette.
    refusalNoPenalty: "Sans pénalité. Votre réponse aide MENAO à mieux trier les demandes.",
    rangeStartsAt: (min: string) => `Votre fourchette commence à ${min}.`,
    rangeEndsAt: (max: string) => `Votre fourchette s'arrête à ${max}.`,
    rangeUnlimited: "Votre fourchette est sans limite.",
    rangeEdit: "La modifier",
    rangeEditLabel: "Modifier ma taille de chantiers",
    reasons: {
      trop_petit: "Trop petit pour moi",
      trop_gros: "Trop gros pour moi",
      planning_complet: "Planning complet",
      hors_expertise: "Hors de mon domaine d'expertise",
      hors_zone: "Hors de ma zone d'intervention",
      autre: "Autre",
    },
    notFound: "Cette demande est introuvable.",
    // Taille estimée de la demande (F-334, ADR 0517), jamais montrée au particulier.
    size: {
      classes: {
        depannage: "Dépannage",
        petits_travaux: "Petits travaux",
        renovation: "Rénovation",
        gros_chantier: "Gros chantier",
      },
      headline: (sizeClass: string, range: string) => `${sizeClass} · ${range}`,
      range: (min: string, max: string) => `${min} à ${max}`,
      rangeFrom: (min: string) => `À partir de ${min}`,
      basedOn: (what: string) => `D'après : ${what}.`,
      basis: {
        budget: "le budget indiqué par le client",
        ia: "la description du client",
        type_travaux: "le type de travaux demandé",
      } as Record<string, string>,
      notQuote: "Ce n'est pas un devis.",
      inRange: "Dans votre fourchette",
      confidence: {
        haute: "Confiance : bonne",
        moyenne: "Confiance : moyenne",
        faible: "Confiance : faible",
      },
      budget: (label: string) => `Budget indiqué : ${label}`,
      budgets: {
        moins_1000: "moins de 1\u00a0000\u00a0€",
        "1000_5000": "1\u00a0000 à 5\u00a0000\u00a0€",
        "5000_15000": "5\u00a0000 à 15\u00a0000\u00a0€",
        "15000_50000": "15\u00a0000 à 50\u00a0000\u00a0€",
        plus_50000: "plus de 50\u00a0000\u00a0€",
      },
      budgetFirst: "Le budget du client passe toujours avant l'estimation.",
      units: { m2: "m²", ml: "m", unite: "" } as Record<string, string>,
    },
    // Fiche « Nette » d'une demande (F-92).
    detailTitle: "Demande",
    receivedOn: (date: string) => `reçue le ${date}`,
    messageForYou: "Son message pour vous",
    refuseShort: "Refuser",
  },
  /** Onglet Demandes « vivant » (lot 101, F-245, ADR 0443) : liste, fiche et créneaux proposés. */
  proLiveRequests: {
    subtitle: "Les particuliers qui vous ont choisi : répondez sous 72 heures.",
    answerTime: (time: string) => `Vous répondez en ${time} en moyenne.`,
    doneCount: (n: number) => (n > 1 ? `${n} demandes` : "1 demande"),
    toAnswer: "pour répondre",
    see: "Voir la demande",
    newTag: "Nouvelle",
    distance: (km: number) => `${km}\u00a0km`,
    budgetLabel: (label: string) => `Budget : ${label}`,
    receivedAgo: (ago: string) => `reçue ${ago}`,
    writes: (name: string | null) => `${name ?? "Le client"} vous écrit`,
    quoted: (text: string) => `«\u00a0${text}\u00a0»`,
    /** Quatre repères sous le titre d'une demande. */
    facts: { where: "Où", budget: "Budget", when: "Quand", what: "Quoi" },
    whereNear: (city: string, km: number) => `${city}, à ${km}\u00a0km`,
    unknown: "Non précisé",
    briefTitle: "Le résumé de MENAO",
    sizeTitle: "Taille estimée",
    homeLine: (type: string, m2: number | null) =>
      m2 ? `${type} de ${m2.toLocaleString("fr-FR")}\u00a0m²` : type,
    homeEmpty: "Pièce, surface, travaux",
    expertiseShort: "MENAO trouve l'artisan",
    /** Le logement et les travaux en détail (F-237). */
    detail: {
      lieu: "Logement",
      surface: "Surface",
      rooms: "Pièce",
      trade: "Métier",
      works: "Travaux",
      year: "Construit en",
      heating: "Chauffage",
      status: "Le client est",
      budget: "Budget",
      start: "Début souhaité",
    },
    homeTitle: "Son logement",
    propose: (n: number) => `Proposer ${n} créneaux`,
    proposeOther: "Proposer d'autres créneaux",
    sheet: {
      title: "Proposez un passage",
      close: "Fermer",
      lead: (name: string | null) =>
        `Vos créneaux libres, pris dans votre agenda. ${name ?? "Votre client"} choisit celui qui lui convient : le rendez-vous est fixé aussitôt.`,
      range: (from: string, to: string) => `${from} – ${to}`,
      submit: (n: number, name: string | null) =>
        name ? `Proposer ${n} créneaux à ${name}` : `Proposer ${n} créneaux`,
      call: (name: string | null) => (name ? `Appeler ${name} plutôt` : "Appeler plutôt"),
      otherDate: "Fixer une autre date",
      slotLabel: (day: string, range: string, checked: boolean) =>
        `${day}, ${range}${checked ? ", choisi" : ""}`,
    },
  },
  /** Rendez-vous fixé par l'artisan (F-17) : mêmes textes et mêmes contrôles que le site. */
  proAppointment: {
    // Photos de la visite, visibles du client (F-270, ADR 0466).
    visitPhotos: "Photos de la visite",
    visitPhotosHint: "Votre client les retrouve dans le suivi de son projet.",
    addVisitPhotos: "Ajouter des photos de la visite",
    visitPhotosAdded: (n: number) =>
      n <= 1 ? "Photo de la visite ajoutée." : `${n} photos de la visite ajoutées.`,
    // Visite encore à venir après l'envoi du devis (F-270) : l'artisan peut l'annuler.
    cancelVisit: "Annuler la visite",
    cancelVisitTitle: "Annuler la visite ?",
    cancelVisitText: "Votre client est prévenu par e-mail. Votre devis reste valable.",
    cancelVisitConfirm: "Oui, annuler la visite",
    cancelVisitKeep: "Garder la visite",
    visitCancelled: "Visite annulée.",
    // Accepter en un toucher (ADR 0222) : créneaux proposés au client, qui en choisit un.
    propose: "Proposer des créneaux",
    proposeTitle: (name: string | null) =>
      name ? `Proposer des créneaux à ${name}` : "Proposer des créneaux",
    proposeHint:
      "Votre client choisit l'un de ces créneaux : le rendez-vous est fixé aussitôt, et vos coordonnées sont échangées.",
    proposeLegend: "Vos créneaux libres",
    proposeCount: (n: number) =>
      n < 2 ? "Choisissez 2 ou 3 créneaux." : `${n} créneaux seront proposés.`,
    proposeSubmit: "Proposer ces créneaux",
    proposeNone: "Aucun créneau libre trouvé dans votre agenda : fixez directement un rendez-vous.",
    proposeErrors: {
      nombre: "Choisissez 2 ou 3 créneaux différents.",
      passe: "Proposez des créneaux à venir, au moins une heure plus tard.",
      trop_loin: "Les créneaux doivent être dans les 6 prochains mois.",
    },
    proposedTitle: "Créneaux déjà proposés",
    proposedWaiting: "En attente du choix de votre client. Vous pouvez en proposer d'autres.",
    // Écrans d'action « Nette » (lot 10) : titres courts de la barre du haut.
    bar: "Rendez-vous",
    cancelBar: "Annulation",
    notesBar: "Notes",
    notesField: "Vos notes",
    title: (name: string | null) =>
      name ? `Fixer un rendez-vous avec ${name}` : "Fixer un rendez-vous",
    date: "Date du rendez-vous",
    time: "Heure d'arrivée estimée",
    pickDate: "Choisir la date",
    pickTime: "Choisir l'heure",
    dateWeb: "Date (AAAA-MM-JJ)",
    timeWeb: "Heure (HH:MM)",
    summary: (day: string, time: string) => `Le ${day} à ${time}`,
    submit: "Envoyer le rendez-vous",
    hint: "Le client voit la date dans son espace et vos coordonnées lui sont communiquées.",
    /** Agenda (F-44) : créneaux libres proposés et avertissements, comme sur le site. */
    suggestions: "Créneaux libres",
    suggestionsHint: "D'après vos horaires et votre agenda.",
    suggestion: (day: string, time: string) =>
      `${day.charAt(0).toUpperCase()}${day.slice(1)} à ${time}`,
    warnings: {
      absence: "Vous êtes absent ce jour-là.",
      hors_horaires: "En dehors de vos horaires de travail.",
      conflit: (what: string) => `Déjà prévu à ce moment : ${what}.`,
    },
    errors: {
      passe: "Choisissez une date et une heure à venir.",
      trop_loin: "Le rendez-vous doit avoir lieu dans les 6 prochains mois.",
    },
    reschedule: "Modifier",
    rescheduleTitle: "Modifier le rendez-vous",
    rescheduleSubmit: "Enregistrer la nouvelle date",
    notes: "Notes privées",
    addNotes: "Ajouter des notes",
    editNotes: "Modifier mes notes",
    notesHint: "Visibles par vous seul : code d'accès, matériel à prévoir…",
    saveNotes: "Enregistrer les notes",
    cancel: "Annuler le chantier",
    cancelTitle: "Annuler le chantier",
    cancelIntro:
      "Le client sera informé de l'annulation et pourra contacter un autre artisan. Cette action est définitive.",
    // Motif de l'annulation (ADR 0145) : pour l'équipe, jamais montré au client.
    cancelCauseLegend: "Pourquoi annulez-vous ?",
    cancelCauses: {
      client_injoignable: "Je n'arrive pas à joindre le client",
      client_absent: "Le client n'était pas là au rendez-vous",
      fausse_demande: "La demande n'est pas sérieuse",
      autre: "Autre raison",
    } as Record<"client_injoignable" | "client_absent" | "fausse_demande" | "autre", string>,
    cancelCauseHint: "Votre réponse reste entre vous et l'équipe MENAO : le client ne la voit pas.",
    cancelReason: "Message pour le client (facultatif)",
    cancelConfirm: "Annuler le chantier",
    cancelled: (date: string) => `Chantier annulé le ${date}.`,
    // Bandeau de la vue d'un rendez-vous planifié (maquette « Vue d'un rendez-vous »).
    bandTitle: "Informations du rendez-vous",
    place: "Lieu du rendez-vous",
    reminder: "Rappel du chantier",
  },
  /** Préparation et envoi du devis par l'artisan (F-19 à F-21) : mêmes textes que le site. */
  // Brouillon de devis prêt dès l'acceptation (F-235, ADR 0433), maquette du lot 94. Pas de lien
  // vers les formules dans l'application (CLAUDE.md règle 10).
  proQuoteDraft: {
    readyTitle: "Votre devis est prêt",
    priced: (n: number) =>
      n > 1 ? `${n} lignes chiffrées avec vos prix` : `${n} ligne chiffrée avec vos prix`,
    toPrice: (n: number) => (n > 1 ? `${n} lignes à chiffrer` : "1 ligne à chiffrer"),
    estimated: (n: number) =>
      n > 1 ? `${n} quantités à mesurer sur place` : "1 quantité à mesurer sur place",
    total: "Total provisoire",
    totalHt: (amount: string) => `${amount} HT`,
    review: "Relire le brouillon",
    banner: "Préparé par MENAO. Chaque ligne reste « À vérifier » jusqu'à ce que vous la relisiez.",
    clear: "Tout effacer",
    clearTitle: "Effacer le brouillon ?",
    clearText: "Les lignes préparées par MENAO seront retirées du devis.",
    cancel: "Annuler",
    pending: (n: number) =>
      n > 1
        ? `MENAO a préparé ${n} lignes d'après la demande, avec vos prix.`
        : "MENAO a préparé 1 ligne d'après la demande, avec vos prix.",
    pendingAdd: "Ajouter au devis",
    pendingDiscard: "Écarter",
    sources: {
      bibliotheque: "Votre bibliothèque",
      devis: "Vos anciens devis",
      menao: "Bibliothèque MENAO",
      reglages: "Vos réglages",
      estime: "Prix estimé",
      a_chiffrer: "À chiffrer",
    } satisfies Record<DraftSource, string>,
    estimatedShort: "estimée",
    blocked: (n: number) =>
      n > 1
        ? `${n} lignes à 0 €. Chiffrez-les ou retirez-les : l'envoi reste bloqué tant qu'une ligne est à 0 €.`
        : "1 ligne à 0 €. Chiffrez-la ou retirez-la : l'envoi reste bloqué tant qu'une ligne est à 0 €.",
    // F-265 (point 37) : ce que veut dire « À vérifier », et tout valider d'un coup.
    reviewHint: (n: number) =>
      `${n > 1 ? `${n} lignes « À vérifier » : relisez-les` : "1 ligne « À vérifier » : relisez-la"}, puis validez. « À vérifier » ne bloque pas l'envoi, seule une ligne à 0 € le bloque.`,
    validateAll: "Tout valider",
    // Relecture une par une (F-377) : d'où vient la ligne, avec les mots du site.
    oneByOne: "Relire une par une",
    position: (n: number, total: number) => `${n} sur ${total}`,
    skip: "Passer",
    accept: "Valider",
    originRequest: (extract: string) => `La demande : « ${extract} »`,
    originQuantity: (quantity: string, note: string | null) =>
      `Quantité estimée : ${quantity}.${note ? ` ${note.trim().replace(/\.$/, "")}.` : ""} À mesurer pendant la visite.`,
    originPrice: {
      bibliotheque: (ref: string, price: string) =>
        `Prix : votre ouvrage « ${ref} », ${price}, dans votre bibliothèque.`,
      devis: (ref: string, price: string) =>
        `Prix : le dernier que vous avez donné pour « ${ref} », ${price}, dans vos anciens devis.`,
      menao: (ref: string, price: string) =>
        `Prix : l'ouvrage MENAO « ${ref} », ${price}, chiffré avec votre prix de l'heure et votre coefficient.`,
      reglages: (_ref: string, price: string) =>
        `Prix : ${price}, ligne ajoutée à chaque brouillon dans vos réglages de devis.`,
      estime: (ref: string, price: string) =>
        `Prix estimé : ${ref}, soit ${price}, avec votre prix de l'heure et votre coefficient.`,
    },
    originAdded: "Ligne proposée : vous ne l'avez pas demandée. Gardez-la, ou retirez-la.",
    originNoPrice: "Prix : MENAO ne le connaît pas. Indiquez le vôtre, ou retirez la ligne.",
    pricePer: (price: string, unit: string) => `${price} ${unit}`,
    perUnit: {
      u: "l'unité",
      h: "l'heure",
      jour: "le jour",
      m: "le mètre",
      ml: "le mètre linéaire",
      m2: "le m²",
      m3: "le m³",
      kg: "le kilo",
      l: "le litre",
      forfait: "le forfait",
    } as Record<string, string>,
  },
  proQuote: {
    // Bibliothèque d'ouvrages et marge dans le devis (ADR 0294) : pour l'artisan seul.
    library: {
      heading: "Votre bibliothèque",
      detailed: "détaillé",
      suppliesSuffix: "(fournitures)",
      laborSuffix: "(main d'œuvre)",
      marginTitle: "Votre marge",
      private: "Vous seul",
      none: "Ajoutez des ouvrages de votre bibliothèque pour voir votre marge.",
      loss: "Vendu à perte",
      lineMargin: (rate: string) => `Marge ${rate}`,
      withoutCost: (n: number) => (n > 1 ? `${n} lignes sans coût.` : "1 ligne sans coût."),
      withoutCostShort: (n: number) =>
        n > 1 ? `${n}\u00a0lignes sans\u00a0coût` : "1\u00a0ligne sans\u00a0coût",
      missingCost: (n: number) =>
        n > 1 ? `Ajoutez le coût de ${n} lignes` : "Ajoutez le coût de la ligne",
      counted: (counted: number, total: number) =>
        `Calculée sur ${counted} ligne${counted > 1 ? "s" : ""} sur ${total}.`,
      belowShort: (threshold: string) => `sous votre seuil ${deMot(threshold)}`,
      gaugeLabel: (max: string) => `Votre marge sur l'échelle de 0 à ${max}`,
      gaugeThreshold: (rate: string) => `votre seuil : ${rate}`,
      privacy: "Le client ne voit ni vos coûts ni votre marge.",
      addCost: "Ajouter leur coût",
      cost: "Votre coût unitaire (€)",
      below: (rate: string, threshold: string) =>
        `Ce devis vous laisse ${rate} de marge, sous votre seuil ${deMot(threshold)}. L'envoi reste possible : vous décidez.`,
    },
    title: "Envoyer un devis",
    create: "Créer un devis",
    resume: "Reprendre le devis",
    edit: "Modifier le devis",
    statusSaved: "Enregistré",
    save: "Enregistrer",
    generate: "Voir le devis",
    visit: (day: string, time: string) => `visite du ${day} à ${time}`,
    lines: "Lignes du devis",
    lineCount: (n: number) => (n <= 1 ? `${n} ligne` : `${n} lignes`),
    emptyLines: "Votre devis est vide. Dictez vos lignes, MENAO les écrit.",
    barTitle: "Devis",
    /** « Ajouter » (F-455, ADR 0616) : les mots du site. */
    add: {
      title: "Ajouter",
      dictate: "Dicter les lignes",
      works: "Mes ouvrages",
      byHand: "À la main",
      more: "Partie, option, remise, note…",
      section: "Partie",
      addSection: "Ajouter une partie",
      createSection: "Créer la partie",
      addToSection: (name: string) => `Ajouter une ligne dans ${name}`,
      option: "Option",
      addOption: "Ajouter une option",
      extras: { discount: "Remise", note: "Note", retention: "Retenue de garantie" },
      templates: "Ancien devis",
      withAssistant: (name: string) => `Avec ${name}`,
    },
    /** Rappel tant qu'il n'y a pas de logo sur les documents (ADR 0300). */
    logo: { title: "Votre logo", missing: "Pas encore ajouté" },
    // Mes ouvrages (F-377) : la liste où piocher, les plus utilisés d'abord.
    articles: {
      search: "Rechercher un ouvrage",
      sources: "Où piocher",
      inQuotes: (n: number) => `Dans ${n} de vos devis`,
      empty: "Aucun ouvrage pour l'instant. Ils arrivent avec vos devis.",
      add: (designation: string) => `Ajouter « ${designation} »`,
      remove: (designation: string) => `Retirer « ${designation} »`,
      quantity: (designation: string) => `Quantité de « ${designation} »`,
      submit: (n: number) => (n > 1 ? `Ajouter ${n} ouvrages au devis` : "Ajouter au devis"),
      added: (n: number) => (n > 1 ? `${n} lignes ajoutées.` : "1 ligne ajoutée."),
    },
    lineAmount: (quantity: string, price: string) => `${quantity} × ${price} HT`,
    ht: "HT",
    totalsTitle: "Totaux",
    totalDetail: (ht: string, vat: string) => `${ht} HT · TVA ${vat}`,
    vatLine: (rate: string) => `TVA ${rate}`,
    depositLine: (percent: number) => `Acompte ${percent} % à la signature`,
    addLine: "Ajout d'une ligne",
    editLine: "Modification de la ligne",
    lineType: "Type de ligne",
    types: { materiel: "Matériel", main_oeuvre: "Main d'œuvre", autre: "Autre" },
    designation: "Désignation",
    noResult: "Aucun ouvrage de vos devis ne correspond.",
    description: "Description (optionnel)",
    quantity: "Quantité",
    unit: "Unité",
    units: {
      u: "Unités (u)",
      h: "Heures (h)",
      jour: "Jours",
      m: "Mètres (m)",
      ml: "Mètres linéaires (ml)",
      m2: "Mètres carrés (m²)",
      m3: "Mètres cubes (m³)",
      kg: "Kilogrammes (kg)",
      l: "Litres (l)",
      forfait: "Forfait",
    },
    /** Unité après la quantité, sur la carte d'une ligne (« 3 h », « 1 forfait »). */
    unitsShort: {
      u: "u",
      h: "h",
      jour: "jour",
      m: "m",
      ml: "ml",
      m2: "m²",
      m3: "m³",
      kg: "kg",
      l: "l",
      forfait: "forfait",
    },
    unitPrice: "Prix unitaire HT (€)",
    hourlyRate: "Taux horaire HT (€)",
    price: "Prix HT (€)",
    totalHt: "Total HT",
    vat: "TVA",
    totalTtc: "Total TTC",
    none: "-- €",
    vatExempt: "TVA non applicable, art. 293 B du CGI",
    vatHint:
      "Taux réduits (5,5 % et 10 %) : travaux dans un logement achevé depuis plus de 2 ans, sous conditions.",
    validate: "Valider la ligne",
    nextLine: "Ligne suivante",
    cancelLine: "Annuler",
    details: "Plus de détails",
    less: "Une unité de moins",
    more: "Une unité de plus",
    /** Touches de calcul de la quantité (« 4,2 × 2,5 »), lues par VoiceOver. */
    keys: { "×": "fois", "+": "plus", "−": "moins", "÷": "divisé par" } as Record<string, string>,
    editAction: (designation: string) => `Modifier « ${designation} »`,
    duplicate: "Dupliquer",
    duplicated: "Ligne dupliquée.",
    removed: (designation: string) => `Ligne supprimée : ${designation}`,
    removeConfirm: "Supprimer",
    undo: "Annuler",
    toReview: "À vérifier",
    leaveTitle: "Quitter sans enregistrer ?",
    leaveText: "Vos dernières modifications du devis ne sont pas enregistrées.",
    stay: "Rester",
    leave: "Quitter",
    steps: {
      label: "Étapes de l'envoi du devis",
      lines: "Lignes",
      preview: "Aperçu",
      send: "Envoi",
    },
    preview: {
      ready: "Votre devis est prêt !",
      check: (firstName: string | null) =>
        firstName
          ? `Vérifiez une dernière fois votre devis avant de l'envoyer à ${firstName}.`
          : "Vérifiez une dernière fois votre devis avant de l'envoyer.",
      toSend: "Continuer vers l'envoi",
      pdf: "Télécharger le PDF",
    },
    dictation: {
      title: "Dictez votre devis",
      example:
        "Dites par exemple : « 4 prises de courant Legrand Céliane à 22,50 euros et 3 heures de pose à 55 euros de l'heure ».",
      transcriptLabel: "Texte de la dictée",
      placeholder: "Ce que vous dicterez s'affichera ici…",
      /** Enregistreur de la maquette « Dictez votre devis », comme sur le site. */
      record: "Dicter",
      resume: "Reprendre la dictée",
      pause: "Mettre en pause",
      discard: "Effacer la dictée",
      timer: (seconds: number, max: number) =>
        `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} / ${Math.floor(max / 60)}:${String(max % 60).padStart(2, "0")}`,
      recording: "Enregistrement…",
      transcribing: "Transcription…",
      quiet: "On ne vous entend pas : rapprochez-vous du micro ou vérifiez qu'il n'est pas coupé.",
      save: "Sauvegarder cet enregistrement",
      saved: "Enregistrement sauvegardé.",
      generating: "Génération des lignes…",
      errors: {
        denied:
          "Le micro n'est pas autorisé. Autorisez-le dans les réglages du téléphone pour dicter.",
        limit: "Dictée limitée à 2 minutes.",
        silent: "Aucun son capté : vérifiez que le micro n'est pas coupé, puis réessayez.",
        session: "La transcription a échoué. Réessayez ou écrivez le texte.",
        failed: "La transcription a échoué. Réessayez ou écrivez le texte.",
        rate_limited: "Trop de dictées en peu de temps. Réessayez dans une heure.",
      },
      generate: "Générer les lignes",
      generated: (n: number) =>
        n <= 1 ? "1 ligne ajoutée : vérifiez-la." : `${n} lignes ajoutées : vérifiez-les.`,
      // F-265 : la dictée peut modifier une ligne du devis au lieu d'en ajouter une.
      applied: (added: number, updated: number, toPrice: number) =>
        [
          added > 0 ? (added > 1 ? `${added} lignes ajoutées` : "1 ligne ajoutée") : "",
          updated > 0 ? (updated > 1 ? `${updated} lignes modifiées` : "1 ligne modifiée") : "",
        ]
          .filter(Boolean)
          .join(", ") + (toPrice > 0 ? `. ${toPrice} prix à compléter.` : "."),
      close: "Fermer la dictée",
      rateLimited: "Trop de dictées en peu de temps. Réessayez dans une heure.",
      empty:
        "Aucune ligne n'a pu être tirée de la dictée. Citez les fournitures, les quantités et les prix.",
      unavailable: "La génération des lignes a échoué. Réessayez dans un instant.",
      // Dictée multilingue (F-292, ADR 0485), comme sur le site.
      language: {
        label: "Langue de la dictée",
        auto: "Automatique",
        hint: "Parlez dans votre langue : le devis reste en français.",
        saveFailed: "La langue n'a pas pu être enregistrée. Réessayez.",
        names: {
          fr: "Français",
          pt: "Português",
          es: "Español",
          it: "Italiano",
          en: "English",
          de: "Deutsch",
          nl: "Nederlands",
        } as Record<string, string>,
        detected: {
          fr: "français",
          pt: "portugais",
          es: "espagnol",
          it: "italien",
          en: "anglais",
          de: "allemand",
          nl: "néerlandais",
          ro: "roumain",
          pl: "polonais",
          tr: "turc",
          ar: "arabe",
        } as Record<string, string>,
      },
      review: {
        title: (n: number) => (n <= 1 ? "1 changement proposé" : `${n} changements proposés`),
        said: (language: string | null) =>
          language ? `Ce que vous avez dit · ${language}` : "Ce que vous avez dit",
        understood: "Compris en français",
        added: "Nouveau",
        updated: "Modifié",
        removed: "Retiré",
        libraryPrice: "Prix de vos ouvrages",
        quotePrice: "Prix de vos devis",
        menaoPrice: "Bibliothèque MENAO",
        menaoWork: (name: string) => `D'après l'ouvrage «\u00a0${name}\u00a0»`,
        toPrice: "Prix à compléter",
        keepPrice: "Prix gardé",
        pick: (designation: string) => `Garder : ${designation}`,
        redo: "Redicter",
        apply: (n: number) => (n <= 1 ? "Appliquer au devis" : `Appliquer ${n} changements`),
        none: "Cochez au moins un changement.",
      },
      removedNotice: (n: number) => (n > 1 ? `${n} lignes retirées.` : "1 ligne retirée."),
    },
    // Devis avec l'assistant choisi (ADR 0235, F-459) : conversation dans une page intégrée, comme sur le site.
    conversation: {
      open: (name: string) => `Dicter avec ${name}`,
      close: (name: string) => `Fermer l'appel avec ${name}`,
      loading: "Préparation de l'appel…",
      updated: (name: string, n: number) =>
        n <= 1
          ? `${name} a proposé 1 ligne : vérifiez-la.`
          : `${name} a proposé ${n} lignes : vérifiez-les.`,
      draft: (name: string, n: number) =>
        n <= 1
          ? `Lors de votre dernier appel, ${name} a préparé 1 ligne.`
          : `Lors de votre dernier appel, ${name} a préparé ${n} lignes.`,
      draftAdd: "Ajouter au devis",
      draftDiscard: "Écarter",
    },
    // Éditeur élite (lot 111, F-284) : parties, options, unité libre, remise, note.
    elite: {
      section: "Partie",
      sectionHint: "Les lignes qui se suivent avec le même nom forment une partie.",
      sectionPlaceholder: "Préparation, Salle de bains…",
      sectionSubtotal: (name: string) => `Sous-total ${name}`,
      option: "Ligne en option",
      optionHint: "Montrée au client, hors du total.",
      optionBadge: "Option",
      unitOther: "Autre unité",
      unitLabel: "Unité affichée",
      unitLabelPlaceholder: "le lot, la pièce…",
      unitList: "Revenir à la liste",
      moveUp: (d: string) => `Monter ${d}`,
      moveDown: (d: string) => `Descendre ${d}`,
      drag: (d: string) => `Glisser pour déplacer ${d}`,
      arrange: "Ranger",
      arrangeDone: "Terminé",
      noSection: "Sans partie",
      sectionName: "Nom de la partie",
      sectionRename: (name: string) => `Renommer la partie ${name}`,
      discount: "Remise commerciale",
      discountPercent: "En %",
      discountAmount: "En €",
      discountInvalid: "Remise invalide.",
      discountRemove: "Retirer la remise",
      discountLine: (percent: string | null) =>
        percent ? `Remise commerciale (${percent} %)` : "Remise commerciale",
      linesTotal: "Total des lignes HT",
      withOptions: "Si les options sont prises",
      note: "Note du devis",
      noteHint: "Imprimée sur ce devis seulement.",
      // Retenue de garantie (F-299, lot 114).
      retention: {
        title: "Retenue de garantie",
        hint: "Le client garde une part jusqu'à un an après la réception",
        onInvoices: "Retenue sur les factures",
        onInvoicesHint: "Prise sur les situations et le solde, jamais sur les acomptes",
        percentLabel: "Taux de la retenue, en %",
        percentMax: "5 % au plus",
        caution: "Remplacée par une caution bancaire",
        cautionHint: "Rien n'est retenu, la caution est citée sur le devis",
        amount: "Retenue sur ce devis",
        release: "Libérable",
        releaseValue: "un an après la réception",
        on: (percent: number) => `${percent} %`,
        cautionShort: "Caution bancaire",
      },
      autosaving: "Enregistrement…",
      // Modèles et reprise d'un ancien devis, « Oublis possibles » (F-377), avec les mots du site.
      templates: "Modèles et anciens devis",
      templatesTitle: "Repartir d'un modèle ou d'un devis",
      myTemplates: "Mes modèles",
      noTemplate: "Aucun modèle pour l'instant.",
      pastQuotes: "Mes derniers devis envoyés",
      pastQuotesNoMatch: "Aucun devis ne correspond.",
      pastQuotesMore: (n: number) => `Voir ${n} devis de plus`,
      noPastQuote: "Aucun devis envoyé pour l'instant.",
      reuse: "Ajouter ses lignes",
      reused: (n: number) =>
        n > 1 ? `${n} lignes ajoutées au devis, à relire.` : "1 ligne ajoutée au devis, à relire.",
      saveTemplate: "Enregistrer ce devis comme modèle",
      templateName: "Nom du modèle",
      templateSave: "Enregistrer le modèle",
      templateSaved: "Modèle enregistré.",
      templateEmpty: "Ajoutez au moins une ligne avant d'enregistrer un modèle.",
      templateDelete: (name: string) => `Supprimer le modèle ${name}`,
      templateDeleteConfirm: (name: string) => `Supprimer le modèle « ${name} » ?`,
      forgotten: "Oublis possibles",
      forgottenHint: "Comparé à vos devis qui ressemblent à celui-ci",
      forgottenCount: (count: number, of: number) => `Dans ${count} de vos ${of} devis semblables`,
      forgottenAdd: "Ajouter",
      forgottenAdded: (d: string) => `${d} ajoutée, à relire.`,
    },
    // « TVA du devis » en tête des lignes (F-236, lot 95).
    quoteVat: {
      title: "TVA du devis",
      sheetText: "Toutes les lignes passent à ce taux, sauf celles changées à la main.",
      options: {
        1000: { title: "Rénovation d'un logement", text: "Logement achevé depuis plus de 2 ans" },
        550: { title: "Rénovation énergétique", text: "Isolation, chauffage performant…" },
        2000: { title: "Taux normal", text: "Neuf, moins de 2 ans, locaux pro" },
      } as Record<number, { title: string; text: string }>,
      apply: "Appliquer",
      changed: (n: number, rate: string) =>
        n > 1 ? `${n} lignes passées à ${rate}.` : `1 ligne passée à ${rate}.`,
      kept: (n: number) => (n > 1 ? `${n} lignes gardent leur taux.` : "1 ligne garde son taux."),
      open: (rate: string) => `TVA du devis : ${rate}. Changer le taux`,
    },
    send: {
      scheduleTitle: "Échéancier de paiement",
      defaultSchedule: "Mon échéancier par défaut",
      customSchedule: "Échéancier personnalisé",
      customHint: "Acompte, démarrage et solde, pour ce devis",
      deposit: "Acompte à la signature (%)",
      // Lot 40 (F-146) : trois tranches réglables, barre en direct.
      rows: {
        signature: { title: "Acompte", hint: "À la signature" },
        demarrage: { title: "Démarrage", hint: "Début des travaux" },
        reception: { title: "Solde", hint: "À la réception" },
      },
      percentLabel: (title: string) => `${title}, en pourcentage`,
      zeroHint: "0\u00a0% : sans acompte, ou sans paiement au démarrage.",
      tranche: (
        percent: number,
        trigger: "signature" | "demarrage" | "reception",
        amount: string,
      ) =>
        `${percent} % ${trigger === "signature" ? "à la signature du devis" : trigger === "demarrage" ? "au démarrage des travaux" : "à la réception du chantier"}, soit ${amount}`,
      // Retenue de garantie (lot 114) : la tranche de la réception est nette de la retenue.
      retentionTranche: (amount: string) =>
        `Retenue de garantie, un an après la réception, soit ${amount}`,
      saveDefault: "En faire mon échéancier par défaut",
      chooseSchedule: "Choisissez l'échéancier à appliquer.",
      datesTitle: "Dates des travaux",
      startDate: "Date de début prévisionnelle",
      duration: "Durée estimée (en jours)",
      datesHint:
        "Indiquées sur le devis. Vous confirmerez la date de démarrage après le paiement de l'acompte.",
      // Lot 95 (F-236) : la validité se change pour un devis, à l'envoi.
      validityTitle: "Validité du devis",
      validityLabel: (days: number) =>
        days === 60 ? "2 mois" : days === 90 ? "3 mois" : `${days} jours`,
      validityOther: "Autre",
      validUntil: (day: string) => `Valable jusqu'au ${day}`,
      validityFromSettings: (label: string) => `${label}, comme dans vos réglages`,
      validityChosen: (label: string) => `${label} à compter de l'envoi`,
      validityCustom: "Date choisie pour ce devis",
      validityDate: "Fin de validité",
      validityHint:
        "Si le devis n'est pas signé, MENAO relance votre client 3 jours avant la fin de la validité.",
      attachTitle: "Ce devis sera rattaché au chantier suivant",
      client: "Client",
      clientNotice:
        "Le client recevra une notification et pourra consulter le devis dans son espace personnel.",
      // Client du carnet (F-285, ADR 0480), comme sur le site.
      clientLinkNotice:
        "Votre client reçoit le devis par e-mail avec un lien personnel : il le lit, le signe ou demande une modification, sans créer de compte.",
      clientLinkNoEmail:
        "Pas d'e-mail dans sa fiche : après l'envoi, copiez le lien du devis depuis la fiche du chantier pour le lui envoyer par SMS ou WhatsApp.",
      chantier: "Rappel du chantier",
      insuranceMissing:
        "Votre assurance décennale est incomplète ou expirée : elle doit figurer sur le devis.",
      insuranceLink: "Mettre à jour mes documents",
      submit: "Envoyer le devis",
      sent: "Devis envoyé : le client peut le consulter dans son espace.",
    },
  },
  /** Suivi du chantier par l'artisan après l'acompte (F-22, F-26) : mêmes textes que le site. */
  /** Fiche d'un chantier de l'artisan (F-455, ADR 0616), mêmes mots que sur le site. */
  proSheet: {
    tiles: { call: "Appeler", message: "Message", route: "Itinéraire", photo: "Photo" },
    stageLine: (stage: string, n: number, total: number) => `${stage} · étape ${n} sur ${total}`,
    next: {
      quote: "Le rendez-vous est passé ? Préparez le devis.",
      quoteText: (name: string) => `${name} le reçoit par e-mail et peut le signer en ligne.`,
      clientQuote: "Préparez le devis.",
      clientQuoteText: (name: string) =>
        `${name} le reçoit par un lien personnel : il le lit, le signe ou demande une modification, sans créer de compte.`,
      quoteRevision: (name: string) => `${name} demande une modification du devis.`,
      quoteRevisionText: "Corrigez le devis puis renvoyez-le.",
      quoteWaiting: (name: string) => `Devis envoyé : ${name} doit le signer.`,
      quoteWaitingText: "Vous serez prévenu dès sa réponse.",
      depositWaiting: (name: string) => `Devis signé : ${name} doit payer l'acompte.`,
      // Signature sur place (lot 111 D) : rien à demander pendant 7 jours (L221-10).
      depositOnsiteWait: (name: string) =>
        `Devis signé chez ${name} : l'acompte attend la fin du délai de 7 jours.`,
      depositWaitingText: "La date de démarrage se fixe une fois l'acompte reçu.",
      start: "Confirmez la date de démarrage des travaux.",
      startText: "Le client est prévenu de la date choisie.",
      finish: "Travaux finis ?",
      finishText: (name: string) => `Nous invitons ${name} à réceptionner les travaux.`,
      finishTextBalance: (name: string, amount: string) =>
        `Nous invitons ${name} à réceptionner, puis à payer le solde ${deMot(amount)}.`,
      reception: (name: string) => `En attente de la réception par ${name}.`,
      reserves: "Réserves à lever : signalez-les une fois reprises.",
      reservesText: (name: string) => `Nous invitons ${name} à vérifier les reprises.`,
      preparing: "Votre devis se prépare",
      preparingText: "Une notification vous prévient dès qu'il est prêt.",
    },
    newsPlaceholder: "Donner des nouvelles",
    newsSeen: (name: string) =>
      `${name.charAt(0).toUpperCase()}${name.slice(1)} voit ces nouvelles`,
    /** Nouvelle dictée : le texte arrive dans le champ, à relire avant de publier. */
    dictation: {
      start: "Dicter une nouvelle",
      stop: "Terminer",
      listening: (s: number) => `Je vous écoute… ${s}\u00a0s`,
      transcribing: "J'écris…",
      denied: "Autorisez le micro pour dicter une nouvelle.",
      failed: "La dictée n'a pas fonctionné. Réessayez ou écrivez votre message.",
      rate_limited: "Trop de dictées en peu de temps : réessayez dans un moment.",
      limit: "Dictée limitée à 2 minutes.",
      silent: "Je n'ai rien entendu. Vérifiez votre micro.",
      quiet: "Je vous entends mal",
    },
    expired: {
      title: "Devis expiré",
      on: (day: string) => `Expiré le ${day}`,
      text: "Le devis n'a pas été signé à temps : votre client ne peut plus le signer. Renvoyez le même devis avec une nouvelle date, ou revoyez vos prix avant.",
      renew: "Renvoyer avec une nouvelle date",
      review: "Revoir le devis",
    },
    appointment: "Informations du rendez-vous",
    checksTitle: "À vérifier pendant la visite",
    checksHint: "Ce que la demande ne dit pas et qui change le prix. Repris dans le brouillon.",
    lines: {
      money: "Argent",
      moneyOf: (paid: string, total: string) => `${paid} encaissés sur ${total}`,
      startDue: "démarrage à encaisser",
      onsiteWait: (date: string) => `pas de paiement avant le ${date} inclus`,
      quoteLink: "lien du devis à envoyer",
      documents: "Devis, factures, avenants",
      amendmentsOnly: "Avenants",
      invoices: (n: number) => (n === 1 ? "1 facture" : `${n} factures`),
      amendments: (n: number) => (n === 1 ? "1 avenant" : `${n} avenants`),
      depositDue: "acompte à payer",
      refund: "à rembourser",
      noDocuments: "Aucun document pour l'instant",
      planning: "Planning",
      startOn: (day: string, time: string) => `Démarrage ${day} à ${time}`,
      request: "La demande et le logement",
      notes: "Mes notes",
      noNotes: "Pour vous seul",
      noTeam: "Personne pour l'instant",
      report: "Signaler un problème",
    },
  },
  /** « Relancer » un devis envoyé, d'un toucher (F-454, ADR 0616). */
  /** Note technique du devis (F-470), comme sur le site. */
  proNote: {
    title: "Note technique",
    row: "Achats, matériel, temps et étapes",
    back: "Chantier",
    private: "Pour vous et votre équipe. Votre client ne la voit jamais.",
    loading: "Chargement de la note…",
    preparing: "La note se prépare, environ une minute. Vous pouvez quitter cet écran.",
    updating: "Votre devis a changé : la note se met à jour.",
    noQuote: "Ce chantier n'a pas encore de devis. La note se prépare à partir de ses lignes.",
    failed: "La note n'a pas pu être préparée.",
    staleFailed: "La mise à jour n'a pas abouti : cette note date de la version précédente.",
    retry: "Réessayer",
    share: "Partager",
    print: "Imprimer",
    time: "Temps sur place",
    days: (days: number) => `${String(days).replace(".", ",")} jour${days >= 2 ? "s" : ""}`,
    timeHint: (hours: string, crew: number) =>
      `${hours} de travail, ${crew > 1 ? `à ${crew}` : "seul"}`,
    purchases: "Achats HT",
    purchasesHint: "Conditionnements entiers",
    priceless: (count: number) =>
      count > 1 ? `Sans ${count} fournitures au prix inconnu` : "Sans 1 fourniture au prix inconnu",
    left: "Ce que le devis vous laisse",
    leftHint: "Achats et heures payés",
    costless: (count: number) =>
      count > 1 ? `Sans ${count} lignes au coût inconnu` : "Sans 1 ligne au coût inconnu",
    addFree: "Ajouter un mot pour l'équipe",
    freeLabel: "Votre mot pour l'équipe",
    freeHint: "Code du portail, où se garer, ce qu'il faut savoir…",
    edit: "Modifier",
    openAll: "Tout ouvrir",
    closeAll: "Tout replier",
    count: (count: number) => (count > 1 ? `${count} fournitures` : "1 fourniture"),
    toolCount: (count: number) => (count > 1 ? `${count} outils` : "1 outil"),
    shopping: "À acheter",
    nothingToBuy: "Rien à acheter pour ce devis.",
    guessed: "Quantités estimées : vérifiez-les avant de commander.",
    usual: "Votre fournisseur",
    chains: (chains: string) => `Par exemple ${chains}.`,
    near: "Voir autour du chantier",
    reference: (reference: string) => `réf. ${reference}`,
    need: (quantity: string) => `besoin : ${quantity}`,
    lastPaid: (price: string, on: string) => `payé ${price} le ${on}`,
    tools: "À charger",
    toolsOf: "Matériel",
    materials: "Fournitures",
    watch: "Attention",
    option: "(option)",
    people: (count: number) => `à ${count}`,
    correct: "Corriger",
    corrected: "Corrigé par vous",
    save: "Enregistrer",
    saving: "Enregistrement…",
    cancel: "Annuler",
    saveFailed: "L'enregistrement n'a pas abouti. Réessayez dans un instant.",
    form: {
      hours: "Heures",
      people: "Personnes",
      drying: "Séchage ou attente",
      name: "Fourniture",
      quantity: "Quantité",
      unit: "Unité",
      supplier: "Fournisseur",
      add: "Ajouter une fourniture",
      remove: (name: string) => (name ? `Retirer ${name}` : "Retirer cette ligne"),
      steps: "Étapes",
      perLine: "une par ligne",
      badHours: "Indiquez les heures en chiffres, par exemple 7,5.",
      badPeople: (max: number) => `Indiquez de 1 à ${max} personnes.`,
      badQuantity: (name: string) => `La quantité de « ${name} » n'est pas lisible.`,
    },
  },
  proQuoteReminder: {
    action: "Relancer",
    done: "Relancé",
    sent: "Relance envoyée.",
    tooSoon: "Relancé il y a moins de 3 jours",
  },
  proFollowUp: {
    confirm: "Confirmer la date de démarrage",
    edit: "Modifier",
    editTitle: "Modifier la date de démarrage",
    editSubmit: "Enregistrer la nouvelle date",
    startDate: "Date de démarrage",
    startTime: "Heure de démarrage",
    quoteStart: (day: string) => `Date de début prévue au devis : ${day}.`,
    startBar: "Démarrage",
    dashboard: "Retourner à mon tableau de bord",
    confirmedTitle: "Date de démarrage des travaux confirmée",
    confirmed: (day: string, time: string, client: string) =>
      `Vous avez confirmé le début des travaux le ${day} à ${time}. Une notification a bien été envoyée à ${client}.`,
    errors: {
      passe: "Choisissez une date et une heure à venir.",
      trop_loin: "Le démarrage doit avoir lieu dans les 12 prochains mois.",
    },
    // Fil du suivi, visible par le client : distinct de la conversation (ADR 0446).
    messageLabel: "Nouvelles pour votre client",
    messageSubmit: "Publier dans le suivi",
    messageSent: "Publié dans le suivi du chantier.",
    finish: "Déclarer le chantier terminé",
    finishDone: (client: string) =>
      `Chantier déclaré terminé : ${client} reçoit l'invitation à réceptionner.`,
    finishTitle: "Ce chantier est-il terminé ?",
    finishIntro: (client: string) =>
      `En déclarant ce chantier comme terminé, ${client} recevra une notification l'invitant à réceptionner les travaux.`,
    finishImportant: "Information importante :",
    finishReminder:
      "Avant de déclarer le chantier comme terminé, assurez-vous d'avoir ajouté des photos du chantier une fois terminé.",
    awaitingReception: (client: string) =>
      `En attente de la réception des travaux par ${client} (signature du procès-verbal).`,
    reservesTitle: (client: string) => `Réserves émises par ${client}`,
    reservesNext:
      "Intervenez pour lever ces réserves : votre client confirmera ensuite leur levée, puis réglera le solde.",
    received: (client: string, date: string, balance: string) =>
      `Réception validée par ${client} le ${date}. Prochaine étape : le paiement du solde (${balance}).`,
    signalLift: "Signaler la levée des réserves",
    liftTitle: "Les réserves sont-elles levées ?",
    liftText: (client: string) =>
      `Nous invitons ${client} à vérifier les reprises, puis à confirmer la levée des réserves. Pensez à ajouter des photos des reprises dans le suivi du chantier.`,
    liftMessage: "Message pour votre client (facultatif)",
    liftSubmit: "Signaler la levée",
    liftSignaled: (client: string, date: string) =>
      `Levée signalée le ${date} : en attente de la confirmation ${deMot(client)}.`,
    // Levée déjà signalée (F-268, P2-47) : plus de grand bouton, une relance par message.
    liftRemind: (client: string) => `Relancer ${client}`,
    // Photos de la réception (F-268).
    reservePhotos: "Photos des réserves",
    liftPhotos: "Photos des reprises",
    addLiftPhotos: "Ajouter des photos des reprises",
    liftPhotosAdded: (n: number) =>
      n <= 1 ? "Photo des reprises ajoutée." : `${n} photos des reprises ajoutées.`,
    closed: (date: string, amount: string) =>
      `Chantier clôturé le ${date} : solde ${deMot(amount)} reçu, facture de solde émise.`,
    reviewPending: (client: string) =>
      `${client} a reçu une invitation à donner son avis sur votre intervention. Il sera publié sur votre fiche MENAO.`,
    reviewTitle: (client: string) => `Avis ${deMot(client)}`,
    reviewHidden: (reason: string) => `Avis masqué par l'équipe MENAO : ${reason}`,
    replyLabel: "Votre réponse publique",
    replyHint: "Une seule réponse possible, visible sur votre fiche MENAO sous l'avis.",
    replySubmit: "Publier ma réponse",
    replySent: "Réponse publiée sur votre fiche.",
    yourReply: "Votre réponse",
    yourClientFallback: "votre client",
    addPhoto: "Ajouter une photo",
    addPhotos: "Ajouter des photos",
    photosHint: "10 photos à la fois au plus.",
    uploading: (done: number, total: number) => `Envoi des photos : ${done} sur ${total}…`,
    photosRetry: (n: number) => `Réessayer (${n})`,
    photosAdded: (n: number) =>
      n <= 1 ? "Photo ajoutée au suivi du chantier." : `${n} photos ajoutées au suivi du chantier.`,
    photoErrors: {
      failed: (n: number) =>
        n <= 1 ? "Une photo n'a pas pu être ajoutée." : `${n} photos n'ont pas pu être ajoutées.`,
      refused: (n: number) =>
        n <= 1 ? "Une photo n'a pas pu être lue." : `${n} photos n'ont pas pu être lues.`,
      limit: "Ce chantier a atteint 100 photos.",
      rate_limited: "Trop de photos envoyées en peu de temps : réessayez dans un moment.",
    },
  },
  /** Fiche « Nette » d'un chantier côté artisan (F-92) : en-tête, prochaine étape, onglets. */
  // « Paiements du chantier » (F-297, maquette P112F2Acompte) : avenants et situations compris.
  /** Rentabilité du chantier (lot 115 B, F-301, ADR 0494), comme sur le site. */
  proChantierProfit: {
    title: "Rentabilité du chantier",
    onlyYou: "Vous seul la voyez",
    signedHt: "Devis signé HT",
    expensesHt: (n: number) => `Dépenses HT · ${n} pièce${n > 1 ? "s" : ""}`,
    margin: "Marge réelle",
    marginShare: (percent: number) => `${percent} % du devis`,
    loss: "à perte",
    planned: "Achats prévus au devis",
    actual: "Achats réels à ce jour",
    over: (amount: string) => `${amount} de plus que prévu`,
    under: (amount: string) => `${amount} de moins que prévu`,
    addExpense: "Ajouter une dépense",
    // « Marge de mes chantiers » (onglet Argent).
    listTitle: "Marge de mes chantiers",
    line: (client: string | null, n: number) =>
      [client, `${n} dépense${n > 1 ? "s" : ""}`].filter(Boolean).join(" · "),
    percent: (percent: number) => `${percent} %`,
    spoken: (title: string, amount: string, share: string) => `${title} : ${amount}, ${share}`,
  },
  proChantierPayments: {
    title: "Paiements du chantier",
    total: (count: number) =>
      count === 0
        ? "Total du chantier"
        : `Total avec ${count} ${count === 1 ? "avenant" : "avenants"}`,
    collected: (amount: string) => `${amount} encaissés`,
    signedQuote: "Devis signé",
    amendmentsSigned: "Avenants signés",
    chantierTotal: "Total du chantier",
    acompte: "Acompte du devis",
    demarrage: "Démarrage",
    situation: (n: number | null) => (n ? `Situation n°\u00a0${n}` : "Situation"),
    acompte_avenant: (n: number | null) => (n ? `Acompte avenant n°\u00a0${n}` : "Acompte avenant"),
    solde: "Solde",
    retenue: "Retenue de garantie",
    releaseOn: (day: string) => `Libérable le ${day}`,
    releaseAfterReception: "Un an après la réception",
    reserveBlocked: "Réserve signalée par le client",
    // Même ligne vue par le client (comme le site) : sa propre réserve.
    reserveOngoing: "Réserve en cours",
    paidOn: (day: string, feminine: boolean) => `${feminine ? "Payée" : "Payé"} le ${day}`,
    paid: (feminine: boolean) => (feminine ? "Payée" : "Payé"),
    askedOn: (day: string, feminine: boolean) => `${feminine ? "Demandée" : "Demandé"} le ${day}`,
    askedToday: (feminine: boolean) => `${feminine ? "Demandée" : "Demandé"} aujourd'hui`,
    asked: (feminine: boolean) => (feminine ? "Demandée" : "Demandé"),
    atStart: "Au démarrage",
    atReception: "À la réception",
    included: (numbers: readonly number[]) =>
      numbers.length === 1
        ? `avenant n°\u00a0${numbers[0]} compris`
        : `avenants n°\u00a0${numbers.slice(0, -1).join(", ")} et ${numbers.at(-1)} compris`,
    spoken: (label: string, amount: string, detail: string) => `${label}, ${amount}, ${detail}`,
  },
  proChantierFiche: {
    title: "Chantier",
    quick: { message: "Message", call: "Appeler", route: "Itinéraire" },
    nextStep: "Prochaine étape",
    photo: "Photo",
    message: "Message",
    entry: (when: string, author: string | null) => (author ? `${when} · ${author}` : when),
    money: {
      signedQuote: "Devis signé",
      depositReceived: "Acompte reçu",
      on: (date: string) => `le ${date}`,
      alreadyPaid: "Déjà payé",
      balance: "Solde",
      balanceReceived: "Solde reçu",
      balanceWhen: "à la réception des travaux",
      start: "Au démarrage",
      startReceived: "Démarrage reçu",
      startWhen: "le jour où les travaux commencent",
    },
  },
  /** Notation du client par l'artisan (F-23, ADR 0106) : mêmes textes que le site. */
  proClientRating: {
    title: (name: string) => `Comment s'est passé ce chantier avec ${name} ?`,
    intro:
      "Notez votre client : comme la charte qualité vous y engage, votre avis protège les autres artisans du réseau.",
    privacy: "Votre note n'est jamais montrée au client ni publiée.",
    privacyNetwork:
      "Les artisans MENAO qui reçoivent une demande de ce client voient la moyenne des notes, jamais votre commentaire.",
    privacyTeam: "Seule l'équipe MENAO peut la consulter pour l'instant.",
    criteria: {
      welcome: "Accueil et accès au chantier",
      clarity: "Clarté du besoin",
      payment: "Délai des paiements",
    },
    bands: {
      welcome: ["Très difficile", "Difficile", "Correct", "Bon accueil", "Excellent accueil"],
      clarity: ["Très confus", "Confus", "Correct", "Clair", "Parfaitement clair"],
      payment: ["Très en retard", "En retard", "Correct", "Rapide", "Immédiat"],
    },
    commentTitle: "Votre commentaire",
    commentHelp: "Décrivez en quelques mots le déroulement du chantier avec ce client.",
    commentPlaceholder:
      "Ex. Client accueillant, accès facile, échanges clairs, solde réglé rapidement.",
    submit: "Enregistrer ma note",
    done: (date: string, welcome: number, clarity: number, payment: number) =>
      `Vous avez noté ce client le ${date} : accueil ${welcome}\u00a0%, clarté ${clarity}\u00a0%, paiements ${payment}\u00a0%.`,
    reputationTitle: "Ce client sur MENAO",
    reputation: (n: number) =>
      n === 1
        ? "Noté par 1 artisan après un chantier."
        : `Noté par ${n} artisans après leurs chantiers.`,
  },
  /**
   * Charte qualité demandée à un artisan déjà inscrit (ADR 0109) : mêmes textes que le site, en
   * tutoiement comme la charte.
   */
  proCharter: {
    intro:
      "Nouveau : la charte qualité MENAO. Prends quelques minutes pour la lire et la signer, ton espace pro s'ouvre juste après.",
    name: "Nom et prénom",
    company: "Entreprise",
    siret: "N° SIRET",
    signature: "Signature",
    padLabel: "Zone de signature : signe avec le doigt",
    padHint: "Signe ici avec le doigt",
    clear: "Effacer",
    missingPrefix: "Pour signer : ",
    missing: {
      rules: (n: number) => `coche les ${n} règle(s) restante(s)`,
      name: "indique ton nom",
      company: "indique ton entreprise",
      siret: "saisis un SIRET à 14 chiffres",
      signature: "signe dans le cadre",
      engagement: "certifie ton engagement d'artisan",
      agree: "coche l'acceptation de la charte",
    },
    submit: "Signer et rejoindre MENAO",
    outdated: "Cette version de la charte n'est plus en vigueur : relance l'application.",
    recap: {
      company: "Entreprise",
      siret: "SIRET",
      signedAt: "Signée le",
      rules: "Règles acceptées",
      rulesValue: (total: number, first: string, last: string) =>
        `${total} / ${total} (${first} à ${last})`,
      engagement: "Engagement de l'artisan",
      engagementValue: (version: string) => `Certifié (version ${version})`,
      level: "Niveau de départ",
    },
    signedOn: (date: string, time: string) => `${date} à ${time}`,
    continue: "Accéder à mon espace pro",
    continueDossier: "Continuer : mes documents",
    /** Lecture par parties (ADR 0374), comme sur le site : le bouton du bas fait avancer. */
    partsLabel: "Avancement de la charte",
    part: (index: number, total: number, name: string) => `Partie ${index} sur ${total} · ${name}`,
    howToParts:
      "Lis chaque partie, puis accepte ses règles avec le bouton du bas. Tu signes à la fin.",
    readMore: "Lire la suite",
    acceptRules: (n: number) => `J'accepte ces ${n} règles`,
    nextPart: (name: string) => `Suite : ${name}`,
    continueReading: "Continuer",
    previousPart: "Partie précédente",
    promisesShort: "Promesses",
    engagementShort: "Engagement",
    signatureShort: "Signature",
    signer: "Signataire",
    edit: "Modifier",
    accepted: "Validé",
    partTag: "Charte qualité",
    reread: "Relire la charte",
    error: "La charte n'a pas pu être chargée.",
  },
  /** Score MENAO de l'artisan (ADR 0155), avec les points à gagner : mêmes textes que le site. */
  proScore: {
    title: "Votre score MENAO",
    outOf100: (score: number) => `${score} sur 100`,
    intro:
      "Affiché sur votre fiche, il détermine aussi votre place quand un client cherche un artisan.",
    tipsTitle: "Pour gagner des points",
    tips: {
      verifie: "Faites valider votre décennale, votre RC Pro et votre attestation URSSAF",
      diplome: "Indiquez votre diplôme du métier",
      qualification: "Ajoutez une qualification (Qualibat, Qualifelec…)",
      profil: "Complétez votre fiche : photo, réalisations, présentation, spécialités",
    },
    tipPoints: (n: number) => `+${n} point${n > 1 ? "s" : ""}`,
    progressHint:
      "Vos avis et votre réactivité feront progresser votre score au fil de vos chantiers.",
    planningUpdated: (date: string) => `Planning confirmé le ${date}`,
    planningNever: "Confirmez votre planning chaque semaine.",
    confirm: "Mon planning est à jour",
    confirmed: "Merci, votre planning est confirmé.",
    error: "Votre score n'a pas pu être chargé.",
  },
  /** Gamification artisan (F-24) : maquettes « Mon grade Menao », badges et récompense. */
  grade: {
    // Lot 101 : « Mon niveau », les points expliqués.
    points: (n: number) => `${n.toLocaleString("fr-FR")} points`,
    pointsForLevel: (n: number, level: number) =>
      `Encore ${n.toLocaleString("fr-FR")} points pour le niveau ${level}`,
    stepPoints: (n: number) => n.toLocaleString("fr-FR"),
    howToEarn: "Comment gagner des points",
    // Un objectif à la fois (F-455, ADR 0617) : mêmes textes que le site.
    yourLevel: "Votre niveau",
    rewardOf: (level: number) => `Récompense du niveau ${level}`,
    nextTitle: "Votre prochain objectif",
    othersCount: (n: number) => `${n} ${n > 1 ? "autres objectifs" : "autre objectif"}`,
    achievedCount: (n: number) => `${n} ${n > 1 ? "objectifs" : "objectif"}`,
    badgesTitle: "Mes badges",
    levelProgress: "Progression vers le niveau suivant",
    badgesCount: (earned: number, total: number) => `${earned} sur ${total}`,
    objectiveProgress: (title: string) => `Progression : ${title}`,
    badgeEarned: (label: string) => `${label}, obtenu`,
    badgeToEarn: (label: string, done: number, target: number) =>
      `${label}, à obtenir, ${done} sur ${target}`,
    level: (n: number) => `Niv. ${n}`,
    maxLevel: "Niveau maximal atteint",
    outfitAlt: "Illustration de l'ensemble de chantier MENAO : veste et pantalon bleus, logo brodé",
    /** La tenue n'existe pas encore : le dessin est indicatif (aucune promesse sur son aspect). */
    illustrationNote: "Illustration : la tenue définitive peut différer.",
    rewardReady: "Votre récompense vous attend\u00a0!",
    claim: "Réclamer ma récompense",
    claimed: "Récompense demandée : l'équipe MENAO prépare son envoi.",
    noObjective: "Tous vos objectifs sont atteints. Bravo\u00a0!",
    achievedTitle: "Objectifs atteints",
    achievedOn: (date: string) => `Objectif atteint le ${date}`,
    xpGain: (xp: number) => `+${xp}\u00a0pts`,
    progress: (done: number, target: number) => `${done}/${target}`,
    noBadge: "Aucun badge pour l'instant : vos chantiers vous en feront gagner.",
    inProgress: "En cours d'acquisition",
    earnedOn: (date: string) => `Obtenu le ${date}`,
    progression: "Progression",
    remaining: (n: number) => `Plus ${queMot(n)} pour obtenir ce badge\u00a0!`,
    continue: "Continuer mes quêtes",
    close: "Fermer",
    error: "Votre niveau n'a pas pu être chargé. Réessayez dans un instant.",
    newBadge: {
      title: "Nouveau badge MENAO débloqué\u00a0!",
      congrats: "MENAO vous félicite\u00a0!",
      continue: "Continuer sur MENAO",
      collection: "Voir ma collection de badges",
      close: "Fermer",
    },
    reward: {
      title: (name: string | null) =>
        name ? `Félicitations, ${name}\u00a0!` : "Félicitations\u00a0!",
      jacket: "Veste",
      pants: "Pantalon",
      address: "Adresse",
      city: "Ville",
      country: "Pays",
      countryDefault: "France",
      phone: "Numéro de téléphone",
      submit: "Recevoir ma récompense",
      note: "Envoi organisé par l'équipe MENAO.",
      done: "Demande envoyée : l'équipe MENAO prépare votre récompense.",
      // Refonte « Nette », lot 37 (maquette « RecompenseCadeauApp »).
      bar: "Ma récompense",
      levelReached: (level: number) => `Niveau ${level} atteint`,
      waitingFor: (what: string) =>
        `Votre récompense vous attend : ${what.charAt(0).toLowerCase()}${what.slice(1)}.`,
      deliveryShort: "Livraison",
      companyAddress: "Adresse de votre entreprise",
      edit: "Modifier",
      back: "Retour à mon niveau",
      unavailable: "Aucune récompense à réclamer pour le moment.",
    },
  },
  /**
   * Attente racontée pendant que l'IA travaille (ADR 0194) : étapes génériques, qui disent ce
   * qu'elle fait sans promettre de résultat.
   */
  aiProgress: {
    expense: [
      "Je lis la pièce…",
      "Je repère le fournisseur et la date…",
      "Je relève les montants et la TVA…",
      "Je prépare les lignes…",
    ],
    document: [
      "Je lis le document…",
      "Je repère l'entreprise et les numéros…",
      "Je vérifie les dates de validité…",
    ],
    quote: [
      "Je lis votre description…",
      "Je découpe le travail en lignes…",
      "Je repère les quantités et les unités…",
      "Je mets le devis en forme…",
    ],
    photo: ["Je regarde la photo…", "Je repère ce qu'il faut faire…", "J'écris la description…"],
  },
  /** Briques des listes de l'espace artisan (ADR 0189), comme sur le site. */
  proLists: {
    // Glisser une ligne pour agir (ADR 0196).
    swipe: { paid: "Payée", unpaid: "À payer", delete: "Supprimer", answer: "Répondre" },
    more: "Plus d'actions",
    add: "Ajouter",
    search: "Rechercher",
    // Devis et factures (F-491).
    searchMoney: "Client, numéro, chantier, montant",
    close: "Fermer",
    month: (name: string, year: string) =>
      `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`,
  },
  /** Devis de l'artisan : mêmes textes que l'espace pro du site. */
  proQuotes: {
    title: "Devis",
    // Une seule page, par groupe (F-455, ADR 0616).
    filterToSend: "À envoyer",
    waiting: "En attente de réponse",
    signed: "Signés",
    past: "Refusés et remplacés",
    count: (n: number) => `${n} devis`,
    signRate: (percent: number) => `${percent}\u00a0% de devis signés sur les 6 derniers mois.`,
    emptySent: "Vous n'avez encore préparé aucun devis.",
    visit: (day: string, time: string) => `Visite le ${day} à ${time}`,
    sentDay: (day: string) => `Envoyé le ${day}`,
    version: (n: number) => `Version ${n}`,
    lineCount: (n: number) => (n <= 1 ? `${n} ligne` : `${n} lignes`),
    statuses: {
      brouillon: "Brouillon",
      envoye: "Envoyé",
      signe: "Signé",
      refuse: "Refusé",
      revision_demandee: "Modification demandée",
      renouvellement_devis: "Nouvelle version du devis",
      remplace: "Remplacé",
    },
    openQuote: (title: string) => `Ouvrir le devis ${title}`,
    error: "Impossible d'afficher vos devis pour le moment. Réessayez dans quelques instants.",
  },
  /** Factures de l'artisan (F-35) : mêmes textes que l'espace pro du site. */
  proInvoices: {
    title: "Factures",
    open: "Mes factures",
    empty:
      "Aucune facture pour le moment : elles sont émises à chaque paiement reçu, ou en facture libre.",
    export: "Exporter pour le comptable (CSV)",
    exportFailed: "L'export n'a pas pu être préparé. Réessayez dans un instant.",
    kinds: {
      acompte: "Acompte",
      demarrage: "Acompte au démarrage",
      solde: "Solde",
      libre: "Facture libre",
      situation: "Situation",
      avoir: "Avoir",
      acompte_avenant: "Acompte avenant",
    },
    kindOfAmendment: (kind: string, n: number) => `${kind} n° ${n}`,
    view: (numero: string) => `Partager la facture ${numero} (PDF)`,
    // Rangées par mois (F-455, ADR 0616).
    yearLine: (amount: string) => `${amount} facturés cette année.`,
    countLine: (n: number) => `${n} facture${n > 1 ? "s" : ""}`,
    countCredits: (n: number) => `${n} avoir${n > 1 ? "s" : ""}`,
    countToPay: (n: number) => `${n} à encaisser`,
    countRefused: (n: number) => (n > 1 ? `${n} refusées` : "1 refusée"),
    // Facture libre, avoir et règlement (lot 111 C2a, ADR 0482).
    toPay: "À régler",
    dueBy: (date: string) => `à régler avant le ${date}`,
    // Factures en retard et recherche (F-491).
    late: (days: number) => `En retard de ${days} jour${days > 1 ? "s" : ""}`,
    outstanding: (amount: string) => `Reste à encaisser : ${amount}`,
    outstandingLate: (amount: string) => `, dont ${amount} en retard`,
    filtersLabel: "Filtrer les factures",
    all: "Toutes",
    noResults: "Aucune facture ne correspond.",
    // Déclaration des ventes aux particuliers (lot 121, F-315) : mention discrète.
    ereporting: {
      declaree: "Déclarée",
      transmise: "Transmise",
      a_transmettre: "À transmettre",
      correction: "En correction",
      pro: "Client pro",
    },
    // Facture électronique d'un client pro (lot 122, F-317) : état de l'envoi, et le message du
    // client pour un refus ou un litige.
    einvoiceSend: {
      states: {
        a_envoyer: "Facture électronique à envoyer",
        sans_plateforme: "Copie PDF · client sans plateforme",
        en_correction: "Facture électronique en correction",
        deposee: "Déposée · en route",
        recue: "Reçue par le client",
        prise_en_charge: "Prise en charge par le client",
        approuvee: "Approuvée par le client",
        litige: "En litige",
        suspendue: "Suspendue par le client",
        refusee: "Refusée par le client",
        rejetee: "Rejetée par la plateforme",
        encaissee: "Encaissée · signalée",
      } as Record<string, string>,
      withNote: (label: string, note: string) => `${label} : « ${note} »`,
      correct: "Corriger et renvoyer",
      correctReason: (note: string | null) =>
        note ? `Facture refusée par le client : ${note}` : "Facture refusée par le client",
      correctNotice:
        "L'avoir annule la facture refusée. Émettez ensuite la facture corrigée : elle partira toute seule au client.",
    },
    credited: "annulée par avoir",
    partlyCredited: (amount: string) => `avoir de ${amount}`,
    // Retenue de garantie figée sur la facture (lot 114, F-308) : le total TTC reste affiché.
    netToPay: (net: string, retention: string) => `Net à payer ${net} · retenue ${retention}`,
    creditOf: (numero: string) => `sur ${numero}`,
    actionsTitle: (numero: string) => `Facture ${numero}`,
    sharePdf: "Partager le PDF",
    settle: "J'ai reçu le règlement",
    newFree: "Facture libre",
    free: {
      title: "Facture libre",
      client: "Client",
      changeClient: "Changer de client",
      subject: "Objet",
      subjectPlaceholder: "Dépannage, petite réparation…",
      lines: "Lignes",
      vat: "TVA",
      openVat: (rate: string) => `TVA : ${rate}. Changer le taux`,
      addArticles: (n: number) =>
        n > 1 ? `Ajouter ${n} articles à la facture` : "Ajouter à la facture",
      totalHt: "Total HT",
      totalTtc: "Total TTC",
      alreadyPaid: "Déjà réglée",
      dueOn: "À régler avant le",
      lineError: "Ajoutez au moins une ligne.",
      clientError: "Choisissez un client.",
      subjectError: "Donnez un objet à la facture.",
      totalError: "Le total de la facture doit être positif.",
      leaveText: "Votre facture n'est pas encore émise.",
      submit: "Émettre la facture",
      done: (numero: string) => `Facture ${numero} émise.`,
      notice:
        "Même numérotation que vos autres factures. Une fois émise, elle ne se modifie plus : un avoir l'annule si besoin.",
    },
    credit: {
      open: "Faire un avoir",
      title: (numero: string) => `Avoir sur ${numero}`,
      all: (amount: string) => `Toute la facture (${amount})`,
      part: "Une partie",
      amount: "Montant TTC de l'avoir",
      reason: "Motif",
      reasonPlaceholder: "Bloc-porte non posé, geste commercial…",
      notice:
        "Sur un chantier en cours, l'avoir réduit le solde à régler. Après la clôture, c'est à vous de rembourser le client.",
      amountError: "Montant invalide.",
      reasonError: "Indiquez le motif de l'avoir.",
      submit: "Émettre l'avoir",
      done: (numero: string) => `Avoir ${numero} émis.`,
    },
    error: "Impossible d'afficher vos factures pour le moment. Réessayez dans quelques instants.",
    csv: {
      filename: "factures-menao.csv",
      headers: [
        "Numéro",
        "Date",
        "Type",
        "Client",
        "Chantier",
        "Devis",
        "Total HT",
        "TVA",
        "Total TTC",
        "Encaissée le",
        "Mode d'encaissement",
        "Avenant",
        "Retenue de garantie",
      ],
      // Une facture n'est émise qu'au paiement en ligne de la tranche (F-267).
      paymentMode: "Paiement en ligne (Stripe)",
    },
  },
  // Envoi au comptable (F-63, ADR 0187), comme sur le site.
  proAccountant: {
    title: "Envoi au comptable",
    subtitle:
      "Chaque mois ou chaque trimestre, vos factures et vos dépenses de la période écoulée partent chez votre comptable : tableaux et pièces, par un lien de téléchargement valable 30 jours.",
    enabled: "Envoyer automatiquement à mon comptable",
    email: "E-mail du comptable",
    period: "Rythme",
    periods: {
      mensuel: { label: "Chaque mois", detail: "Le 1er du mois, pour le mois précédent" },
      trimestriel: {
        label: "Chaque trimestre",
        detail: "Le 1er du trimestre, pour le trimestre précédent",
      },
    },
    parts: "À envoyer",
    invoices: "Mes factures (tableau et PDF)",
    expenses: "Mes dépenses (tableau et pièces)",
    save: "Enregistrer",
    saved: "Réglages enregistrés.",
    saveError: "Les réglages n'ont pas pu être enregistrés. Réessayez.",
    next: (date: string) => `Prochain envoi automatique : ${date}.`,
    off: "Envoi automatique désactivé : vous pouvez toujours envoyer à la main.",
    sendTitle: "Envoyer maintenant",
    sendLead: (period: string, email: string) =>
      `Envoie tout de suite l'export ${deMot(period)} à ${email}.`,
    saveFirst: "Enregistrez l'e-mail de votre comptable pour pouvoir lui envoyer un export.",
    send: (period: string) => `Envoyer ${period}`,
    sent: (period: string) => `Export ${deMot(period)} envoyé à votre comptable.`,
    // Second envoi de la même période (F-267), comme sur le site.
    resend: {
      title: "Déjà envoyé",
      text: (period: string, date: string, email: string) =>
        `L'export ${deMot(period)} a déjà été envoyé le ${date}${email ? ` à ${email}` : ""}. Le renvoyer ? Votre comptable recevra une seconde fois les mêmes pièces.`,
      confirm: "Renvoyer quand même",
      cancel: "Ne pas renvoyer",
    },
    sendErrors: {
      echec: "L'envoi n'a pas abouti. Réessayez dans un instant.",
      no_settings: "Enregistrez d'abord l'e-mail de votre comptable.",
      rate_limited: "Trop d'envois en peu de temps : réessayez dans une heure.",
      unavailable: "L'envoi est momentanément indisponible. Réessayez plus tard.",
    },
    historyTitle: "Derniers envois",
    historyEmpty: "Aucun envoi pour le moment.",
    kinds: { automatique: "Automatique", manuel: "À la main" },
    statuses: { envoye: "Envoyé", echec: "Échec" },
    historyLine: (date: string, recipient: string) => `${date} · ${recipient}`,
    counts: (invoices: number | null, expenses: number | null) =>
      [
        invoices === null ? null : `${invoices} facture${invoices > 1 ? "s" : ""}`,
        expenses === null ? null : `${expenses} dépense${expenses > 1 ? "s" : ""}`,
      ]
        .filter(Boolean)
        .join(" · "),
    error: "Impossible d'afficher l'envoi au comptable pour le moment. Réessayez plus tard.",
    // Chiffres en tête (refonte « Nette », lot 8), d'après les données déjà enregistrées.
    figures: {
      next: "Prochain envoi",
      nextHint: (period: string) => `Automatique · ${period.toLowerCase()}`,
      auto: "Envoi automatique",
      off: "Désactivé",
      offHint: "Vous pouvez toujours envoyer à la main.",
      last: "Dernier envoi",
      lastHint: (status: string, date: string) => `${status} le ${date}`,
    },
    settingsTitle: "Réglages",
  },
  // Dépenses de l'artisan (F-62, ADR 0186), comme sur le site.
  // Bibliothèque d'ouvrages dans l'onglet Argent (F-141, ADR 0293, 0294).
  proLibrary: {
    seeded: (n: number) =>
      `Votre bibliothèque est déjà remplie : ${n} ouvrage${n > 1 ? "s" : ""} repris de vos devis. Ajoutez vos coûts sur ordinateur pour voir votre marge.`,
    search: "Rechercher un ouvrage",
    empty: "Aucun ouvrage pour l'instant. Ils arrivent avec vos devis.",
    emptyMenao:
      "Aucun ouvrage à vous pour l'instant. Ils arrivent avec vos devis, ou quand vous adaptez un ouvrage MENAO sur ordinateur.",
    noResult: "Aucun ouvrage ne correspond.",
    viewsLabel: "Contenu de la bibliothèque",
    views: {
      menao: "Bibliothèque MENAO",
      ouvrages: (n: number) => `Mes ouvrages (${n.toLocaleString("fr-FR")})`,
    },
    costMissing: "Coût à ajouter",
    noPrice: "Sans prix",
    composed: "composé",
    fromQuotes: "repris de vos devis",
    manual: "saisi",
    imported: "importé",
    editOnComputer:
      "Les ouvrages, fournitures et réglages de chiffrage se modifient sur ordinateur, dans Argent › Devis › Mes ouvrages.",
    failed: "La bibliothèque n'a pas pu être chargée. Réessayez.",
    notValidated: "Votre bibliothèque s'ouvre dès que MENAO a validé votre dossier.",
    // Bibliothèque MENAO complète (F-378, ADR 0548) : mêmes textes que le site.
    catalogue: {
      search: (n: number) =>
        n > 0 ? `Chercher parmi ${n.toLocaleString("fr-FR")} ouvrages` : "Chercher un ouvrage",
      works: (n: number) => `${n.toLocaleString("fr-FR")} ouvrage${n > 1 ? "s" : ""}`,
      common: "Tous métiers",
      others: "Autres métiers",
      exampleTrade: "Plombier / chauffagiste",
      familyLabel: "Famille",
      family: (name: string, n: number) => `${name} (${n})`,
      essentials: "Les plus courants",
      noFamily: "Autres ouvrages",
      results: (n: number, query: string) =>
        `${n} résultat${n > 1 ? "s" : ""} pour « ${query.trim()} »`,
      firstResults: (n: number) => `Les ${n} plus proches. Un mot de plus précise la recherche.`,
      noResult: (query: string) => `Rien pour « ${query.trim()} » dans vos métiers.`,
      noResultHint: "Essayez un mot plus simple.",
      more: (n: number) => `Voir les ${n} suivants`,
      loading: "Ouverture de la bibliothèque…",
      failed: "La bibliothèque MENAO n'a pas pu s'ouvrir.",
      retry: "Réessayer",
      hours: (h: string) => `${h} h`,
      per: (unit: string) => ` HT / ${unit}`,
      adapted: "Adapté",
      widen: "Chercher aussi dans les autres métiers",
      widening: "Recherche dans les autres métiers…",
      pricesOn: (date: string) =>
        `Prix indicatifs HT : vos réglages et prix publics des fournitures au ${date}.`,
      close: "Fermer",
      rates: {
        title: "Vos prix",
        summary: (hour: string, coef: string) => `${hour} / h · fournitures ×\u00a0${coef}`,
        change: "Modifier",
        hour: "Prix de l'heure (€)",
        coef: "Coefficient fournitures",
        coefHint: "Prix d'achat × coefficient = prix de vente.",
        save: "Enregistrer",
        saved: "Vos prix sont à jour.",
        missing: "Donnez votre prix de l'heure : tous vos prix s'affichent.",
        set: "Le donner",
        invalid: "Prix de l'heure ou coefficient à vérifier (coefficient de 0,5 à 10).",
        error: "Ces réglages n'ont pas pu être enregistrés. Réessayez.",
      },
      sheet: {
        per: (unit: string) => `HT / ${unit}`,
        ttc: (price: string, rate: string) => `${price} TTC, TVA à ${rate}`,
        vat: (rate: string) => `TVA à ${rate}`,
        range: (low: string, high: string) => `Selon vos prix d'achat : de ${low} à ${high}.`,
        how: "Comment ce prix est fait",
        labor: "Pose",
        laborDetail: (h: string, price: string) => `${h} h × ${price}`,
        supplies: "Fournitures",
        suppliesDetail: (coef: string) => `prix d'achat × ${coef}`,
        noSupplies: "Aucune fourniture : seul le temps compte.",
        margin: "Marge",
        list: "Les fournitures",
        listLead: "Votre prix d'achat remplace le prix public, ici et dans tous les ouvrages.",
        change: (name: string) => `Changer le prix d'achat ${deMot(name)}`,
        price: (unit: string) => `Prix d'achat HT (€ / ${unit})`,
        public: "Prix public",
        own: "Votre prix",
        save: "Enregistrer mon prix",
        reset: "Revenir au prix public",
        back: "Retour",
        priceInvalid: "Prix à vérifier.",
        priceError: "Ce prix n'a pas pu être enregistré. Réessayez.",
        description: "Texte proposé au client",
        reference: "Référence",
        adaptHint: "Pour changer le temps ou les fournitures, adaptez cet ouvrage sur ordinateur.",
        openHint: "Cet ouvrage est déjà dans les vôtres. Le devis propose votre version.",
      },
    },
    // Bibliothèque MENAO (F-147, ADR 0306-0307) : liste, filtre par métier, fourchettes.
    chip: "MENAO",
    filtersLabel: "Filtrer par métier",
    all: "Tous",
    mine: "Les miens",
    rangeTo: (high: string) => `à ${high}`,
    sourceFooter: (date: string) =>
      `Prix indicatifs HT : vos réglages et prix publics des fournitures au ${date}`,
    added: (n: number) =>
      `${n} ouvrage${n > 1 ? "s" : ""} MENAO ajouté${n > 1 ? "s" : ""}. Ajustez les temps de pose et vos prix d'achat sur ordinateur : la fourchette devient votre prix.`,
    // Une question à la fois (F-455, ADR 0617) : mêmes textes que le site.
    start: {
      startTitle: "Comment voulez-vous remplir votre bibliothèque ?",
      startLead: "Vous pourrez combiner les trois plus tard.",
      stepOf: (step: number) => `Étape ${step} sur 2`,
      next: "Continuer",
      back: "Retour",
      choiceLabel: "Point de départ de la bibliothèque",
      menaoTitle: "Démarrer avec la bibliothèque MENAO",
      menaoText:
        "Des ouvrages prêts à chiffrer pour vos métiers : désignation, unité, TVA, temps de pose et fournitures.",
      tradesLabel: "Vos métiers, repris de votre fiche",
      tradesHint: (n: number) =>
        `${n.toLocaleString("fr-FR")} ouvrage${n > 1 ? "s" : ""} prêt${n > 1 ? "s" : ""} à chiffrer, à vos prix. Temps de pose et quantités sont des repères MENAO, que vous adaptez.`,
      importTitle: "Importer mon catalogue",
      importText: "Plus simple depuis un ordinateur, sur menao.fr.",
      devisTitle: "Partir de mes devis",
      devisText: (n: number) =>
        n > 0
          ? `${n} ouvrage${n > 1 ? "s" : ""} déjà repris.`
          : "Les ouvrages de vos prochains devis.",
      settingsTitle: "Pour chiffrer vos ouvrages",
      settingsLead:
        "Deux réglages suffisent : chaque prix de la bibliothèque en découle. Personne d'autre ne les voit.",
      settingsNote:
        "Prix d'achat × coefficient = prix de vente des fournitures. Le coût de l'heure, pour la marge, peut attendre.",
      exampleTitle: "Exemple : cloison BA13, au m²",
      examplePose: (price: string) => `Pose : 0,35 h × ${price}`,
      exampleSupplies: (coef: string) => `Fournitures : vos prix d'achat × ${coef}`,
      exampleSuppliesValue: "selon vos prix",
      hourPrice: "Prix de vente de l'heure",
      coef: "Coefficient fournitures",
      create: "Créer ma bibliothèque",
      noTrade: "Choisissez au moins un métier.",
      invalid: "Vérifiez le prix de l'heure et le coefficient (0,5 à 10).",
      hourRequired: "Indiquez votre prix de vente de l'heure.",
      error: "La bibliothèque n'a pas pu être créée. Réessayez.",
    },
    // Prix d'achat repérés dans les factures (F-149, lot 44, ADR 0313).
    invoices: {
      title: "Mes prix d'achat à jour",
      changedTitle: (n: number) => `${n} prix d'achat ${n > 1 ? "ont" : "a"} changé`,
      since: (date: string) => `Factures lues depuis le ${date}`,
      matchedReference: (ref: string) => `Réf. ${ref}`,
      matchedDesignation: "même désignation",
      noPrice: "à renseigner",
      select: (name: string) => `Mettre à jour le prix ${deMot(name)}`,
      jump: "Plus de 30 % : décochée, à vérifier.",
      freshTitle: (n: number) => `${n} article${n > 1 ? "s" : ""} pas encore dans vos fournitures`,
      add: (name: string) => `Ajouter ${name} à mes fournitures`,
      summary: (updated: number, works: number) =>
        `${updated} prix · ${works} ouvrage${works > 1 ? "s" : ""} recalculé${works > 1 ? "s" : ""} · devis envoyés inchangés`,
      button: (updated: number, added: number) =>
        updated > 0
          ? `Mettre à jour ${updated} prix${added > 0 ? `, ajouter ${added}` : ""}`
          : added > 0
            ? `Ajouter ${added} fourniture${added > 1 ? "s" : ""}`
            : "Laisser ces prix tels quels",
      empty:
        "Aucun prix d'achat n'a changé dans vos factures des 90 derniers jours. Les nouvelles factures lues dans Dépenses apparaîtront ici.",
      failed: "Les factures n'ont pas pu être lues. Réessayez.",
      invalid: "La mise à jour n'a pas pu être faite. Réessayez.",
      done: (updated: number, added: number) =>
        [
          updated > 0 ? `${updated} prix d'achat mis à jour` : null,
          added > 0
            ? `${added} fourniture${added > 1 ? "s" : ""} ajoutée${added > 1 ? "s" : ""}`
            : null,
        ]
          .filter(Boolean)
          .join(", ") + (updated + added > 0 ? "." : "Factures passées en revue."),
      banner: (changed: number, fresh: number) =>
        changed > 0
          ? `${changed} prix d'achat ${changed > 1 ? "ont" : "a"} changé dans vos factures.`
          : `${fresh} article${fresh > 1 ? "s" : ""} de vos factures ${fresh > 1 ? "ne sont" : "n'est"} pas encore dans vos fournitures.`,
      bannerLink: "Vérifier ›",
      expenseTitle: (n: number) => `${n} prix d'achat ${n > 1 ? "ont" : "a"} changé`,
      expenseText: (names: string[], total: number, trend: string) => {
        const shown = names.slice(0, 2);
        const more = total - shown.length;
        const list =
          more > 0
            ? `${shown.join(", ")} et ${more} autre${more > 1 ? "s" : ""}`
            : shown.join(" et ");
        if (total === 1) {
          return trend === "baisse"
            ? `Le prix ${deMot(list)} a baissé par rapport à vos fournitures.`
            : `Le prix ${deMot(list)} a augmenté par rapport à vos fournitures.`;
        }
        return trend === "hausse"
          ? `${list} sont plus chers que dans vos fournitures.`
          : trend === "baisse"
            ? `${list} sont moins chers que dans vos fournitures.`
            : `${list} n'ont plus le même prix que dans vos fournitures.`;
      },
      expenseButton: "Vérifier mes prix",
    },
    // Augmenter ses prix en un geste (F-149, lot 44, ADR 0313).
    raise: {
      button: "Augmenter",
      title: "Augmenter mes prix",
      rate: "Hausse",
      rateHint: "De 0,1 à 30 %.",
      presets: [200, 300, 500],
      scope: "Sur quoi ?",
      works: "Mes ouvrages à prix fixé",
      worksHint: (n: number) => `${n} ouvrage${n > 1 ? "s" : ""} au prix fixé à la main.`,
      supplies: "Mes prix d'achat",
      suppliesHint: (n: number) =>
        `${n} fourniture${n > 1 ? "s" : ""}. Les ouvrages composés suivent.`,
      rounding: "Arrondi",
      roundings: { centime: "Au centime", dix: "10 centimes", euro: "À l'euro" } as Record<
        string,
        string
      >,
      preview: "Aperçu",
      previewCount: (shown: number, total: number) => `${shown} sur ${total}`,
      nothing: "Aucun prix ne change avec ces réglages.",
      summary: (rate: string, works: number, supplies: number) =>
        `${rate} sur ${[
          works > 0 ? `${works} ouvrage${works > 1 ? "s" : ""}` : null,
          supplies > 0 ? `${supplies} prix d'achat` : null,
        ]
          .filter(Boolean)
          .join(" et ")} · annulable pendant 24 h`,
      apply: "Appliquer la hausse",
      failed: "La hausse n'a pas pu être appliquée. Réessayez.",
      done: (rate: string, works: number, supplies: number, until: string) =>
        `Hausse ${deMot(rate.replace("+ ", ""))} appliquée : ${[
          works > 0 ? `${works} ouvrage${works > 1 ? "s" : ""}` : null,
          supplies > 0 ? `${supplies} prix d'achat` : null,
        ]
          .filter(Boolean)
          .join(" et ")}. Annulable jusqu'à ${until}.`,
      undo: "Annuler",
      undone: (n: number) => `Hausse annulée : ${n} prix rétabli${n > 1 ? "s" : ""}.`,
      undoFailed: "Cette hausse ne peut plus être annulée.",
    },
  },
  // « Envoyer un ticket » (lot 115 C, F-302, ADR 0495, maquette P115Boite) : l'ouvrier ou le chef
  // d'équipe envoie la photo d'un ticket au patron, sans voir aucun montant de l'entreprise.
  proTicket: {
    title: "Envoyer un ticket",
    photoAlt: "Photo du ticket",
    camera: "Prendre en photo",
    library: "Choisir une photo",
    retake: "Reprendre la photo",
    chantier: "Chantier",
    note: "Un mot pour le patron (facultatif)",
    send: "Envoyer au patron",
    hint: "Votre patron vérifie et range la dépense.",
    sent: "Ticket envoyé à votre patron.",
    noPhoto: "Ajoutez la photo du ticket.",
    noChantier: "Choisissez le chantier.",
    failed: "Le ticket n'a pas pu être envoyé. Réessayez.",
    rateLimited: "Trop d'envois en une heure. Réessayez un peu plus tard.",
  },
  proExpenses: {
    title: "Dépenses",
    // « À vérifier » (lot 115 C, F-302, ADR 0495) : pièces arrivées sans saisie, à valider.
    inbox: {
      title: "À vérifier",
      validateAll: (n: number) => `Tout valider (${n})`,
      open: (name: string) => `Ouvrir la pièce ${name}`,
      validate: "Valider",
      dismiss: "Écarter",
      dismissed: "Pièce écartée.",
      validated: (n: number) => (n > 1 ? `${n} dépenses validées.` : "Dépense validée."),
      unread: "Pièce non lue",
      incomplete: "À compléter",
      duplicateRecorded: (day: string) => `Déjà saisie le ${day} ?`,
      duplicatePending: "En double dans cette liste ?",
      actionFailed: "L'action n'a pas abouti. Réessayez.",
      sources: {
        depot_groupe: "Dépôt groupé",
        email: "Reçue par e-mail",
        ticket: (firstName: string) => `Envoyée par ${firstName}`,
        ticketAnonymous: "Envoyée par votre équipe",
        facture_electronique: "Facture électronique",
      },
      // Dépôt groupé depuis la photothèque (jusqu'à 20 photos, lues une par une).
      pick: "Choisir plusieurs photos",
      progress: (done: number, total: number) => `Lecture ${done} sur ${total}…`,
      failed: (n: number) =>
        n > 1
          ? `${n} photos n'ont pas pu être déposées. Réessayez.`
          : "1 photo n'a pas pu être déposée. Réessayez.",
      rateLimited: "Trop de dépôts en une heure. Réessayez un peu plus tard.",
      // Adresse de transfert par e-mail (F-304, ADR 0497) : le bouton ouvre la feuille de partage.
      emailTitle: "Transférez vos factures par e-mail",
      emailCopy: "Copier ou partager",
    },
    // Facture électronique reçue par la plateforme agréée (lot 119, F-312, ADR 0503), comme sur
    // le site : montants verrouillés, refus avec motif, fichier d'origine.
    received: {
      badge: "Facture électronique",
      locked: "Les montants viennent du fournisseur, ils ne se modifient pas.",
      original: "Fichier d'origine",
      refuse: "Refuser la facture",
      refuseHelp:
        "Le fournisseur sera prévenu par la plateforme. La facture reste gardée, marquée refusée.",
      reasons: {
        prix: "Prix incorrect",
        deja_payee: "Déjà payée",
        pas_pour_nous: "Pas pour nous",
        doublon: "En double",
        autre: "Autre raison",
      },
      note: "Note (facultative)",
    },
    export: "Exporter (CSV)",
    exportFailed: "L'export n'a pas pu être préparé. Réessayez dans un instant.",
    empty:
      "Aucune dépense pour le moment. Photographiez une facture ou un ticket : MENAO lit les montants pour vous.",
    noResults: "Aucune dépense ne correspond.",
    error: "Impossible d'afficher vos dépenses pour le moment. Réessayez dans quelques instants.",
    filtersLabel: "Filtrer les dépenses",
    filters: {
      toutes: "Toutes",
      a_payer: "À payer",
      en_retard: "En retard",
      paye: "Payées",
      a_classer: "À classer",
    },
    // Rangées (F-455, ADR 0616) : à payer d'abord, puis les payées par mois.
    monthLine: (spent: string, vat: string) => `${spent} ce mois-ci, dont ${vat} de TVA.`,
    nothingYet: "Rien ce mois-ci.",
    countLine: (n: number) => `${n} dépense${n > 1 ? "s" : ""}`,
    toClassifyLine: (n: number) => `${n} dépense${n > 1 ? "s" : ""} sans chantier`,
    overdue: (amount: string) => `dont ${amount} en retard`,
    searchPlaceholder: "Titre, fournisseur ou numéro",
    statuses: { a_payer: "À payer", en_retard: "En retard", paye: "Payée" },
    // « avoir » : avoir d'un fournisseur reçu par facture électronique (lot 119), jamais choisi.
    kinds: { facture: "Facture", ticket: "Ticket", avoir: "Avoir" },
    categories: {
      materiaux: "Matériaux",
      outillage: "Outillage",
      location: "Location",
      sous_traitance: "Sous-traitance",
      carburant: "Carburant et déplacements",
      abonnements: "Logiciel et abonnements",
      autre: "Autre",
    },
    toClassify: "À\u00a0classer",
    open: (title: string) => `Ouvrir la dépense ${title}`,
    photo: "Photo du ticket",
    manual: "Saisir",
    // Réception par la plateforme agréée (décision D13) : « Bientôt » tant qu'elle est fermée.
    einvoice: {
      button: "Factures électroniques",
      soon: "Bientôt",
      text: "Réception automatique des factures électroniques de vos fournisseurs : bientôt disponible.",
      // Interrupteur ouvert (lot 120, ADR 0504) : l'état du raccordement, réglé dans Mon entreprise.
      linked: "Factures électroniques : reliée",
      toConnect: "Factures électroniques : dans Mon entreprise",
    },
    form: {
      newTitle: "Nouvelle dépense",
      editTitle: "Modifier la dépense",
      /** Chantier proposé d'après la pièce lue (lot 115 B, F-301, ADR 0494), comme sur le site. */
      proposal: {
        title: "Chantier proposé",
        written: (
          kind: string,
          hint: { reference?: string; clientName?: string; deliveryAddress?: string },
        ) =>
          `Écrit sur ${kind === "ticket" ? "le ticket" : "la facture"} : « ${[
            hint.reference && `Réf. chantier ${hint.reference}`,
            hint.clientName && `client ${hint.clientName}`,
            hint.deliveryAddress &&
              `livraison ${/^\d/.test(hint.deliveryAddress) ? "au" : "à"} ${hint.deliveryAddress}`,
          ]
            .filter(Boolean)
            .join(", ")} »`,
        confirm: "C'est bien ça",
        change: "Changer",
      },
      document: {
        title: "Pièce",
        lead: "Photographiez la facture ou le ticket, ou choisissez un fichier : MENAO lit les montants pour vous.",
        camera: "Prendre en photo",
        library: "Choisir une photo",
        file: "Choisir un fichier (PDF)",
        manual: "Saisir à la main",
        // Résumé de la ligne « Pièce », quand les champs passent devant.
        brief: "Photo ou PDF, lu par MENAO",
        briefStored: "Une pièce est enregistrée",
        chosen: "Pièce choisie",
        chosenPdf: (name: string) => `PDF choisi : ${name}`,
        current: "Une pièce est enregistrée. Choisissez-en une autre pour la remplacer.",
        remove: "Retirer la pièce choisie",
        failed: "La pièce n'a pas pu être envoyée. Réessayez.",
        tooLarge: "Fichier trop lourd : 10 Mo au plus.",
        // Bandeau de la pièce lue (refonte « Nette », lot 8).
        readTicket: "Ticket lu par l'IA",
        readFile: "Document lu par l'IA",
        readText: "Montants et fournisseur remplis : vérifiez-les.",
        reading: "Lecture de la pièce…",
        attached: "Pièce jointe",
        retake: "Reprendre la photo",
        otherFile: "Choisir un autre fichier",
      },
      // Ce qui sert plus rarement, une ligne à ouvrir, comme sur le site (F-455, ADR 0617).
      more: {
        title: "Plus de détails",
        text: "Numéro, type de pièce, échéance et note",
        reference: (value: string) => `N° ${value}`,
        due: (day: string) => `à payer le ${day}`,
        note: "une note",
      },
      reading: {
        done: "Champs remplis d'après la pièce : vérifiez-les avant d'enregistrer.",
        failed: "La pièce n'a pas pu être lue : remplissez les champs.",
        warnings: {
          illisible: "La pièce est difficile à lire : rien n'a été rempli.",
          autre_document:
            "Ce document ne ressemble ni à une facture ni à un ticket : rien n'a été rempli.",
          totaux_incoherents:
            "Les totaux lus ne tombent pas juste (HT + TVA ≠ TTC) : vérifiez les montants.",
          montants_incomplets: "Les montants n'ont pas pu être lus en entier : complétez-les.",
        },
      },
      fields: {
        title: "Titre",
        titleHint: "Quelques mots sur l'achat, par exemple « Tableau électrique et disjoncteurs ».",
        supplier: "Fournisseur",
        reference: "Numéro de la pièce",
        kind: "Type de pièce",
        category: "Catégorie",
        issuedOn: "Date de la pièce",
        dueOn: "Échéance de paiement",
        dueOnAdd: "Ajouter une échéance",
        dueOnRemove: "Retirer l'échéance",
        totalHt: "Montant HT (€)",
        totalTva: "Montant de la TVA (€)",
        totalTtc: "Total TTC",
        totalHtShort: "Total HT (€)",
        totalTvaShort: "TVA (€)",
        chantier: "Chantier",
        chantierHint: "Pour suivre ce que coûte chaque chantier",
        chantierNone: "À classer",
        categoryNone: "Aucune",
        paid: "Déjà payée",
        paidHint: "Sinon, elle reste dans « À payer »",
        paidOn: "Date du paiement",
        notes: "Note (visible de vous seul)",
      },
      lines: {
        title: "Lignes lues sur la pièce",
        remove: (designation: string) => `Retirer la ligne ${designation}`,
      },
      save: "Enregistrer la dépense",
      error: "La dépense n'a pas pu être enregistrée. Réessayez.",
      documentFailed:
        "La dépense est enregistrée, mais la pièce n'a pas pu être rangée : ajoutez-la de nouveau depuis « Modifier ».",
    },
    detail: {
      edit: "Modifier",
      markPaid: "Marquer comme payée",
      markUnpaid: "Marquer comme non payée",
      paidOn: (date: string) => `Payée le ${date}`,
      dueOn: (date: string) => `Échéance le ${date}`,
      overdueSince: (date: string) => `En retard depuis le ${date}`,
      delete: "Supprimer la dépense",
      deleted: "Dépense supprimée",
      markedPaid: "Dépense marquée payée",
      markedUnpaid: "Dépense marquée à payer",
      document: "Pièce",
      noDocument: "Aucune pièce : ajoutez-la depuis « Modifier ».",
      openDocument: "Ouvrir la pièce",
      documentAlt: (title: string) => `Pièce de la dépense ${title}`,
      info: "Informations",
      details: "Détails",
      statusDue: (status: string, date: string) => `${status} · échéance ${date}`,
      rows: {
        supplier: "Fournisseur",
        reference: "Numéro",
        chantier: "Chantier",
        issuedOn: "Date",
        dueOn: "Échéance",
        paidOn: "Payée le",
        kind: "Type",
        category: "Catégorie",
        notes: "Note",
      },
      totals: { ht: "Total HT", tva: "TVA", ttc: "Total TTC" },
      lines: "Lignes lues sur la pièce",
      lineQuantity: (quantity: string, unit: string | null) =>
        unit ? `${quantity} ${unit}` : quantity,
      actionFailed: "L'action n'a pas abouti. Réessayez.",
      notFound: "Cette dépense n'existe pas ou n'est plus disponible.",
    },
    csv: {
      filename: "depenses-menao.csv",
      headers: [
        "Date",
        "Fournisseur",
        "Numéro",
        "Titre",
        "Type",
        "Catégorie",
        "Chantier",
        "Total HT",
        "TVA",
        "Total TTC",
        "Échéance",
        "Payée le",
      ],
    },
  },
  /** « Ce chantier a besoin d'une expertise » (F-17, F-18) : mêmes textes que le site. */
  // « Recommander un partenaire » (ADR 0174), comme sur le site.
  proPartners: {
    title: "Recommander un partenaire",
    lead: "Vos partenaires MENAO (votre parrain et vos filleuls) qui interviennent chez ce client. Il choisit de les contacter : ils ne voient rien de sa demande avant, et chacun établit son propre devis.",
    instead: "À votre place",
    otherTrades: "Pour un autre métier du chantier",
    recommend: "Recommander",
    recommendLabel: (name: string) => `Recommander ${name}`,
    recommended: "Recommandé",
    sent: (client: string) => `Recommandation envoyée à ${client}.`,
    client: "votre client",
    afterRefusal:
      "Après votre refus, vous pourrez recommander un de vos partenaires à votre place.",
  },
  proExpertise: {
    open: "Il faut un autre métier ?",
    bar: "Autre métier",
    title: "Il faut un autre métier ?",
    intro:
      "Indiquez le corps de métier nécessaire : l'équipe MENAO proposera un artisan adapté au client.",
    trade: "Corps de métier nécessaire",
    message: "Précisions (facultatif)",
    submit: "Envoyer à l'équipe MENAO",
    sent: "Merci ! L'équipe MENAO a bien reçu votre signalement.",
    back: "Retour",
  },
  // « Invitez votre artisan de confiance » (ADR 0162), comme sur le site.
  inviteArtisan: {
    title: "Invitez votre artisan de confiance",
    intro:
      "Un artisan vous a donné satisfaction et n'est pas encore sur MENAO ? Donnez-nous ses coordonnées : l'équipe MENAO le contacte de votre part pour lui présenter MENAO.",
    company: "Nom de l'artisan ou de son entreprise",
    contactName: "Personne à contacter (facultatif)",
    phone: "Téléphone",
    email: "E-mail",
    contactHint: "Le téléphone ou l'e-mail, au moins l'un des deux.",
    city: "Ville (facultatif)",
    message: "Ce que vous avez apprécié (facultatif)",
    submit: "Envoyer l'invitation",
    sent: "Merci ! L'équipe MENAO va contacter cet artisan de votre part.",
    another: "Inviter un autre artisan",
    back: "Retour",
    privacy:
      "Ces coordonnées servent seulement à contacter cet artisan ; elles sont effacées sous 12 mois s'il ne rejoint pas MENAO.",
    listTitle: "Vos invitations",
    status: { envoyee: "Transmise à l'équipe MENAO", inscrit: "Inscrit sur MENAO" },
    cardText: "Un artisan vous a donné satisfaction et n'est pas encore sur MENAO ?",
    cardAction: "Inviter un artisan",
  },
  /**
   * « Signaler cette demande » (lot 117, F-309, ADR 0501), à la place du signalement « faux
   * particulier » : une mauvaise demande confirmée ne compte ni dans le plafond, ni dans l'objectif.
   */
  proRequestReport: {
    open: "Signaler cette demande",
    bar: "Signalement",
    title: "Signaler cette demande",
    intro:
      "L'équipe MENAO vérifie sous 48 heures. Si le signalement est retenu, la demande ne compte ni dans votre plafond du mois, ni dans votre objectif.",
    legend: "Motif du signalement",
    reasons: {
      injoignable: "Client injoignable",
      faux_particulier: "Faux particulier",
      doublon: "Demande en double",
      pas_serieuse: "Demande pas sérieuse",
    },
    // « Client injoignable » grisé tant que la règle n'est pas remplie (3 essais sur 48 heures).
    unreachableAttempts: (n: number) =>
      `Encore ${n} ${n > 1 ? "essais" : "essai"} depuis MENAO (message ou appel)`,
    unreachableHours: (n: number) => `Possible dans ${n} h`,
    unreachableReplied: "Le client a répondu",
    reasonRequired: "Choisissez un motif.",
    detail: "Précisez (facultatif)",
    submit: "Envoyer le signalement",
    sent: "Merci : l'équipe MENAO va vérifier cette demande.",
    back: "Retour",
    notFound: "Cette demande est introuvable.",
    // État du signalement, à la place du lien.
    status: {
      en_verification: "Signalement en vérification",
      confirme: "Ne compte pas",
      refuse: "Signalement non retenu",
    },
    auto: "retenu d'office",
  },
  /** Agenda de l'artisan (F-44) : mêmes textes que l'espace pro du site. */
  proAgenda: {
    title: "Agenda",
    // Agenda de l'appli (F-451, ADR 0613) : les vues et les mots du site.
    board: {
      views: { planning: "Planning", mois: "Mois", chantiers: "Chantiers" },
      viewsLabel: "Affichage de l'agenda",
      today: "Aujourd'hui",
      previousMonth: "Mois précédent",
      nextMonth: "Mois suivant",
      weeks: { cette: "Cette semaine", prochaine: "Semaine prochaine" },
      earlier: "Jours d'avant",
      weekFree: "Rien de prévu, semaine libre",
      weekEmpty: "Rien de prévu",
      free: {
        journee: "Journée libre",
        matin: "Matin libre",
        apres_midi: "Après-midi libre",
        ranges: (ranges: readonly string[]) => `Libre ${ranges.join(", ")}`,
      },
      absent: "Absent",
      absentUntil: (day: string) => `Absent jusqu'au ${day}`,
      // Indisponibilités posées depuis le mois (F-469).
      daysOff: {
        title: "Bloquer des jours",
        startDay: "Bloquer ce jour",
        stop: "Fermer",
        pickHint: "Touchez les jours à bloquer.",
        addMore: "Touchez d'autres jours pour les ajouter.",
        picked: (n: number) => `${n} jour${n > 1 ? "s" : ""} choisi${n > 1 ? "s" : ""}`,
        partLabel: "Durée",
        parts: { journee: "Journée", matin: "Matin", apres_midi: "Après-midi" },
        label: "Motif (facultatif)",
        suggestions: ["Congés", "Formation", "Personnel"],
        other: "Autre",
        otherLabel: "Votre motif",
        block: "Me rendre indisponible",
        free: "Me rendre disponible",
        planned: (n: number) =>
          n === 1
            ? "1 rendez-vous déjà prévu : il ne bouge pas."
            : `${n} rendez-vous déjà prévus : ils ne bougent pas.`,
        blocked: {
          journee: (n: number) => (n === 1 ? "Jour bloqué." : `${n} jours bloqués.`),
          matin: (n: number) => (n === 1 ? "Matin bloqué." : `${n} matins bloqués.`),
          apres_midi: (n: number) => (n === 1 ? "Après-midi bloqué." : `${n} après-midi bloqués.`),
        },
        freed: (n: number) =>
          n === 1 ? "Vous êtes de nouveau disponible." : `${n} jours de nouveau disponibles.`,
        undo: "Annuler",
        undone: "C'est annulé.",
        pick: (label: string) => `Choisir : ${label}`,
      },
      takenBy: (name: string) => `Pris par ${name}`,
      workDayLong: (index: number, count: number) => `jour\u00a0${index}\u00a0sur\u00a0${count}`,
      newItem: "Ajouter",
      addOn: (day: string) => `Ajouter le ${day}`,
      availability: "Mes disponibilités",
      searchLabel: "Chercher dans l'agenda",
      searchPlaceholder: "Client, ville, chantier…",
      searchClose: "Fermer la recherche",
      searchEmpty: "Rien à ce nom dans votre agenda.",
      searching: "Recherche…",
      error: "L'agenda n'a pas pu être chargé. Tirez pour réessayer.",
      // Vue « Chantiers » : en cours, à venir, à planifier, terminés.
      works: {
        groups: {
          en_cours: "En cours",
          a_venir: "À venir",
          a_planifier: "Dates à choisir",
          termines: "Terminés",
        },
        since: (day: string) => `Depuis le ${day}`,
        startsIn: (n: number) => (n === 1 ? "Commence demain" : `Dans\u00a0${n}\u00a0jours`),
        endsIn: (n: number) =>
          n === 0 ? "Dernier jour" : `Encore\u00a0${n}\u00a0jour${n > 1 ? "s" : ""}`,
        late: (n: number) => `Fin prévue dépassée de ${n} jour${n > 1 ? "s" : ""}`,
        plan: "Choisir les dates",
        more: (n: number) => (n === 1 ? "Voir l'autre chantier" : `Voir les ${n} autres`),
        empty: "Vos chantiers signés s'afficheront ici.",
      },
      // Trajets et « En route » (F-203, ADR 0403).
      travel: {
        leave: (time: string, minutes: number) =>
          `Partez à ${time} · ${minutes}\u00a0min de\u00a0route`,
        detail: (minutes: number, fromHome: boolean, depart: string) =>
          `≈ ${minutes} min depuis ${fromHome ? "votre point de départ" : "le rendez-vous d'avant"} · partez à ${depart}`,
      },
      onMyWay: {
        title: "Prévenir le client que vous arrivez",
        minutes: (n: number) => `${n} min`,
        estimated: (n: number) => `${n} min (estimé)`,
        send: "En route",
        sent: (time: string) => `Le client est prévenu : arrivée vers ${time}.`,
        // Client sans compte MENAO : le SMS part du téléphone de l'artisan (F-425).
        sendSms: "Prévenir par SMS",
        smsText: (time: string) =>
          `Bonjour, c'est votre artisan. Je suis en route, j'arrive vers ${time}.`,
      },
      // Fiche.
      panel: {
        close: "Fermer",
        route: "Itinéraire",
        openChantier: "Chantier",
        openRequest: "Demande",
        call: "Appeler",
        write: "Écrire",
        edit: "Modifier",
        deleteWorkDay: "Retirer ce jour",
        deleteSlot: "Supprimer",
        deleteDay: "Supprimer ce jour",
        deleteSeries: "Supprimer la série",
        deleted: "Retiré de votre agenda.",
        ...AGENDA_REMOVE_TEXTS,
        repeats: (until: string) => `Chaque semaine jusqu'au ${until}`,
        proposedText: "Proposé au client : il choisit l'un de vos créneaux.",
        busyText: "Pris dans le calendrier de votre téléphone : MENAO n'en connaît pas le détail.",
        startText: "Démarrage des travaux. Planifiez les jours de travaux pour les voir ici.",
        readOnly: "Lecture seule : le patron ou le chef d'équipe modifie l'agenda.",
      },
      // Lot 6 (F-333) : réponse du client au rappel de la visite.
      confirmation: {
        confirme: "Confirmé",
        a_decaler: "À décaler",
        en_attente: "En attente",
        pas_confirme: "Pas encore confirmé",
        confirmedAt: (when: string) => `Confirmé par le client le ${when}.`,
        details: {
          confirme: "Le client a confirmé la visite.",
          a_decaler: "Le client demande à décaler la visite : proposez-lui d'autres créneaux.",
          en_attente: "Rappel envoyé : le client n'a pas encore répondu.",
          pas_confirme: "Visite dans moins de 24 h, pas encore confirmée par le client.",
        },
      },
      // Lot 6 (F-333) : agenda des 14 prochains jours gardé sur le téléphone.
      offline: {
        banner: (when: string) => `Hors connexion · agenda du ${when}`,
        when: (day: string, time: string) => `${day} à ${time}`,
        readOnly:
          "Hors connexion : l'agenda est en lecture seule. Les modifications reviennent avec le réseau.",
        outside: "Hors connexion : seuls les 14 prochains jours sont gardés sur le téléphone.",
      },
      // Lot 6 (F-333) : « Annuler la visite » depuis la fiche.
      cancelVisit: {
        button: "Annuler la visite",
        title: "Pourquoi annuler ?",
        reasonsLabel: "Motif de l'annulation",
        reasons: {
          empechement: "Empêchement",
          meteo: "Météo",
          client: "Le client a annulé",
          autre: "Autre",
        },
        notice: "Le client est prévenu par e-mail et notification.",
        propose: "Proposer tout de suite d'autres créneaux",
        confirm: "Annuler et prévenir le client",
        keep: "Garder la visite",
        chooseReason: "Choisissez un motif.",
        done: "Visite annulée, le client est prévenu.",
        slotsSent: "Créneaux proposés au client.",
      },
      // Création et modification.
      editor: {
        titleNew: "Nouveau",
        titleEdit: "Modifier",
        titlePlan: "Choisir les dates",
        cancel: "Annuler",
        quickPlaceholder: "Terrasse Leroy du 8 au 10 déc 8h",
        quickHint: "Tapez ou dictez : MENAO remplit le reste.",
        types: { visite: "Visite", chantier: "Chantier", creneau: "Perso" },
        date: "Jour",
        until: "Dernier jour",
        start: "Début",
        end: "Fin",
        durations: {
          30: "30 min",
          60: "1 h",
          90: "1 h 30",
          120: "2 h",
          240: "½ journée",
          480: "Journée",
        } as Record<number, string>,
        request: "Demande ou client",
        requestNone: "Aucune demande ni client n'attend de visite : choisissez « Perso ».",
        chantier: "Chantier",
        chantierNone: "Aucun chantier à planifier pour l'instant.",
        days: (n: number) => (n === 1 ? "1 jour de travaux" : `${n} jours de travaux`),
        label: "Motif",
        labelPlaceholder: "Retrait Point P, dentiste…",
        place: "Lieu",
        placePlaceholder: "Facultatif",
        repeat: "Chaque semaine",
        repeatUntil: "Jusqu'au",
        notifyChantier: "Prévenir le client des dates",
        free: "Libre, dans vos horaires",
        save: "Enregistrer",
        saved: "C'est noté dans votre agenda.",
        errors: {
          time: "Vérifiez le jour et les heures.",
          request: "Choisissez la demande ou le client.",
          chantier: "Choisissez le chantier.",
          until: "Le dernier jour doit suivre le premier.",
        },
        // Chantier long, série et jours déjà pris (F-491).
        ...AGENDA_EDITOR_TEXTS,
      },
    },
    weekdays: ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"],
    weekdaysShort: ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"],
    weekdayInitials: ["L", "M", "M", "J", "V", "S", "D"],
    weekShort: (from: string, to: string) => `${from} – ${to}`,
    dayOption: (day: string, n: number) =>
      `${day}, ${n === 0 ? "aucun rendez-vous" : n === 1 ? "1 rendez-vous" : `${n} rendez-vous`}`,
    kinds: {
      visite: "Visite",
      demarrage: "Démarrage",
      chantier: "Chantier",
      creneau: "Perso",
      propose: "Proposé au client",
      occupe: "Pris ailleurs",
      absence: "Absent",
    },
    emptyDay: "Rien de prévu",
    availability: {
      disponible: "Disponible",
      pause: "En pause",
      conges: (until: string) => `En congés jusqu'au ${until}`,
      aPartirDu: (date: string) => `Nouveaux chantiers à partir du ${date}`,
    },
    block: {
      open: "Bloquer un créneau",
      title: "Bloquer un créneau",
      intro:
        "Rendez-vous personnel, chantier hors MENAO… Le créneau s'affiche dans votre agenda et n'est plus proposé pour vos rendez-vous.",
      date: "Date",
      start: "De",
      end: "À",
      label: "Motif (facultatif, visible par vous seul)",
      labelPlaceholder: "Ex. : chantier hors MENAO",
      submit: "Bloquer ce créneau",
      added: "Créneau bloqué.",
      remove: (what: string) => `Libérer le créneau ${what}`,
      removed: "Créneau libéré.",
      errors: {
        invalide: "Choisissez la date et les heures du créneau.",
        ordre: "L'heure de fin doit suivre l'heure de début.",
        passe: "Ce créneau est déjà passé.",
        trop_loin: "Un créneau se bloque au plus un an à l'avance.",
      },
    },
  },
  /** « Mes disponibilités » de l'artisan (F-44) : mêmes textes que l'espace pro du site. */
  proAvailability: {
    title: "Mes disponibilités",
    error:
      "Impossible d'afficher vos disponibilités pour le moment. Réessayez dans quelques instants.",
    status: {
      title: "Je reçois des demandes",
      toggle: "Recevoir de nouvelles demandes",
      pause: {
        title: "En pause",
        text: "Vous n'apparaissez plus dans les recherches. Vos chantiers en cours et vos rendez-vous ne changent pas.",
      },
      conges: {
        title: (until: string) => `En congés jusqu'au ${until}`,
        text: "Vous n'apparaissez plus dans les recherches pendant votre absence, et vous y réapparaissez de vous-même le lendemain.",
      },
      paused: "Vous êtes en pause : vous n'apparaissez plus dans les recherches.",
      resumed: "Vous recevez de nouveau des demandes.",
    },
    from: {
      title: "Nouveaux chantiers à partir du",
      lead: "Chantiers possibles",
      nowShort: "dès maintenant",
      since: (date: string) => `à partir du ${date}`,
      change: "Changer la date",
      text: "Carnet bien rempli ? Indiquez quand vous pouvez commencer un nouveau chantier : vous restez visible, avec cette date sur votre profil.",
      choices: {
        maintenant: "Dès maintenant",
        semaine: "Dans 1\u00a0semaine",
        deux_semaines: "Dans 2\u00a0semaines",
        mois: "Dans 1\u00a0mois",
      },
      choiceLabel: (label: string, date: string) => `${label} (${date})`,
      other: "Autre date",
      otherLabel: "Date de disponibilité",
      save: "Enregistrer la date",
      saved: "Date enregistrée.",
      errors: {
        invalide: "Choisissez une date valide.",
        tropLoin: "Choisissez une date dans l'année à venir.",
      },
    },
    hours: {
      title: "Vos horaires",
      cancel: "Annuler",
      daySpan: (from: string, to: string) => `${from} à ${to}`,
      and: " et ",
      perWeek: (total: string) => `\u00a0·\u00a0${total}`,
      openDays: (n: number) => `${n}\u00a0jour${n > 1 ? "s" : ""} par semaine`,
      text: "Ils servent à vous proposer des créneaux de rendez-vous libres et s'affichent dans votre agenda. Ils ne sont pas publiés sur votre profil.",
      open: (day: string) => `Ouvert le ${day}`,
      closed: "Fermé",
      addRange: "Ajouter une plage",
      addRangeTo: (day: string) => `Ajouter une plage le ${day}`,
      removeRange: (day: string, n: number) => `Retirer la plage ${n} du ${day}`,
      from: (day: string, n: number) => `Début de la plage ${n} du ${day}`,
      to: (day: string, n: number) => `Fin de la plage ${n} du ${day}`,
      presetsLabel: "Modèles d'horaires",
      presets: {
        semaine: "Lun – ven, 8\u00a0h – 17\u00a0h\u00a030",
        samedi: "Lun – sam matin",
        continue: "Journée continue",
        vide: "Tout effacer",
      },
      copyMonday: "Appliquer les horaires du lundi au mardi, mercredi, jeudi et vendredi",
      copyMondayShort: "Copier le lundi sur la semaine",
      edit: "Modifier",
      editDay: (day: string) => `Modifier les horaires du ${day}`,
      done: "Terminé",
      save: "Enregistrer mes horaires",
      saved: "Horaires enregistrés.",
      unsaved: "Modifications non enregistrées",
      none: "Aucun horaire enregistré : les créneaux proposés suivent les horaires courants, du lundi au vendredi, 8\u00a0h – 12\u00a0h et 13\u00a0h\u00a030 – 17\u00a0h\u00a030.",
      total: (h: number, m: number) =>
        m
          ? `${h}\u00a0h\u00a0${String(m).padStart(2, "0")} par semaine`
          : `${h}\u00a0h par semaine`,
      errors: {
        format: "Vérifiez les heures saisies.",
        ordre: "Chaque plage doit commencer avant de finir.",
        chevauchement: "Les plages d'une même journée ne doivent pas se chevaucher.",
        trop_de_plages: "Trois plages par jour au plus.",
      },
    },
    absences: {
      title: "Congés et absences",
      text: "Pendant une absence, vous n'apparaissez plus dans les recherches et votre profil indique que vous êtes indisponible. Vos chantiers en cours et vos rendez-vous ne changent pas.",
      empty: "Aucune absence prévue.",
      open: "Ajouter",
      more: (n: number) => ` · et ${n} autre${n > 1 ? "s" : ""}`,
      from: "Premier jour",
      to: "Dernier jour",
      label: "Motif (facultatif, visible par vous seul)",
      suggestionsLabel: "Motifs fréquents",
      suggestions: ["Congés", "Formation", "Fermeture annuelle", "Salon professionnel"],
      add: "Ajouter l'absence",
      added: "Absence ajoutée.",
      remove: (period: string) => `Supprimer l'absence ${period}`,
      removed: "Absence supprimée.",
      period: (from: string, to: string) => (from === to ? `le ${from}` : `du ${from} au ${to}`),
      days: (n: number) => (n === 1 ? "1\u00a0jour" : `${n}\u00a0jours`),
      ongoing: "En cours",
      errors: {
        invalide: "Choisissez le premier et le dernier jour.",
        ordre: "Le dernier jour doit suivre le premier.",
        passee: "Cette absence est déjà terminée.",
        trop_longue: "Une absence dure un an au plus.",
        trop_loin: "Une absence se déclare au plus un an à l'avance.",
      },
    },
    // La ligne « Agenda de mon téléphone » : le calendrier de ce téléphone, puis l'abonnement.
    phone: {
      title: "Agenda de mon téléphone",
      brief: "Google, Apple ou Outlook",
      open: "Relier",
      linked: (ago: string | null) => (ago ? `Relié · synchronisé ${ago}` : "Relié"),
      feedLinked: (ago: string | null) => (ago ? `Relié · lu ${ago}` : "Lien créé, pas encore lu"),
      lost: "Accès au calendrier retiré",
    },
    sync: {
      title: "Synchroniser avec votre agenda",
      text: "Retrouvez vos visites, démarrages, créneaux bloqués et absences MENAO dans Google Agenda, Apple Calendrier ou Outlook, mis à jour automatiquement.",
      create: "Créer mon lien d'abonnement",
      created: "Lien créé : ajoutez-le à votre agenda.",
      link: "Lien d'abonnement",
      share: "Partager ou copier le lien",
      google: "Google Agenda",
      apple: "Apple Calendrier",
      outlook: "Outlook",
      addTo: "Ajouter à :",
      feedName: "MENAO",
      privacy:
        "Ce lien est personnel : il donne accès à votre agenda (titres des chantiers et communes, sans adresse ni nom de client). Ne le partagez pas.",
      delay:
        "Les applications d'agenda relisent l'abonnement d'elles-mêmes, en général toutes les quelques heures.",
      lastRead: (ago: string) => `Dernière lecture par votre agenda : ${ago}.`,
      neverRead: "Pas encore lu par une application d'agenda.",
      renew: "Renouveler le lien",
      renewHint: "L'ancien lien cessera aussitôt de fonctionner.",
      renewed: "Nouveau lien créé : remplacez l'ancien dans votre agenda.",
      disable: "Désactiver l'abonnement",
      disabled: "Abonnement désactivé.",
      openFailed:
        "Cette application d'agenda n'a pas pu être ouverte. Partagez le lien à la place.",
    },
  },
  /** « Mes avis » de l'artisan (F-28) : mêmes textes que l'espace pro du site. */
  proReviews: {
    title: "Mes avis",
    subtitle: "Les avis de vos clients après la réception de leur chantier, et leur note moyenne.",
    open: "Voir mes avis",
    scoreTitle: "La note de vos clients",
    scoreEmpty: "Votre note apparaîtra avec votre premier avis publié.",
    toAnswer: (n: number) =>
      n === 0
        ? "Vous avez répondu à tous vos avis."
        : n === 1
          ? "1\u00a0avis attend votre réponse."
          : `${n}\u00a0avis attendent votre réponse.`,
    howTitle: "Comment ça marche",
    how: [
      "Votre client est invité à donner son avis une fois le chantier clôturé, puis relancé une seule fois 3\u00a0jours plus tard.",
      "Chaque avis porte sur un vrai chantier réceptionné sur MENAO : il est marqué «\u00a0Avis vérifié\u00a0».",
      "Vous pouvez répondre publiquement à chaque avis, une seule fois.",
      "Un avis contraire aux règles peut être signalé à l'équipe MENAO. Un avis n'est jamais masqué au seul motif qu'il est négatif.",
    ],
    empty:
      "Aucun avis pour le moment. Vos clients pourront vous noter après la réception de leur chantier.",
    publishedOn: (date: string) => `Publié le ${date}`,
    chantier: (title: string) => `Chantier « ${title} »`,
    noReply: "Sans réponse",
    hidden: "Masqué",
    error: "Impossible d'afficher vos avis pour le moment. Réessayez dans quelques instants.",
    /** Signalement d'un avis à l'équipe MENAO, comme sur le site. */
    report: "Signaler cet avis",
    reportTitle: "Signaler cet avis à l'équipe MENAO",
    reportLabel: "Motif du signalement",
    reportHint:
      "Propos injurieux, données personnelles, faux avis… L'équipe MENAO examinera l'avis.",
    reportSubmit: "Envoyer le signalement",
    reportCancel: "Annuler",
    reportSent: "Signalement envoyé à l'équipe MENAO. Merci.",
    // Refonte « Nette », lot 5 : chiffres, filtres en pastilles et une carte par avis.
    screenTitle: "Avis",
    figuresLabel: "Chiffres de vos avis",
    rating: "note globale",
    noRating: "aucune",
    published: "avis vérifiés",
    toAnswerShort: "sans réponse",
    filtersLabel: "Filtrer les avis",
    filters: {
      tous: "Tous",
      sans_reponse: "Sans réponse",
      note_basse: "4 étoiles ou moins",
    },
    filterEmpty: "Aucun avis dans ce filtre.",
    reply: "Répondre",
    replyCancel: "Annuler",
    yourReply: "VOTRE RÉPONSE",
    openChantier: (title: string, date: string) => `Ouvrir le chantier « ${title} », ${date}`,
  },
  /** Chantiers de l'artisan (F-18) : mêmes textes que l'espace pro du site. */
  /** « Mes documents » du client (onglet Documents) : mêmes textes que le site. */
  clientDocuments: {
    title: "Mes documents",
    subtitle: "Devis signés, factures et procès-verbaux de vos chantiers.",
    empty: "Vos documents (devis signés, factures, PV de réception) apparaîtront ici.",
    error: "Vos documents n'ont pas pu être chargés. Tirez vers le bas pour réessayer.",
    count: (n: number) => (n <= 1 ? `${n} document` : `${n} documents`),
    filtersLabel: "Type de document",
    filters: { all: "Tous", devis: "Devis", facture: "Factures", pv: "PV" },
    none: "Aucun document de ce type.",
  },
  /** Bouton (+) de l'artisan (ADR 0084) : actions rapides et choix du chantier. */
  /** Bouton « + » (F-455, ADR 0616) : la même liste que sur le site. */
  /** « Mes notes » (F-481, ADR 0642) : le carnet privé de l'artisan, mêmes mots que le site. */
  /** « Mes courriers » (F-489). */
  proLetters: {
    title: "Mes courriers",
    intro: "À l'en-tête de votre entreprise, prêts à imprimer ou à envoyer.",
    one: "Courrier",
    write: "Écrire un courrier",
    newTitle: "Nouveau courrier",
    editTitle: "Modifier le courrier",
    recipient: "À qui ?",
    recipientHint: "Une assurance, un fournisseur…",
    address: "Son adresse",
    addressHint: "12 avenue de la Gare\n06000 Nice",
    subject: "Objet",
    dated: "Date",
    body: "Votre courrier",
    bodyHint:
      "Madame, Monsieur,\n\nÉcrivez votre texte. L'en-tête, le lieu et votre signature s'ajoutent seuls.",
    save: "Garder",
    cancel: "Annuler",
    search: "Chercher un courrier",
    empty:
      "Aucun courrier pour le moment. Dites à Manon à qui vous voulez écrire et pourquoi, elle s'en occupe.",
    noMatch: "Aucun courrier ne correspond.",
    gone: "Ce courrier n'existe plus.",
    open: (name: string) => `Ouvrir le courrier à ${name}`,
    subjectLine: (subject: string) => `Objet : ${subject}`,
    pdf: "Envoyer le PDF",
    pdfFailed: "Le PDF n'a pas pu s'ouvrir. Réessayez.",
    edit: "Modifier",
    noAddress: "Il manque l'adresse du destinataire. Ajoutez-la avant d'imprimer.",
    delete: "Supprimer ce courrier",
    deleteAsk: "Supprimer ce courrier ?",
    deleteConfirm: "Supprimer",
    keep: "Le garder",
    dictation: {
      start: "Dicter le courrier",
      denied: "Le micro n'est pas autorisé. Autorisez-le dans les réglages du téléphone.",
      failed: "La transcription a échoué. Réessayez ou écrivez votre courrier.",
    },
  },
  proNotes: {
    title: "Mes notes",
    letters: "Mes courriers",
    private: "Vous seul les voyez.",
    one: "Note",
    newTitle: "Nouvelle note",
    write: "Écrire une note",
    fieldLabel: "Votre note",
    placeholder: "Une cote, un code d'entrée, une idée…",
    photo: "Photo",
    link: "Ranger avec…",
    linkChange: "Changer",
    unlink: "Ne plus ranger avec",
    linkTitle: "Ranger avec",
    linkHere: "La note est rangée ici",
    linkSearch: "Un client, un chantier, une ville…",
    linkNoMatch: "Rien ne correspond.",
    linkEmpty: "Aucun chantier ni client pour le moment.",
    chantiers: "Chantiers",
    clients: "Clients",
    loading: "Chargement…",
    save: "Garder",
    kept: "Note gardée",
    gone: "Cette note n'existe plus.",
    search: "Chercher dans mes notes",
    empty: "Aucune note pour le moment.",
    noMatch: "Aucune note ne correspond.",
    open: (text: string) => `Ouvrir la note : ${text}`,
    openChantier: "Ouvrir le chantier",
    photosOnly: "Photos",
    seePhoto: (n: number) => `Photo ${n}`,
    removePhoto: (n: number) => `Retirer la photo ${n}`,
    pin: "Garder en tête",
    unpin: "Ne plus garder en tête",
    delete: "Supprimer la note",
    deleteAsk: "Supprimer cette note ?",
    deleteConfirm: "Supprimer",
    keep: "La garder",
    visit: "Notes de la visite",
    visitNone: "Aucune",
    photoLimit: (max: number) => `${max} photos au plus par note.`,
    photoFailed: (n: number) =>
      n > 1
        ? `${n} photos ne sont pas passées. Réessayez.`
        : "La photo n'est pas passée. Réessayez.",
    dictation: {
      start: "Dicter la note",
      denied: "Le micro n'est pas autorisé. Autorisez-le dans les réglages du téléphone.",
      failed: "La transcription a échoué. Réessayez ou écrivez votre note.",
    },
  },
  proQuickActions: {
    title: "Que voulez-vous faire ?",
    quote: "Préparer un devis",
    quoteDetail: "À la voix, vide ou depuis un modèle",
    expense: "Ajouter une dépense",
    expenseDetail: "Photo de la facture ou du ticket",
    photo: "Photo de chantier",
    photoDetail: "Votre client la voit tout de suite",
    note: "Écrire une note",
    noteDetail: "Au clavier, à la voix ou en photo",
    agenda: "Bloquer un créneau",
    agendaDetail: "Dans votre agenda",
    client: "Nouveau client",
    share: "Partager ma fiche",
    assistant: (name: string) => `Demander à ${name}`,
    close: "Fermer",
    // Suite du devis (F-291) : un client du carnet ou un nouveau, puis les chantiers en attente.
    chooseQuoteTitle: "Pour quel chantier ?",
    chooseQuoteFor: "Pour qui ?",
    forMyClient: "Pour un de mes clients",
    forMyClientHint: "Carnet ou nouveau client",
    awaitingQuote: "Chantiers en attente de devis",
    choosePhotoTitle: "Pour quel chantier ?",
    emptyQuote: "Aucun chantier n'attend de devis pour le moment.",
    emptyPhoto: "Aucun chantier en cours pour le moment.",
  },
  /** Espace artisan « vivant » (lot 101, F-245, ADR 0443) : éléments communs aux onglets. */
  proLive: {
    // Équipe du jour et consignes (F-487, ADR 0648).
    team: {
      title: "Votre équipe",
      day: "Jour",
      today: "Aujourd'hui",
      tomorrow: "Demain",
      free: "Rien de prévu",
      you: "Vous",
      more: (n: number) => ` et ${n} autre${n > 1 ? "s" : ""}`,
      todo: (n: number) => `${n} à faire`,
      allDone: "Tout est fait",
      give: "Donner une consigne",
      giveTo: (name: string) => `Une consigne pour ${name}`,
      late: (day: string) => `Prévu le ${day}`,
      from: (name: string) => `De ${name}`,
      remove: (text: string) => `Retirer « ${text} »`,
      noteLabel: "Un mot pour votre patron",
      notePlaceholder: "À signaler ?",
      noteSend: "Envoyer",
      noteSkip: "Rien",
      failed: "Ça n'a pas marché. Réessayez dans un instant.",
      site: "Consignes",
      siteEmpty: "Une chose à faire pour quelqu'un ? Il la reçoit sur son téléphone et la coche.",
      form: {
        title: "Donner une consigne",
        close: "Fermer",
        who: "Pour qui ?",
        what: "Quoi faire ?",
        placeholder: "Prends le perforateur et les rails",
        when: "Quand ?",
        today: "Aujourd'hui",
        tomorrow: "Demain",
        otherDay: "Un autre jour",
        site: "Sur quel chantier ?",
        noSite: "Aucun en particulier",
        send: "Donner la consigne",
        sending: "Un instant…",
        errors: {
          who: "Choisissez à qui la donner.",
          text: "Écrivez ce qu'il faut faire.",
          day: "Choisissez un jour.",
          failed: "La consigne n'est pas partie. Réessayez dans un instant.",
        },
      },
      mine: {
        title: "Ma journée",
        todo: "À faire",
        tomorrow: "Demain",
        nothing: "Aucun chantier prévu aujourd'hui.",
        visit: "Visite",
        route: "Y aller",
        photo: "Ajouter une photo",
      },
    },
    stages: {
      visite: "Visite",
      devis: "Devis",
      signe: "Signé",
      travaux: "Travaux",
      reception: "Réception",
      clos: "Clôture",
    },
    /** Étape en cours nommée selon l'état exact du chantier (F-263). */
    stageNow: {
      acompte_paye: "Acompte reçu",
      planifie: "Date fixée",
    } as Record<string, string>,
    stageOf: (n: number, total: number) => `Étape ${n} sur ${total}`,
    /** Bande de la semaine de l'agenda. */
    weekdays: ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."],
    /** Anneau du délai de réponse : « 21h » (« 14j » au-delà de 99 heures), puis « Expirée ». */
    hoursLeft: (h: number) => (h > 99 ? `${Math.floor(h / 24)}j` : `${h}h`),
    expired: "Expirée",
    hoursLeftLabel: (h: number) =>
      h > 99
        ? `Encore ${Math.floor(h / 24)} jours pour répondre`
        : h > 0
          ? `Encore ${h} heure${h > 1 ? "s" : ""} pour répondre`
          : "Délai de réponse dépassé",
  },
  /** Accueil « ma journée » de l'artisan (lot 101, F-245, ADR 0443). */
  proLiveHome: {
    workDayShort: (index: number, count: number) => `jour ${index} sur ${count}`,
    addPhoto: "Ajouter une photo du chantier",
    dayTitle: "Votre journée",
    relativeDay: { today: "Aujourd'hui", tomorrow: "Demain" },
    appointmentAt: {
      visite: (client: string) => `Visite chez ${client}`,
      demarrage: (client: string) => `Démarrage chez ${client}`,
    },
    agenda: "Agenda",
    now: "Maintenant",
    emptyDay: "Rien de prévu aujourd'hui dans votre agenda.",
    kinds: {
      visite: "Visite",
      demarrage: "Démarrage",
      chantier: "Chantier",
      creneau: "Créneau bloqué",
      propose: "Créneau proposé",
      occupe: "Occupé",
    },
    todoButtons: {
      demande: "Voir la demande",
      rdv: "Ouvrir le chantier",
      appels: "Voir les appels",
      devis: "Préparer le devis",
      documents: "Renouveler",
      urssaf: "Ajouter",
      paiements: "Activer",
      avis: "Répondre",
      cadeau: "Choisir",
    },
    seeAll: "Tout voir",
    seeWhole: "Toute la liste",
    seeLess: "Réduire",
    moneyTitle: (month: string) => `Encaissé en ${month}`,
    against: {
      depasse: (month: string, amount: string) =>
        `${month.charAt(0).toUpperCase()}${month.slice(1)} entier déjà dépassé (${amount})`,
      depasseShort: (month: string) =>
        `${month.charAt(0).toUpperCase()}${month.slice(1)} entier déjà dépassé`,
      en_cours: (percent: number, month: string) => `${percent} % ${deMot(month)} entier`,
    },
    toCollectLine: (amount: string) => `${amount} de soldes à réclamer`,
    watchTitle: "À surveiller",
    documentNames: {
      decennale: "décennale",
      rc_pro: "RC Pro",
      identite: "pièce d'identité",
      urssaf: "attestation URSSAF",
    },
    documentAlert: (name: string, days: number) =>
      days < 0
        ? `Votre ${name} a expiré`
        : days === 0
          ? `Votre ${name} expire aujourd'hui`
          : `Votre ${name} expire dans ${days} jour${days > 1 ? "s" : ""}`,
    documentAlertText: (date: string, expired: boolean) =>
      expired
        ? "Déposez un nouveau document pour rester visible des particuliers."
        : `Déposez le nouveau document avant le ${date} pour rester visible des particuliers.`,
    documentAction: "Mettre à jour",
    levelTitle: "Mon niveau",
    points: (points: number, next: string) => `${points.toLocaleString("fr-FR")} points · ${next}`,
    rewardAt: (points: number) => `récompense à ${points.toLocaleString("fr-FR")}`,
    nextAt: (points: number) => `niveau suivant à ${points.toLocaleString("fr-FR")}`,
    lastLevel: "dernier niveau atteint",
    review: (name: string) => `Nouvel avis ${deMot(name)}`,
    reviewScore: (score: number) => `Note ${score} sur 100`,
    respond: "Répondre",
    push: "Recevoir les demandes urgentes même appli fermée",
    pushEnable: "Activer",
  },
  /** Onglet Chantiers « vivant » (lot 101, F-245, ADR 0443) : liste, fiche et fil du chantier. */
  proLiveChantiers: {
    all: "Tous",
    filtersLabel: "Filtrer par étape",
    groups: {
      a_vous: "À vous de jouer",
      en_cours: "En cours et à venir",
      attente_client: "On attend le client",
      termines: "Terminés",
    },
    count: (n: number) => `${n} chantier${n > 1 ? "s" : ""}`,
    searchLabel: "Rechercher un chantier",
    search: "Rechercher un client, une ville…",
    noFound: "Aucun chantier ne correspond.",
    noMatch: "Aucun chantier dans cette étape.",
    fromClient: "Mon client",
    visit: (day: string, time: string) => `Visite ${day} à ${time}`,
    starts: (day: string) => `Démarrage ${day}`,
    until: (day: string) => `Jusqu'au ${day}`,
    sentOn: (day: string) => `Envoyé ${day}`,
    // Le geste attendu de l'artisan, et le bouton de la ligne.
    tasks: {
      faire_devis: { line: () => "Visite faite : devis à envoyer", action: "Faire le devis" },
      revoir_devis: {
        line: (client: string) => `${client} demande une modification`,
        action: "Revoir le devis",
      },
      fixer_date: { line: () => "Il manque la date des travaux", action: "Fixer la date" },
      declarer_fin: { line: () => "Fin des travaux à déclarer", action: "Travaux finis" },
      lever_reserves: { line: () => "Réserves à lever", action: "Voir les réserves" },
      noter_reception: {
        line: (client: string) => `Travaux finis : à constater avec ${client}`,
        action: "Noter la réception",
      },
    } satisfies Record<string, { line: (client: string) => string; action: string }>,
    rowSpoken: (stage: string, step: string) => `${stage}, ${step}`,
    message: "Message au client",
    messageUnread: (n: number) => `Message au client, ${n} non lu${n > 1 ? "s" : ""}`,
    call: "Appeler le client",
    route: "Itinéraire",
    schedule: {
      title: "Échéancier",
      tranches: { signature: "Acompte", demarrage: "Démarrage", reception: "Solde" },
      received: "reçu",
      // Tranche exigible pas encore payée (F-268) : le démarrage une fois les travaux commencés.
      due: "à encaisser",
      when: { signature: "à la signature", demarrage: "au démarrage", reception: "à la réception" },
      detail: (percent: number, state: string) => `${percent} % · ${state}`,
      spoken: (name: string, amount: string, percent: number, state: string) =>
        `${name} : ${amount}, ${percent} %, ${state}`,
    },
  },
  /** « Mon solde » (F-498, ADR 0658), mêmes textes que le site : l'argent chez Stripe, vu et géré dans MENAO. */
  proBalance: {
    title: "Mon solde",
    ownerOnly: "Le solde et les virements sont réservés au responsable de l'entreprise.",
    noAccount: "Activez le paiement en ligne, dans « Mon entreprise », pour voir votre solde ici.",
    card: {
      arrives: (day: string) => ` arrivent ${day}`,
      waiting: (day: string) => ` disponibles ${day}`,
      ready: " prêts à partir vers votre banque",
      empty: "Voir mes virements",
      refused: "Votre banque a refusé un virement",
      loading: "Votre solde arrive",
    },
    // Le chemin de l'argent.
    soon: "Bientôt sur votre compte",
    paid: "Payé par vos clients",
    paidOn: (day: string, more: boolean) => `Disponible ${more ? "dès " : ""}${day}`,
    paidSoon: "Bientôt disponible",
    paidNone: "Rien en attente",
    paidBack: "Remboursement en cours",
    available: "Disponible",
    availableStep: {
      negatif: "Repris sur vos prochains paiements",
      vide: "Rien pour l'instant",
      arrete: "Stripe attend une information",
      daily: "Part au prochain virement",
      manual: "Quand vous le demandez",
    } as Record<string, string>,
    leaves: (day: string) => `Part ${day}`,
    onTheWay: "En route vers votre banque",
    arrives: (day: string) => `Arrive ${day}`,
    nothingOnTheWay: "Rien en route",
    // Banque.
    bankLabel: "Votre banque",
    noBank: "Votre compte bancaire",
    account: (last4: string) => `Compte •••• ${last4}`,
    manage: "Gérer mes virements",
    never: "L'argent va de vos clients à votre banque. MENAO n'y touche jamais.",
    // Virements.
    transfers: "Mes virements",
    none: "Vos virements s'afficheront ici, dès le premier paiement d'un client.",
    status: {
      pending: "En route",
      in_transit: "En route",
      paid: "Arrivé",
      failed: "Refusé",
      canceled: "Annulé",
    } as Record<string, string>,
    payments: (n: number) => `${n} paiements`,
    transfer: "Virement",
    asked: "Virement demandé",
    askedDetail: "Envoyé à votre demande",
    askedText: "Stripe ne donne pas le détail d'un virement envoyé à votre demande.",
    unknownText: "Le détail de ce virement n'est pas disponible pour le moment.",
    line: {
      paiement: "Paiement",
      remboursement: "Remboursement",
      litige: "Paiement contesté",
      retour: "Virement revenu sur votre solde",
      autre: "Ajustement de Stripe",
    } as Record<string, string>,
    tranche: {
      acompte: "Acompte",
      demarrage: "Démarrage",
      solde: "Solde",
      situation: "Situation",
      acompte_avenant: "Acompte de l'avenant",
      retenue: "Retenue de garantie",
    } as Record<string, string>,
    fees: "Frais Stripe",
    receive: "Vous recevez",
    received: "Reçu sur votre compte",
    returned: "Revenu sur votre solde",
    older: "Voir les virements plus anciens",
    olderLoading: "Chargement…",
    // Réglages.
    auto: "Virement automatique",
    interval: {
      daily: "Chaque jour ouvré",
      weekly: "Chaque semaine",
      monthly: "Chaque mois",
      manual: "Seulement quand je le demande",
    },
    on: {
      weekly: (day: string) => `Le ${day}`,
      monthly: (day: number) => `Le ${day === 1 ? "1er" : day} du mois`,
    },
    monthFees: (month: string) =>
      /^[aeiouéâ]/i.test(month) ? `Frais Stripe d'${month}` : `Frais Stripe de ${month}`,
    monthFeesDetail: "Déjà retirés de vos virements",
    alerts: "Me prévenir",
    alertsOn: "À chaque virement parti, arrivé ou refusé",
    alertsOff: "Seulement si un virement est refusé",
    // Virement refusé, virements arrêtés.
    refusedTitle: (amount: string) => `Votre banque a refusé un virement de ${amount}.`,
    refusedText: "L'argent est revenu sur votre solde. Vérifiez votre IBAN, puis il repartira.",
    checkIban: "Vérifier mon IBAN",
    stoppedTitle: "Vos virements sont en pause.",
    stoppedText: "Stripe attend une information. Votre argent reste sur votre solde.",
    stoppedAction: "Compléter",
    unreadable:
      "Votre solde ne s'affiche pas pour le moment. Votre argent, lui, est bien chez Stripe.",
    // Tiroir « Gérer mes virements ».
    close: "Fermer",
    now: "Disponible maintenant",
    send: "Virer sur mon compte",
    sending: "Envoi…",
    sent: (amount: string, day: string) => `${amount} en route. Arrivée prévue ${day}.`,
    nothingToSend: "Rien à virer pour l'instant.",
    bank: "Compte bancaire",
    change: "Changer",
    secure:
      "Sécurisé par Stripe, qui vous demande de vous identifier avant de changer de compte bancaire.",
    saved: "Enregistré",
    errors: {
      changed: "Votre solde vient de changer. Vérifiez le montant et recommencez.",
      refused: "Stripe n'accepte pas ce virement pour l'instant. Vérifiez votre compte bancaire.",
      demo: "Compte de démonstration : rien ne part vraiment.",
      rate_limited: "Trop d'essais. Réessayez dans un moment.",
      failed: "Rien n'a changé. Vérifiez votre connexion et réessayez.",
    } as Record<string, string>,
  },
  /** Trésorerie sur trois mois (F-486, ADR 0647) : mêmes textes que le site. */
  proCash: {
    title: "Votre compte dans les trois mois",
    good: "Votre compte tient trois mois.",
    goodText: (amount: string, day: string) => `Au plus bas, il resterait ${amount} ${day}.`,
    tight: (day: string) => `Ça passe, mais juste ${day}.`,
    tightText: (amount: string) => `Il ne resterait que ${amount} ce jour-là.`,
    short: (day: string) => `Ça coince ${day}.`,
    shortText: (amount: string) => `Il manquerait ${amount} au plus bas.`,
    advice: "Ce qui aiderait",
    sleeping: "De l'argent à faire rentrer",
    chartLabel: "Votre compte jour par jour",
    moves: "Ce qui rentre et ce qui sort",
    late: "en retard",
    more: (n: number) => `Voir les ${n} mouvements`,
    less: "Réduire",
    from: (amount: string, day: string) => `Calculé depuis ${amount} sur le compte ${day}.`,
    apart: (text: string) => `Pas comptés : ${text}.`,
    and: " et ",
    undated: (amount: string) => `${amount} de chantiers sans date`,
    old: (amount: string) => `${amount} de vieux impayés`,
    waiting: (amount: string) => `${amount} de devis sans réponse`,
    oldBills: (amount: string) =>
      `${amount} de vieilles factures fournisseurs, à marquer payées dans vos dépenses`,
    noCosts: "Ajoutez vos charges : sans elles, le calcul est trop optimiste.",
    update: "Mettre à jour",
    empty: {
      title: "Aurez-vous assez dans trois mois ?",
      text: "Donnez le montant sur votre compte et vos charges. MENAO y ajoute vos chantiers signés, vos factures à payer, et vous dit le jour où ça coince.",
      action: "Voir ma trésorerie",
    },
    form: {
      title: "Votre compte et vos charges",
      close: "Fermer",
      balance: "Sur le compte de l'entreprise aujourd'hui",
      balancePlaceholder: "Exemple : 8 500",
      balanceHint: "Votre banque n'est pas reliée à MENAO. À découvert, mettez un moins devant.",
      costs: "Ce qui sort régulièrement",
      costsHint:
        "Vos factures fournisseurs et vos tickets déjà dans MENAO sont comptés, pas besoin de les ajouter.",
      label: "Nom de la charge",
      amount: (label: string) => `Montant : ${label || "charge"}`,
      amountPlaceholder: "Montant €",
      rhythm: (label: string) => `Rythme : ${label || "charge"}`,
      rhythms: {
        mois: "Par mois",
        trimestre: "Par trimestre",
        an: "Par an",
        une_fois: "Une fois",
      } as Record<string, string>,
      next: "Prochain paiement",
      remove: (label: string) => `Retirer ${label || "cette charge"}`,
      loadError:
        "Impossible d'afficher votre trésorerie pour le moment. Réessayez dans quelques instants.",
      saved: "Trésorerie mise à jour",
      other: "Autre charge",
      save: "Enregistrer",
      saving: "Enregistrement…",
      failed: "Rien n'a été enregistré. Vérifiez votre connexion et réessayez.",
      errors: {
        solde: "Écrivez le montant sur le compte, en chiffres.",
        libelle: "Donnez un nom à chaque charge.",
        montant: "Écrivez un montant pour chaque charge, en chiffres.",
        date: "Choisissez la date du prochain paiement de chaque charge.",
        nombre: "Vous avez atteint le nombre maximum de charges.",
      } as Record<string, string>,
    },
  },
  /** Onglet Argent (lot 101, F-245 ; F-455, ADR 0616) : mêmes textes que le site. */
  proLiveMoney: {
    tab: "Vue d'ensemble",
    clients: "Clients",
    settings: {
      label: "Réglages",
      quotes: "Devis",
      quotesHint: "Prix, conditions, échéancier et document",
      accountant: "Comptable",
      accountantHint: "Factures et dépenses envoyées à votre comptable",
    },
    error: "Impossible d'afficher votre argent pour le moment. Réessayez dans quelques instants.",
    // « À faire rentrer » : paiements dus, devis à relancer ou à terminer.
    followTitle: "À faire rentrer",
    followEmpty: "Rien à relancer : tout est à jour.",
    // Formule sans suivi des paiements : le total, sans le détail (F-491).
    duesTitle: (n: number) => `${n} paiement${n > 1 ? "s" : ""} à recevoir`,
    duesHint: "Voir vos factures",
    openTotal: (total: string, n: number) =>
      `${total} · ${n <= 1 ? `${n} paiement` : `${n} paiements`}`,
    draft: "brouillon",
    revision: "demande une modification",
    sentAgo: (ago: string) => `envoyé ${ago}`,
    remindedAgo: (ago: string) => `relancé ${ago}`,
    actions: { modifier: "Modifier", terminer: "Terminer" },
    allQuotes: "Voir tous les devis",
    // Graphique : un mois touché se lit en grand.
    collectedIn: (month: string) => `Encaissé en ${month}`,
    views: { collected: "Encaissé", margin: "Marge" },
    viewsLabel: "Voir l'encaissé ou la marge",
    bar: (month: string, amount: string) => `${month} : ${amount}`,
    periodTotal: (amount: string, year: number | null) =>
      year === null ? `${amount} en 12 mois` : `${amount} en ${year}`,
    yearsLabel: "Année",
    lastMonths: "12 derniers mois",
    upcoming: "À venir",
    upcomingHint: (n: number) =>
      n > 0
        ? `Reste à payer sur ${n} devis signé${n > 1 ? "s" : ""}`
        : "Aucun devis signé en cours",
    pending: "En attente de signature",
    pendingHint: (n: number) =>
      n > 0 ? `${n} devis envoyé${n > 1 ? "s" : ""}` : "Aucun devis en attente",
    toCollect: "Soldes à réclamer",
    toCollectHint: (n: number) =>
      n > 0
        ? `${n} chantier${n > 1 ? "s" : ""} réceptionné${n > 1 ? "s" : ""} non soldé${n > 1 ? "s" : ""}`
        : "Aucun solde à réclamer",
    marginTitle: (month: string) => `Marge ${deMot(month)}`,
    marginLabel: (month: string) => `Répartition ${deMot(month)} : facturé et dépenses`,
    invoiced: "Facturé HT",
    expensesOf: (n: number) => `Dépenses HT · ${n} pièce${n > 1 ? "s" : ""}`,
    profitsLine: (n: number, range: readonly [number, number] | null) =>
      `${n} chantier${n > 1 ? "s" : ""}${
        range === null
          ? ""
          : range[0] === range[1]
            ? `, ${range[0]}\u00a0%`
            : `, de ${range[0]} à ${range[1]}\u00a0%`
      }`,
    signatureTitle: "Taux de signature",
    signatureLine: (rate: number | null, average: string | null) =>
      [rate === null ? null : `${rate}\u00a0%`, average ? `devis moyen ${average}` : null]
        .filter(Boolean)
        .join(" · ") || "Aucun devis signé sur 6 mois",
    signatureHint: "Part des devis envoyés depuis 6 mois que vos clients ont signés.",
    states: { brouillon: "Brouillons", envoye: "Envoyés", signe: "Signés", refuse: "Refusés" },
    autoHint: "Un rappel à 7, 15 et 30 jours",
    /** Moment « paiement reçu », plein écran à l'ouverture de la notification. */
    received: {
      title: "Paiement reçu",
      amount: (amount: string) => `+${amount}`,
      text: (client: string, what: string, chantier: string) =>
        `${client} a réglé ${what} ${deMot(chantier)}.`,
      what: { acompte_paye: "l'acompte", demarrage_paye: "le démarrage", solde_paye: "le solde" },
      someone: "Votre client",
      invoice: "Facture",
      invoiceSent: (numero: string) => `${numero} envoyée`,
      monthTotal: (month: string) => `Encaissé en ${month}`,
      openChantier: "Voir le chantier",
      close: "Fermer",
    },
  },
  /** Carnet de clients et devis « Mon client » (F-285, ADR 0480). */
  // Règlements et réception notés par l'entreprise (lot 111 C1, ADR 0481).
  // Lot 111 D (F-289, ADR 0484) : signature du devis sur place, comme sur le site.
  proOnsiteSignature: {
    open: "Faire signer sur place",
    title: "Signature sur place",
    yourClient: "votre client",
    handOver: (name: string) =>
      `Tendez le téléphone à ${name}. Il relit le devis, coche les cases, puis signe avec le doigt.`,
    quote: (numero: string) => `Devis ${numero.replace(/^DEVIS-/, "")}`,
    readQuote: "Lire le devis (PDF)",
    consents: {
      document: "J'ai lu et j'accepte le devis.",
      retractation:
        "J'ai reçu l'information sur mon droit de rétractation et le formulaire de rétractation.",
      echeancier: (schedule: string) => `J'accepte l'échéancier : ${schedule}.`,
      cgu_prestataire:
        "J'accepte les conditions d'utilisation de DocuSeal, prestataire de signature électronique.",
      cgu_menao:
        "J'accepte les conditions générales d'utilisation et la politique de confidentialité de MENAO.",
    } as Record<string, string | ((schedule: string) => string)>,
    withdrawalOpen: "Lire l'information et le formulaire de rétractation",
    withdrawalClose: "Masquer l'information",
    withdrawalAttached: "Ils sont joints au devis signé, envoyé par e-mail.",
    email: "Adresse e-mail du client",
    emailHint: "Il y reçoit le code de confirmation et le devis signé.",
    emailError: "Adresse e-mail invalide.",
    otp: "Un code est envoyé par e-mail au client pour confirmer sa signature.",
    checkAll: "Le client doit cocher toutes les cases pour signer.",
    submit: "Continuer vers la signature",
    returned: "Signature reçue : le devis passe à « Signé » dans quelques secondes.",
    // TODO(legal) : L221-10, aucun paiement avant 7 jours après une signature hors établissement.
    paymentWait: (date: string) =>
      `Devis signé chez le client : la loi interdit de demander ou d'encaisser un paiement avant le ${date} inclus (7 jours).`,
  },
  // Lot 112 F1 (F-295, ADR 0488) : avenant au devis signé, comme sur le site.
  proAmendment: {
    open: "Avenant",
    title: "Avenant",
    newTitle: "Nouvel avenant",
    number: (n: number) => `Avenant n° ${n}`,
    status: {
      brouillon: "Brouillon",
      envoye: "Envoyé",
      signe: "Signé",
      refuse: "Refusé",
      annule: "Annulé",
    } as Record<string, string>,
    quoteRef: (numero: string, date: string | null) =>
      date ? `Au ${numero} signé le ${date}` : `Au ${numero}`,
    notSigned:
      "Tant que l'avenant n'est pas signé, les travaux en plus restent à ne pas commencer.",
    dictate: "Dicter",
    redictate: "Redicter",
    dictationTitle: "Dictez l'avenant",
    dictationClose: "Fermer",
    dictationExample:
      "Exemple : « 6 m² de faïence en plus, on retire 4 mètres de plinthes, et un jour de plus. »",
    linesTitle: "Ce qui change",
    plus: "Plus-value",
    moins: "Moins-value",
    addPlus: "Ajouter une plus-value",
    addMoins: "Ajouter une moins-value",
    takeBack: "Reprendre une ligne du devis",
    takeBackTitle: "Reprendre une ligne du devis",
    takeBackClose: "Fermer",
    edit: (designation: string) => `Modifier ${designation}`,
    tooManyLines: "Un avenant compte 50 lignes au plus.",
    noLines: "Ajoutez au moins une ligne.",
    planning: "Effet sur le planning",
    days: (n: number) =>
      n === 0
        ? "Aucun"
        : `${n > 0 ? "+" : "−"}${Math.abs(n)} jour${Math.abs(n) > 1 ? "s" : ""} ouvré${Math.abs(n) > 1 ? "s" : ""}`,
    lessDay: "Un jour de moins",
    moreDay: "Un jour de plus",
    plusHt: "Plus-values HT",
    moinsHt: "Moins-values HT",
    totalHt: "Avenant HT",
    vat: (rate: string) => `TVA ${rate}`,
    totalTtc: "Avenant TTC",
    contractTitle: "Le chantier, avant et après",
    quote: "Devis signé",
    quoteAndAmendments: "Devis et avenants signés",
    amendment: "Avenant",
    newTotal: "Nouveau total",
    payment: "Paiement",
    paymentValue: "Ajouté au solde",
    // Lot 112 F2 (F-296) : acompte à la signature de l'avenant, trop-perçu et remboursement.
    paymentDeposit: (percent: number) => `Acompte ${percent} % à la signature`,
    paymentTitle: "Paiement de l'avenant",
    paymentModes: {
      solde: { title: "Ajouté au solde", hint: "Tout à la réception, avec le solde" },
      acompte: { title: "Acompte à la signature", hint: "Le reste s'ajoute au solde" },
    },
    depositPercentLabel: "Acompte de l'avenant, en %",
    depositProposed: "Proposé : le % d'acompte du devis",
    depositInvalid: "Indiquez un acompte de 1 à 99 %.",
    atSignature: "À la signature",
    addedToBalance: "Ajouté au solde",
    depositTitle: "Acompte de l'avenant",
    depositLine: (percent: number | null) => (percent ? `Acompte ${percent} %` : "Acompte"),
    depositStatus: {
      a_payer: "Demandé",
      en_cours: "Paiement en cours",
      paye: "Payé",
      au_solde: "Compris dans le solde",
    } as Record<string, string>,
    depositPaidOn: (date: string) => `Payé le ${date}`,
    depositInvoice: (numero: string) => `Facture d'acompte ${numero}`,
    withBalance: "Avec le solde",
    // TODO(legal) : L221-10, acompte d'un avenant signé hors établissement (même avertissement que le devis).
    onsiteWait: (date: string) =>
      `Avenant signé chez le client : la loi interdit de demander ou d'encaisser un paiement avant le ${date} inclus (7 jours).`,
    menaoTitle: "Ce que fait MENAO",
    balanceBefore: "Reste à facturer avant l'avenant",
    amendmentTtc: (n: number | null) => (n ? `Avenant n° ${n} TTC` : "Avenant TTC"),
    balanceAfter: "Solde à régler",
    overpaid: "Trop-perçu",
    creditAtSignature: (numero: string) => `Avoir ${numero} à la signature`,
    save: "Enregistrer",
    leaveText: "Vos dernières modifications de l'avenant ne sont pas enregistrées.",
    onsite: "Sur place",
    send: "Envoyer",
    sendTitle: "Envoyer l'avenant ?",
    sendText: "Votre client le reçoit pour le lire et le signer. Il ne se modifie plus ensuite.",
    onsiteTitle: "Faire signer sur place ?",
    onsiteText:
      "L'avenant est envoyé à votre client (il prend son numéro), puis il le signe sur ce téléphone.",
    confirmKeep: "Retour",
    sent: (n: number) => `Avenant n° ${n} envoyé.`,
    readPdf: "Lire le PDF",
    deleteDraft: "Supprimer le brouillon",
    deleteTitle: "Supprimer ce brouillon ?",
    deleteConfirm: "Supprimer",
    deleted: "Brouillon supprimé.",
    cancel: "Annuler l'avenant",
    cancelTitle: "Annuler cet avenant ?",
    cancelText: "La signature en attente est abandonnée. L'avenant garde son numéro.",
    cancelConfirm: "Annuler l'avenant",
    cancelled: "Avenant annulé.",
    signedReturn: "Signature reçue : l'avenant passe à « Signé » dans quelques secondes.",
    onsiteScreen: {
      handOver: (name: string) =>
        `Tendez le téléphone à ${name}. Il relit l'avenant, coche les cases, puis signe avec le doigt.`,
      readAmendment: "Lire l'avenant (PDF)",
      consents: {
        document: "J'ai lu et j'accepte l'avenant.",
        retractation:
          "J'ai reçu l'information sur mon droit de rétractation et le formulaire de rétractation.",
        cgu_prestataire:
          "J'accepte les conditions d'utilisation de DocuSeal, prestataire de signature électronique.",
      } as Record<string, string>,
      withdrawalAttached: "Ils sont joints à l'avenant signé, envoyé par e-mail.",
      emailHint: "Il y reçoit le code de confirmation et l'avenant signé.",
    },
  },
  // Lot 112 F2 (F-296) : remboursement d'un trop-perçu après un avenant, par le patron.
  amendmentRefund: {
    open: "Rembourser",
    title: (name: string | null) => (name ? `Rembourser ${name}` : "Rembourser le client"),
    sheetTitle: "Rembourser le trop-perçu",
    close: "Fermer",
    todo: "À faire",
    refunded: (date: string | null) => (date ? `Remboursé le ${date}` : "Remboursé"),
    byCard: "Par carte, via Stripe",
    byCardHint: "Sur la carte payée via MENAO, depuis votre compte",
    byHand: "Virement ou chèque",
    byHandHint: "Vous notez le remboursement fait",
    submit: (amount: string) => `Rembourser ${amount}`,
    confirmTitle: "Rembourser par carte ?",
    confirmText: (amount: string) =>
      `${amount} sont remboursés sur la carte de votre client, depuis votre compte Stripe. Ce n'est pas annulable.`,
    confirm: "Rembourser",
    keep: "Retour",
    method: "Moyen",
    refundedOn: "Remboursé le",
    cardDone: "Remboursement par carte effectué.",
    done: "Remboursement enregistré.",
    cardFailed:
      "Le remboursement par carte n'a pas pu être fait. Réessayez, ou notez un remboursement fait autrement.",
  },
  // Lot 111 C2b (F-288, ADR 0483) : facture de situation, comme sur le site.
  proSituation: {
    open: "Facture de situation",
    title: (n: number) => `Situation n° ${n}`,
    locked:
      "Les factures de situation (avancement des travaux, acomptes repris) ne sont pas comprises dans votre formule.",
    intro:
      "Indiquez l'avancement de chaque partie du devis, depuis le début du chantier. Seule la différence avec la situation précédente est facturée.",
    noSection: "Travaux",
    percent: "Avancement (%)",
    already: (percent: number) => `Déjà facturé : ${percent} %`,
    work: (amount: string, percent: number) =>
      `Travaux réalisés : ${amount} HT, soit ${percent} % du devis`,
    deposits: (amount: string) => `Acomptes versés (${amount}) repris au prorata`,
    totalHt: "Total HT",
    vat: (rate: string) => `TVA ${rate}`,
    totalTtc: "Montant de la situation",
    // Retenue de garantie du devis signé (lot 114, F-308) : déduite après le total.
    retention: (percent: number) => `Retenue de garantie ${percent} %`,
    netToPay: "Net à payer",
    retentionCaution: "Retenue remplacée par une caution bancaire",
    dueOn: "À régler avant le",
    complete: "Tout est à 100 % : le dernier pourcentage se facture avec le solde, à la réception.",
    // Lot 112 F2 (F-296) : une partie par avenant signé, moins-values déduites en entier.
    amendmentsTitle: "Avenants signés",
    amendmentMoins: (label: string) => `${label} · moins-values`,
    removed: "Retiré : déduit en entier",
    workQuote: "Travaux faits · devis",
    workAmendments: "Travaux faits · avenants",
    nothing: "Augmentez l'avancement d'au moins une partie.",
    notice:
      "La facture est numérotée et rangée dans les documents du chantier. Son montant sera déduit de la facture de solde.",
    submit: "Émettre la situation",
    done: (numero: string) => `Situation ${numero} émise.`,
  },
  proSettlement: {
    open: "J'ai reçu le règlement",
    title: "J'ai reçu un règlement",
    close: "Fermer",
    kinds: {
      acompte: "Acompte à la signature",
      demarrage: "Paiement au démarrage",
      solde: "Solde à la réception",
      acompte_avenant: "Acompte de l'avenant",
      retenue: "Retenue de garantie",
    } as Record<string, string>,
    amountPlanned: "Montant de l'échéancier",
    methods: {
      virement: "Virement",
      cheque: "Chèque",
      especes: "Espèces",
      carte_hors_menao: "Carte hors MENAO",
    } as Record<string, string>,
    receivedOn: "Reçu le",
    reference: "Référence (facultatif)",
    referencePlaceholder: "N° de chèque, libellé du virement…",
    cashAdvice:
      "Au-delà de 1 000 €, un paiement en espèces peut être interdit : vérifiez avant de l'accepter.",
    notice:
      "La facture est émise comme après un paiement par carte. MENAO ne touche aucun argent : vous notez ce que vous avez reçu.",
    submit: "Enregistrer et facturer",
    done: (numero: string | null) =>
      numero ? `Règlement enregistré, facture ${numero} émise.` : "Règlement enregistré.",
    nextBalance: (name: string) => `Encaissez le solde de ${name}`,
    nextBalanceText:
      "Dès que le solde est reçu, notez-le : la facture part et le chantier est clôturé.",
    reception: {
      open: "Noter la réception",
      openLift: "Noter la levée des réserves",
      title: "Réception des travaux",
      liftTitle: "Levée des réserves",
      text: (name: string) =>
        `${name} a constaté les travaux avec vous. Notez la date et, s'il y en a, les réserves.`,
      liftText: "Les réserves sont levées : le chantier passe à « réceptionné ».",
      date: "Date",
      reserves: "Réserves (facultatif)",
      reservesPlaceholder: "Ce qui reste à reprendre, s'il y a lieu",
      submit: "Enregistrer",
      done: "Réception enregistrée.",
      next: (name: string) => `Notez la réception avec ${name}`,
      nextText:
        "Votre client n'a pas de compte MENAO : une fois les travaux constatés ensemble, notez la réception ici.",
    },
  },
  proClients: {
    title: "Mes clients",
    newQuote: "Nouveau devis",
    chip: "Mon client",
    chipMenao: "Client MENAO",
    kinds: { particulier: "Particulier", pro: "Professionnel" },
    search: "Rechercher un client",
    empty: "Aucun client pour l'instant. Ajoutez le premier en dix secondes.",
    noMatch: "Aucun client ne correspond.",
    newClient: "Nouveau client",
    newParticulier: "Nouveau particulier",
    newPro: "Nouvelle entreprise",
    proLockedText:
      "Les clients professionnels (SIREN, TVA, adresse de facturation) ne sont pas compris dans votre formule.",
    summary: (chantiers: number) =>
      chantiers === 0
        ? "Aucun chantier"
        : chantiers === 1
          ? "1 chantier"
          : `${chantiers} chantiers`,
    menaoHint: "Venu par votre fiche MENAO",
    showArchived: (n: number) => `Voir les clients rangés (${n})`,
    hideArchived: "Masquer les clients rangés",
    edit: "Modifier la fiche",
    signedTotal: "Devis signés",
    nothingSigned: "Aucun pour l'instant",
    chantiersLabel: "Chantiers",
    lastActivity: (date: string) => `Dernière activité le ${date}`,
    call: (name: string) => `Appeler ${name}`,
    archive: "Ranger ce client",
    unarchive: "Ressortir ce client",
    forWho: "Pour qui ?",
    chantierTitle: "Titre du chantier",
    chantierPlaceholder: "Rénovation du séjour",
    otherAddress: "Adresse du chantier différente de celle du client",
    create: "Créer le devis",
    form: {
      editTitle: "Modifier le client",
      kind: "Type de client",
      companySearch: "SIREN ou nom de l'entreprise",
      companyFound: "Trouvée au registre : nom, SIREN et adresse du siège remplis.",
      companyNone: "Aucune entreprise trouvée.",
      companyUnavailable: "Le registre ne répond pas pour le moment.",
      companyName: "Nom de l'entreprise",
      siren: "SIREN",
      sirenFound: (name: string) => `Vérifié au registre : ${name}.`,
      sirenUnknown:
        "Ce SIREN est introuvable au registre. Vérifiez-le : vos factures électroniques partiraient vers une autre entreprise.",
      vat: "N° de TVA intracommunautaire (facultatif)",
      firstName: "Prénom",
      lastName: "Nom",
      contactFirstName: "Prénom du contact",
      contactLastName: "Nom du contact",
      email: "E-mail",
      emailHint: "Pour lui envoyer le devis et le devis signé.",
      phone: "Téléphone",
      address: "Adresse",
      billingAddress: "Adresse de facturation",
      postcode: "Code postal",
      city: "Ville",
      notes: "Notes privées",
      save: "Enregistrer le client",
      saved: "Client enregistré.",
    },
    openChantier: "Ouvrir son dernier chantier",
    openOnlyChantier: "Ouvrir son chantier",
    chantiersFailed: "La liste de ses chantiers n'a pas pu être chargée.",
    card: {
      call: "Appeler",
      write: "Écrire",
      linkHint:
        "Lien personnel et sécurisé : votre client lit, signe ou refuse le devis sans créer de compte.",
      share: "Partager le lien du devis",
      shareMessage: (title: string, url: string) => `Votre devis pour ${title} : ${url}`,
      resend: "Renvoyer par e-mail",
      resent: "E-mail renvoyé.",
      noEmail: "Pas d'e-mail dans la fiche : partagez le lien par SMS ou WhatsApp.",
      notOpened: "Devis pas encore ouvert",
      opened: (count: number, date: string) =>
        `Ouvert ${count === 1 ? "1 fois" : `${count} fois`}, la dernière le ${date}`,
    },
    // Relances des devis sans réponse (F-306), comme dans les réglages de devis du site.
    reminders: {
      title: "Relances des devis sans réponse",
      intro:
        "MENAO relance vos clients par e-mail quand un devis reste sans réponse, puis peu avant la fin de sa validité.",
      days: "Relance après",
      daysUnit: "jours sans réponse",
      daysHint: "0 pour ne pas relancer.",
      beforeEnd: "Relancer aussi 3 jours avant la fin de validité",
      message: "Votre mot, ajouté aux relances",
      messageHint: "Facultatif, 500 caractères au plus.",
      save: "Enregistrer",
      saved: "Relances enregistrées.",
      error: "Les relances n'ont pas pu être chargées. Réessayez.",
    },
  },
  // « Mes réglages de devis » (lot 116, F-307) : trois blocs enregistrés à chaque changement et le
  // devis d'exemple dessiné comme le PDF, comme sur le site.
  proQuoteSettings: {
    title: "Mes réglages de devis",
    back: "Argent",
    backToList: "Réglages de devis",
    error: "Vos réglages de devis n'ont pas pu être chargés. Tirez vers le bas pour réessayer.",
    sampleCompany: "Votre entreprise",
    status: { saving: "Enregistrement…", saved: "Enregistré", error: "Non enregistré" },
    saveError: "Ce changement n'a pas pu être enregistré. Réessayez.",
    blocks: { prix: "Mes prix", conditions: "Mes conditions", document: "Mon document" },
    openBlock: (name: string, summary: string) => `${name} : ${summary}`,
    more: (label: string) => `Plus d'options : ${label}`,
    less: "Moins d'options",
    summary: {
      hour: (price: string) => `${price} de l'heure`,
      hourMissing: "Prix de l'heure à régler",
      coef: (coef: string) => `fournitures × ${coef}`,
      autoOn: "brouillon automatique",
      autoOff: "sans brouillon automatique",
      vat: (rate: string) => `TVA ${rate}`,
      vatNone: "TVA selon la ligne",
      vatExempt: "Sans TVA",
      reminder: (days: number) =>
        days > 0 ? `relance après ${days} jour${days > 1 ? "s" : ""}` : "sans relance",
      logo: "logo",
      noLogo: "sans logo",
      retention: (percent: number) => `retenue ${percent} %`,
      caution: "caution bancaire",
    },
    validity: { 15: "15 jours", 30: "30 jours", 60: "2 mois", 90: "3 mois" } as Record<
      number,
      string
    >,
    validityDays: (days: number) => `${days} jours`,
    validityShort: { 15: "15 j", 30: "30 j", 60: "2 mois", 90: "3 mois" } as Record<number, string>,
    prices: {
      hourPrice: "Prix de l'heure",
      hourPriceHint: "Hors taxes. Chiffre la main-d'œuvre de vos ouvrages.",
      perHour: "€ / h",
      coef: "Coefficient des fournitures",
      coefHint: "Prix d'achat × coefficient = prix de vente (1,30 par exemple).",
      autoTitle: "Préparer un brouillon dès que j'accepte une demande",
      autoText: "Demandes reçues et demandes directes de vos clients.",
      moreLabel: "coût de l'heure et alerte de marge",
      hourCost: "Coût de l'heure",
      hourCostHint: "Salaire chargé, ou la rémunération que vous visez.",
      alert: "Alerte de marge",
      alertUnit: "%",
      alertHint: "Facultatif : sans seuil, pas d'alerte.",
      invalidEuros: "Indiquez un montant en euros, par exemple 55 ou 55,50.",
      invalidCoef: "Indiquez un coefficient entre 0,5 et 10, par exemple 1,30.",
      invalidAlert: "Indiquez un pourcentage entre 0 et 90.",
    },
    conditions: {
      vatTitle: "TVA proposée",
      vatChoices: [
        { bp: 1000, rate: "10 %", hint: "Rénovation" },
        { bp: 550, rate: "5,5 %", hint: "Énergie" },
        { bp: 2000, rate: "20 %", hint: "Neuf, pro" },
        { bp: null, rate: "Aucun", hint: "Selon la ligne" },
      ] as const,
      vatHint: "Le taux de départ de chaque devis. Vous le changez pour un devis ou une ligne.",
      vatExempt: "Votre entreprise ne facture pas la TVA.",
      vatExemptText: "Vos devis portent la mention « TVA non applicable, art. 293 B du CGI ».",
      vatExemptSource: "D'après vos informations d'entreprise.",
      validityTitle: "Validité",
      validityAside: "« Valable jusqu'au… » sur le devis",
      scheduleTitle: "Échéancier de paiement",
      scheduleAside: (total: string) => `Exemple sur un devis de ${total} TTC`,
      presetsLabel: "Échéanciers tout faits",
      presets: [
        { key: "30-70", deposit: 30, start: 0, label: "30 / 70" },
        { key: "30-40-30", deposit: 30, start: 40, label: "30 / 40 / 30" },
        { key: "50-50", deposit: 50, start: 0, label: "50 / 50" },
        { key: "sans", deposit: 0, start: 0, label: "Sans acompte" },
      ] as const,
      custom: "Sur mesure",
      rows: {
        signature: { title: "À la signature", hint: "Payé en ligne dès que le client signe" },
        demarrage: { title: "Au démarrage", hint: "Demandé le jour où le chantier commence" },
        reception: { title: "À la réception", hint: "Le reste, calculé" },
      },
      percentLabel: (title: string) => `${title}, en pourcentage`,
      // Paiement en plusieurs fois avec Alma (F-447), mêmes textes que le site.
      installments: {
        title: "Paiement en plusieurs fois",
        toggle: "Mes clients peuvent payer en 2, 3 ou 4\u00a0fois",
        hint: "Avec Alma, de 50 à 5\u00a0000\u00a0€ par paiement. Vous recevez toute la somme en une fois, Alma se charge des échéances.",
        fees: (amount: string) => `Vos frais, retenus sur le paiement. Exemple sur ${amount}`,
        times: (count: number) => `${count} fois`,
        steps: {
          formule: "Non compris dans votre formule.",
          compte: "Activez d'abord vos paiements en ligne dans Mon entreprise.",
          entreprise: "Alma n'accepte pas les entreprises individuelles pour le moment.",
          verification: "Alma n'a pas encore accepté votre entreprise.",
        },
      },
      remindersTitle: "Relances",
      remindersAside: "Par e-mail, au nom de votre entreprise",
      reminderAfter: "Relancer le client s'il n'a pas signé, après",
      reminderDays: (days: number) => `${days} j`,
      reminderDaysLabel: (days: number) => `${days} jour${days > 1 ? "s" : ""}`,
      beforeEnd: "Et 3 jours avant la fin de validité",
      moreLabel: "texte de la relance, retenue de garantie",
      message: "Votre mot, ajouté aux relances",
      messageHint: "Facultatif, 500 caractères au plus.",
      // Retenue de garantie par défaut (F-308), mêmes textes que le site.
      retentionTitle: "Retenue de garantie par défaut",
      retentionChoices: { aucune: "Aucune", retenue: "Retenue", caution: "Caution bancaire" },
      retentionPercentLabel: "Taux de la retenue, en %",
      retentionPercentUnit: "%",
      retentionPercentMax: "5 % au plus",
      retentionHint: "Proposée sur chaque nouveau devis ; vous pouvez la changer devis par devis.",
    },
    document: {
      templateTitle: "Modèle",
      templates: {
        classique: { name: "Classique", hint: "Sobre, sur fond blanc" },
        moderne: { name: "Moderne", hint: "Bandeau de couleur, tableau marqué" },
        compact: { name: "Compact", hint: "Plus de lignes par page, colonnes détaillées" },
      },
      colorTitle: "Couleur",
      colors: {
        bleu: "Bleu MENAO",
        marine: "Marine",
        sapin: "Vert sapin",
        terracotta: "Terracotta",
        anthracite: "Anthracite",
        bordeaux: "Bordeaux",
      },
      logoTitle: "Logo",
      logoName: "Logo de Mon entreprise",
      logoHint: "Le même sur vos devis, factures et avenants",
      logoNone: "Aucun logo pour l'instant",
      logoAlt: "Logo de votre entreprise",
      logoChange: "Changer",
      logoAdd: "Ajouter",
      noteTitle: "Note en bas de vos devis",
      noteCount: (n: number, max: number) => `Facultatif · ${n} / ${max}`,
      noteHint: "Vos conditions habituelles : garanties, accès au chantier, fournitures.",
    },
    preview: {
      cardTitle: "Votre devis, tel quel",
      cardLead: "Le vrai PDF avec vos réglages",
      open: "Voir l'aperçu",
      title: "Votre devis, tel quel",
      close: "Fermer l'aperçu",
      pinch: (page: number, total: number) => `Pincez pour agrandir · page ${page} sur ${total}`,
      pageOf: (page: number, total: number) => `Page ${page} sur ${total}`,
      pageLabel: (page: number, total: number) => `Devis d'exemple, page ${page} sur ${total}`,
      templatesLabel: "Modèle du document",
      loading: "Préparation de l'aperçu…",
      error: "L'aperçu n'a pas pu être préparé.",
    },
  },
  proChantiers: {
    title: "Chantiers",
    all: "Tous mes chantiers",
    empty:
      "Aucun chantier pour le moment. Fixez un rendez-vous depuis une demande pour créer votre premier chantier.",
    error: "Vos chantiers n'ont pas pu être chargés. Tirez vers le bas pour réessayer.",
    // Refonte « Nette » (lot 3) : chiffres, filtres par phase, avancement en 5 étapes.
    figures: {
      label: "Vos chantiers en chiffres",
      appointments: "rendez-vous",
      waiting: "attente client",
      works: "en travaux",
    },
    filters: {
      tous: "Tous",
      avant_devis: "Avant devis",
      devis_paiement: "Devis et paiement",
      travaux: "Travaux",
      termines: "Terminés",
    },
    finishedTitle: "Terminés",
    step: (label: string, n: number, total: number) => `${label} · ${n}/${total}`,
    stepSpoken: (label: string, n: number, total: number) =>
      `Avancement : ${label}, étape ${n} sur ${total}`,
    // Visite passée, devis pas encore envoyé (chantierNext).
    quoteToSend: "Devis à envoyer",
    stepsDone: "Terminé",
    stepsDoneSpoken: "Avancement : toutes les étapes franchies",
    // Prochaine étape quand il n'y a pas de date de rendez-vous ou de démarrage.
    next: {
      demande_envoyee: "Rendez-vous à fixer",
      rdv_planifie: "Rendez-vous à fixer",
      devis_envoye: "Signature du client attendue",
      devis_en_revision: "Devis à modifier",
      devis_signe: "Acompte attendu",
      acompte_paye: "Date de démarrage à fixer",
      planifie: "Date de démarrage à fixer",
      en_cours: "Fin des travaux à déclarer",
      travaux_termines: "Réception par le client",
      reserves_a_lever: "Réserves à lever",
      receptionne: "Solde attendu",
      cloture: "Chantier terminé",
      en_litige: "Litige en cours",
      annule: "Chantier annulé",
      devis_refuse: "Devis refusé",
    },
    status: {
      demande_envoyee: "Demande reçue",
      rdv_planifie: "Rendez-vous planifié",
      devis_envoye: "Devis envoyé",
      devis_en_revision: "Devis à revoir",
      devis_refuse: "Devis refusé",
      devis_signe: "Devis signé",
      acompte_paye: "Acompte payé",
      planifie: "Chantier planifié",
      en_cours: "Travaux en cours",
      travaux_termines: "Travaux terminés",
      reserves_a_lever: "Réserves à lever",
      receptionne: "Chantier réceptionné",
      cloture: "Chantier clôturé",
      en_litige: "Litige en cours",
      annule: "Chantier annulé",
    },
    notFound: "Ce chantier est introuvable.",
  },
  /** Dernier devis envoyé, vu par l'artisan (F-21, F-31) : mêmes textes que le site. */
  proQuoteSent: {
    title: "Devis envoyé",
    // Titre qui suit l'état du devis (F-263).
    titleSigned: "Devis signé",
    titleRefused: "Devis refusé",
    summary: (numero: string, amount: string) => `N° ${numero} · ${amount} TTC`,
    sentOn: (day: string, until: string) => `Envoyé le ${day}, valable jusqu'au ${until}`,
    revision: "Le client demande une modification :",
    refused: (reason: string) => `Le client a refusé le devis : ${reason}.`,
    signed: (date: string) => `Le client a signé le devis le ${date}.`,
    depositPaid: (amount: string, date: string) => `Acompte ${deMot(amount)} payé le ${date}.`,
    depositInvoice: (numero: string) => `Télécharger la facture d'acompte ${numero}`,
    depositInProgress: "Paiement de l'acompte en cours (virement ou prélèvement en attente).",
    depositWaiting: "En attente du paiement de l'acompte par le client.",
    viewSigned: "Télécharger le devis signé",
    viewPdf: "Télécharger le PDF",
    refusalReasons: {
      trop_cher: "prix trop élevé",
      autre_artisan: "un autre artisan a été choisi",
      projet_reporte: "projet reporté",
      autre: "autre raison",
    },
  },
  /** Notifications push (F-41) : invitation à les activer sur l'accueil. */
  push: {
    /** Nom du canal Android, dans les réglages du téléphone. */
    calls: "Appels de l'assistante",
    /** Boutons dans la notification elle-même (F-381). */
    actions: {
      accept: "Accepter",
      view: "Voir",
      reply: "Répondre",
      send: "Envoyer",
      placeholder: "Votre message",
    },
    title: "Ne manquez rien de vos chantiers",
    text: "Recevez une notification pour vos rendez-vous, devis, paiements et messages, même application fermée.",
    enable: "Activer les notifications",
    later: "Plus tard",
    deniedMessages: "Notifications désactivées : vous ne serez pas prévenu des nouveaux messages.",
    openSettings: "Les activer dans les réglages",
  },
  /** Micro refusé auparavant : le téléphone ne redemande plus (F-449). */
  /** Accord avant tout envoi à l'IA (F-467, ADR 0630). */
  aiConsent: {
    title: "Utiliser l'IA de MENAO ?",
    text: "Pour vous répondre, écrire ce que vous dictez et lire vos photos et documents, MENAO envoie ce contenu à deux prestataires d'IA : Anthropic (Claude) et Mistral AI. Sans votre accord, rien ne leur est envoyé depuis l'appli. Vous pouvez changer d'avis dans « Mon compte ».",
    allow: "Autoriser",
    refuse: "Ne pas autoriser",
    more: "En savoir plus",
    row: "Autoriser l'IA de MENAO",
    needed: "Cette fonction a besoin de l'IA. Vous pouvez l'autoriser dans « Mon compte ».",
  },
  microphone: {
    title: "Micro désactivé pour MENAO",
    text: "Activez « Micro » dans les réglages du téléphone, puis revenez dicter.",
    later: "Plus tard",
    open: "Ouvrir les réglages",
  },
  /** Synchronisation avec le calendrier du téléphone (ADR 0203). */
  phoneCalendar: {
    text: "Vos rendez-vous MENAO apparaissent tout de suite dans votre calendrier (iCloud, Google, Outlook…), et MENAO tient compte de vos autres rendez-vous.",
    privacy:
      "MENAO ne lit que les heures de début et de fin de vos autres rendez-vous, jamais leur titre ni leur détail.",
    allow: "Autoriser l'accès au calendrier",
    denied: "MENAO n'a pas accès à votre calendrier. Autorisez-le dans les réglages du téléphone.",
    openSettings: "Ouvrir les réglages",
    write: "Ajouter mes rendez-vous MENAO à mon calendrier",
    writeTo: "Dans le calendrier",
    read: "Tenir compte de mes autres rendez-vous",
    readFrom: "Calendriers pris en compte",
    readOnly: "lecture seule",
    syncNow: "Synchroniser maintenant",
    lastSync: (when: string) => `Dernière synchronisation : ${when}`,
    neverSynced: "Pas encore synchronisé.",
    done: "Calendrier synchronisé.",
    failed: "La synchronisation n'a pas abouti. Réessayez.",
    noCalendar: "Aucun calendrier modifiable sur ce téléphone.",
    eventTitle: (kind: string, title: string | null) =>
      title ? `${kind} MENAO · ${title}` : `${kind} MENAO`,
    eventNotes: "Rendez-vous MENAO. Le détail est dans l'application MENAO.",
  },
  /** Cadrage de la photo de profil avant l'envoi (ADR 0202), comme sur le site. */
  avatarFramer: {
    title: "Cadrer votre photo",
    hint: "Faites glisser l'image et pincez pour zoomer : le rond montre ce qui apparaîtra sur votre fiche et dans les messages.",
    zoomIn: "Zoomer",
    zoomOut: "Dézoomer",
    fit: "Image entière",
    fill: "Remplir le rond",
    background: "Fond",
    white: "Fond blanc",
    black: "Fond noir",
    confirm: "Valider le cadrage",
    cancel: "Annuler",
  },
  /** Photos du téléphone (journal, messagerie, signalement) : appareil photo ou photothèque. */
  photos: {
    camera: "Prendre une photo",
    library: "Choisir dans mes photos",
    cancel: "Annuler",
    cameraDenied:
      "MENAO n'a pas accès à l'appareil photo. Autorisez-le dans les réglages du téléphone.",
    failed: "Les photos n'ont pas pu être ouvertes. Réessayez.",
  },
  /** Documents PDF (devis, factures, PV), proposés au partage du téléphone. */
  // Avenant reçu par le particulier (F-295, ADR 0488), comme sur le site.
  amendment: {
    proposes: (company: string) => `${company} vous propose un avenant`,
    number: (n: number) => `Avenant n° ${n}`,
    changes: "Ce qui change (TTC)",
    quote: "Devis signé",
    amendment: "Avenant",
    newTotal: "Nouveau total",
    planning: (days: number) =>
      days > 0
        ? `Le chantier dure ${days} jour${days > 1 ? "s" : ""} ouvré${days > 1 ? "s" : ""} de plus.`
        : `Le chantier dure ${-days} jour${days < -1 ? "s" : ""} ouvré${days < -1 ? "s" : ""} de moins.`,
    payment: (negative: boolean) =>
      negative
        ? "Le montant de l'avenant est déduit du solde, payé à la réception des travaux."
        : "Le montant de l'avenant s'ajoute au solde, payé à la réception des travaux.",
    // Lot 112 F2 (F-296) : acompte à la signature de l'avenant, trop-perçu remboursé.
    paymentDeposit: (percent: number, amount: string) =>
      `Acompte de ${percent} % (${amount}) à la signature, le reste s'ajoute au solde payé à la réception.`,
    deposit: {
      title: "Acompte de l'avenant",
      signedTag: (n: number | null) => (n ? `Avenant n° ${n} signé` : "Avenant signé"),
      lead: (percent: number, n: number | null) =>
        `${percent} % de l'avenant${n ? ` n° ${n}` : ""}, le reste avec le solde à la réception.`,
      amendmentTtc: (n: number | null) => (n ? `Avenant n° ${n} TTC` : "Avenant TTC"),
      line: (percent: number) => `Acompte ${percent} %`,
      withBalance: "Avec le solde",
      payNow: "À payer maintenant",
      payCard: "Payer par carte",
      payTransfer: "Payer par virement",
      transferText: (company: string) =>
        `Demandez ses coordonnées bancaires à ${company} : il note votre virement dès réception.`,
      transferWrite: (company: string) => `Écrire à ${company}`,
      transferKeep: "Fermer",
      yourArtisan: "votre artisan",
      direct: (company: string) =>
        `Paiement versé directement à ${company}. La facture d'acompte arrive par e-mail.`,
      unavailable:
        "Le paiement de l'acompte n'est pas disponible pour le moment. Réessayez dans un instant.",
      inProgress: "Paiement de l'acompte en cours de confirmation.",
      returned: "Paiement reçu : l'acompte passe à « Payé » dans quelques secondes.",
      // TODO(legal) : L221-10, acompte d'un avenant signé hors établissement.
      onsiteWait: (date: string) =>
        `Avenant signé chez vous : aucun paiement ne peut vous être demandé avant le ${date} inclus (7 jours).`,
      cta: "Payer l'acompte",
      row: (n: number | null) => (n ? `Acompte avenant n° ${n}` : "Acompte avenant"),
      status: {
        a_payer: "À payer",
        en_cours: "Paiement en cours",
        paye: "Payé",
        au_solde: "Compris dans le solde",
      } as Record<string, string>,
      paidOn: (date: string) => `Payé le ${date}`,
    },
    owes: (company: string, amount: string) => `${company} vous doit ${amount}`,
    refundedOn: (date: string) => `Remboursé le ${date}`,
    readPdf: "Lire le PDF",
    ask: "Poser une question",
    sign: "Signer l'avenant",
    refuse: "Refuser",
    refuseTitle: "Refuser l'avenant ?",
    refuseText: (company: string) => `${company} est prévenu. Le devis signé reste inchangé.`,
    refuseConfirm: "Refuser",
    refuseKeep: "Retour",
    refused: "Avenant refusé.",
    status: {
      envoye: "À signer",
      signe: "Signé",
      refuse: "Refusé",
      annule: "Annulé",
    } as Record<string, string>,
    signature: {
      title: "Signer l'avenant",
      intro: "Relisez l'avenant, cochez les cases, puis signez avec un code de confirmation.",
      consents: {
        document: "J'ai lu et j'accepte l'avenant.",
      },
      signed: "Signature reçue : l'avenant passe à « Signé » dans quelques secondes.",
    },
  },
  pdf: {
    failed: "Le document n'a pas pu être téléchargé. Réessayez dans un instant.",
  },
  /** Aperçu d'un document du chantier (devis, facture, PV), comme le PDF ouvert sur le site. */
  documentPreview: {
    pdf: "Télécharger le PDF",
    signedPdf: "Télécharger le devis signé",
    open: (title: string, meta: string) => `${title}, ${meta} : ouvrir l'aperçu`,
    notFound: "Ce document est introuvable.",
    signedTag: "Signé",
  },
  ago: {
    now: "à l'instant",
    minutes: (n: number) => `il y a ${n} min`,
    hours: (n: number) => `il y a ${n} h`,
    days: (n: number) => (n <= 1 ? "hier" : `il y a ${n} jours`),
    today: "Aujourd'hui",
    tomorrow: "demain",
    yesterday: "Hier",
  },
  lieux: {
    appartement: "En appartement",
    maison: "En maison",
    jardin: "Dans un jardin",
    entreprise: "En entreprise",
  },
  surfaces: {
    moins_10: "< 10 m²",
    "10_20": "10 à 20 m²",
    "20_50": "20 à 50 m²",
    plus_50: "> 50 m²",
  },
  // Budget approximatif, en euros TTC (ADR 0163).
  budgets: {
    moins_1000: "Moins de 1\u00a0000\u00a0€",
    "1000_5000": "1\u00a0000 à 5\u00a0000\u00a0€",
    "5000_15000": "5\u00a0000 à 15\u00a0000\u00a0€",
    "15000_50000": "15\u00a0000 à 50\u00a0000\u00a0€",
    plus_50000: "Plus de 50\u00a0000\u00a0€",
  },
  /** Pages de bienvenue de la première ouverture (F-244, lot 100). */
  welcome: {
    skip: "Passer",
    client: "Je cherche un artisan",
    artisan: "Je suis artisan",
    haveAccount: "Déjà un compte ?",
    signIn: "Me connecter",
    page: (n: number) => `Page ${n} sur 3`,
    verifyBadge: "Chaque artisan est vérifié par MENAO",
    verifyTitle: "Comment on vérifie\nun artisan",
    stepsTitle: "Comment ça marche",
  },
  guest: {
    // Aperçus fictifs, toujours floutés, derrière le voile des onglets sans compte (F-244).
    previews: {
      chantiers: [
        { title: "Rénovation de la salle de bain", artisan: "Yanis", status: "Travaux en cours" },
        { title: "Peinture du séjour", artisan: "Nathalie", status: "Devis signé" },
      ],
      conversation: "Yanis · Carrelage",
      bubbles: [
        { mine: false, text: "Bonjour, je passe jeudi à 9 h pour prendre les mesures." },
        { mine: true, text: "Parfait, merci ! Le code de l'immeuble est dans la demande." },
        { mine: false, text: "Voici le devis, avec la faïence choisie ensemble." },
      ],
      quoteFile: "Devis · Salle de bain",
      documents: [
        { title: "Devis signé", text: "Salle de bain · 3 293,51 €", kind: "devis" },
        { title: "Facture d'acompte", text: "Salle de bain · 988,05 €", kind: "facture" },
        { title: "Procès-verbal de réception", text: "Peinture du séjour", kind: "pv" },
        { title: "Facture de solde", text: "Peinture du séjour · 1 240 €", kind: "facture" },
      ],
      notifications: [
        { title: "Nouveau devis de Yanis", text: "Rénovation de la salle de bain" },
        { title: "Nathalie a répondu", text: "Peinture du séjour" },
        { title: "Rendez-vous confirmé", text: "Jeudi à 9 h" },
      ],
      artisans: [
        { name: "Yanis", trade: "Carreleur" },
        { name: "Nathalie", trade: "Peintre" },
        { name: "Karim", trade: "Plombier" },
      ],
    },
    spaceTitle: "Votre espace MENAO",
    spaceText: "Gratuit, il vous accompagne de la demande jusqu'à la réception du chantier.",
    benefits: [
      "Suivez vos demandes et vos chantiers",
      "Échangez avec vos artisans",
      "Retrouvez vos devis et vos factures",
    ],
    createAccount: "Créer mon compte",
    haveAccount: "Vous avez déjà un compte ?",
    signIn: "Me connecter",
    artisansTitle: "Mes artisans",
    chantiers: {
      title: "Suivez vos chantiers",
      text: "Créez votre compte pour retrouver vos demandes, vos devis et l'avancement de vos travaux.",
    },
    messages: {
      title: "Échangez avec vos artisans",
      text: "Avec un compte, vous discutez avec vos artisans et retrouvez leurs réponses ici.",
    },
    documents: {
      title: "Retrouvez vos documents",
      text: "Avec un compte, vos devis signés, vos factures et vos PV de réception sont rangés ici.",
    },
    notifications: {
      title: "Restez informé",
      text: "Avec un compte, vous êtes prévenu des réponses des artisans, des devis et des paiements.",
    },
    artisans: {
      title: "Retrouvez vos artisans",
      text: "Avec un compte, les artisans qui ont travaillé pour vous sont rangés ici : redemandez-leur un devis en un toucher.",
    },
    artisanTitle: "Vous êtes artisan ?",
    // Règle 10 : l'inscription pro se fait dans l'application, jamais l'abonnement (ADR 0113).
    artisanText:
      "Recevez des demandes de chantier près de chez vous. Créez votre profil en 2 minutes.",
    artisanCta: "Créer mon profil professionnel",
    helpTitle: "Besoin d'aide ?",
    faq: "Questions fréquentes",
    contact: "Nous contacter",
  },
  /** Photos ouvertes en grand (journal, messages, demandes, signalements, fiche de l'artisan). */
  photoViewer: {
    open: (i: number, n: number) => `Agrandir la photo ${i} sur ${n}`,
    alt: (i: number, n: number) => `Photo ${i} sur ${n}`,
    counter: (i: number, n: number) => `${i} / ${n}`,
    close: "Fermer",
    previous: "Photo précédente",
    next: "Photo suivante",
  },
  /**
   * « Mon profil » de l'artisan (ADR 0129), ouvert par la photo de l'en-tête : la fiche,
   * l'entreprise, la conformité, l'argent et le compte, avec l'état de chaque rubrique. Jamais
   * d'abonnement ni de lien vers le site (règle 10).
   */
  /**
   * Comptes d'équipe (F-89, ADR 0240), comme sur le site : « Mon équipe » du patron. Ni formule ni
   * lien vers le site (CLAUDE.md règle 10).
   */
  // Équipe d'un chantier (ADR 0241) : le patron ou le chef choisit qui y travaille.
  proChantierTeam: {
    title: "Équipe sur ce chantier",
    intro:
      "Les ouvriers ne voient que les chantiers qui leur sont attribués : journal, photos, messages et rendez-vous, sans aucun montant.",
    assigned: "Attribué",
    error: "L'équipe du chantier n'a pas pu être enregistrée. Réessayez.",
  },
  proTeam: {
    title: "Mon équipe",
    lead: "Invitez vos salariés : chacun a son propre accès à MENAO, dans l'application et sur le site.",
    seats: (used: number, seats: number) =>
      `${used} compte${used > 1 ? "s" : ""} sur ${seats}, vous compris`,
    // Refonte « Nette », lot 8 : carte des comptes, liste des membres, rôles en cartes.
    seatsTitle: "Comptes utilisés",
    seatsValue: (used: number, seats: number) => `${used} sur ${seats}`,
    membersTitle: "Membres",
    youPatron: "Vous · Patron",
    // Ligne du patron avec son nom (F-267).
    patronYou: "Patron · vous",
    roleDetails: {
      chef: "Chantiers, demandes et agenda, sans l'argent",
      ouvrier: "Ses chantiers, sans aucun montant",
    } as Record<"chef" | "ouvrier", string>,
    workerNote:
      "Un ouvrier ne voit que les chantiers qui lui sont attribués : journal, photos, messages et rendez-vous, sans aucun montant.",
    memberActions: (name: string) => `Actions pour ${name}`,
    changeRole: "Rôle",
    notIncluded: "Les comptes d'équipe ne sont pas inclus dans votre formule actuelle.",
    full: "Toutes les places sont prises : retirez ou suspendez un membre pour en inviter un autre.",
    you: "Vous",
    patron: "Patron",
    roles: { chef: "Chef d'équipe", ouvrier: "Ouvrier" } as Record<"chef" | "ouvrier", string>,
    states: {
      actif: "Actif",
      en_attente: "Invitation envoyée",
      suspendu_places: "Suspendu : plus de place",
      suspendu_patron: "Suspendu",
    } as Record<"actif" | "en_attente" | "suspendu_places" | "suspendu_patron", string>,
    since: (date: string) => `Depuis le ${date}`,
    invite: {
      title: "Inviter un membre",
      hint: "Il reçoit un e-mail pour choisir son mot de passe, puis se connecte dans l'application ou sur le site.",
      firstName: "Prénom",
      lastName: "Nom",
      email: "Adresse e-mail",
      role: "Rôle",
      submit: "Envoyer l'invitation",
      sent: (email: string) => `Invitation envoyée à ${email}.`,
    },
    actions: {
      suspend: "Suspendre",
      reactivate: "Réactiver",
      remove: "Retirer",
      confirmTitle: "Retirer ce membre ?",
      confirmRemove: (name: string) =>
        `${name} ne fera plus partie de votre équipe : son accès est fermé tout de suite.`,
      cancel: "Annuler",
      removed: (name: string) => `${name} ne fait plus partie de votre équipe.`,
      saved: "C'est enregistré.",
      // Invitation pas encore acceptée (F-267).
      resend: "Renvoyer l'invitation",
      resent: "Invitation renvoyée.",
    },
    // Chantiers d'un membre, depuis sa ligne (F-267), comme sur le site.
    chantiers: {
      open: "Attribuer des chantiers",
      title: (name: string) => `Chantiers de ${name}`,
      loading: "Chargement des chantiers…",
      error: "Les chantiers n'ont pas pu être chargés. Réessayez dans quelques minutes.",
      empty: "Aucun chantier en cours à attribuer.",
      save: "Enregistrer",
      saved: "Chantiers enregistrés.",
    },
    errors: {
      not_pending: "Ce membre a déjà accepté son invitation.",
      no_seat: "Toutes les places sont prises : retirez ou suspendez un membre d'abord.",
      email_taken:
        "Cette adresse a déjà un compte MENAO : invitez votre salarié avec une autre adresse.",
      rate_limited: "Trop d'invitations envoyées : réessayez dans une heure.",
      forbidden: "Seul le patron de l'entreprise gère son équipe.",
      not_found: "Ce membre ne fait plus partie de votre équipe.",
      invalid: "Vérifiez les informations saisies.",
      unavailable: "L'action n'a pas pu aboutir. Réessayez dans quelques minutes.",
    } as Record<string, string>,
    loadError: "Impossible de charger votre équipe.",
  },
  proHub: {
    /**
     * Parrainage (F-60, ADR 0137) : le code seulement. Ni lien vers le site ni mention de
     * l'abonnement (CLAUDE.md règle 10).
     */
    referral: {
      title: "Parrainez un confrère",
      lead: "Un confrère artisan saisit votre code en créant son compte MENAO.",
      codeLabel: "Votre code de parrainage",
      shareMessage: (code: string) =>
        `Je t'invite sur MENAO, l'outil des artisans du bâtiment. Mon code de parrainage : ${code}, à saisir en créant ton compte.`,
      joined: (n: number) =>
        n === 0
          ? "Aucun confrère inscrit pour l'instant"
          : `${n} confrère${n > 1 ? "s" : ""} inscrit${n > 1 ? "s" : ""}`,
      // Suivi des filleuls et score de fidélité (ADR 0161) : mêmes textes que le site (point 134
      // du test de A à Z), sans lien ni bouton vers les formules (règle 10).
      loyalty: (n: number) => `Score de fidélité : ${n}`,
      loyaltyHint: REFERRAL_TEXTS.loyaltyHint,
      listTitle: "Vos filleuls",
      steps: REFERRAL_TEXTS.steps,
    },
    /**
     * Carte de visite et parrainage (ADR 0191) : QR codes à montrer sur un chantier. Aucune
     * mention de l'abonnement (règle 10).
     */
    share: {
      label: "Montrer ma fiche ou parrainer un confrère",
      tabs: { card: "Ma carte de visite", referral: "Parrainage" },
      expand: "Agrandir",
      share: "Partager",
      card: {
        qrLabel: "QR code de votre fiche MENAO",
        shareMessage: (name: string, url: string) =>
          `${name} sur MENAO : ma fiche et mes avis vérifiés. ${url}`,
        // Carte de visite (F-379, mêmes modèles que le site) : recto d'abord, verso (QR code) au
        // balayage. Rien sur l'impression ni l'achat (règle 10).
        swipe: { recto: "Glissez pour voir le recto", verso: "Glissez pour voir le verso" },
        modelLabel: "Modèle de la carte",
        models: { relief: "Relief", nuit: "Nuit", affiche: "Affiche", plan: "Plan" },
        faces: { recto: "recto", verso: "verso" },
        cardLabel: (model: string, face: string) => `Carte de visite, modèle ${model}, ${face}`,
        expandHint: "Touchez pour agrandir le QR code.",
        facesLabel: "Face de la carte",
        showFace: (face: string) => `Voir le ${face}`,
        verified: "Artisan vérifié",
        tagline: "Mes réalisations et mes avis vérifiés",
      },
      referral: {
        qrLabel: "QR code de parrainage",
        hint: "Votre confrère scanne ce code pour créer son compte MENAO, votre code déjà rempli. Ou il saisit le code à l'inscription.",
        orCode: "ou le code",
      },
      fullscreen: {
        close: "Fermer",
        referral: "Rejoignez MENAO",
        cardHint: "Scannez pour voir ma fiche et mes avis vérifiés.",
        referralHint: "Scannez pour créer votre compte avec mon code.",
      },
    },
    /** Cadeau de bienvenue du filleul (F-60, ADR 0154), carte et écran « Votre cadeau ». */
    welcomeGift: {
      title: "Votre cadeau de bienvenue",
      lead: (referrer: string) =>
        `${referrer} vous a recommandé MENAO. Choisissez votre cadeau : nous vous l'envoyons.`,
      choose: "Choisir mon cadeau",
      itemLegend: "Votre cadeau",
      items: { tshirt: "T-shirt MENAO", casquette: "Casquette MENAO" } as Record<
        "tshirt" | "casquette",
        string
      >,
      sizeLegend: "Taille du t-shirt",
      delivery: "Adresse de livraison",
      checkAddress: "Modifier l'adresse",
      recipient: "Destinataire",
      address: "Adresse",
      postalCode: "Code postal",
      city: "Commune",
      submit: "Recevoir mon cadeau",
      note: "Envoi organisé par l'équipe MENAO.",
      done: "C'est noté : l'équipe MENAO prépare votre cadeau.",
      // Refonte « Nette », lot 37 (maquette « RecompenseCadeauApp »).
      bar: "Mon cadeau",
      deliveryShort: "Livraison",
      companyAddress: "Adresse de votre entreprise",
      edit: "Modifier",
      inProgress: "En préparation",
      sentTag: "Envoyé",
      stepsLabel: "Suivi de votre cadeau",
      steps: {
        chosen: "Choisi",
        preparing: "En préparation",
        preparingDetail: "Par l'équipe MENAO",
        sent: "Envoyé",
        sentOn: (date: string) => `Le ${date}`,
        sentLater: "La date s'affichera ici",
      },
      summary: (item: string, size: string | null) => (size ? `${item}, taille ${size}` : item),
      pending: "En préparation par l'équipe MENAO.",
      sent: (date: string) => `Envoyé le ${date}.`,
      unavailable: "Aucun cadeau de bienvenue à choisir pour le moment.",
      back: "Retour",
    },
    changePhoto: "Changer ma photo de profil",
    photoTitle: "Photo de profil",
    photoDone: "Photo de profil mise à jour.",
    strength: (percent: number) => `Fiche complète à ${percent} %`,
    // Carte « Prochaine étape » (refonte « Nette », lot 5), textes repris des conseils du site.
    nextStep: "Prochaine étape",
    tipHints: {
      assure_verifie:
        "Décennale (si vos métiers y sont soumis), RC Pro et attestation URSSAF validées et à jour.",
      photo_profil: "Les particuliers choisissent plus volontiers un visage.",
      realisations: "Montrez au moins 3\u00a0photos de chantiers réalisés.",
      presentation: "300\u00a0caractères ou plus : spécialités, expérience, secteur.",
      specialites: "Elles s'affichent sur votre fiche et dans les résultats.",
      certifications: "RGE, Qualibat… : elles rassurent les particuliers.",
    },
    tipActions: {
      assure_verifie: "Voir mes documents",
      photo_profil: "Ajouter ma photo",
      realisations: "Ajouter des photos",
      presentation: "Compléter ma présentation",
      specialites: "Choisir mes spécialités",
      certifications: "Ajouter une certification",
    },
    complete: "Votre fiche est complète",
    completeHint: "Elle donne aux particuliers toutes les raisons de vous choisir.",
    tips: {
      assure_verifie: "Faites valider votre décennale et votre RC Pro",
      photo_profil: "Ajoutez une photo de profil",
      realisations: "Ajoutez des photos de vos réalisations",
      presentation: "Développez votre présentation",
      specialites: "Précisez vos spécialités",
      certifications: "Ajoutez une certification",
    },
    verified: "Assuré et vérifié",
    score: (percent: number, count: number) =>
      `Note ${percent}\u00a0% · ${count === 1 ? "1 avis" : `${count} avis`}`,
    status: {
      brouillon: "Dossier à compléter",
      en_verification: "Dossier en vérification",
      refuse: "Dossier à corriger",
      suspendu: "Profil suspendu",
      radie: "Entreprise radiée",
    },
    dossier: "Faire vérifier mon entreprise",
    dossierLeft: (n: number) =>
      n === 1 ? "1 étape avant l'envoi du dossier" : `${n} étapes avant l'envoi du dossier`,
    dossierSent: "Dossier envoyé : l'équipe MENAO le vérifie.",
    rows: {
      company: "Entreprise et SIRET",
      trades: "Métiers et certifications",
      zone: "Zone d'intervention",
      charter: "Charte qualité",
      secretary: "Appels",
      identity: "Mon compte",
      help: "Aide et support",
      helpHint: "Poser une question, écrire à l'équipe, mes échanges",
      examples: "Afficher des données d'exemple",
    },
    values: {
      upToDate: "À jour",
      team: (used: number, seats: number) => `${used} sur ${seats}`,
      secretary: (n: number) => (n === 1 ? "1 appel" : `${n} appels`),
      toComplete: "À compléter",
      photos: (n: number) => (n === 0 ? "Aucune photo" : n === 1 ? "1 photo" : `${n} photos`),
      toAnswer: (n: number) => `${n} à répondre`,
      reviews: (n: number) => (n === 0 ? "Aucun avis" : n === 1 ? "1 avis" : `${n} avis`),
      level: (n: number) => `Niveau ${n}`,
      verifiedCompany: "Vérifiée",
      toVerify: "À vérifier",
      logoAdded: "Ajouté",
      logoToAdd: "À ajouter",
      trades: (n: number, rge: boolean) =>
        `${n === 1 ? "1 métier" : `${n} métiers`}${rge ? " · RGE" : ""}`,
      radius: (km: number) => `${km} km`,
      communes: (n: number) => (n === 1 ? "1 commune" : `${n} communes`),
      departements: (n: number) => (n === 1 ? "1 département" : `${n} départements`),
      regions: (n: number) => (n === 1 ? "1 région" : `${n} régions`),
      france: "Toute la France",
      toDefine: "À définir",
      paused: "En pause",
      from: (date: string) => `Dès le ${date}`,
      available: "Disponible",
      toRenew: (n: number) => (n === 1 ? "1 à renouveler" : `${n} à renouveler`),
      refused: (n: number) => (n === 1 ? "1 refusé" : `${n} refusés`),
      inReview: "En vérification",
      signed: "Signée",
      toSign: "À signer",
      active: "Activés",
      toActivate: "À activer",
    },
    signOut: "Me déconnecter",
    loadError: "Votre profil n'a pas pu être chargé. Tirez vers le bas pour réessayer.",
  },
  /**
   * Page ouverte par la photo de l'en-tête (lot 105, ADR 0449), à la place de « Mon profil » : la
   * disponibilité, deux portes (Ma vitrine, Mon entreprise), puis les réglages personnels.
   */
  /** Menu du compte de l'artisan (F-455, F-456), mêmes mots que sur le site (`appShell`). */
  proMenu: {
    label: "Navigation de l'espace artisan",
    secretary: "Appels",
    notes: "Mes notes",
    help: "Aide et support",
    example: "Exemples",
    toDo: (n: number) => (n === 1 ? "1 élément à traiter" : `${n} éléments à traiter`),
    state: { visible: "Fiche visible", hidden: "Profil masqué", masked: "Fiche masquée" },
    note: {
      hidden: "Pour apparaître dans les recherches, il reste :",
      missing: {
        validation: "la validation de votre dossier par l'équipe MENAO",
        // Règles d'Apple (ADR 0124) : ni « abonnement », ni lien, ni prix dans l'appli.
        abonnement: "la fin de votre inscription (marche à suivre reçue par e-mail)",
        paiements: "un compte de paiement actif (« Paiement en ligne »)",
      },
      masked: "Les particuliers ne la trouvent pas pour l'instant.",
      maskedAction: "Écrire à l'équipe MENAO",
      away: "Vous n'apparaissez plus dans les recherches.",
      manage: "Mes disponibilités",
    },
  },
  proMe: {
    title: "Moi",
    /** Rond du compte, à droite du titre des onglets (F-456). */
    menu: "Menu",
    availability: {
      on: "Disponible · fiche visible",
      onHint: "Vous recevez des demandes près de chez vous",
      offHint: "Vous ne recevez pas de nouvelles demandes",
      // Fiche retirée du site public par l'équipe (point 130 du test de A à Z).
      hidden: "Fiche masquée du site public",
      // Inscription : la fiche n'est pas encore en ligne.
      soon: "Votre fiche sera visible après la vérification de votre dossier",
      edit: "Modifier",
    },
    storefront: {
      title: "Ma vitrine",
      hint: "Ce que voient les clients : fiche, avis, niveau, partage",
    },
    company: { title: "Mon entreprise", hint: "Dossier, paiements, formule et équipe" },
    strength: (percent: number) => `Fiche complète à ${percent} %`,
    toAnswer: (n: number) => (n === 1 ? "1 avis à répondre" : `${n} avis à répondre`),
    toRenew: "1 document à renouveler",
  },
  /** « Ma vitrine » (lot 105, ADR 0449) : quatre onglets, comme sur le site (ADR 0447). */
  proStorefront: {
    title: "Ma vitrine",
    lead: "Ce que voient les clients",
    tabsLabel: "Rubriques de Ma vitrine",
    tabs: { fiche: "Ma fiche", avis: "Avis", niveau: "Mon niveau", partager: "Partager" },
    seeAsClient: "Voir ma fiche comme un client",
    // Un nom par chose (lot 5, F-332) : une seule ligne « Ma fiche », comme son écran.
    rows: {
      fiche: "Ma fiche",
      trades: "Métiers et certifications",
    },
    share: {
      qrTitle: "Votre client scanne ce code",
      qrText: "Il voit votre fiche et vos avis vérifiés, et peut vous demander un devis.",
      shareFiche: "Partager ma fiche",
      cardTitle: "Ma carte de visite",
      referralTitle: "Parrainer un confrère",
      referralText: REFERRAL_TEXTS.brief,
      // L'avantage du parrainage, comme sur le site (point 134 du test de A à Z).
      referralHint: REFERRAL_TEXTS.rest,
      unavailable: "Le partage s'ouvre quand votre fiche est visible des particuliers.",
      // Fiche retirée du site public par l'équipe (masque_public) : le QR code et le lien mènent
      // à une page introuvable (point 130 du test de A à Z). Seule l'équipe peut la remettre.
      hidden: {
        title: "Votre fiche est masquée du site public",
        text: "Ce QR code et ce lien mènent pour l'instant à une page introuvable. Écrivez à l'équipe MENAO pour rendre votre fiche visible.",
        action: "Écrire à l'équipe MENAO",
      },
    },
  },
  /**
   * « Mon entreprise » dans l'appli (lot 105, ADR 0449), comme sur le site (ADR 0447) : tout ce
   * qui ne se voit pas. Ni prix ni achat de formule (règle 10).
   */
  proCompanyPage: {
    title: "Mon entreprise",
    // Chef d'équipe ou ouvrier (F-267) : l'entreprise n'est pas la sienne.
    introMember: "L'entreprise pour laquelle vous travaillez.",
    siret: (siret: string) => `SIRET ${siret}`,
    verified: "Entreprise vérifiée",
    planBadge: (name: string) => `Formule ${name}`,
    // Bloc « Facture électronique » (lot 120, F-313, ADR 0504), comme sur le site : le responsable
    // relie son entreprise à la plateforme agréée SUPER PDP, une fois pour toutes.
    einvoice: {
      title: "Facture électronique",
      badges: {
        bientot: "Bientôt",
        a_relier: "À relier",
        en_cours: "Vérification en cours",
        transfert: "Transfert en cours",
        reliee: "Reliée",
        ailleurs: "Reçoit ailleurs",
        refusee: "Non validée",
        a_reconnecter: "À reconnecter",
      },
      // Ce qui attend une réponse à l'intérieur, dit dans le résumé de la ligne.
      attention: {
        transfert: "e-mail de SUPER PDP à confirmer",
        question: "dites qui déclare vos ventes",
        correction: "une déclaration en correction",
      },
      soon: "Bientôt, vos factures fournisseurs arriveront seules dans Dépenses, par la plateforme agréée SUPER PDP.",
      points: [
        {
          title: "Vos factures fournisseurs arrivent seules dans Dépenses",
          text: "Point P, Rexel, Kiloutou… plus rien à saisir ni à photographier",
        },
        {
          title: "L'obligation de recevoir est remplie",
          text: "En vigueur depuis le 1er septembre 2026 pour toutes les entreprises",
        },
        { title: "Gratuit pour vous", text: "Plateforme agréée SUPER PDP, payée par MENAO" },
      ],
      connect: "Relier mon entreprise",
      connectHint: "5 minutes · pièce d'identité du dirigeant",
      browserHint:
        "SUPER PDP s'ouvre dans le navigateur du téléphone, puis l'appli reprend la main.",
      pending:
        "SUPER PDP vérifie votre pièce d'identité et votre entreprise au registre. En général quelques minutes, parfois jusqu'à un jour. Vous serez prévenu.",
      resume: "Reprendre chez SUPER PDP",
      transfer:
        "SUPER PDP vous a envoyé un e-mail : confirmez-le pour recevoir vos factures dans MENAO. Votre ancienne plateforme a ensuite 5 jours pour transférer. Aucune facture perdue entre les deux.",
      refused:
        "SUPER PDP n'a pas pu valider votre identité ou votre entreprise. Reprenez chez SUPER PDP pour compléter ou corriger.",
      reconnect: "Reconnecter",
      reconnectText:
        "MENAO n'a plus accès à votre compte SUPER PDP (accès retiré, ou un an sans relève). Vos factures continuent d'arriver chez SUPER PDP : reconnectez pour les retrouver ici.",
      elsewhere: {
        text: "Votre SIREN reçoit déjà ses factures sur une autre plateforme (votre banque, votre comptable…). Elles n'arrivent donc pas dans MENAO.",
        receiveHere: "Recevoir dans MENAO",
        keep: "Garder l'autre",
        help: "« Recevoir dans MENAO » : SUPER PDP vous demande de confirmer par e-mail, puis l'ancienne plateforme a 5 jours pour transférer. Aucune facture perdue entre les deux.",
        kept: "Vos factures arrivent sur une autre plateforme.",
      },
      linked: {
        address: "Adresse",
        siren: (identifier: string) => `${identifier} · votre SIREN`,
        lastSync: "Dernière relève",
        noSync: "Bientôt",
        received: "Reçues ce mois-ci",
        help: "Donnez simplement votre SIREN à vos fournisseurs : leur plateforme trouve la vôtre dans l'annuaire.",
        see: "Voir les factures reçues",
        disconnect: "Délier",
        disconnectTitle: "Délier votre entreprise ?",
        disconnectConfirm:
          "Les factures déjà reçues restent dans MENAO ; les suivantes resteront chez SUPER PDP.",
        cancel: "Annuler",
      },
      done: "Entreprise reliée : vos prochaines factures fournisseurs arriveront dans Dépenses.",
      errors: {
        closed: "La facture électronique n'est pas encore ouverte.",
        unavailable: "SUPER PDP ne répond pas pour l'instant. Réessayez dans un instant.",
        not_validated: "Votre dossier doit d'abord être validé par MENAO.",
        not_connected: "Votre entreprise n'est plus reliée. Relancez le raccordement.",
        rate_limited: "Trop d'essais en une heure. Réessayez un peu plus tard.",
        forbidden: "Seul le responsable de l'entreprise peut le faire.",
        other_siren:
          "L'entreprise choisie chez SUPER PDP n'a pas le SIREN de votre fiche MENAO : rien n'a été relié. Relancez « Relier mon entreprise » avec votre propre SIREN.",
      },
      // Ventes aux particuliers (lot 121, F-315, ADR 0505), comme sur le site.
      ereporting: {
        title: "Ventes aux particuliers",
        question: "Qui déclare vos ventes aux particuliers ?",
        questionHelp:
          "Depuis 2027, vos ventes aux particuliers sont déclarées au fisc. Un seul déclarant, pour éviter un doublon.",
        menao: "MENAO, automatiquement",
        menaoHint: "Recommandé",
        other: "Mon comptable ou un autre logiciel",
        otherHint: "MENAO ne déclare rien",
        by: "Déclarées par",
        byMenao: "MENAO, automatiquement",
        byOther: "Votre comptable ou un autre logiciel",
        firstSend: "Premier envoi",
        firstSendValue: "septembre 2027",
        ready:
          "Tout est prêt. L'obligation commence le 1er septembre 2027 : vos ventes à partir de cette date seront déclarées sans rien faire.",
        lastDeclaration: "Dernière déclaration",
        declaration: {
          envoyee: (day: string) => `Période au ${day} · envoyée au fisc`,
          acceptee: (day: string) => `Période au ${day} · acceptée par le fisc`,
          refusee: (day: string) => `Période au ${day} · en correction`,
        },
        noDeclaration: "Pas encore",
        thisMonth: "Ce mois-ci",
        thisMonthValue: (sales: number, payments: number) =>
          `${sales} facture${sales > 1 ? "s" : ""} · ${payments} encaissement${payments > 1 ? "s" : ""} transmis`,
        correction:
          "Un élément est en correction : l'équipe MENAO s'en occupe, vous n'avez rien à faire.",
        otherHelp:
          "MENAO ne déclare rien, pour éviter un doublon. Pensez à transmettre vos factures MENAO à celui qui déclare : l'export d'Argent les contient toutes.",
        outside:
          "Seules les ventes faites dans MENAO sont déclarées. Une vente hors de MENAO : saisissez-la en facture libre.",
        toMenao: "Confier à MENAO",
        toOther: "Confier à mon comptable",
        toOtherTitle: "Confier à votre comptable ?",
        toOtherConfirm:
          "MENAO n'enverra plus rien à partir de maintenant : votre comptable ou votre autre logiciel déclare vos ventes aux particuliers.",
        confirm: "Confier",
        cancel: "Annuler",
      },
      // Bandeau de l'onglet Argent (décision 8), comme celui de la TVA : jamais bloquant.
      banner: {
        title: "Recevez vos factures fournisseurs dans MENAO",
        text: "Reliez votre entreprise à la plateforme agréée SUPER PDP : 5 minutes, une fois pour toutes.",
        action: "Relier",
      },
    },
    // Quatre groupes de lignes, comme le site (F-455, ADR 0616) : titre, résumé, détail à un toucher.
    papers: {
      title: "Mes papiers",
      pageTitle: "Mes papiers",
      allGood: "Tout est à jour",
      next: (name: string, date: string) => `Prochain à renouveler : ${name}, le ${date}`,
      verified: (n: number) => `${n} document${n > 1 ? "s" : ""} vérifié${n > 1 ? "s" : ""}`,
      nextLong: (name: string, date: string) =>
        `Prochain à renouveler : ${name}, le ${date}. Nous vous préviendrons avant.`,
      noExpiry: "Aucun document à renouveler pour l'instant.",
      inReview: "Document en vérification",
      inReviewShort: "En vérification",
      inReviewText: "Rien à faire : l'équipe MENAO le vérifie.",
      toSend: (n: number) => (n > 1 ? `${n} documents à déposer` : "1 document à déposer"),
      toSendText: "Une photo nette ou un PDF suffit.",
      replacement: {
        en_attente: "Remplacement en vérification",
        refuse: "Remplacement refusé, à redéposer",
      },
      until: (date: string) => `Jusqu'au ${date}`,
      expiresIn: (days: number) =>
        days < 0 ? "Expiré" : `Expire dans ${days} jour${days > 1 ? "s" : ""}`,
      refused: "Refusé",
      missing: "À déposer",
      checked: "Vérifiée par l'équipe MENAO",
      registry: "Vérifiée au registre des entreprises",
      replace: "Remplacer",
      add: "Déposer",
      view: "Voir",
      viewVerso: "Verso",
      renewal: "Renouvellement",
      issuedOn: (date: string) => `émis le ${date}`,
      validUntil: (date: string) => `valable jusqu'au ${date}`,
      refusedBecause: (motif: string) => `Motif du refus : ${motif}`,
      statuses: { en_attente: "En vérification", valide: "Vérifié", refuse: "Refusé" } as Record<
        string,
        string
      >,
      names: {
        kbis: "Kbis ou extrait INSEE/RNE",
        decennale: "Assurance décennale",
        rc_pro: "Responsabilité civile professionnelle",
        identite: "Pièce d'identité",
        urssaf: "Attestation URSSAF ou MSA",
      } as Record<string, string>,
      /** Noms courts, à la suite l'un de l'autre. */
      short: {
        kbis: "Kbis",
        decennale: "décennale",
        rc_pro: "RC Pro",
        identite: "identité",
        urssaf: "URSSAF",
      } as Record<string, string>,
      privacy: "Vos papiers restent privés : seule l'équipe MENAO peut les consulter.",
    },
    activity: {
      title: "Mon activité",
      logo: "Logo de l'entreprise",
      radius: (km: number, place: string) => `${km} km autour ${deMot(place)}`,
    },
    money: {
      title: "Être payé",
      online: "Paiement en ligne",
      onlineOn: "Activé, sur votre compte",
      vat: "TVA et mentions des factures",
      vatToConfirm: "À confirmer, une seule fois",
      vatValue: (regime: string, debits: boolean | null) =>
        debits === null ? regime : `${regime} · ${debits ? "sur les débits" : "à l'encaissement"}`,
      quoteSettings: "Réglages de devis et échéancier",
      /** Échéancier habituel : « 30 % à la signature, 70 % à la fin ». */
      schedule: (deposit: number, start: number) =>
        [
          deposit > 0 && `${deposit}\u00a0% à la signature`,
          start > 0 && `${start}\u00a0% au démarrage`,
          deposit + start < 100 && `${100 - deposit - start}\u00a0% à la fin`,
        ]
          .filter(Boolean)
          .join(", "),
      accountantOff: "Pas encore réglé",
      accountantPaused: "En pause",
      // Lot 113 (ADR 0491) : IBAN facultatif, sur les liens de paiement et les factures.
      iban: "IBAN pour les virements",
      ibanMissing: "Pas encore ajouté",
      ibanHint: "Facultatif : affiché sur vos liens de paiement et vos factures",
      ibanAdd: "Ajouter",
      ibanEdit: "Modifier",
      ibanLabel: "IBAN",
      ibanSave: "Enregistrer",
      ibanCancel: "Annuler",
      ibanSaved: "IBAN enregistré.",
      ibanRemoved: "IBAN retiré.",
      ibanEmptyHint: "Laissez vide pour le retirer.",
    },
    planTeam: {
      title: "Formule et équipe",
      none: "Aucune formule choisie pour l'instant.",
      pastDue: "Paiement en échec",
      minutes: (name: string) => `Minutes de ${name}`,
      minutesOf: (used: number, total: number) => `${used} sur ${total} ce mois-ci`,
      minutesTopUp: (n: number) => `+ ${n} rechargées`,
      team: "Mon équipe",
      seats: (used: number, seats: number) => `${used} compte${used > 1 ? "s" : ""} sur ${seats}`,
    },
    loadError: "Votre entreprise n'a pas pu être chargée. Tirez vers le bas pour réessayer.",
  },
  /** « Voir ma fiche » : la fiche telle que la voient les particuliers (ADR 0129). */
  proMyPage: {
    title: "Ma fiche",
    preview: "Aperçu : votre fiche telle que la voient les particuliers.",
    edit: "Modifier ma fiche",
    unavailable: "Votre fiche n'a pas pu être chargée. Réessayez.",
  },
  /**
   * Aide de l'artisan dans l'application (ADR 0129) : questions fréquentes et contact par
   * e-mail, sans lien vers le site (règle 10).
   */
  /** Briques des outils de l'artisan (refonte « Nette », lot 8). */
  proTools: {
    close: "Fermer",
    selectLabel: (label: string, value: string) => (value ? `${label} : ${value}` : label),
    datePlaceholder: "AAAA-MM-JJ",
    pickDate: "Choisir une date",
  },
  // « Ma formule » dans l'application (lot 69, ADR 0363) : ni prix ni achat (règle 10).
  proPlan: {
    title: "Ma formule",
    yourPlan: "VOTRE FORMULE",
    names: { base: "Base", premium: "Premium", entreprise: "Ultimate", none: "Aucune formule" },
    states: {
      none: "Les fonctions de la formule Base s'appliquent.",
      trial: (date: string) => `Essai gratuit jusqu'au ${date}`,
      ending: (date: string) => `Se termine le ${date}`,
      active: "En cours",
    },
    // Engagement d'un an (F-184, ADR 0383, maquette du lot 74), comme « Ma formule » sur le site.
    termTitle: "Votre abonnement",
    term: {
      awaitingStatus:
        "Essai gratuit : il démarre au lancement de MENAO, ou à la mise en ligne de votre fiche si elle vient après",
      trialStatus: (date: string) => `Essai gratuit jusqu'au ${date}`,
      engagementRow: "Engagement",
      awaitingEngagement: "12 mois à partir du premier paiement",
      firstPaymentRow: "Premier prélèvement",
      fromTo: (from: string, to: string) => `du ${from} au ${to}`,
      renounceRow: "Pour renoncer sans frais",
      before: (date: string) => `avant le ${date}`,
      until: (date: string) => `jusqu'au ${date}`,
      renewalRow: "Renouvellement",
      renewalOn: (date: string) => `le ${date}, pour un an`,
      stopRow: "Pour arrêter à l'échéance",
      stopBy: (date: string) => `au plus tard le ${date}`,
      stoppingRow: "Fin de l'abonnement",
      stoppingOn: (date: string) => `le ${date}, à votre demande`,
      stopLink: "Arrêter mon abonnement",
      stopped:
        "Votre demande d'arrêt est enregistrée. Un e-mail de confirmation vous a été envoyé.",
    },
    stop: {
      back: "Ma formule",
      title: "Arrêter mon abonnement",
      trialTitle: "Vous êtes en essai gratuit",
      trialText: (date: string) =>
        `Jusqu'au ${date}. Renoncer ne vous coûte rien et votre engagement d'un an ne commence pas.`,
      awaitingText:
        "Votre fiche n'est pas encore en ligne : votre essai n'a pas commencé. Renoncer ne vous coûte rien.",
      toPay: "À payer",
      zero: "0 €",
      profile: "Votre fiche",
      profileUntil: (date: string) => `en ligne jusqu'au ${date}`,
      profileNow: "retirée tout de suite",
      documents: "Vos devis et factures",
      documentsValue: "toujours accessibles",
      renounce: "Renoncer sans frais",
      keep: "Garder mon abonnement",
      yearIntro: (date: string) => `Votre année d'abonnement court jusqu'au ${date}.`,
      atRenewal: "Arrêter à l'échéance",
      atNextRenewal: "Arrêter à l'échéance suivante",
      noFee: "0 € de frais",
      atRenewalText: (end: string, deadline: string) =>
        `Votre abonnement continue jusqu'au ${end}, puis s'arrête. À demander au plus tard le ${deadline}.`,
      lateText: (end: string) =>
        `La date limite pour l'échéance de cette année est passée : votre abonnement est renouvelé une fois, jusqu'au ${end}, puis s'arrête.`,
      noExitTitle: (date: string) => `Pas d'arrêt avant le ${date}`,
      noExitText:
        "Votre engagement d'un an court jusqu'à cette date : les mensualités restent dues jusque-là, comme prévu à votre inscription.",
      periodEndText: (date: string) =>
        `Votre abonnement s'arrête à la fin de la période déjà payée, le ${date}.`,
      confirm: (date: string) => `Confirmer : arrêt le ${date}`,
      reasonsLegend: "Pourquoi partez-vous ? (facultatif)",
      reasons: {
        demandes: "Pas assez de demandes",
        prix: "Trop cher",
        activite: "J'arrête mon activité",
        autre: "Autre",
      },
      alreadyRequested: (date: string) =>
        `Votre demande d'arrêt est enregistrée : votre abonnement prend fin le ${date}.`,
    },
    stopErrors: {
      already_requested: "Votre demande d'arrêt est déjà enregistrée.",
      no_subscription: "Aucun abonnement à arrêter.",
      rate_limited: "Trop de tentatives. Réessayez dans quelques minutes.",
      forbidden: "Seul le titulaire du compte peut arrêter l'abonnement.",
      unavailable: "Le service est momentanément indisponible. Réessayez dans quelques minutes.",
    },
    month: "Ce mois-ci",
    usage: {
      requests: "Demandes reçues",
      voice: "Minutes au téléphone",
      questions: "Questions écrites à votre assistant",
      assistant: "Minutes avec vous",
      seats: "Comptes utilisateurs",
      of: (n: number, total: number) =>
        `${n.toLocaleString("fr-FR")} sur ${total.toLocaleString("fr-FR")}`,
      unlimited: (n: number) => `${n} · illimitées`,
      remaining: (n: number, total: number) => `${n} sur ${total} restantes`,
      // Demandes signalées et retenues (lot 117, ADR 0501).
      uncounted: (n: number) =>
        n > 1 ? `${n} demandes signalées ne comptent pas` : "1 demande signalée ne compte pas",
    },
    excluded: "Non compris dans votre formule",
    // Ni prix, ni achat, ni où acheter (règle 10, F-442) : l'équipe répond.
    questions: "Une question sur votre formule ? Écrivez-nous depuis « Aide et support ».",
    // Lot 71 (ADR 0369) : la valeur de la formule d'abord, sans prix ni bouton (règle 10).
    summary: {
      added: (n: number) => `Tout Base, plus ${n} fonctions`,
      included: (n: number) => `${n} fonctions comprises`,
    },
    highlightsTitle: (name: string) => `Ce ${queMot(name)} fait pour vous`,
    highlightsLabel: "Ce que votre formule fait pour vous",
    swipe: "Glissez",
    detailTitle: (name: string) => `Le détail ${deMot(name)}`,
    count: (n: number) => (n > 1 ? `${n} fonctions` : `${n} fonction`),
    plus: "EN PLUS",
    plusLabel: "en plus de Base",
    highlights: {
      secretary: {
        title: (name: string) => `${name} décroche pour vous`,
        text: (Il: string) => `${Il} répond, note la demande et fixe le rendez-vous.`,
      },
      requests: {
        title: (limit: number | null) =>
          limit === null ? "Demandes illimitées" : `Jusqu'à ${limit} demandes par mois`,
        text: "Vérifiées, dans votre zone.",
        meta: (n: number) => (n > 1 ? `${n} reçues ce mois-ci` : `${n} reçue ce mois-ci`),
      },
      quote: {
        title: "Le devis est prêt avant vous",
        text: "Un brouillon dès que vous acceptez, avec les photos.",
      },
      quotes: {
        title: "Devis et factures illimités",
        text: "Dictée, catalogue, signature électronique.",
      },
      payments: {
        title: "Acompte et solde en ligne",
        text: "Payés directement sur votre compte, relances comprises.",
      },
      money: {
        title: "Plus aucun paiement oublié",
        text: "Ce qui vous est dû, les relances, l'échéancier des gros chantiers.",
      },
      margin: {
        title: "Votre marge, chantier par chantier",
        text: "Dépenses comparées au facturé, prix d'achat tenus à jour.",
      },
      tenders: {
        title: "Appels d'offres chiffrés",
        text: "Le DPGF rempli avec vos prix, même depuis un plan.",
      },
      team: {
        title: "Toute l'équipe dedans",
        text: "Planning partagé et appel de démarrage.",
      },
    },
    // Écran d'une fonction réservée à d'autres formules : une explication, aucun achat.
    locked: {
      note: "Cette fonction n'est pas comprise dans votre formule.",
      raise: {
        title: "Augmenter mes prix",
        text: "Une hausse appliquée d'un coup à vos ouvrages et à vos prix d'achat, avec l'aperçu avant et après, annulable pendant 24 heures.",
      },
      prices: {
        title: "Prix d'après mes factures",
        text: "MENAO relève les prix sur les factures déposées dans vos dépenses et vous propose de mettre à jour vos fournitures.",
      },
    },
  },
  // Secrétaire dans l'application (lot 68, ADR 0362), comme la rubrique du site (ADR 0244).
  // Appels de la secrétaire et fiche d'un appel (F-276, ADR 0472), comme sur le site.
  proSecretaryCalls: {
    weekLabel: "Cette semaine",
    week: {
      calls: "appels pris",
      appointments: "rendez-vous posés",
      prospecting: "démarchages écartés",
      minutes: (total: number) => (total > 0 ? `min sur ${total} ce mois` : "min ce mois"),
    },
    tabs: { todo: "À traiter", all: "Tous les appels", settings: "Réglages" },
    // V2 (F-280, maquette « V2 simplifiée — téléphone ») : comme sur le site.
    tabsShort: { todo: "À traiter", done: "Traités", all: "Tous" },
    figuresShort: {
      calls: (n: number) => (n === 1 ? "appel pris" : "appels pris"),
      appointments: (n: number) => (n === 1 ? "rendez-vous posé" : "rendez-vous posés"),
      prospecting: (n: number) => (n === 1 ? "démarchage écarté" : "démarchages écartés"),
      minutes: (used: number, total: number) =>
        total > 0 ? `${used} / ${total} min` : `${used} min ce mois-ci`,
    },
    noMinutes: (il: string) =>
      `Plus de minutes ce mois-ci : ${il} prend encore les messages, sans poser de rendez-vous.`,
    todoEmpty: (name: string) =>
      `Rien à traiter. Quand vous ne pouvez pas décrocher, ${name} prend l'appel : ses messages et rendez-vous arrivent ici.`,
    more: "Voir plus d'appels",
    swipeHint: "Glissez un appel vers la gauche pour le marquer traité",
    settingsLabel: (name: string) => `Régler ${name}`,
    switchOn: (name: string) => `${name} est en service`,
    switchOff: (name: string) => `${name} est en pause`,
    dutiesEdit: "Modifier",
    statusShortOn: "Répond quand vous ne décrochez pas",
    statusShortAll: "Prend tous vos appels",
    statusShortPaused: "En pause · les appels arrivent ici",
    statusShortWaiting: "Ligne en attente de vérification",
    statusShortOff: "Pas encore sur votre ligne",
    allEmpty: "Aucun appel pour l'instant.",
    doneEmpty: "Aucun appel traité pour l'instant.",
    tags: {
      urgent: "Urgent",
      rendez_vous: "Rendez-vous",
      message: "Message",
      demarchage: "Démarchage",
      manque: "À rappeler",
      sans_suite: "Sans suite",
    } as Record<string, string>,
    // Appel non pris (F-423) : la raison, et combien de fois ce numéro a essayé.
    missed: {
      pause: "Appel arrivé pendant la pause.",
      non_inclus: "Appel arrivé alors que votre formule ne comprend plus la réponse au téléphone.",
      raccroche: "A raccroché sans laisser de message.",
      times: (n: number) => (n > 1 ? `A essayé ${n} fois.` : ""),
    },
    // Rendez-vous déplacé ou retiré de l'agenda depuis l'appel (F-423).
    appointment: {
      deplace: (when: string) => `déplacé au ${when}`,
      retire: (when: string) => `${when}, retiré de votre agenda depuis`,
      annule: (when: string) => `${when}, annulé par le client`,
    },
    anonymous: "Appelant sans nom",
    hiddenNumber: "numéro masqué",
    trial: "appel d'essai",
    noSummary: "Pas de résumé pour cet appel.",
    callBack: "Rappeler",
    seeAppointment: "Voir le RDV",
    createRequest: "Créer la demande",
    requestSms: (company: string, url: string) =>
      `Bonjour, ici ${company}. Suite à votre appel, votre demande est prête : vérifiez-la et envoyez-la-moi ici. ${url}`,
    markDone: "Traité",
    markTodo: "À traiter",
    open: (name: string) => `Ouvrir l'appel de ${name}`,
    sheet: {
      title: (time: string) => `Appel de ${time}`,
      duration: (duration: string) => `appel de ${duration}`,
      verified: "Numéro vérifié",
      noNumber: "Numéro masqué : aucun numéro à rappeler.",
      // Court : partage la largeur avec « Rappeler » sur un téléphone (F-280).
      sms: "SMS",
      understood: (name: string) => `Ce que ${name} a compris`,
      // Le client au carnet (F-509), comme sur le site.
      person: {
        carnet: "Dans votre carnet",
        added: "Ajouté à votre carnet",
        menao: "Client MENAO",
        open: "Voir sa fiche",
        add: "Ajouter au carnet",
        createQuote: "Créer le devis",
        openChantier: "Ouvrir le chantier",
        remove: "Retirer du carnet",
        removed: "Retiré de votre carnet.",
      },
      details: {
        metier: "Métier",
        adresse: "Adresse",
        souhait: "Souhaite",
        societe: "Société",
        appointment: "Rendez-vous",
        message: "Message laissé",
        // F-277 (ADR 0473) : transfert d'urgence et SMS de la secrétaire.
        transfer: "Transfert vers vous",
        callerSms: "SMS au client",
      },
      relay: {
        transfer: {
          abouti: "Vous avez décroché",
          echec: "Pas de réponse",
          en_cours: "Pas confirmé",
        } as Record<string, string>,
        urgentSms: { envoye: "SMS d'urgence envoyé", echec: "SMS d'urgence non parti" } as Record<
          string,
          string
        >,
        callerSms: {
          envoye: "Confirmation envoyée",
          echec: "Non envoyé",
          en_cours: "En cours d'envoi",
        } as Record<string, string>,
      },
      next: "Et maintenant ?",
      createRequest: "Créer la demande avec ces infos",
      seeAppointment: "Voir le rendez-vous dans l'agenda",
      planAppointment: "Poser un rendez-vous",
      markDone: "Marquer comme traité",
      markTodo: "Remettre à traiter",
      conversation: "Lire la conversation",
      hideConversation: "Masquer la conversation",
      noConversation: "La conversation écrite n'est pas disponible pour cet appel.",
      notFound: "Cet appel n'existe plus.",
    },
  },
  proSecretary: {
    title: "Appels",
    figuresLabel: "Chiffres des appels",
    figures: {
      toHandle: (urgent: number) =>
        urgent === 0
          ? "à traiter"
          : urgent === 1
            ? "à traiter, dont 1 urgent"
            : `à traiter, dont ${urgent} urgents`,
      appointments: "rendez-vous ce mois",
      minutes: "min restantes",
    },
    tabsLabel: "Vos appels",
    tabs: { todo: "À traiter", done: "Traités", settings: "Réglages" },
    todoEmpty: (name: string) =>
      `Rien à traiter. Quand vous ne pouvez pas décrocher, ${name} prend l'appel : ses messages et rendez-vous arrivent ici.`,
    doneEmpty: "Aucun appel traité pour l'instant.",
    urgent: "Urgent",
    toCallBack: "À rappeler",
    appointmentTaken: (when: string) => `Rendez-vous pris : ${when}`,
    call: "Appeler",
    agenda: "Agenda",
    markDone: "Traité",
    markTodo: "À traiter",
    minutesLabel: "Minutes ce mois-ci",
    test: {
      title: (name: string) => `Entendre ${name}`,
      start: "Essayer",
      // Accordé à la voix choisie (F-273) : « la » ou « le ».
      hint: (la: string) =>
        `Appelez-${la} comme le ferait un client. Les minutes de l'essai comptent dans votre formule.`,
      noMinutes: "Vous n'avez plus de minutes ce mois-ci.",
      loading: "Préparation de l'appel…",
      close: "Fermer l'appel d'essai",
    },
    settings: {
      displayName: "Nom annoncé au téléphone",
      displayNameHint: (company: string) =>
        company ? `Laissé vide : « ${company} ».` : "Laissé vide : le nom de votre entreprise.",
      // F-279 : nom écrit comme il se prononce, pour la voix seulement.
      spokenName: "Nom prononcé (facultatif)",
      spokenNameHint: "Écrivez le nom comme il se prononce, ex. Marketti",
      // Voix de la secrétaire (F-273, ADR 0469) ; phrases accordées à la voix choisie.
      voice: {
        legend: "Votre assistant",
        detail: (name: string, tone: string) => `${name}, voix ${tone}`,
        same: "Même nom, même visage et même voix, à l'écrit comme au téléphone.",
        kind: { f: "Voix de femme", m: "Voix d'homme" } as Record<string, string>,
        play: "Écouter",
        pause: "Pause",
        playLabel: (name: string) => `Écouter un extrait de ${name}`,
        pauseLabel: (name: string) => `Arrêter l'extrait de ${name}`,
        greeting: (company: string, assistant: string) =>
          `${company}, bonjour ! Ici ${assistant} de l'entreprise. Que puis-je faire pour vous ?`,
      },
      canBook: (il: string) => `${il} peut prendre des rendez-vous dans mon agenda`,
      visit: "Durée d'un rendez-vous",
      visitChoices: { 30: "30 min", 60: "1 h", 90: "1 h 30", 120: "2 h" } as Record<number, string>,
      instructionsHint: "Par exemple : pas de dépannage le week-end, devis gratuit.",
      // Réglages du lot 4 (F-277, ADR 0473, maquette « Réglages » validée), comme sur le site.
      listen: (name: string) => `Écouter ${name}`,
      stopListening: (name: string) => `Arrêter ${name}`,
      greetingTitle: "Sa première phrase",
      greetingLabel: "Ce que vos clients entendent en premier",
      greetingPreview: "Au téléphone",
      greetingReset: "Reprendre la phrase par défaut",
      greetingHint: "200 caractères au plus. Laissée telle quelle, elle suit le nom et la voix.",
      toggles: {
        rdv: { title: "Poser des rendez-vous", text: "Dans les créneaux libres de votre agenda." },
        urgence: {
          title: "Me passer les urgences",
          text: "Fuite, panne, danger : transfert sur votre portable. Sinon, SMS immédiat.",
        },
        sms: {
          title: "SMS de confirmation au client",
          text: "À votre nom, après un message ou un rendez-vous.",
        },
        demarchage: {
          title: "Écarter le démarchage",
          text: "Vendeurs et sondages raccrochés poliment, sans minute décomptée.",
        },
        horaires: {
          title: "Annoncer quand c’est fermé",
          text: "Le soir, le week-end et pendant vos congés.",
        },
        nuit: {
          title: "Aussi la nuit",
          text: "De 22 h à 7 h. Coupé : vous recevez un SMS à la place de l'appel.",
        },
      } as Record<string, { title: string; text: string }>,
      urgentPhone: "Portable pour les urgences",
      urgentPhoneHint: (line: string | null) =>
        line
          ? `Laissé vide : votre ligne branchée (${line}).`
          : "Laissé vide : votre ligne branchée.",
      urgentPhoneInvalid: "Ce numéro de portable n'est pas valide.",
      knowTitle: (il: string) => `Ce qu’${il} doit savoir`,
      knowText: "Horaires, zone et métiers sont déjà repris de votre fiche.",
      // Réglages en lignes, enregistrés tout de suite, comme sur le site (F-424, F-454).
      quick: {
        assistantDetail: "Sa mémoire, ses points du matin et du soir",
        lead: "Chaque changement est enregistré tout de suite.",
        saved: "Enregistré",
        notSaved: "Pas enregistré",
        retry: "Réessayer",
        edit: "Modifier",
        choose: "Choisir",
        spokenAsk: "Votre nom est mal prononcé ?",
        booksSome: (duration: string) => `Dans vos créneaux libres, ${duration} chacun`,
        booksNone: (il: string) => `${il} n'en pose pas`,
        can: {
          urgence: "urgences transférées",
          sms: "SMS au client",
          demarchage: "démarchage écarté",
          horaires: "fermeture annoncée",
        },
        canNone: "Tout est coupé",
        bookTitle: "Vos rendez-vous",
        hours: "Horaires proposés",
        hoursNone: "Pas encore d'horaires",
        callTitle: (il: string) => `Pendant l'appel, ${il} peut`,
        nowTitle: "En ce moment",
        nowText: "Une consigne qui s'arrête toute seule : congés, retard, urgences seulement…",
        nowPlaceholder: "Je suis en chantier jusqu'à vendredi, je rappelle le soir.",
        nowUntil: "Jusqu'au",
        nowPick: "Choisir une date de fin",
        nowNoDate: "Sans date de fin",
        nowClear: "Effacer",
        nowSave: "Enregistrer",
        nowOver: (day: string) => `Terminée depuis le ${day}.`,
        ideasTitle: "Consignes à cocher",
        ownTitle: "Vos consignes, en entier",
      },
      // Phrases prêtes à cocher : elles s'ajoutent aux consignes, modifiables ensuite.
      ideas: {
        common: [
          "Ne donnez aucun prix au téléphone.",
          "Demandez l'étage et le code d'entrée.",
          "Demandez si le logement est occupé.",
          "Dites que je rappelle le soir, après 18 h.",
          "Pas de rendez-vous le week-end.",
          "Demandez comment la personne nous a connus.",
        ],
        byTrade: {
          plombier: ["Pour une fuite, demandez de couper l'arrivée d'eau."],
          climaticien: ["Demandez la marque et l'âge de l'appareil."],
          electricien: ["Pour une panne, demandez si tout le logement est coupé."],
          couvreur: ["Demandez s'il y a une infiltration à l'intérieur."],
          serrurier: ["Demandez si la porte est claquée ou fermée à clé."],
          menuisier: ["Demandez les dimensions approximatives."],
          peintre: ["Demandez la surface et l'état des murs."],
          carreleur: ["Demandez la surface en mètres carrés."],
          macon: ["Demandez s'il existe un plan ou un permis."],
        } as Record<string, string[]>,
      },
    },
    // « Ce qu'elle fait pour vous » (F-277, ADR 0473, maquette « Main ») : selon les réglages.
    duties: {
      title: (il: string) => `Ce qu’${il} fait pour vous`,
      off: "Coupé dans les réglages",
      rdv: { on: "Pose vos rendez-vous", off: "Pas de rendez-vous" },
      urgence: { on: "Vous passe les urgences", off: "Urgences par SMS" },
      sms: { on: "Confirme par SMS", off: "Pas de SMS au client" },
      demarchage: { on: "Écarte le démarchage", off: "Démarchage non filtré" },
      horaires: { on: "Hors horaires", off: "Hors horaires" },
    },
    alert: {
      title: (n: number) => (n === 1 ? "1 appel à traiter" : `${n} appels à traiter`),
      text: (name: string, urgent: number) =>
        urgent === 0
          ? `Pris par ${name}`
          : urgent === 1
            ? `Dont 1 urgent · pris par ${name}`
            : `Dont ${urgent} urgents · pris par ${name}`,
    },
    // Sans la secrétaire dans la formule : une explication, aucun achat (règle 10).
    notIncluded: {
      title: (name: string) => `${name} peut aussi répondre au téléphone`,
      text: (Il: string) =>
        `${Il} prend les appels, note les messages et cale les rendez-vous dans votre agenda.`,
      note: "La réponse au téléphone n'est pas comprise dans votre formule.",
    },
    // « Brancher ma ligne » (F-275, ADR 0471), comme sur le site.
    line: {
      headTitle: (name: string) => `${name} répond pour vous`,
      statusOn: (mode: "sans_reponse" | "toujours", tone: string) =>
        mode === "toujours"
          ? `En service sur votre ligne · prend tous vos appels · voix ${tone}`
          : `En service sur votre ligne · prend le relais quand vous ne décrochez pas · voix ${tone}`,
      statusWaiting: "Ligne branchée · en attente de vérification",
      statusOff: (il: string) =>
        `Pas encore sur votre ligne : branchez-la pour qu'${il} prenne vos appels.`,
      statusPaused: (il: string) =>
        `En pause : ${il} dit une phrase courte puis raccroche. Les appels arrivent ici, à rappeler.`,
      pause: "Mettre en pause",
      resume: "Reprendre",
      // Mise en route (F-424) : ce qu'il reste à faire, une étape à la fois, comme sur le site.
      setup: {
        title: (left: number, name: string) =>
          left === 1
            ? `Une dernière étape pour ${name}`
            : `${left === 2 ? "Deux" : "Trois"} étapes et ${name} répond pour vous`,
        done: "fait",
        horaires: {
          title: "Vos horaires de rendez-vous",
          text: (il: string) => `Les moments où ${il} peut proposer une visite à vos clients.`,
          preset: "Du lundi au vendredi",
          presetHours: "8\u00a0h à 12\u00a0h, 13\u00a0h\u00a030 à 17\u00a0h\u00a030",
          other: "Choisir d'autres horaires",
        },
        ligne: {
          title: "Brancher votre ligne",
          text: "Vous gardez votre numéro, vos clients appellent comme d'habitude.",
          unavailable: (la: string) =>
            `Le numéro de MENAO qui recevra vos appels s'ouvre bientôt. En attendant, réglez-${la} et essayez-${la}.`,
          tryIt: "L'essayer",
        },
        verifier: {
          title: "Vérifier que ça marche",
          text: (il: string) => `On appelle votre ligne pour être sûr qu'${il} décroche.`,
          action: "Vérifier ma ligne",
        },
      },
      cardTitle: "Votre ligne",
      verifiedOn: (date: string) => `Branchée et vérifiée le ${date}`,
      waiting: "En attente de vérification",
      notConnected: "Pas encore branchée",
      modeText: (mode: "sans_reponse" | "toujours", Il: string) =>
        mode === "toujours"
          ? `${Il} décroche tout le temps : votre téléphone ne sonne plus.`
          : `${Il} décroche quand vous ne répondez pas, êtes déjà en ligne ou injoignable.`,
      offText: (Il: string) =>
        `${Il} prendra les appels que vous ne décrochez pas, sur votre numéro habituel.`,
      connect: "Brancher ma ligne",
      change: "Changer de ligne ou de mode",
      verify: "Vérifier le branchement",
      disconnect: "Débrancher",
      step: (n: number) => `Étape ${n} sur 3`,
      modeTitle: (name: string, il: string) => `Quand ${name} doit-${il} décrocher ?`,
      modeLead:
        "Vous gardez votre numéro. Vos clients appellent comme d'habitude, rien ne change pour eux.",
      missTitle: "Quand je ne décroche pas",
      recommended: "Conseillé",
      missText: (name: string) =>
        `Votre téléphone sonne d'abord. Si vous ne répondez pas en 15 secondes, si vous êtes déjà en ligne ou sans réseau, ${name} prend l'appel.`,
      allTitle: "Tout le temps",
      allText: (name: string) =>
        `Votre téléphone ne sonne plus : ${name} filtre tout et vous passe seulement les urgences. Idéal sur un chantier bruyant.`,
      next: "Continuer",
      lineTitle: "Votre numéro",
      lineLead: "Le numéro que vos clients appellent : celui que vous allez renvoyer.",
      lineLabel: "Votre numéro de téléphone",
      lineHint: "Un portable de préférence : le code se tape depuis ce téléphone.",
      lineInvalid: "Indiquez un numéro de téléphone valide, par exemple 06 12 34 56 78.",
      codeTitle: "Le code qui branche votre ligne",
      codeLead:
        "Votre téléphone va ouvrir le clavier avec le bon code déjà tapé. Il ne vous reste qu'à appuyer sur le bouton vert.",
      // iPhone (F-424) : iOS ne compose jamais un code qui contient « * » ou « # » depuis un lien.
      codeLeadIphone: "Copiez le code, collez-le dans l'application Téléphone, puis appelez.",
      copyCode: "Copier le code",
      iphoneSteps: [
        "Ouvrez l'application Téléphone, puis Clavier.",
        "Restez appuyé en haut de l'écran, puis touchez Coller.",
        "Touchez le bouton vert : un message confirme en quelques secondes.",
      ],
      cancelTitle: "D'abord, annulez l'ancien réglage",
      cancelText: (mode: "sans_reponse" | "toujours") =>
        mode === "toujours"
          ? "Sans cela, votre téléphone continuerait de ne pas sonner."
          : "Sans cela, l'ancien renvoi resterait en place.",
      cancelOtherLine: (line: string) =>
        `À composer depuis l'ancien téléphone, le ${line} : sans cela, il resterait renvoyé vers MENAO.`,
      thenTitle: "Puis composez le nouveau",
      codeLabel: "Code préparé pour vous",
      codeOperators: "Fonctionne chez Orange, SFR, Bouygues et Free",
      activate: "Activer sur mon téléphone",
      helpTitle: "Ligne fixe ou standard ?",
      helpText:
        "Envoyez-nous le nom de votre opérateur : on vous rappelle et on le fait avec vous en 2 minutes.",
      helpLink: "Être aidé par un conseiller",
      checkTitle: "Vérifions que c'est branché",
      checkLead: (mode: "sans_reponse" | "toujours") =>
        mode === "toujours"
          ? "Une fois le code composé, on appelle votre ligne pour vérifier. Votre téléphone ne devrait pas sonner."
          : "Une fois le code composé, on appelle votre ligne pour vérifier. Si votre téléphone sonne, ne décrochez pas : laissez sonner.",
      checkNow: "Vérifier maintenant",
      checking: "Vérification en cours…",
      checkFailed:
        "Le renvoi n'a pas l'air actif : réessayez ou faites-vous aider par un conseiller.",
      checkUnavailable:
        "Vérification indisponible pour le moment. Votre ligne reste branchée : réessayez plus tard.",
      checkTooMany: "Trois vérifications en une heure : réessayez un peu plus tard.",
      checkNotConnected: "Branchez d'abord votre ligne.",
      later: "Vérifier plus tard",
      doneTitle: "C'est branché",
      doneText: (name: string) =>
        `On vient d'appeler votre ligne : ${name} a bien décroché à votre place. Vous recevrez chaque appel ici, résumé et prêt à traiter.`,
      doneLine: "Votre ligne",
      doneWhen: (name: string) => `${name} décroche`,
      doneModeShort: (mode: "sans_reponse" | "toujours") =>
        mode === "toujours" ? "tout le temps" : "si je ne réponds pas",
      doneOff: "Pour la débrancher",
      doneOffValue: "Un toucher, ici",
      customize: (name: string) => `Personnaliser ${name}`,
      restart: "Recommencer",
      offTitle: "Débrancher ma ligne",
      offLead:
        "Composez ce code depuis votre téléphone : il sonnera de nouveau normalement. Si votre messagerie ne prend plus les appels, demandez à votre opérateur de la réactiver.",
      offCall: "Annuler sur mon téléphone",
      offConfirm: "C'est fait, débrancher",
      offCancel: "Garder ma ligne branchée",
      pausedHint: (il: string) =>
        `En pause, ${il} dit une phrase courte puis raccroche : les appels arrivent ici, à rappeler. Pour que votre téléphone sonne normalement, débranchez votre ligne.`,
    },
  },
  // Aide du particulier dans l'application (lot 67, ADR 0361) : questions, contact, assistant.
  clientHelp: {
    title: "Aide",
    row: "Aide",
    assistant: {
      title: "Posez votre question",
      lead: "L'assistant MENAO répond tout de suite",
      example: "Comment se passe le devis ?",
    },
    contact: {
      title: "Écrire à l'équipe MENAO",
      short: "Nous écrire",
      lead: "La réponse arrive dans l'application",
      intro: "Nous vous répondons ici et par e-mail.",
      about: "C'est à propos de…",
      subjects: {
        question: "Une question",
        chantier: "Un chantier",
        compte: "Mon compte",
        autre: "Autre",
      },
      which: "Quel chantier ?",
      email: "Votre adresse e-mail",
      emailHint: "Pour vous répondre. Elle ne sert à rien d'autre.",
      emailRequired: "Indiquez votre adresse e-mail.",
      message: "Votre message",
      messageRequired: "Écrivez votre message.",
      joined: "Votre nom et votre e-mail sont joints automatiquement.",
      send: "Envoyer mon message",
      sent: "Message envoyé à l'équipe MENAO.",
    },
    exchanges: {
      title: "Mes échanges avec MENAO",
      unread: (n: number) => (n === 1 ? "1 réponse de l'équipe" : `${n} réponses de l'équipe`),
      empty:
        "Aucun échange pour le moment. Une question ? Écrivez à l'équipe : la réponse arrivera ici.",
      write: "Écrire à l'équipe MENAO",
      statuses: {
        ouvert: "En attente de réponse",
        en_cours: "Réponse de l'équipe",
        resolu: "Clos",
      },
      // Nature du dossier, quand la personne n'a pas écrit d'objet (mêmes mots que le site).
      types: {
        contact: "Message",
        dossier_recherche: "Dossier de recherche",
        litige: "Signalement sur un chantier",
        suppression_compte: "Suppression du compte",
        avis: "Avis signalé",
        message: "Message signalé",
        expertise: "Expertise signalée",
        recompense: "Récompense MENAO",
        demande_sans_reponse: "Demande sans réponse",
        faux_particulier: "Signalement d'un faux particulier",
        invitation_artisan: "Invitation d'un artisan",
        reserves: "Levée des réserves",
        particulier_a_verifier: "Demande en vérification",
        accompagnement: "Accompagnement",
        rappel_pro: "Demande de rappel",
        demande_signalee: "Demande signalée",
      },
      noAnswer: {
        text: "Les artisans contactés n'ont pas pu donner suite. Vous pouvez en choisir d'autres dès maintenant, sans tout ressaisir. L'équipe MENAO est prévenue et peut vous aider.",
        action: "Choisir d'autres artisans",
      },
      sentOn: (date: string) => `Envoyé le ${date}`,
      you: "Vous",
      team: "Équipe MENAO",
      replyLabel: "Votre réponse",
      reply: "Envoyer ma réponse",
      replySent: "Réponse envoyée.",
      closed: "Cet échange est clos. Pour une nouvelle question, écrivez à l'équipe.",
    },
    faqTitle: "Questions fréquentes",
    themesLabel: "Thèmes des questions",
    assistantChat: {
      // Mêmes mots que le site (F-444).
      title: "MENAO",
      subtitle: "IA · répond en quelques secondes",
      close: "Fermer l'assistant",
      suggestionsLabel: "Vous pouvez répondre :",
      greeting:
        "Bonjour ! Décrivez votre problème avec vos mots, ou posez votre question : je vous aide à trouver le bon artisan et à préparer votre demande.",
      quick: [
        "J'ai une fuite ou de l'humidité",
        "Je ne sais pas quel artisan contacter",
        "C'est gratuit pour moi ?",
        "Comment les artisans sont vérifiés ?",
      ],
      placeholder: "Écrivez votre message…",
      inputLabel: "Votre message",
      send: "Envoyer",
      thinking: "L'assistant écrit…",
      unavailable:
        "L'assistant est momentanément indisponible. Réessayez dans un instant, ou écrivez à l'équipe MENAO.",
      limit:
        "Pour aller plus loin, écrivez à l'équipe MENAO : elle vous répond dans l'application.",
      write: "Écrire à l'équipe",
      draft: {
        title: "Votre demande est prête",
        use: "Utiliser cette description",
        hint: "Vous pourrez la relire et la compléter avant de l'envoyer.",
      },
    },
  },
  /** L'assistante personnelle (F-427, ADR 0595) : mêmes textes que le site. */
  proAgent: {
    // Son nom et son genre : la personne choisie (F-459, ADR 0623).
    bell: (name: string) => `Demander à ${name}`,
    /** Appui long sur son portrait. */
    bellHint: "Gardez le doigt dessus pour lui parler tout de suite.",
    close: "Fermer la discussion",
    // Ce qui est prêt, va partir ou est fait (F-483, ADR 0644). `m` : assistant homme.
    board: {
      ready: (n: number) => (n === 1 ? "1 chose est prête" : `${n} choses sont prêtes`),
      readyShort: (n: number) => (n === 1 ? "1 chose prête" : `${n} choses prêtes`),
      readyLead: (n: number) =>
        `Je ${n === 1 ? "l'ai préparée" : "les ai préparées"}, il reste votre accord. `,
      readyTime: "Une minute suffit",
      seeAll: "Tout voir",
      rowReady: {
        creneaux: "Avis prêt",
        reponse: "Réponse prête",
        relance: "Relance prête",
        devis: "Relecture prête",
      } as Record<string, string>,
      close: "Fermer",
      title: "C'est prêt",
      step: (at: number, of: number, what: string) => `${at} sur ${of} · ${what}`,
      slotsTitle: (n: number) =>
        n === 1 ? "Un créneau libre" : n === 2 ? "Deux créneaux libres" : "Trois créneaux libres",
      noSlots: "Ces créneaux ne sont plus libres. Ouvrez la demande pour en choisir d'autres.",
      yourMessage: "Votre message",
      yourReply: "Votre réponse",
      change: "Ce qui change",
      before: "Avant",
      after: "Après",
      send: {
        creneaux: (who: string) => `Envoyer à ${who}`,
        reponse: (who: string) => `Envoyer à ${who}`,
        relance: () => "Envoyer la relance",
        rappel: () => "Envoyer le rappel",
        nouvelles: () => "Envoyer les nouvelles",
      } as Record<string, (who: string) => string>,
      shift: "Décaler et répondre",
      sms: "Envoyer par SMS",
      smsNote: "Ce client n'a pas de compte MENAO : le SMS part de votre téléphone.",
      openQuote: "Voir le devis relu",
      quoteNote: "Un devis ne part jamais d'ici : vous le vérifiez, puis vous l'envoyez vous-même.",
      later: "Plus tard",
      drop: "Ne pas envoyer",
      dropQuote: "Écarter",
      // Ce qu'elle surveille (F-486, ADR 0647) : ça se lit, rien ne part.
      seen: "C'est vu",
      watchNote: "Calculé avec vos devis, vos dépenses et votre agenda.",
      screens: {
        argent: "Voir l'argent",
        agenda: "Voir l'agenda",
        chantier: "Voir le chantier",
      },
      seeRequest: "Voir la demande",
      seeTalk: "Voir la conversation",
      shifted: (who: string) => `Chantier décalé, réponse à ${who}`,
      leaves: (when: string) => `Part ${when}`,
      cancel: "Annuler",
      doneTitle: "C'est fini",
      doneSub: "Rien d'autre n'attend",
      settled: "C'est réglé.",
      settledText: (minutes: number) =>
        `Vous avez encore ${minutes} minutes pour annuler. Ensuite, je surveille les réponses.`,
      settledLater:
        "Vous pouvez encore annuler avant le départ. Ensuite, je surveille les réponses.",
      waiting: "Tout attend, rien n'est parti.",
      waitingText: "Je vous le représente demain matin.",
      allSeen: "Vous avez tout vu.",
      allSeenText: "Rien d'autre ne vous attend. Je vous préviens dès qu'il y a du nouveau.",
      seeDay: "Voir ma journée",
      journal: (name: string) => `La journée ${/^[aeiouyéèh]/i.test(name) ? "d'" : "de "}${name}`,
      yours: "Attend votre accord",
      leaving: "Va partir",
      done: "Fait aujourd'hui",
      nothing: "Rien n'est encore parti aujourd'hui. Ce que je fais s'écrit ici, heure par heure.",
      alone: (m: boolean) => (m ? "Il l'a fait seul" : "Elle l'a fait seule"),
      forYou: "Préparé pour vous",
      morning: "Votre point du matin",
      see: "Voir",
      cancelled: "Message annulé",
      cancelledText: (who: string) => `${who} n'a rien reçu`,
      offer: (n: number, what: string) =>
        `Vous avez validé mes ${n} dernières ${what} sans rien changer. Je m'en occupe ?`,
      offerWhat: {
        rappel: "confirmations de rendez-vous",
        retard: "annonces d'arrivée",
        reponse: "réponses",
        nouvelles: "nouvelles de chantier",
        relance: "relances",
        creneaux: "propositions de créneaux",
      } as Record<string, string>,
      offerYes: "Oui, allez-y",
      offerNo: "Non merci",
      taken: (what: string, m: boolean) => `C'est noté : ${what} ${m ? "seul" : "seule"}`,
      takenWhat: {
        rappel: "je rappelle les rendez-vous",
        retard: "je préviens de votre arrivée",
        reponse: "je réponds aux questions simples",
        nouvelles: "je donne des nouvelles",
        relance: "je relance",
        creneaux: "je propose les créneaux",
      } as Record<string, string>,
      takenText: "Vous le voyez ici, et vous pouvez reprendre la main",
      settings: "Réglages",
      ask: (name: string) => `Demander à ${name}`,
      failed: "Impossible pour le moment. Réessayez dans un instant.",
      advice: { pick: "Choisissez un créneau" },
      trust: {
        title: (name: string, m: boolean) => `Ce que ${name} fait ${m ? "seul" : "seule"}`,
        // Titre tant que « Faire seule » n'est pas ouvert.
        before: "Avant chaque envoi",
        ask: "Me demander",
        alone: (m: boolean) => (m ? "Faire seul" : "Faire seule"),
        gestures: {
          rappel: ["Rappeler un rendez-vous", "La veille, aux clients qui ont un compte MENAO"],
          retard: [
            "Prévenir de l'arrivée ou d'un retard",
            "Quand vous lui dites « je suis en retard »",
          ],
          reponse: [
            "Répondre à une question simple",
            "Seulement si la réponse est dans le devis ou l'agenda",
          ],
          nouvelles: ["Donner des nouvelles du chantier", "Avec vos photos et ce que vous dictez"],
          relance: ["Relancer un devis sans réponse", "Un mot, une fois par semaine au plus"],
          creneaux: [
            "Proposer des créneaux à une demande",
            "Quand je vous conseille de la prendre",
          ],
        } as Record<string, [string, string]>,
        delay: "Le temps d'annuler",
        delayText: "Avant chaque départ, vous êtes prévenu et vous pouvez arrêter",
        minutes: (n: number) => `${n} min`,
        quiet: "Jamais tard, jamais le dimanche",
        quietText: "Rien ne part entre 19 h et 8 h, ni le dimanche",
        always: "Toujours avec vous",
        alwaysText:
          "Envoyer un devis ou une facture, tout ce qui touche à l'argent, refuser un client, annuler un chantier",
      },
    },
    you: "Vous",
    conversation: (name: string) => `Discussion avec ${name}`,
    placeholder: "Demandez, dictez…",
    label: (name: string) => `Votre demande à ${name}`,
    send: "Envoyer",
    working: (name: string) => `${name} s'en occupe`,
    dictation: {
      start: "Dicter ma demande",
      stop: "Envoyer ma demande",
      cancel: "Ne pas envoyer",
      listening: (seconds: number) => `Je vous écoute… ${seconds} s`,
      transcribing: "Un instant…",
      denied:
        "Le micro n'est pas autorisé. Autorisez-le dans les réglages du téléphone, à la ligne MENAO.",
      failed: "Je n'ai pas compris. Réessayez, ou écrivez votre demande.",
      rate_limited: "Trop de dictées en peu de temps. Réessayez dans une heure.",
      limit: "Dictée limitée à 2 minutes.",
      quiet: "On ne vous entend pas…",
      silent: "Aucun son capté : vérifiez votre micro, puis réessayez.",
    },
    // Lui parler comme au téléphone (F-485, ADR 0646).
    talk: {
      start: (name: string) => `Parler à ${name}`,
      title: (name: string) => `Conversation avec ${name}`,
      states: {
        ecoute: "Je vous écoute",
        ecrit: "Un instant…",
        reflechit: "Je m'en occupe…",
        parle: "Je vous réponds",
        pause: "En pause",
      },
      hints: {
        ecoute: "Parlez, je réponds quand vous avez fini",
        ecrit: "",
        reflechit: "",
        parle: "Touchez pour me couper",
        pause: "Touchez pour reprendre",
      },
      touch: {
        ecoute: "J'ai fini de parler",
        ecrit: "Un instant",
        reflechit: "Un instant",
        parle: "Couper la parole",
        pause: "Reprendre la conversation",
      },
      write: "Écrire",
      end: "Terminer",
      wait: "Un instant, je regarde.",
      rest: "Le reste est à l'écran.",
      locked: (name: string) => `Parler avec ${name}`,
      troubles: {
        micro:
          "Le micro n'est pas autorisé. Autorisez-le dans les réglages du téléphone, à la ligne MENAO.",
        absent: "Le micro n'est pas disponible. Vérifiez qu'aucune autre application ne s'en sert.",
        limite: "Trop d'échanges en peu de temps. Écrivez-moi, ou réessayez dans une heure.",
        echec: "Je n'ai pas compris. Touchez pour recommencer.",
        formule:
          "La conversation à voix haute n'est pas comprise dans votre formule. Vous pouvez toujours m'écrire ou me dicter.",
        minutes:
          "Mes minutes de voix sont épuisées jusqu'au 1er du mois : ma réponse est à l'écran. Touchez pour continuer.",
        muette: "Ma voix ne vient pas : ma réponse est à l'écran. Touchez pour continuer.",
      },
    },
    // Elle appelle pour le point du soir ou du matin, dans MENAO (F-510, ADR 0669).
    call: {
      from: "Appel audio MENAO",
      label: (name: string) => `${name} vous appelle`,
      moments: { soir: "Votre point du soir", matin: "Votre point du matin" },
      decline: "Refuser",
      answer: "Répondre",
      talk: (name: string) => `Appel de ${name}`,
      eyes: "Gardez les mains sur le volant",
      hangUp: "Raccrocher",
      // Dit à voix haute quand il ne répond plus.
      silence: [
        "Vous êtes toujours là ?",
        "Je ne vous entends plus, je vous laisse. On reprend quand vous voulez. À plus tard.",
      ] as const,
      done: (n: number) =>
        n === 0
          ? "Tout est noté, rien à valider."
          : `${n === 1 ? "1 chose est prête" : `${n} choses sont prêtes`}. Une minute suffit.`,
      declined: "Pas de souci, je vous l'ai écrit.",
      spoken: (time: string) => `Appel de ${time}`,
      // Ce qui est prêt après l'appel.
      ready: {
        openQuote: "Relire le devis",
        more: (n: number) => (n === 1 ? "et 1 autre ligne" : `et ${n} autres lignes`),
        ticket: "Prendre le ticket en photo",
        ticketOn: "Ajouter le ticket",
        ticketSending: "Envoi du ticket…",
        noTicket: "Sans ticket",
        ticketHeavy: "Ce fichier est trop lourd : 10 Mo au plus.",
        ticketFailed: "Le ticket n'est pas parti. Vérifiez votre connexion, puis recommencez.",
        expense: "Votre achat",
        site: "Chantier",
        drop: "Ne pas le faire",
        send: (who: string) => `Envoyer à ${who}`,
        sub: { soir: "Bonne soirée", matin: "Bonne route" },
        settled: (minutes: number) =>
          `Vous avez encore ${minutes} minutes pour annuler un message.`,
        settledAll: "Rien d'autre ne vous attend.",
        waiting: "Rien n'est parti.",
        waitingText: "Je vous le représente au prochain point.",
        home: "Revenir à l'accueil",
      },
    },
    // Habitudes confiées à l'assistante (F-510, ADR 0669).
    habits: {
      title: "Ses habitudes",
      back: "Revenir aux réglages",
      running: (n: number) => (n === 0 ? "Aucune pour l'instant" : `${n} en route`),
      new: "Nouvelle habitude",
      say: "Dites-le comme à une collègue",
      label: "Votre habitude",
      placeholder: "Chaque vendredi, dis-moi…",
      next: "Continuer",
      thinking: "Un instant…",
      understood: "J'ai compris",
      when: "Quand",
      what: "Quoi",
      then: "Ensuite",
      thenText: "Je vous le montre, et rien ne part sans vous",
      yes: "C'est ça",
      fix: "Corriger",
      cancel: "Annuler",
      unclear: "Je n'ai pas bien compris. Dites-moi quoi faire, et quel jour.",
      on: "En route",
      paused: "En pause",
      ready: "Prêtes à lancer",
      none: "Rien pour l'instant. Confiez-lui ce que vous faites chaque semaine.",
      nextTime: (when: string) => `Prochaine fois : ${when}`,
      edit: (title: string) => `Ouvrir : ${title}`,
      change: "Changer",
      remove: "Supprimer",
      removeSure: "Supprimer cette habitude ?",
      keep: "Garder",
      full: (max: number) =>
        `${max} habitudes au plus. Supprimez-en une pour en ajouter une autre.`,
      from: (title: string) => `Votre habitude : ${title}`,
      loading: "Chargement…",
    },
    // Lui parler sans ouvrir MENAO (F-510) : widget, boutons et Siri, posés par l'artisan.
    shortcuts: {
      title: "Lui parler sans ouvrir MENAO",
      short: "Sans ouvrir MENAO",
      detail: {
        ios: "Son visage sur l'écran verrouillé",
        android: "Un bouton dans le volet du haut",
      },
      lead: (il: string) => `Un toucher, MENAO s'ouvre et ${il} vous écoute déjà.`,
      talkTo: (name: string) => `Parler à ${name}`,
      touch: "Touchez et parlez",
      ios: {
        face: {
          title: "Son visage sur l'écran verrouillé",
          steps: [
            "Gardez le doigt sur l'écran verrouillé, puis touchez « Personnaliser ».",
            "Touchez « Ajouter des widgets », puis MENAO.",
            "Touchez son visage, puis « OK ».",
          ],
        },
        button: {
          title: "Un bouton à la place de la lampe",
          steps: [
            "Gardez le doigt sur l'écran verrouillé, puis touchez « Personnaliser ».",
            "Touchez le « − » sur la lampe, puis le « + ».",
            "Choisissez « Parler à mon assistante », puis « OK ».",
          ],
          more: "Ce bouton se pose aussi dans le centre de contrôle et sur le bouton Action.",
        },
        home: {
          title: "Son visage sur l'écran d'accueil",
          steps: [
            "Gardez le doigt entre les applis, puis touchez « Modifier » et « Ajouter un widget ».",
            "Cherchez MENAO, puis touchez « Ajouter le widget ».",
          ],
        },
        siri: {
          title: "Avec Siri",
          text: "Dites « Dis Siri, demande à MENAO ». Rien à régler.",
        },
      },
      android: {
        title: "Dans le volet du haut, à côté du Wi-Fi",
        add: "Ajouter le bouton",
        added: "C'est fait : il est dans le volet du haut.",
        already: "Il y est déjà.",
        steps: [
          "Ouvrez le volet du haut en entier, puis touchez le crayon.",
          "Faites glisser « Parler à mon assistante » vers le haut.",
        ],
        byHand: "Ou à la main",
      },
    },
    // Raconter une visite, en repartant de chez le client (F-485).
    visit: {
      action: "Raconter une visite",
      actionDetail: "Je prépare le devis, les notes et le message",
      lead: "Comme à un collègue : ce que vous avez vu, mesuré, et ce que veut le client.",
      start: "Commencer",
      listening: "Je vous écoute",
      paused: "En pause",
      pause: "Pause",
      resume: "Reprendre",
      done: "J'ai fini",
      writing: "J'écris ce que vous avez dit…",
      topicsTitle: "À ne pas oublier",
      topics: {
        travaux: "Les travaux",
        mesures: "Les mesures",
        etat: "L'état",
        acces: "L'accès",
        budget: "Le budget",
        date: "Les dates",
      },
      topicSaid: "dit",
      review: "Ce que j'ai retenu",
      reviewHint: "Corrigez un mot si besoin.",
      wantsTitle: "Je prépare",
      wants: {
        devis: "Le devis complet",
        notes: "Les notes de la visite",
        message: "Un message au client",
      },
      send: (name: string) => `Donner à ${name}`,
      more: "Ajouter quelque chose",
      nothing: "Je n'ai rien entendu. Vérifiez votre micro, puis recommencez.",
      troubles: {
        micro:
          "Le micro n'est pas autorisé. Autorisez-le dans les réglages du téléphone, à la ligne MENAO.",
        absent: "Le micro n'est pas disponible. Vérifiez qu'aucune autre application ne s'en sert.",
        limite: "Trop de dictées en peu de temps. Écrivez la suite, ou réessayez dans une heure.",
        echec: "Un passage n'a pas été compris. Relisez, ou ajoutez-le à la voix.",
        manque: "Un passage n'a pas été compris. Relisez, ou ajoutez-le à la voix.",
        maximum: "C'est le maximum pour un récit. Relisez, puis donnez-le-moi.",
      },
      clock: (seconds: number) =>
        `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`,
    },
    brief: {
      hello: (name: string | null) => (name ? `Bonjour ${name}` : "Bonjour"),
      waiting: (count: number) =>
        count === 1 ? "Une chose vous attend." : `${count} choses vous attendent.`,
      clear: "Rien ne vous attend, tout est à jour.",
      ask: "Que puis-je faire pour vous ?",
      more: (count: number) => (count === 1 ? "Et une autre" : `Et ${count} autres`),
    },
    starters: {
      tomorrow: "Qu'est-ce que j'ai demain ?",
      week: "Quels jours sont libres cette semaine ?",
      block: "Bloque vendredi après-midi",
      remind: "Rappelle-moi de commander le matériel demain à 8 h",
      unpaid: "Qui ne m'a pas encore payé ?",
      quotes: "Relance mes devis sans réponse",
      late: "Préviens mon prochain client que j'aurai 15 minutes de retard",
      request: "Résume-moi ma dernière demande",
      review: "Prépare une réponse à mon dernier avis",
      next: "Où est mon prochain chantier ?",
      note: "Ajoute une note sur mon chantier du jour",
    },
    // Photos et documents joints à la demande (F-466) ; les vidéos, depuis le site.
    files: {
      add: "Ajouter une photo ou un document",
      close: "Fermer",
      photo: "Photo",
      library: "Mes photos",
      document: "Document",
      placeholder: "Qu'en faire ?",
      remove: (name: string) => `Retirer ${name}`,
      sending: (name: string) => `${name} : envoi en cours`,
      view: (name: string) => `Agrandir : ${name}`,
      read: (name: string) => `Ouvrir ${name}`,
      errors: {
        many: (max: number) => `${max} pièces au plus par demande.`,
        heavy: "Ce fichier est trop lourd : 10 Mo au plus.",
        photo: "Cette photo ne s'ouvre pas. Essayez avec une autre.",
        send: "La pièce n'est pas partie. Vérifiez votre connexion, puis recommencez.",
      },
    },
    mission: {
      label: "Étapes",
      states: { a_faire: "à faire", en_cours: "en cours", faite: "fait", bloquee: "bloqué" },
      progress: (done: number, all: number) => `${done} sur ${all}`,
    },
    sources: "Trouvé sur le web",
    steps: {
      start: "Je regarde…",
      envoyer_message: () => "J'écris le message",
      proposer_creneaux: () => "Je prépare les créneaux",
      fixer_rendez_vous: () => "Je note le rendez-vous",
      annuler_visite: () => "J'annule la visite",
      refuser_demande: () => "J'écris la réponse",
      prevenir_en_route: () => "J'écris au client",
      relancer: () => "J'écris la relance",
      confirmer_demarrage: () => "Je confirme la date",
      prevenir_jours_travaux: () => "J'écris au client",
      declarer_travaux_termines: () => "Je note la fin du chantier",
      repondre_avis: () => "J'écris la réponse",
      nouveau_chantier: () => "Je crée le chantier",
      ajouter_client: () => "J'ajoute le client",
      bloquer_creneau: () => "Je bloque votre agenda",
      liberer_creneau: () => "Je libère votre agenda",
      poser_absence: () => "Je pose l'absence",
      retirer_absence: () => "Je retire l'absence",
      planifier_travaux: () => "Je pose les jours de travaux",
      noter: () => "Je le note",
      ecrire_devis: () => "J'écris le devis",
      refaire_devis: () => "Je reprends le devis",
      envoyer_devis: () => "Je prépare l'envoi du devis",
      enregistrer_prix: () => "Je garde ce prix",
      creer_facture: () => "J'écris la facture",
      noter_reglement: () => "Je note le paiement",
      faire_avoir: () => "J'écris l'avoir",
      facturer_avancement: () => "J'écris la facture",
      ecrire_avenant: () => "J'écris l'avenant",
      envoyer_avenant: () => "Je prépare l'envoi de l'avenant",
      modifier_client: () => "Je corrige la fiche du client",
      rappel: () => "Je note le rappel",
      retirer_rappel: () => "Je retire le rappel",
      affecter_equipe: () => "J'organise l'équipe",
      appel_traite: () => "Je range l'appel",
      noter_depense: () => "Je note la dépense",
      ranger_photos: () => "Je range les photos",
      voir_chantier: (what: string | null) =>
        what ? `Je relis le dossier : ${what}` : "Je relis le dossier",
      voir_demande: (what: string | null) =>
        what ? `Je relis la demande : ${what}` : "Je relis la demande",
      lire_messages: (what: string | null) =>
        what ? `Je relis les messages : ${what}` : "Je relis les messages",
      chercher: (what: string | null) => (what ? `Je cherche « ${what} »` : "Je cherche"),
      voir_agenda: () => "Je regarde l'agenda",
      voir_notes: (what: string | null) =>
        what ? `Je cherche « ${what} » dans vos notes` : "Je relis vos notes",
      voir_note_technique: (what: string | null) =>
        what ? `J'ouvre la note technique : ${what}` : "J'ouvre la note technique",
      trouver_creneaux: () => "Je cherche un créneau libre",
      voir_argent: () => "Je regarde vos paiements",
      voir_tresorerie: () => "Je calcule votre trésorerie",
      voir_rentabilite: () => "Je regarde ce que rapportent vos chantiers",
      comparer_achats: () => "Je compare vos achats",
      remplir_agenda: () => "Je cherche vos jours libres",
      voir_equipe: () => "Je regarde l'équipe",
      voir_meteo: () => "Je regarde la météo",
      donner_consigne: () => "J'écris la consigne",
      consigne_faite: () => "Je coche la consigne",
      voir_courriers: (what: string | null) =>
        what ? `Je relis le courrier à ${what}` : "Je regarde vos courriers",
      ecrire_courrier: () => "J'écris le courrier",
      montrer_avant_apres: () => "Je prépare l'avant et l'après",
      voir_appels: () => "Je relis les appels",
      voir_avis: () => "Je relis vos avis",
      voir_appels_offres: (what: string | null) =>
        what ? `Je relis l'appel d'offres : ${what}` : "Je relis vos appels d'offres",
      trouver_prix: (what: string | null) =>
        what ? `Je cherche un prix : ${what}` : "Je cherche un prix",
      voir_entreprise: () => "Je relis votre dossier",
      confirmer_gestes: () => "Je m'en occupe",
      annuler_geste: () => "J'annule",
      etapes: () => "Je m'organise",
      web_search: () => "Je cherche sur le web",
      relire_conversations: () => "Je relis nos échanges",
      noter_habitude: () => "J'organise cette habitude",
      arreter_habitude: () => "Je change cette habitude",
      retenir: () => "Je le retiens",
      noter_reception: () => "Je note la réception",
      lever_reserves: () => "Je note les réserves levées",
      decaler_travaux: () => "Je décale les travaux",
      ecrire_suivi: () => "J'écris le suivi pour votre client",
      demander_photos: () => "Je prépare la demande de photos",
      envoyer_lien_devis: () => "Je prépare le lien du devis",
      verifier_virement: () => "Je vérifie le virement",
      corriger_depense: () => "Je corrige la dépense",
      supprimer_depense: () => "Je regarde la dépense",
      suite_appel: () => "Je m'occupe de l'appel",
      chiffrer_appel_offres: () => "Je chiffre l'appel d'offres",
      ecrire_presentation: () => "J'écris votre présentation",
    } as Record<string, string | ((what: string | null) => string)>,
    card: {
      undo: "Annuler",
      undone: "Annulé",
      drop: "Ne pas le faire",
      dropped: "Laissé de côté",
      all: (count: number) => `Tout confirmer (${count})`,
      text: "Texte à relire",
      sms: "Ouvrir le SMS",
      failed: "Impossible pour le moment. Réessayez dans un instant.",
      /** Devis, facture ou avenant, ligne par ligne (F-458). */
      table: {
        unit: (quantity: string, price: string) => `${quantity} × ${price} HT`,
        option: "Option",
        source: (from: string) => `prix : ${from}`,
        toPrice: "À chiffrer",
        toCheck: "Quantité à vérifier",
        more: (count: number) => `Voir les ${count} lignes`,
        rest: (count: number) => (count === 1 ? "Et une autre ligne" : `Et ${count} autres lignes`),
      },
      /** Sur la carte d'un geste fait ou préparé. */
      open: {
        chantier: "Ouvrir le chantier",
        preparer_devis: "Ouvrir le devis",
        note_technique: "Ouvrir la note technique",
        facture: "Voir la facture",
        bibliotheque: "Ouvrir la bibliothèque",
        disponibilites: "Voir mes horaires",
      } as Record<string, string>,
    },
    open: {
      chantier: "Ouvrir le chantier",
      demande: "Ouvrir la demande",
      conversation: "Ouvrir la conversation",
      preparer_devis: "Préparer le devis",
      note_technique: "Ouvrir la note technique",
      itineraire: "Itinéraire",
      appel: "Ouvrir l'appel",
      appel_offres: "Ouvrir l'appel d'offres",
      facture: "Voir la facture",
    } as Record<string, string>,
    memory: {
      open: (name: string) => `Réglages de ${name}`,
      back: "Revenir à la discussion",
      voice: "Voix et appels",
      voiceDetail: "Changer de personne, première phrase, rendez-vous, urgences",
      clients: "Avec vos clients",
      answer: "Répondre sur leurs travaux",
      answerText: (il: string) =>
        `Depuis leur espace, avec ce qu'ils voient déjà : dates, devis, paiements, nouvelles. Si ${il} ne sait pas, la question vous revient.`,
      moments: "Quand vous faites le point",
      morning: "Point du matin",
      morningText: "Votre journée et ce qui presse",
      evening: "Point du soir",
      eveningText: "Vous racontez votre journée, elle range et prépare",
      eveningTextHe: "Vous racontez votre journée, il range et prépare",
      eveningWritten: "Ce qui reste à ranger ou à relancer",
      hour: (point: string) => `Heure : ${point.toLowerCase()}`,
      writes: (il: string) => `${il === "il" ? "Il" : "Elle"} m'écrit`,
      calls: (il: string) => `${il === "il" ? "Il" : "Elle"} m'appelle`,
      once: (il: string) => `${il === "il" ? "Il" : "Elle"} sonne une seule fois`,
      onceText: (il: string) =>
        `Sans réponse, ${il} vous l'écrit. Jamais pendant un rendez-vous, ni le week-end.`,
      notes: (name: string) => `Ce que ${name} sait`,
      learn: "Apprendre toute seule",
      learnHe: "Apprendre tout seul",
      learnText: "Vos habitudes, vos prix et vos corrections, sans avoir à les redire",
      noNotes:
        "Rien pour l'instant. Dites par exemple « retiens que je ne travaille pas le vendredi ».",
      topics: {
        habitude: "Vos habitudes",
        prix: "Vos prix",
        horaires: "Vos horaires",
        fournisseur: "Vos fournisseurs",
        ecriture: "Votre façon d'écrire",
        client: "Client",
        chantier: "Chantier",
      },
      learned: "Compris de nos échanges",
      add: "Ajouter",
      addLabel: (il: string) => `Ce qu'${il} doit savoir`,
      addPlaceholder: "Je prends 40 % d'acompte au-dessus de 3 000 €",
      topic: "Sujet",
      edit: (what: string) => `Corriger : ${what}`,
      save: "Enregistrer",
      cancel: "Annuler",
      failed: "Impossible pour le moment. Réessayez dans un instant.",
      remove: (what: string) => `Supprimer : ${what}`,
      forgetAll: "Tout oublier",
      forgetSure: (name: string) => `${name} oubliera tout ce qui est écrit ici. Continuer ?`,
      forgetYes: "Tout oublier",
      reminders: "Rappels à venir",
      noReminders:
        "Aucun rappel. Dites par exemple « rappelle-moi de rappeler le fournisseur lundi ».",
      clear: "Effacer la discussion",
      clearHint: (name: string) => `Vos rappels et ce que ${name} sait restent.`,
      clearSure: "Effacer toute la discussion ?",
      clearYes: "Effacer",
      clearNo: "Garder",
    },
    failures: {
      quota:
        "Les questions du mois de votre entreprise sont toutes utilisées : je reprends le 1er. En attendant, vos devis, vos factures et votre agenda marchent comme d'habitude, depuis le menu.",
      busy: "Beaucoup de demandes d'un coup. Laissez-moi quelques minutes, puis réessayez.",
      occupee: "Je termine votre demande précédente, puis je suis à vous.",
      unavailable: "Je ne suis pas disponible pour le moment. Réessayez dans un instant.",
      forbidden: "Reconnectez-vous pour continuer.",
      invalid: "Je n'ai pas compris cette demande. Réessayez avec d'autres mots.",
      timeout: "C'était trop long pour une seule fois. Demandez-moi une chose à la fois.",
      fichier:
        "Je n'arrive pas à ouvrir une des pièces jointes. Retirez-la, ou reprenez la photo, puis renvoyez votre demande.",
      fichier_lourd:
        "C'est trop lourd pour une seule fois. Retirez une pièce ou deux, puis renvoyez votre demande.",
      error: "Je n'ai pas réussi à répondre. Ce que j'ai fait est noté ci-dessus. Réessayez ?",
    } as Record<string, string>,
    /** Sous la discussion, à partir de 80 % des questions du mois (F-511). */
    questionsLeft: (left: number) =>
      left > 1
        ? `Il reste ${left} questions à votre entreprise ce mois-ci.`
        : left === 1
          ? "Il reste 1 question à votre entreprise ce mois-ci."
          : "Questions du mois utilisées. Elles reviennent le 1er.",
    signIn: "Se reconnecter",
    retry: "Réessayer",
    today: "Aujourd'hui",
    example:
      "Dans l'exemple, touchez une demande : rien n'est envoyé. Dans votre espace, vous écrivez ou vous dictez.",
    toast: {
      waiting: (count: number) =>
        count === 1 ? "Une chose à confirmer" : `${count} choses à confirmer`,
      open: "Voir",
    },
    help: {
      title: (name: string) => `Demandez à ${name}`,
      text: (Il: string) =>
        `${Il} connaît votre espace, répond à vos questions et s'occupe du reste.`,
      tip: "Son portrait est en haut de chaque écran. Gardez le doigt dessus pour parler tout de suite.",
    },
  },
  help: {
    title: "Aide et support",
    lead: "Les réponses aux questions les plus courantes. Une autre question ? Écrivez-nous.",
    // Assistant de l'espace artisan (F-86, ADR 0236), comme sur le site.
    assistant: {
      title: "Posez votre question",
      // En-tête de la carte (refonte « Nette », lot 8).
      name: "MENAO",
      knows: "Connaît votre espace et votre compte",
      quickTitle: "Questions fréquentes",
      quick: [
        "Qu'est-ce que je dois faire maintenant ?",
        "Comment envoyer mon premier devis ?",
        "Comment être payé en ligne ?",
        "Comment brancher mon agenda ?",
        "Comment régler la réponse au téléphone ?",
      ],
      placeholder: "Votre question…",
      label: "Votre question à l'assistant",
      send: "Envoyer",
      typing: "L'assistant écrit…",
      unavailable:
        "L'assistant n'est pas disponible pour le moment. Réessayez dans un instant ou écrivez à l'équipe.",
      limit: "Pour aller plus loin, écrivez à l'équipe MENAO : elle vous répond par e-mail.",
      writeTeam: "Écrire à l'équipe",
      restart: "Nouvelle conversation",
      screens: {
        accueil: "Ouvrir l'accueil",
        demandes: "Ouvrir mes demandes",
        chantiers: "Ouvrir mes chantiers",
        agenda: "Ouvrir l'agenda",
        disponibilites: "Ouvrir mes disponibilités",
        messages: "Ouvrir mes messages",
        devis: "Ouvrir mes devis",
        factures: "Ouvrir mes factures",
        depenses: "Ouvrir mes dépenses",
        comptable: "Ouvrir « Mon comptable »",
        paiements: "Ouvrir les paiements",
        fiche: "Ouvrir ma fiche",
        documents: "Ouvrir mes documents",
        zone: "Ouvrir ma zone",
        metiers: "Ouvrir mes métiers",
        avis: "Ouvrir mes avis",
        grade: "Ouvrir mon niveau",
        profil: "Ouvrir Mon entreprise",
      } as Record<string, string>,
    },
    faq: [
      {
        q: "Comment recevoir plus de demandes ?",
        a: "Complétez votre fiche (photo, réalisations, présentation), gardez vos documents à jour et répondez vite : les particuliers voient votre délai de réponse.",
      },
      {
        q: "Pourquoi mon profil n'est-il pas visible ?",
        a: "Votre profil devient visible une fois votre dossier vérifié par l'équipe MENAO. L'accueil vous indique ce qui manque encore.",
      },
      {
        q: "Comment suis-je payé ?",
        a: "Vos clients vous paient directement sur votre compte, via Stripe (prestataire de paiement agréé). MENAO ne touche jamais l'argent de vos chantiers et ne prélève aucune commission.",
      },
      {
        q: "Un document arrive à échéance : que faire ?",
        a: "Touchez votre photo en haut, puis « Mon entreprise », partie « Mes papiers » : prenez le nouveau document en photo. Nous vous prévenons 30, 15 puis 7 jours avant l'échéance.",
      },
      {
        q: "Comment changer ma zone ou mes métiers ?",
        a: "Touchez votre photo en haut, puis « Mon entreprise », partie « Mon activité » : Zone d'intervention, ou Métiers et certifications.",
      },
      {
        q: "Comment supprimer mon compte ?",
        a: "Touchez votre photo en haut, puis la ligne à votre nom : « Mon compte », puis « Supprimer mon compte ».",
      },
    ],
    contactTitle: "Écrire à l'équipe MENAO",
    contactText: "Nous vous répondons par e-mail.",
    contactLead: "Réponse par e-mail, sous 7 jours au plus.",
    writeTeam: "Écrire à l'équipe",
    faqTitle: "Réponses aux questions courantes",
    email: "contact@menao.fr",
  },
  account: {
    title: "Mon compte",
    // Photo de profil du particulier (lot 66, ADR 0360), facultative.
    photo: {
      title: "Photo de profil",
      add: "Ajouter une photo de profil",
      change: "Changer ma photo de profil",
      take: "Prendre une photo",
      choose: "Choisir dans mes photos",
      remove: "Retirer ma photo",
      privacy:
        "Photo facultative. Seuls les artisans à qui vous envoyez une demande la voient, jamais le public.",
      saved: "Photo enregistrée.",
      removed: "Photo retirée.",
      removeFailed: "La photo n'a pas pu être retirée. Réessayez.",
    },
    // Organisation en sections (refonte, comme « Mon profil », ADR 0132).
    sections: {
      account: "Mon compte",
      help: "Aide",
      data: "Données et sécurité",
      // Refonte F-322 (ADR 0508) : les trois blocs du site.
      identity: "Identité",
      security: "Connexion et sécurité",
      privacy: "Données et confidentialité",
      // « Mon compte » du particulier (lot 99, F-240).
      profile: "Mon profil",
      preferences: "Préférences",
    },
    /** Raccourcis ronds sous la photo du particulier (lot 99, F-240). */
    shortcuts: {
      label: "Raccourcis",
      logementBadge: (done: number, total: number) => `${done}/${total}`,
    },
    rows: {
      profile: "Mes informations",
      email: "Adresse e-mail",
      emailPending: "Changement en attente",
      password: "Mot de passe",
      notifications: "Notifications",
      export: "Télécharger mes données",
      devices: "Appareils connectés",
      devicesValue: (n: number) => (n > 1 ? `${n} appareils` : "Cet appareil"),
      notificationsEmails: "Notifications et e-mails",
      exchanges: "Mes échanges avec MENAO",
      deletion: "Supprimer mon compte",
      deletionPending: (date: string) => `Demandée le ${date}`,
    },
    devices: {
      title: "Appareils connectés",
      current: "Cet appareil",
      unknown: "Appareil inconnu",
      lastActive: (ago: string) => `Actif ${ago}`,
      signOut: "Déconnecter",
      signOutOthers: "Déconnecter tous les autres",
      hint: "Un appareil que vous ne reconnaissez pas ? Déconnectez-le, puis changez votre mot de passe.",
      revoked: "Appareil déconnecté.",
      othersRevoked: "Vos autres appareils sont déconnectés.",
      failed: "L'appareil n'a pas pu être déconnecté. Réessayez.",
    },
    signedInAs: "Connecté en tant que",
    particulier: "Particulier",
    artisan: "Artisan",
    artisanPending: "Artisan, dossier en cours",
    legal: "Informations légales",
    terms: "Conditions générales d'utilisation",
    privacy: "Politique de confidentialité",
    signOut: "Me déconnecter",
    version: (version: string) => `Version ${version}`,
    /** Gestion du compte (F-08, ADR 0039 et 0083) : mêmes textes que le site. */
    settings: "Paramètres du compte",
    profile: {
      title: "Mes informations",
      firstName: "Prénom",
      lastName: "Nom",
      phone: "Téléphone",
      phoneOptional: "Téléphone (facultatif)",
      phoneHintClient:
        "Utilisé pour le code de signature envoyé par SMS et pour que l'artisan puisse vous rappeler.",
      phoneHintPro: "Visible de vos clients une fois leur demande acceptée.",
      save: "Enregistrer mes informations",
      saved: "Vos informations sont enregistrées.",
    },
    email: {
      title: "Adresse e-mail",
      current: "Adresse actuelle",
      label: "Nouvelle adresse e-mail",
      hint: "Un lien de confirmation est envoyé à vos deux adresses : le changement prend effet une fois les deux liens ouverts.",
      submit: "Changer d'adresse e-mail",
      sent: (email: string) =>
        `C'est presque fini : ouvrez les liens envoyés à votre adresse actuelle et à ${email} pour confirmer le changement.`,
      pending: (email: string) =>
        `Changement en attente vers ${email} : ouvrez les liens reçus par e-mail pour le confirmer.`,
      same: "C'est déjà l'adresse de votre compte.",
      taken: "Cette adresse est déjà utilisée par un autre compte.",
    },
    password: {
      title: "Mot de passe",
      current: "Mot de passe actuel",
      new: "Nouveau mot de passe",
      submit: "Changer mon mot de passe",
      wrong: "Mot de passe actuel incorrect.",
      changed: "Mot de passe modifié. Vos autres appareils devront se reconnecter.",
      weak: "Ce mot de passe est trop facile à deviner : choisissez-en un autre.",
      forgot: "Mot de passe oublié ?",
    },
    communications: {
      title: "Communications",
      marketing: "Recevoir par e-mail les actualités et conseils de MENAO",
      marketingHint:
        "Vous pouvez changer d'avis à tout moment. Les e-mails liés à vos demandes et à vos chantiers ne dépendent pas de ce choix.",
      subscribed: "C'est noté : vous recevrez les actualités de MENAO.",
      unsubscribed: "C'est noté : vous ne recevrez plus les actualités de MENAO.",
      notifications: "Choisir les e-mails de suivi",
    },
    data: {
      title: "Mes données",
      intro:
        "Téléchargez une copie de vos données personnelles, dans un fichier lisible par ordinateur (JSON) : compte, demandes, chantiers, devis, paiements, messages et avis.",
      download: "Télécharger mes données",
      error: "Impossible de préparer le fichier pour le moment. Réessayez dans quelques minutes.",
    },
    security: {
      title: "Sécurité",
      signOutAll: "Me déconnecter de tous mes appareils",
      signOutAllHint:
        "Utile si vous vous êtes connecté sur un appareil qui n'est pas le vôtre : il faudra vous reconnecter partout, y compris ici.",
    },
    errors: {
      unavailable: "Le service est momentanément indisponible. Réessayez dans quelques minutes.",
      rateLimited: "Trop de tentatives en peu de temps. Réessayez dans quelques minutes.",
    },
    /** Suppression du compte (Apple 5.1.1 v) : mêmes textes que le site. */
    deletion: {
      title: "Supprimer mon compte",
      intro:
        "L'équipe MENAO traite votre demande sous un mois et vous écrit à l'adresse de votre compte. Certains documents liés à vos chantiers, comme les factures, doivent être conservés pendant une durée fixée par la loi.",
      open: "Demander la suppression de mon compte",
      message: "Une remarque ? (facultatif)",
      confirm: "Je demande la suppression de mon compte MENAO.",
      submit: "Envoyer ma demande",
      sent: "Votre demande est enregistrée : l'équipe MENAO vous répond sous un mois.",
      pending: (date: string) =>
        `Demande de suppression envoyée le ${date}. L'équipe MENAO vous répond sous un mois à l'adresse de votre compte.`,
      error: "Le service est momentanément indisponible. Réessayez dans quelques minutes.",
      back: "Retour",
    },
  },
  notFound: {
    eyebrow: "ERREUR 404",
    title: "Page introuvable",
    text: "Cette page n'existe pas ou a été déplacée.",
    home: "Revenir à l'accueil",
  },
  staff: {
    title: "Back-office MENAO",
    text: "Le back-office de l'équipe MENAO est disponible sur le site, depuis un ordinateur.",
    // Commerciaux de terrain (ADR 0205) : leur espace est sur le site, depuis le téléphone.
    commercialTitle: "Espace commercial",
    commercialText:
      "Votre code, votre QR code et le guide terrain sont sur le site MENAO, à ouvrir dans le navigateur de votre téléphone.",
    commercialOpen: "Ouvrir mon espace commercial",
  },
  /** Diplômes du métier (ADR 0155), comme sur le site. */
  diplomesMetier: {
    cap: "CAP",
    bep: "BEP",
    bac_pro: "Bac pro",
    bp: "Brevet professionnel (BP)",
    bts: "BTS",
    brevet_maitrise: "Brevet de maîtrise",
    titre_pro: "Titre professionnel",
    autre: "Autre diplôme du bâtiment",
  },
} as const;

/** Les mêmes, espaces insécables posées : aucune ligne ne commence par « ? », « : » ou « » ». */
export const fr = withFrenchSpacing(texts);

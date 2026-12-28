// Le dictionnaire : tous les textes de l'appli, en français et en anglais.
// Pour changer un mot, c'est ici et nulle part ailleurs.
// Chaque nouveau texte s'ajoute dans les DEUX langues.

const TEXTES = {
  fr: {
    accroche: 'Knock twice',

    // écran de connexion
    tonAdresse: 'Ton adresse mail',
    recevoirCode: 'Recevoir un code',
    tapeAdresse: 'Tape une adresse mail.',
    envoiCode: 'Envoi du code…',

    // écran du code
    codeEnvoye: "Un code à 6 chiffres vient d'être envoyé à",
    tonCode: 'Ton code',
    entrer: 'Entrer',
    sixChiffres: 'Le code a 6 chiffres.',
    verification: 'Vérification…',
    autreAdresse: 'Utiliser une adresse différente',

    // le fil
    chargement: 'Chargement…',
    bienvenue: 'Bienvenue.',
    bienvenueAdministratrice: 'Bienvenue, administratrice.',
    filVide: "Le fil est vide pour l'instant.",
    seDeconnecter: 'Se déconnecter',

    // la barre du bas (noms choisis par M)
    menu: 'Menu',
    rafraichir: 'Rafraîchir',
    retour: 'Retour',
    home: 'Home',
    aLAffiche: "À l'affiche",
    profil: 'Profil',

    // choisir sur quoi publier
    surQuoi: 'Sur quoi veux-tu publier ?',
    touteLaSerie: 'Toute la série',

    // les entrées libres
    ajouterEntreeLibre: 'Ajouter une entrée libre',
    titre: 'Titre',
    titreVide: 'Tape un titre',
    genreLibre: "Ce que c'est (facultatif)",
    genreExemples: 'Livre, expo, podcast…',
    descriptionFacultative: 'Description (facultative)',

    // le profil, les réglages, les invités
    toiSeule: 'Toi seule vois cette partie',
    invites: 'Invités et pseudos',
    reglages: 'Réglages',
    adresseMail: 'Adresse mail',
    langue: 'Langue',
    pseudo: 'Pseudo',
    adresseAInviter: 'Adresse mail à inviter',
    inviter: 'Inviter',
    inviteAjoute: "C'est fait, cette personne peut se connecter. L'appli ne lui envoie rien : préviens-la toi-même.",
    dejaInvitee: 'Cette adresse est déjà invitée',
    cestToi: "c'est toi",
    pasEncoreDePseudo: 'Pas encore de pseudo',
    retirerInvite: 'Retirer',
    confirmerRetraitInvite: "Retirer {nom} ? Cette personne ne pourra plus entrer. Ses publications restent, signées « Ancien membre », mais votre conversation dans la messagerie est effacée. Si tu l'invites à nouveau, elle repartira de zéro.",
    aPropos: 'À propos',

    // les rubriques et la recherche
    rubriqueVide: "Aucune fiche pour l'instant.",
    rubriques: 'Séries, films, autre',
    rechercher: 'Rechercher',
    chercherTitre: 'Chercher un titre',
    chercherOuAjouter: 'Chercher ou ajouter un titre',
    dansLeSalon: 'Dans The Cinemaah',
    surTmdb: 'Sur TMDB',
    rienDansLeSalon: 'Aucune fiche avec ce titre.',
    rienSurTmdb: 'TMDB ne connaît pas ce titre.',
    rechercheEnCours: 'Recherche…',
    ajouter: 'Ajouter',
    ajoutEnCours: 'Ajout…',

    // les fiches
    saison: 'Saison',
    episode: 'Épisode',
    episodesAucun: "Aucun épisode annoncé pour l'instant.",
    pasEncoreSorti: 'Pas encore sorti',
    sortieLe: 'Sortie le',
    diffuseLe: 'Diffusé le',
    prevuLe: 'Prévu le',
    discussionVide: "Aucune discussion pour l'instant.",
    ficheIntrouvable: "Cette fiche n'existe pas ou a été retirée.",
    retirerFiche: 'Retirer cette fiche',
    confirmerRetrait: 'Retirer cette fiche de The Cinemaah ?',
    confirmerRetraitPlein: 'Cette fiche contient {n}. Tout sera effacé aussi, avec les commentaires. Retirer quand même ?',

    // ce qu'on a vu
    risqueSpoiler: 'Les commentaires peuvent spoiler cet épisode.',
    ouvrirQuandMeme: 'Ouvrir quand même',
    marquerEtOuvrir: "Oui, j'ai vu cet épisode !",
    nePasVoir: 'Annuler',
    toutMarquer: 'Tout marquer vu',
    episodePrecedent: 'Épisode précédent',
    episodeSuivant: 'Épisode suivant',
    toutRetirer: 'Tout retirer',
    'vuSur-un': '{a} vu sur {b}',
    'vuSur-plusieurs': '{a} vus sur {b}',
    publications: 'Publications',
    posts: 'Posts',
    jeLaiVu: "Je l'ai vu",
    validerPrecedents: 'Valider aussi les épisodes précédents ?',
    ouiEpisode: "Oui, l'épisode {a}",
    ouiEpisodes: 'Oui, les épisodes {a} à {b}',
    ouiToutAvant: 'Oui, tout depuis le début',
    nonSeulement: 'Non, seulement celui-ci',
    nonSeulementSaison: 'Non, seulement cette saison',
    aEcritSur: '{nom} a écrit sur {ou}',
    aVoir: 'À voir',
    enCours: 'En cours',
    vu: 'Vu',
    rienIci: "Rien ici pour l'instant.",
    etatDesFavoris: 'À voir, en cours ou vu',

    // publier et commenter
    publier: 'Publier',
    tonTexte: 'Ton texte',
    post: 'Post',
    choisirTitre: 'Choisir un titre',
    quiPeutLire: 'Qui peut lire',
    toutLeMonde: 'Tout le monde',
    seulementMaah: 'Seulement Maah',
    messagerie: 'Messagerie',
    lu: 'Lu',
    modifierOuSupprimer: 'Modifier ou supprimer',
    tonMessage: 'Ton message',
    ecrireMessage: 'Écrire un message',
    messageEnvoye: 'Envoyé, seule Maah peut le lire.',
    voirConversation: 'Voir la conversation',
    publicationDe: 'Publication de {nom}',
    messagesPlusAnciens: 'Voir les plus anciens',
    conversationVide: "Écris à Maah en privé. Personne d'autre ne peut lire cette conversation.",
    conversationVideAdmin: "Vous ne vous êtes encore rien écrit en privé.",
    aucuneConversation: "Personne n'est encore arrivé dans The Cinemaah.",
    toi: 'Toi',
    fermer: 'Fermer',
    recommander: 'Recommander',
    queRecommander: "Qu'est-ce que tu recommandes ?",
    pourquoi: 'Pourquoi ?',
    recommande: 'recommande',
    autreTitre: 'Un autre titre',
    choisir: 'Choisir',
    continuer: 'Continuer',
    enAttente: 'En attente de validation',
    aValider: 'À valider',
    rienAValider: "Rien à valider pour l'instant.",
    ouvrirLaFiche: 'Ouvrir la fiche',
    refuser: 'Refuser',
    confirmerRefus: 'Refuser « {titre} » ? Ce qui a été écrit dessus sera supprimé.',
    ajouterImages: 'Ajouter des images',
    retirerImage: "Retirer l'image",
    preparationImages: 'Préparation des images…',
    quatreImages: '4 images au maximum',
    imageIllisible: "Une image n'a pas pu être lue, essaie avec une autre",
    imageJointe: 'Image de la publication',
    ecrisQuelqueChose: "Écris quelque chose d'abord",
    publicationEnCours: 'Publication…',
    publicationIntrouvable: "Cette publication n'existe pas ou a été supprimée.",
    plusAnciennes: 'Voir les plus anciennes',
    commenter: 'Commenter',
    commentaires: 'Commentaires',
    aucunCommentaire: "Aucun commentaire pour l'instant.",
    tonCommentaire: 'Ton commentaire',
    envoyer: 'Envoyer',
    modifier: 'Modifier',
    supprimer: 'Supprimer',
    enregistrer: 'Enregistrer',
    annuler: 'Annuler',
    annulerVu: 'Annuler',
    modifie: 'modifié',
    confirmerSuppression: 'Supprimer cette publication et ses commentaires ?',
    confirmerSuppressionCommentaire: 'Supprimer ce commentaire ?',
    ancienMembre: 'Ancien membre',
    'publication-un': '1 publication',
    'saisons-un': '1 saison',
    'saisons-plusieurs': '{n} saisons',
    'episodes-un': '1 épisode',
    'episodes-plusieurs': '{n} épisodes',
    lireLaSuite: 'Lire la suite',
    'publication-plusieurs': '{n} publications',
    'commentaire-un': '1 commentaire',
    'commentaire-plusieurs': '{n} commentaires',

    // les favoris, les publications enregistrées, les notifications
    mesFavoris: 'Mes favoris',
    ajouterFavoris: 'Ajouter aux favoris',
    dansMesFavoris: '✓ Dans mes favoris',
    aucunFavori: "Aucun favori pour l'instant. Touche « Ajouter aux favoris » sur une fiche.",
    aucunFavoriVisible: 'Aucun favori à voir ici.',
    favorisDe: 'Favoris de {nom}',
    favorisDesAutres: 'Les favoris des autres',
    quiVoitMesFavoris: 'Qui voit mes favoris',
    favorisVisibles: 'Les autres membres peuvent voir mes favoris',
    sansPseudo: 'Membre sans pseudo',
    garder: 'Enregistrer',
    dejaEnregistre: '✓ Enregistré',
    aLaUne: 'À la une',
    mettreALaUne: 'Mettre à la une',
    retirerDeLaUne: 'Retirer de la une',
    enregistres: 'Enregistrés',
    enregistresDe: 'Enregistrés par {nom}',
    enregistresDesMembres: 'Les enregistrements des membres',
    rienDEnregistre: "Rien d'enregistré pour l'instant. Touche « Enregistrer » sous une publication pour la retrouver ici.",
    rienDEnregistreIci: "Rien d'enregistré pour l'instant.",
    duNouveau: 'Du nouveau',
    surLaSerie: 'Sur la série',
    notifications: 'Notifications',
    aucuneNotification: "Aucune notification pour l'instant.",
    reglerNotifications: 'Régler les notifications',
    notifExplication: "Reçois une notification quand l'administratrice écrit sur une de tes séries favorites, publie dans la Waatchlist ou t'écrit en privé.",
    notifExplicationAdmin: 'Reçois une notification sur ce téléphone quand tes amis publient, commentent ou t\'écrivent en privé.',
    mePrevenirPour: 'Me prévenir, dans la cloche et sur mon téléphone, pour :',
    notifPublications: 'Les nouvelles publications',
    notifCommentairesMiens: 'Les commentaires sous mes publications',
    notifCommentairesAutres: 'Les autres commentaires',
    notifMessages: 'Les messages de la messagerie',
    aPublie: '{nom} a publié',
    aRecommande: '{nom} recommande',
    attendValidation: '{nom} attend ta validation',
    aEcritEnPrive: "{nom} t'a écrit en privé",
    aReponduEnPrive: "{nom} t'a répondu en privé",
    aCommenteTaPublication: '{nom} a commenté ta publication',
    aCommente: '{nom} a commenté une publication',
    notifActives: 'Les notifications sont activées sur ce téléphone.',
    notifEnvoyee: "Une notification d'essai vient de partir.",
    notifBloquees: 'Les notifications sont bloquées. Pour les recevoir, autorise The Cinemaah dans les réglages du téléphone.',
    notifAInstaller: "Pour recevoir les notifications, ajoute d'abord l'appli à ton écran d'accueil et ouvre-la depuis son icône.",
    notifImpossible: 'Les notifications ne sont pas possibles ici.',
    activerNotif: 'Activer les notifications',
    desactiverNotif: 'Désactiver les notifications',

    // la Waatchlist
    watchlist: 'Waatchlist',
    watchlistVide: "Rien dans la Waatchlist pour l'instant.",
    lireLaSuite: 'Lire la suite',
    ouvrirSur: 'Ouvrir sur',
    titreFacultatif: 'Titre (facultatif)',
    ajouterBloc: 'Ajouter un bloc',
    blocTexte: 'Texte',
    blocCarrousel: 'Carrousel',
    blocExtrait: 'Extrait',
    blocImages: 'Images',
    blocVideo: 'Vidéo',
    monter: 'Monter',
    descendre: 'Descendre',
    retirer: 'Retirer',
    confirmerRetraitBloc: 'Retirer ce bloc et ce qu\'il contient ?',
    auMoinsUnBloc: 'Remplis au moins un bloc',
    sourceExtrait: "D'où il vient (facultatif)",
    lienVideo: 'Lien YouTube, TikTok ou Instagram',
    lienIllisible: "Ce lien vidéo n'est pas valable",
    videoAilleurs: "Cette vidéo s'ouvrira hors de l'appli.",
    ajouterCeTitre: 'Ajouter « {titre} » sans affiche',
    dejaAjoute: '✓ Ajouté',
    ouvreSaFiche: 'Ouvre sa fiche',
    creerSaFiche: 'Créer sa fiche',
    ajouterUneImage: 'Ajouter une image',
    confirmerAbandon: 'Abandonner tes modifications ?',

    // le pseudo
    tonPseudo: 'Ton pseudo',
    pseudoAvant: "Choisis d'abord ton pseudo. C'est le nom que les autres verront, et tu ne pourras plus le changer ensuite.",
    pseudoAvantAdmin: "Choisis d'abord ton pseudo. C'est le nom que les autres verront. Tu pourras le changer dans tes réglages.",
    pseudoVide: 'Tape un pseudo',
    pseudoPris: 'Ce pseudo est déjà pris',
    valider: 'Valider',

    // à propos
    creditTmdb: 'Les affiches et les informations sur les films et les séries viennent de TMDB.',

    // messages d'erreur
    pasInvitee: 'Cette adresse ne figure pas sur la liste, désolée',
    tropDeDemandes: 'Petit pic de demandes, patiente une minute pour refaire une demande de code',
    mauvaisCode: 'Ce code semble erroné ou expiré',
    petitProbleme: 'On rencontre un petit problème, réessaye dans 1 minute',
    filIndisponible: 'Impossible de charger le fil, réessaye dans 1 minute',
    plusAcces: "Cette adresse n'a plus accès à The Cinemaah."
  },

  en: {
    accroche: 'Knock twice',

    // sign-in screen
    tonAdresse: 'Your email',
    recevoirCode: 'Send me a code',
    tapeAdresse: 'Enter an email address.',
    envoiCode: 'Sending your code…',

    // code screen
    codeEnvoye: "We've just sent a 6-digit code to",
    tonCode: 'Your code',
    entrer: 'Come in',
    sixChiffres: 'The code has 6 digits.',
    verification: 'Checking…',
    autreAdresse: 'Use a different email',

    // feed
    chargement: 'Loading…',
    bienvenue: 'Welcome.',
    bienvenueAdministratrice: 'Welcome, host.',
    filVide: 'The feed is empty for now.',
    seDeconnecter: 'Sign out',

    // bottom bar (names chosen by M)
    menu: 'Menu',
    rafraichir: 'Refresh',
    retour: 'Back',
    home: 'Home',
    aLAffiche: 'Now showing',
    profil: 'Profile',

    // choosing what to post about
    surQuoi: 'What do you want to post about?',
    touteLaSerie: 'The whole series',

    // free entries
    ajouterEntreeLibre: 'Add a free entry',
    titre: 'Title',
    titreVide: 'Enter a title',
    genreLibre: 'What it is (optional)',
    genreExemples: 'Book, exhibition, podcast…',
    descriptionFacultative: 'Description (optional)',

    // profile, settings, guests
    toiSeule: 'Only you can see this part',
    invites: 'Guests and names',
    reglages: 'Settings',
    adresseMail: 'Email',
    langue: 'Language',
    pseudo: 'Name',
    adresseAInviter: 'Email to invite',
    inviter: 'Invite',
    inviteAjoute: "Done, they can sign in. The app doesn't send them anything, so let them know yourself.",
    dejaInvitee: 'This email is already invited',
    cestToi: "that's you",
    pasEncoreDePseudo: 'No name yet',
    retirerInvite: 'Remove',
    confirmerRetraitInvite: "Remove {nom}? They won't be able to come in anymore. Their posts stay, signed “Former member”, but your conversation in Messages is erased. If you invite them again, they'll start from scratch.",
    aPropos: 'About',

    // categories and search
    rubriqueVide: 'No titles yet.',
    rubriques: 'Series, films, other',
    rechercher: 'Search',
    chercherTitre: 'Search for a title',
    chercherOuAjouter: 'Search for or add a title',
    dansLeSalon: 'In The Cinemaah',
    surTmdb: 'On TMDB',
    rienDansLeSalon: 'Nothing here with that title.',
    rienSurTmdb: "TMDB doesn't know that title.",
    rechercheEnCours: 'Searching…',
    ajouter: 'Add',
    ajoutEnCours: 'Adding…',

    // title pages
    saison: 'Season',
    episode: 'Episode',
    episodesAucun: 'No episodes announced yet.',
    pasEncoreSorti: 'Not released yet',
    sortieLe: 'Released on',
    diffuseLe: 'Aired on',
    prevuLe: 'Expected on',
    discussionVide: 'No discussion yet.',
    ficheIntrouvable: "This page doesn't exist or has been removed.",
    retirerFiche: 'Remove this title',
    confirmerRetrait: 'Remove this title from The Cinemaah?',
    confirmerRetraitPlein: 'This title has {n}. They will be deleted too, along with their comments. Remove it anyway?',

    // what you have seen
    risqueSpoiler: 'The comments may spoil this episode.',
    ouvrirQuandMeme: "It's okay, I wanna see",
    marquerEtOuvrir: 'I saw it, open please',
    nePasVoir: 'Cancel',
    toutMarquer: 'Mark all seen',
    episodePrecedent: 'Previous episode',
    episodeSuivant: 'Next episode',
    toutRetirer: 'Unmark all',
    'vuSur-un': '{a} of {b} seen',
    'vuSur-plusieurs': '{a} of {b} seen',
    publications: 'Posts',
    posts: 'Posts',
    jeLaiVu: "I've seen it",
    validerPrecedents: 'Mark the previous episodes too?',
    ouiEpisode: 'Yes, episode {a}',
    ouiEpisodes: 'Yes, episodes {a} to {b}',
    ouiToutAvant: 'Yes, everything from the start',
    nonSeulement: 'No, just this one',
    nonSeulementSaison: 'No, just this season',
    aEcritSur: '{nom} wrote about {ou}',
    aVoir: 'To watch',
    enCours: 'Watching',
    vu: 'Seen',
    rienIci: 'Nothing here yet.',
    etatDesFavoris: 'To watch, watching or seen',

    // posts and comments
    publier: 'Post',
    tonTexte: 'Your text',
    post: 'Post',
    choisirTitre: 'Choose a title',
    quiPeutLire: 'Who can read this',
    toutLeMonde: 'Everyone',
    seulementMaah: 'Only Maah',
    messagerie: 'Messages',
    lu: 'Read',
    modifierOuSupprimer: 'Edit or delete',
    tonMessage: 'Your message',
    ecrireMessage: 'Write a message',
    messageEnvoye: 'Sent, only Maah can read it.',
    voirConversation: 'See the conversation',
    publicationDe: 'Post by {nom}',
    messagesPlusAnciens: 'See older messages',
    conversationVide: 'Write to Maah privately. No one else can read this conversation.',
    conversationVideAdmin: "You haven't written to each other privately yet.",
    aucuneConversation: 'No one has joined The Cinemaah yet.',
    toi: 'You',
    fermer: 'Close',
    recommander: 'Recommend',
    queRecommander: 'What do you recommend?',
    pourquoi: 'Why?',
    recommande: 'recommends',
    autreTitre: 'Another title',
    choisir: 'Choose',
    continuer: 'Continue',
    enAttente: 'Waiting for approval',
    aValider: 'To approve',
    rienAValider: 'Nothing to approve for now.',
    ouvrirLaFiche: 'Open the page',
    refuser: 'Refuse',
    confirmerRefus: 'Refuse “{titre}”? What was written about it will be deleted.',
    ajouterImages: 'Add images',
    retirerImage: 'Remove image',
    preparationImages: 'Preparing images…',
    quatreImages: '4 images at most',
    imageIllisible: "One image couldn't be read, try another one",
    imageJointe: 'Image from the post',
    ecrisQuelqueChose: 'Write something first',
    publicationEnCours: 'Posting…',
    publicationIntrouvable: "This post doesn't exist or has been deleted.",
    plusAnciennes: 'See older posts',
    commenter: 'Comment',
    commentaires: 'Comments',
    aucunCommentaire: 'No comments yet.',
    tonCommentaire: 'Your comment',
    envoyer: 'Send',
    modifier: 'Edit',
    supprimer: 'Delete',
    enregistrer: 'Save',
    annuler: 'Cancel',
    annulerVu: 'Undo',
    modifie: 'edited',
    confirmerSuppression: 'Delete this post and its comments?',
    confirmerSuppressionCommentaire: 'Delete this comment?',
    ancienMembre: 'Former member',
    'publication-un': '1 post',
    'saisons-un': '1 season',
    'saisons-plusieurs': '{n} seasons',
    'episodes-un': '1 episode',
    'episodes-plusieurs': '{n} episodes',
    lireLaSuite: 'Read more',
    'publication-plusieurs': '{n} posts',
    'commentaire-un': '1 comment',
    'commentaire-plusieurs': '{n} comments',

    // favorites, saved posts, notifications
    mesFavoris: 'My favorites',
    ajouterFavoris: 'Add to favorites',
    dansMesFavoris: '✓ In my favorites',
    aucunFavori: 'No favorites yet. Tap “Add to favorites” on a title page.',
    aucunFavoriVisible: 'No favorites to see here.',
    favorisDe: "{nom}'s favorites",
    favorisDesAutres: "Other people's favorites",
    quiVoitMesFavoris: 'Who sees my favorites',
    favorisVisibles: 'Other members can see my favorites',
    sansPseudo: 'Member without a name',
    garder: 'Save',
    dejaEnregistre: '✓ Saved',
    aLaUne: 'Front page',
    mettreALaUne: 'Put on the front page',
    retirerDeLaUne: 'Take off the front page',
    enregistres: 'Saved',
    enregistresDe: 'Saved by {nom}',
    enregistresDesMembres: "Members' saved posts",
    rienDEnregistre: 'Nothing saved yet. Tap “Save” under a post to find it here.',
    rienDEnregistreIci: 'Nothing saved yet.',
    duNouveau: 'New',
    surLaSerie: 'About the series',
    notifications: 'Notifications',
    aucuneNotification: 'No notifications yet.',
    reglerNotifications: 'Notification settings',
    notifExplication: 'Get a notification when the host writes about one of your favorite series, posts in the Waatchlist or writes to you privately.',
    notifExplicationAdmin: 'Get a notification on this phone when your friends post, comment or write to you privately.',
    mePrevenirPour: 'Notify me, in the bell and on my phone, about:',
    notifPublications: 'New posts',
    notifCommentairesMiens: 'Comments on my posts',
    notifCommentairesAutres: 'Other comments',
    notifMessages: 'Messages',
    aPublie: '{nom} posted',
    aRecommande: '{nom} recommends',
    attendValidation: '{nom} is waiting for your approval',
    aEcritEnPrive: '{nom} wrote to you privately',
    aReponduEnPrive: '{nom} replied to you privately',
    aCommenteTaPublication: '{nom} commented on your post',
    aCommente: '{nom} commented on a post',
    notifActives: 'Notifications are on for this phone.',
    notifEnvoyee: 'A test notification is on its way.',
    notifBloquees: "Notifications are blocked. To get them, allow The Cinemaah in your phone's settings.",
    notifAInstaller: 'To get notifications, first add the app to your home screen and open it from its icon.',
    notifImpossible: "Notifications aren't available here.",
    activerNotif: 'Turn on notifications',
    desactiverNotif: 'Turn off notifications',

    // Waatchlist
    watchlist: 'Waatchlist',
    watchlistVide: 'Nothing in the Waatchlist yet.',
    lireLaSuite: 'Read more',
    ouvrirSur: 'Open on',
    titreFacultatif: 'Title (optional)',
    ajouterBloc: 'Add a block',
    blocTexte: 'Text',
    blocCarrousel: 'Carousel',
    blocExtrait: 'Excerpt',
    blocImages: 'Images',
    blocVideo: 'Video',
    monter: 'Move up',
    descendre: 'Move down',
    retirer: 'Remove',
    confirmerRetraitBloc: 'Remove this block and everything in it?',
    auMoinsUnBloc: 'Fill in at least one block',
    sourceExtrait: "Where it's from (optional)",
    lienVideo: 'YouTube, TikTok or Instagram link',
    lienIllisible: "This video link isn't valid",
    videoAilleurs: 'This video will open outside the app.',
    ajouterCeTitre: 'Add “{titre}” without a poster',
    dejaAjoute: '✓ Added',
    ouvreSaFiche: 'Opens its page',
    creerSaFiche: 'Create its page',
    ajouterUneImage: 'Add an image',
    confirmerAbandon: 'Discard your changes?',

    // name
    tonPseudo: 'Your name',
    pseudoAvant: "First, choose your name. It's what others will see, and you won't be able to change it later.",
    pseudoAvantAdmin: "First, choose your name. It's what others will see. You can change it in your settings.",
    pseudoVide: 'Enter a name',
    pseudoPris: 'That name is already taken',
    valider: 'Confirm',

    // about
    creditTmdb: 'Posters and film and series information come from TMDB.',

    // error messages
    pasInvitee: "Looks like your email isn't on the guest list, sorry",
    tropDeDemandes: 'We have a lot of requests right now, wait a minute before asking for a new code',
    mauvaisCode: 'Oops, that code is either wrong or has expired',
    petitProbleme: "We've hit a small problem, try again in 1 minute",
    filIndisponible: "Couldn't load the feed, try again in 1 minute",
    plusAcces: 'This email no longer has access to The Cinemaah.'
  }
};

// Sans choix de la personne : français si le téléphone est en français, sinon anglais.
function langueDuTelephone() {
  return (navigator.language || '').toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

// Le choix est aussi gardé sur l'appareil, pour l'écran de connexion
// (avant de se connecter, l'appli ne sait pas encore qui est là).
let langue = localStorage.getItem('langue');
if (!TEXTES[langue]) langue = langueDuTelephone();
document.documentElement.lang = langue;

export function langueActuelle() {
  return langue;
}

export function changerLangue(nouvelle) {
  if (!TEXTES[nouvelle]) return;
  langue = nouvelle;
  localStorage.setItem('langue', nouvelle);
  document.documentElement.lang = nouvelle;
}

// Une date écrite dans la langue en cours : « 23 juin 2022 » ou « June 23, 2022 ».
export function dateLisible(date) {
  const lisible = new Date(date + 'T12:00:00').toLocaleDateString(
    langue === 'fr' ? 'fr-FR' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' });
  return langue === 'fr' ? lisible.replace(/^1 /, '1er ') : lisible;
}

// Un jour et une heure : « 23 décembre 2026 à 14:05 ».
export function momentLisible(moment) {
  const quand = new Date(moment);
  const heure = quand.toLocaleTimeString(langue === 'fr' ? 'fr-FR' : 'en-US', { hour: 'numeric', minute: '2-digit' });
  return `${dateLisible(quand.toLocaleDateString('sv'))}${langue === 'fr' ? ' à ' : ', '}${heure}`;
}

// combien(3, 'commentaire') donne « 3 commentaires » ou « 3 comments ».
export function combien(n, mot) {
  return n === 1 ? t(mot + '-un') : t(mot + '-plusieurs').replace('{n}', n);
}

// t('entrer') donne « Entrer » ou « Come in » selon la langue en cours.
export function t(cle) {
  return TEXTES[langue][cle];
}

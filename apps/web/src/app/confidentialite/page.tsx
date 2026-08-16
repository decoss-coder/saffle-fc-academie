import type { Metadata } from "next";
import Link from "next/link";
import { CLUB } from "@/lib/club";

export const metadata: Metadata = {
  title: `Politique de confidentialité — ${CLUB.name}`,
  description: "Comment SAFFLE FF Académie CI collecte, utilise et protège vos données personnelles.",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold text-green-950">{title}</h2>
      <div className="mt-2 space-y-3 text-sm leading-6 text-[#3f4b43]">{children}</div>
    </section>
  );
}

export default function PrivacyPolicyPage() {
  return (
    <main className="mx-auto min-h-screen max-w-2xl px-6 py-16">
      <Link href="/" className="text-sm font-medium text-green-800 hover:underline">
        ‹ Retour à l&apos;accueil
      </Link>

      <h1 className="mt-6 text-2xl font-bold text-green-950">Politique de confidentialité</h1>
      <p className="mt-2 text-sm text-[#3f4b43]">
        {CLUB.name} — dernière mise à jour : 8 août 2026
      </p>

      <p className="mt-6 text-sm leading-6 text-[#3f4b43]">
        Cette politique décrit les données personnelles collectées par la plateforme {CLUB.name}
        (site web et application mobile) auprès des membres, parents, joueurs, entraîneurs et
        membres du comité directeur, et la façon dont elles sont utilisées et protégées.
      </p>

      <Section title="1. Qui sommes-nous">
        <p>
          {CLUB.name}, centre de formation de football basé à {CLUB.location}, édite cette
          plateforme pour la gestion administrative, sportive et financière de son académie.
        </p>
      </Section>

      <Section title="2. Données que nous collectons">
        <p>Selon votre rôle sur la plateforme, nous pouvons collecter :</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Identité : nom, prénom, date de naissance, numéro de téléphone, photo.</li>
          <li>
            Données joueurs : catégorie, équipe, informations médicales (certificat médical,
            allergies, contact du médecin du club), documents administratifs (pièce d&apos;identité,
            autorisation parentale, certificat de naissance).
          </li>
          <li>
            Données parents/tuteurs : nom, téléphone, lien avec le(s) joueur(s) suivi(s).
          </li>
          <li>
            Données de paiement : montants dus, historique des paiements de
            cotisations, statut des transactions PayDunya (et Wave en secours).
            Nous ne stockons jamais vos identifiants mobile money ni vos
            informations bancaires — les paiements sont traités par le
            prestataire.
          </li>
          <li>
            Données d&apos;usage : notifications reçues, réponses aux convocations, connexions à
            la plateforme.
          </li>
        </ul>
      </Section>

      <Section title="3. Pourquoi nous les utilisons">
        <ul className="list-disc space-y-1 pl-5">
          <li>Gérer les inscriptions, convocations, présences et suivi sportif des joueurs.</li>
          <li>Assurer le suivi médical et administratif requis pour la pratique du football.</li>
          <li>Suivre les cotisations et paiements dus au club.</li>
          <li>Communiquer avec vous (notifications, convocations, informations du club).</li>
          <li>Sécuriser l&apos;accès à la plateforme (authentification par numéro de téléphone).</li>
        </ul>
      </Section>

      <Section title="4. Qui a accès à vos données">
        <p>
          L&apos;accès est strictement limité selon le rôle de chaque utilisateur (administrateur,
          président, trésorier, entraîneur, membre du comité, parent, joueur) : un parent ne voit
          que les données de ses propres enfants, un entraîneur voit les joueurs de sa catégorie,
          etc. Ces règles d&apos;accès sont appliquées au niveau de la base de données, pas
          seulement de l&apos;interface.
        </p>
      </Section>

      <Section title="5. Paiements">
        <p>
          Les paiements de cotisations en ligne sont traités via PayDunya
          (Orange Money, MTN, Moov, Wave CI, Djamo). Wave direct peut servir de
          secours. Nous transmettons uniquement le montant à payer et une
          référence de paiement ; le prestataire gère la transaction. Nous ne
          recevons jamais vos identifiants mobile money ni vos données
          bancaires.
        </p>
      </Section>

      <Section title="6. Conservation des données">
        <p>
          Les données sont conservées pendant la durée d&apos;affiliation au club, puis archivées
          ou supprimées à la demande de la personne concernée ou de son tuteur légal.
        </p>
      </Section>

      <Section title="7. Vos droits">
        <p>
          Vous pouvez demander l&apos;accès, la correction ou la suppression de vos données
          personnelles (ou de celles de l&apos;enfant dont vous êtes le tuteur légal) en
          contactant l&apos;administration du club.
        </p>
      </Section>

      <section id="suppression-compte" className="mt-8 scroll-mt-8 rounded-lg border border-green-200 bg-green-50/50 p-4">
        <h2 className="text-lg font-semibold text-green-950">
          8. Suppression de compte et de données — {CLUB.name}
        </h2>
        <div className="mt-2 space-y-3 text-sm leading-6 text-[#3f4b43]">
          <p>
            Vous pouvez supprimer votre compte vous-même depuis l&apos;application
            mobile (Profil → Supprimer mon compte) ou depuis le site web
            (Mon compte → Supprimer mon compte). Vous pouvez aussi demander la
            suppression d&apos;une partie de vos données sans supprimer votre
            compte en contactant l&apos;administration du club :
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Par téléphone :{" "}
              <a href={CLUB.phoneHref} className="text-green-800 underline">
                {CLUB.phone}
              </a>
            </li>
            <li>Ou directement auprès d&apos;un membre du comité directeur / administrateur du club</li>
          </ul>
          <p>
            Précisez le numéro de téléphone associé à votre compte et l&apos;action demandée
            (suppression totale du compte, ou suppression d&apos;une catégorie de données
            précise). Votre demande est traitée sous 30 jours.
          </p>
          <p>
            <strong>Données supprimées :</strong> identité (nom, date de naissance, photo),
            documents administratifs et médicaux, historique des convocations et notifications,
            identifiants de connexion.
          </p>
          <p>
            <strong>Données conservées :</strong> l&apos;historique des paiements et cotisations
            peut être conservé au-delà de la suppression du compte, à des fins de comptabilité et
            d&apos;obligations légales du club, pendant la durée requise par la réglementation
            applicable en Côte d&apos;Ivoire. Ces données ne restent pas associées à un compte
            actif consultable et ne sont utilisées à aucune autre fin.
          </p>
        </div>
      </section>

      <Section title="9. Contact">
        <p>
          Pour toute question relative à cette politique de confidentialité ou à vos données
          personnelles, contactez l&apos;administration de {CLUB.name} directement via
          l&apos;application ou aux coordonnées affichées sur la plateforme.
        </p>
      </Section>
    </main>
  );
}

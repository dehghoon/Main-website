import type { Metadata } from "next";
import styles from "../legal/legal.module.css";

const canonical = "https://www.linkoteq.com/privacy-policy";
const title = "Privacy Policy | Linkoteq";
const description = "How Linkoteq collects, uses, protects, retains and deletes personal information, including data accessed through Google services.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  robots: { index: true, follow: true },
  openGraph: { type: "website", title, description, url: canonical, siteName: "Linkoteq" },
};

export default function PrivacyPolicyPage() {
  return (
    <main className={styles.page}>
      <article className={styles.article}>
        <p className={styles.eyebrow}>Linkoteq policies</p>
        <h1>Privacy Policy</h1>
        <p className={styles.updated}><strong>Effective date:</strong> December 3, 2026</p>

        <p>This Privacy Policy explains how Linkoteq Technology Inc. (“Linkoteq,” “we,” or “us”) handles personal information through <a href="https://www.linkoteq.com">www.linkoteq.com</a>, our engineering software, online tools, support channels, and related integrations. Linkoteq Technology Inc. is a corporation incorporated under the Canada Business Corporations Act (corporation number 1842212-5). We aim to handle personal information in accordance with Canada’s Personal Information Protection and Electronic Documents Act (PIPEDA) where it applies, and other applicable privacy laws.</p>

        <h2>Information we collect</h2>
        <p>Depending on how you use Linkoteq, we may collect:</p>
        <ul>
          <li>Contact and account details you provide, such as your name, email address, support messages, and account or access requests.</li>
          <li>Engineering information you choose to submit, such as drawings, model or project files, dimensions, loads, assumptions, prompts, calculation inputs, and resulting outputs.</li>
          <li>Technical and usage information, such as browser and device details, approximate location derived from network information, pages viewed, referring page, timestamps, and service diagnostics.</li>
          <li>Google service information when an authorized account connects a Google integration, as described below.</li>
        </ul>
        <p>Please do not submit passwords, payment-card details, government identifiers, or confidential project information unless a feature specifically requests it and you are authorized to provide it.</p>

        <h2>How we use information</h2>
        <p>We use information to provide and maintain requested tools, authenticate accounts, process engineering inputs, produce requested results, respond to support requests, administer access, protect services, diagnose errors, understand website use, and meet legal obligations. We use contact details for marketing only where permitted and where any required consent has been obtained.</p>
        <p>Some features use third-party infrastructure or AI services to perform the task you request. Where a feature sends your prompt or files to another provider, that processing is subject to the feature’s disclosures and the provider’s terms and privacy practices.</p>

        <h2>Google Analytics, Search Console, Business Profile and OAuth</h2>
        <p>Linkoteq uses Google Analytics 4 to understand website usage, including visits, page activity, and configured events. Browser storage, cookies, or similar technologies may be used for measurement. You can restrict or clear cookies in your browser settings; some site features may not work as intended if required storage is blocked.</p>
        <p>Authorized Google connections may provide Linkoteq with Search Console search-performance information and Google Business Profile daily performance metrics. The current Business Profile integration reads metrics such as searches or map views, website clicks, call clicks, and direction requests where Google makes them available. It does not edit profile information, publish posts, or respond to reviews.</p>
        <p>Information obtained from Google Business Profile is used for Linkoteq’s internal SEO reporting in the private Command Center. The reports help Linkoteq review its own profile performance and plan website improvements. Google API data is not sold, used for advertising, or repurposed for unrelated services. Access to these internal reports is restricted to the authorized account owner. Google OAuth permissions are requested for the relevant integration and may be revoked through your Google Account’s third-party connections; you may also contact us to request removal of stored authorization data and related reports.</p>
        <p>When a Google API connection is configured, its metrics are saved as SEO report results in a private reporting database and follow the retention and deletion approach described below. Google OAuth tokens used by an integration are handled on the server and are not placed in public website pages or source files.</p>
        <p>We handle Google API data under Google’s <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">Google API Services User Data Policy</a>, including its Limited Use requirements. We use the data only to provide or improve the disclosed reporting feature, limit transfers to what is necessary for that feature, security, or legal requirements, and restrict report access to the authorized account owner. We do not use Google API data for personalized advertising, sell it, or use it to train generalized AI models. Google’s own handling of data is governed by Google’s terms and privacy notices.
        </p>

        <h2>Consent and your choices</h2>
        <p>We explain the purposes for collection when information is requested and seek consent where required. You may withdraw consent for optional processing, disconnect a Google integration, or ask us to stop using information for a purpose, subject to legal and service requirements. Withdrawal does not undo processing that occurred before it took effect. You can also manage browser cookies through your browser settings and revoke Google account access through Google’s account security controls.</p>

        <h2>Storage, service providers and transfers</h2>
        <p>Information may be stored in the systems used to operate Linkoteq, including hosting, authentication, database, file-storage, analytics, and software providers. These providers may process information in Canada or other countries where they or their infrastructure operate, and local laws may apply. We use service providers only as needed to deliver, maintain, secure, or support the relevant service, under their applicable terms and safeguards.</p>
        <p>We do not sell personal information. We may disclose information where necessary to provide a feature you request, protect people or services, respond to lawful requests, or complete a corporate transaction subject to appropriate safeguards and applicable law.</p>

        <h2>Retention and deletion</h2>
        <p>We retain information only for as long as reasonably necessary for the purpose for which it was collected, to operate an active account or project, protect service security, resolve disputes, or meet legal obligations. Retention periods vary by information type and provider; we do not apply one fixed period to every record. When information is no longer needed, we take reasonable steps to securely delete or de-identify it. Backups or operational logs may persist until their normal deletion or rotation cycle.</p>
        <p>You may request access to, correction of, or deletion of personal information by emailing <a href="mailto:admin@linkoteq.com">admin@linkoteq.com</a>. We may need to verify your identity. Some information may need to be retained where required by law or necessary to protect the service. Information held directly by Google, GitHub, or another provider must also be managed through that provider.</p>

        <h2>Safeguards and incidents</h2>
        <p>We use administrative, technical, and organizational safeguards appropriate to the sensitivity of the information, including access controls and secure handling of service credentials. No internet transmission or storage system can be guaranteed completely secure. If a privacy breach creates a real risk of significant harm, we will make notifications and reports required by applicable law.</p>

        <h2>Your privacy rights and questions</h2>
        <p>Subject to applicable law, you may request access to your personal information, ask us to correct inaccuracies, withdraw consent, or raise a concern about our practices. Contact <a href="mailto:admin@linkoteq.com">admin@linkoteq.com</a>. If we cannot resolve your concern, you may contact the <a href="https://www.priv.gc.ca/en/" target="_blank" rel="noreferrer">Office of the Privacy Commissioner of Canada</a> or the privacy regulator with jurisdiction over you.</p>

        <h2>Changes to this policy</h2>
        <p>We may update this policy as Linkoteq’s services or legal requirements change. We will update the effective date when we make a material change and provide any additional notice or consent required by law.</p>

        <nav className={styles.pageLinks} aria-label="Legal and contact links">
          <a href="/terms-of-service">Terms of Service</a>
          <a href="/contact">Contact Linkoteq</a>
          <a href="/">Linkoteq home</a>
        </nav>
      </article>
    </main>
  );
}

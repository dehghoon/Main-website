import type { Metadata } from "next";
import styles from "../legal/legal.module.css";

const siteOrigin = "https://www.linkoteq.com";
const canonical = new URL("/terms-of-service", siteOrigin).toString();
const title = "Terms of Service | Linkoteq";
const description = "Terms for accessing and using Linkoteq’s website, software, engineering tools, reports, and Google integrations.";

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title,
  description,
  alternates: { canonical },
  robots: { index: true, follow: true },
  openGraph: { type: "website", title, description, url: canonical, siteName: "Linkoteq" },
};

export default function TermsOfServicePage() {
  return (
    <main className={styles.page}>
      <article className={styles.article}>
        <p className={styles.eyebrow}>Linkoteq policies</p>
        <h1>Terms of Service</h1>
        <p className={styles.updated}><strong>Effective date:</strong> December 3, 2026</p>

        <nav className={styles.toc} aria-label="On this page">
          <strong className={styles.tocTitle}>On this page</strong>
          <ul className={styles.tocList}>
            <li><a href="#accounts-and-security">Accounts and security</a></li>
            <li><a href="#engineering-disclaimer">Engineering use and professional review</a></li>
            <li><a href="#availability-and-changes">Availability and changes</a></li>
            <li><a href="#project-data-and-ai">Project data and AI use</a></li>
            <li><a href="#linkoteq-intellectual-property">Linkoteq intellectual property</a></li>
            <li><a href="#google-and-third-party-services">Google and third-party services</a></li>
            <li><a href="#privacy">Privacy</a></li>
            <li><a href="#disclaimers-and-liability">Disclaimers and liability</a></li>
            <li><a href="#suspension-and-termination">Suspension and termination</a></li>
            <li><a href="#changes-to-terms">Changes to these Terms</a></li>
            <li><a href="#governing-law-and-contact">Governing law and contact</a></li>
          </ul>
        </nav>

        <p>These Terms of Service (“Terms”) apply when you access or use the Linkoteq website at <a href="https://www.linkoteq.com">www.linkoteq.com</a>, its software, engineering tools, reports, and integrations (“Services”). The Services are provided by Linkoteq Technology Inc., a corporation incorporated under the Canada Business Corporations Act (corporation number 1842212-5) (“Linkoteq,” “we,” or “us”). By using the Services, you agree to these Terms. If you do not agree, do not use the Services.</p>

        <h2 id="accounts-and-security">Who may use the Services and account security</h2>
        <p>You must have authority to accept these Terms for yourself and any organization whose information you submit. You are responsible for keeping account credentials secure, maintaining accurate account information, and activity performed through your account. Notify us promptly if you believe your account or project information has been accessed without permission.</p>

        <h2 id="engineering-disclaimer">Engineering tools and professional review</h2>
        <div className={styles.notice}>
          <p><strong>Engineering results are estimates and decision-support information.</strong> Before construction, municipal permit submission, procurement or material purchase, or use on structural drawing sheets, you must have the relevant outputs independently checked and approved by a licensed professional engineer (P.Eng., P.E., or locally equivalent, as applicable) who is familiar with the project, site, governing code, and applicable authority requirements.</p>
        </div>
        <p>Linkoteq’s calculators, software, model workflows, educational materials, and generated reports may be incomplete, experimental, or under development. Unless a specific service agreement says otherwise, Linkoteq does not provide professional engineering services, project-specific certification, permit-ready design, construction documents, or stamped calculations through the Services.</p>
        <p>Results depend on the accuracy and completeness of your inputs, assumptions, units, boundary conditions, material selections, code edition, location, and service configuration. You are responsible for checking those items and all warnings, confirming applicable building-code requirements and local conditions, and obtaining professional review before relying on the results. This includes any structural drawing sheets, design documentation, or building-code compliance verification associated with a project. Where required by the project or applicable rules, arrange an independent peer review. Do not rely solely on a Linkoteq output for life-safety or structural decisions.</p>
        <p>We do not guarantee that a tool is available for every jurisdiction or project type, that its output is error-free, or that it replaces independent calculations, site investigation, peer review, or professional responsibility.</p>

        <h2 id="availability-and-changes">Availability, trials and changes</h2>
        <p>Features may be changed, paused, limited, or withdrawn. Some tools may be in beta or otherwise identified as under development. Availability, access limits, and any fees will be shown with the relevant feature. At the effective date of these Terms, paid plan enrollment and billing are disabled; a plan description is not a purchase offer or a guarantee that every listed capability is available.</p>

        <h2 id="project-data-and-ai">Your content, project data and AI use</h2>
        <p>You retain your rights to content you submit, including proprietary CAD/BIM models, structural drawing sheets, engineering designs, and project data. You authorize Linkoteq and its service providers to host, process, transmit, and display that content only as reasonably needed to provide the feature you request, operate and secure the Services, and meet legal obligations. You confirm that you have the rights and permissions needed to submit the content and request that processing.</p>
        <p>Linkoteq does not use your proprietary CAD/BIM models or engineering designs to train general-purpose public AI models without your explicit opt-in. Some requested features may send prompts or files to a third-party AI provider; any such processing is subject to the feature-specific notice and that provider’s terms and privacy practices.</p>
        <p>You must not use the Services to violate law or another person’s rights, interfere with system security, attempt unauthorized access, disrupt other users, upload malicious code, or misrepresent engineering results. You must not submit confidential project or personal information unless you are authorized to do so.</p>

        <h2 id="linkoteq-intellectual-property">Linkoteq intellectual property</h2>
        <p>The Services, including Linkoteq branding, software, design, and original content, are owned by Linkoteq or its licensors and are protected by applicable intellectual-property laws. These Terms give you a limited, revocable, non-exclusive right to use the Services for their intended purpose. They do not transfer ownership or grant rights beyond that use. You may not copy, resell, or redistribute the Services except where law or a written agreement permits it.</p>

        <h2 id="google-and-third-party-services">Google and other third-party services</h2>
        <p>Some features connect to Google Analytics, Google Search Console, Google Business Profile, or other third-party services. An authorized account holder chooses whether to authorize a connection and can revoke it through the relevant provider. Google API access and use of Google data are also subject to Google’s <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">API Services User Data Policy</a> and applicable Google terms. Linkoteq’s current Business Profile integration reads performance metrics from Linkoteq’s connected profile for internal SEO reporting; it does not edit profile information or publish content.</p>
        <p>Third-party services are controlled by their providers. Linkoteq is not responsible for their availability, content, or policies. A connection may stop working if a provider changes or limits its service.</p>

        <h2 id="privacy">Privacy</h2>
        <p>Our collection and handling of personal information is described in the <a href="/privacy-policy">Privacy Policy</a>, which forms part of these Terms. If you authorize Google access, the Privacy Policy explains what Google information is used for, including internal SEO reporting.</p>

        <h2 id="disclaimers-and-liability">Disclaimers and limits of responsibility</h2>
        <p>To the extent permitted by law, the Services are provided “as is” and “as available,” without warranties that cannot be excluded under applicable law. Linkoteq is not responsible for decisions made solely from tool results, for inaccurate or incomplete user inputs, or for project conditions the Services did not evaluate.</p>
        <p>To the extent permitted by law, Linkoteq will not be liable for indirect, incidental, special, consequential, exemplary, or punitive loss, or for loss of profits, revenue, business opportunity, or data, arising from use of or inability to use the Services. Nothing in these Terms excludes or limits a right, warranty, or liability that applicable law does not permit to be excluded or limited.</p>

        <h2 id="suspension-and-termination">Suspension and termination</h2>
        <p>You may stop using the Services at any time. We may suspend or end access where reasonably necessary to protect users or systems, address misuse, comply with law, or discontinue a feature. Where practicable, we will provide notice. Termination does not remove rights or obligations that accrued before it took effect.</p>

        <h2 id="changes-to-terms">Changes to these Terms</h2>
        <p>We may update these Terms to reflect changes to the Services or applicable law. We will revise the effective date for material updates. Continued use after an updated version takes effect means you accept it, except where applicable law requires a different form of notice or consent.</p>

        <h2 id="governing-law-and-contact">Governing law and contact</h2>
        <p>These Terms are governed by the laws of Ontario and the applicable laws of Canada, without limiting mandatory protections that apply where you live. If a provision is unenforceable, the remaining provisions continue to apply to the extent permitted by law.</p>
        <p>Questions about these Terms: <a href="mailto:admin@linkoteq.com">admin@linkoteq.com</a>.</p>

        <nav className={styles.pageLinks} aria-label="Legal and contact links">
          <a href="/privacy-policy">Privacy Policy</a>
          <a href="/contact">Contact Linkoteq</a>
          <a href="/">Linkoteq home</a>
        </nav>
      </article>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebPage",
            "@id": `${canonical}#webpage`,
            name: "Terms of Service",
            url: canonical,
            publisher: {
              "@type": "Organization",
              "@id": `${siteOrigin}/#organization`,
              name: "Linkoteq Technology Inc.",
              url: siteOrigin,
            },
          }),
        }}
      />
    </main>
  );
}
